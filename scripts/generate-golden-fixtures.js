#!/usr/bin/env node
/*
 * Generates "golden" test fixtures by running the upstream tool's own
 * JavaScript functions (in a VM sandbox, see scripts/lib/upstream.js) on
 * sample inputs. The app's TypeScript ports are tested against these, so any
 * behavioural difference from the original tool shows up as a failing test.
 *
 * Run after refreshing the upstream HTML; commit the regenerated fixtures.
 */
const fs = require('fs');
const path = require('path');
const upstream = require('./lib/upstream');

const OUT_DIR = path.join(__dirname, '..', 'packages', 'latch', 'src', 'test', 'fixtures');

function write(name, value) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const file = path.join(OUT_DIR, `${name}.json`);
    fs.writeFileSync(file, `${JSON.stringify(upstream.toPlain(value))}\n`);
    console.log(`${name}.json: ${(fs.statSync(file).size / 1024).toFixed(1)} KB`);
}

function restApiRequests() {
    const api = upstream.evaluateBindings([
        'splunkApiAtlas',
        'API_PRODUCT_SHORT',
        'API_METHOD_ORDER',
        'apiProductName',
        'apiBaseUrls',
        'apiFullUrls',
        'apiAuthOptions',
        'apiBaseOptions',
        'apiRequestBody',
        'apiRequestUrl',
        'apiShellQuote',
        'apiPsQuote',
        'apiPyQuote',
        'apiRequestSnippet',
    ]);
    const cases = [];
    api.splunkApiAtlas.endpoints.forEach((endpoint, index) => {
        if (!endpoint.paths || index % 4 !== 0) return;
        const bases = api.apiBaseOptions(endpoint);
        const auths = api.apiAuthOptions(endpoint.component);
        const methods = api.API_METHOD_ORDER.filter((m) => endpoint.methods.includes(m));
        const method = methods[index % methods.length] || endpoint.methods[0];
        const pathIndex = index % endpoint.paths.length;
        const base = bases[index % bases.length];
        const auth = auths.length ? auths[index % auths.length] : null;
        const outputMode = index % 3 === 0;
        const requestPath = endpoint.paths[pathIndex];
        const body = api.apiRequestBody(endpoint, requestPath, method);
        const url = api.apiRequestUrl(base.url, requestPath, outputMode);
        ['curl', 'powershell', 'python'].forEach((format) => {
            cases.push({
                endpointIndex: index,
                pathIndex,
                method,
                baseIndex: bases.indexOf(base),
                authIndex: auth ? auths.indexOf(auth) : -1,
                outputMode,
                format,
                expected: api.apiRequestSnippet({ format, method, url, auth, body }),
            });
        });
    });
    const endpoints = api.splunkApiAtlas.endpoints
        .map((endpoint, index) => ({ endpoint, index }))
        .filter(({ index }) => index % 3 === 0)
        .map(({ endpoint, index }) => ({
            index,
            fullUrls: api.apiFullUrls(endpoint),
            baseOptions: api.apiBaseOptions(endpoint),
            authOptions: api.apiAuthOptions(endpoint.component),
            productName: api.apiProductName(endpoint.component),
        }));
    write('upstream-rest-api', { cases, endpoints });
}

/**
 * Converts Sets/Maps (as returned by upstream functions) into arrays/objects.
 * They come from the VM sandbox's own realm, so `instanceof` can't be used.
 */
function plainDeep(value) {
    const tag = Object.prototype.toString.call(value);
    if (tag === '[object Set]') return [...value].map(plainDeep);
    if (tag === '[object Map]') return Object.fromEntries([...value].map(([k, v]) => [k, plainDeep(v)]));
    if (Array.isArray(value)) return value.map(plainDeep);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plainDeep(v)]));
    return value;
}

function rolesAudit() {
    const roles = upstream.evaluateBindings([
        'rolesTableData',
        'ROLE_UNASSIGNED_CAPABILITIES',
        'ROLE_IMPORTS',
        'ROLE_GRANT_ADDED',
        'ROLE_GRANT_UNRECORDED',
        'CAPABILITY_PREREQUISITES',
        'missingPrerequisites',
        'rolesCapabilityIndexCache',
        'rolesCapabilityIndex',
        'isTemplateRole',
        'ROLES_WITHOUT_MATRIX_DATA',
        'ROLE_AUDIT_EXAMPLE',
        'parseAuthorizeConf',
        'editDistance',
        'auditAuthorizeConf',
    ]);
    const inputs = {
        example: roles.ROLE_AUDIT_EXAMPLE,
        empty: '',
        loop: '[role_a]\nimportRoles = b\n\n[role_b]\nimportRoles = a\nrtsearch = enabled\n',
        typosAndDefaults: [
            'search_filter = foo',
            '[default]',
            'srchIndexesAllowed = main',
            '[role_typo]',
            'importRoles = power;mc_analyst_edit_phishing;can_delete',
            'schedul_search = enabled',
            'list_all_roles = enabled',
            'rtsearch = disabled',
            'edit_saved_search = enabled',
            'this line is junk',
            '[role_admin]',
            'delete_by_keyword = enabled',
            '[tokens_auth]',
            'disabled = false',
        ].join('\n'),
        continuation: '[role_cont]\nimportRoles = user;\\\npower\nedit_sourcetype = enabled\n',
    };
    const cases = Object.entries(inputs).map(([name, text]) => ({
        name,
        text,
        expected: plainDeep(roles.auditAuthorizeConf(text)),
    }));
    write('upstream-roles-audit', { cases });
}

function assuranceRecords() {
    const names = [
        'nodes',
        'assuranceInstances',
        'assuranceComponentNodes',
        'assuranceResultNodes',
        'assuranceCimNodes',
        'assuranceDetectionNodes',
        'assuranceDependencyNodes',
        'assuranceOnboardingNodes',
        'assuranceStanzaNodes',
        'assuranceCollectorNodes',
        'assuranceAppNodes',
        'assurancePlatformNodes',
        'assuranceAppAliasMap',
        'assuranceValue',
        'assuranceHealthRollup',
        'assuranceAppFor',
        'assuranceRecordFromComponent',
        'assuranceRecords',
    ];
    const { assuranceRecords: records } = upstream.evaluateBindings(names);
    const code = (node) => (node ? node.code : null);
    write(
        'upstream-assurance',
        records.map((r) => ({
            id: r.id,
            component: code(r.component),
            results: r.results.map(code),
            cim: code(r.cim),
            detection: code(r.detection),
            dependencies: r.dependencies.map(code),
            stanzas: r.stanzas.map(code),
            platform: code(r.platform),
            app: code(r.app),
            collectors: r.collectors.map(code),
            onboarding: r.onboarding.map(code),
            health: r.health,
            assurance: r.assurance,
            cimScore: r.cimScore,
            detectionScore: r.detectionScore,
            tickets: r.tickets,
            lastEvent: r.lastEvent,
        }))
    );
}

restApiRequests();
rolesAudit();
assuranceRecords();
