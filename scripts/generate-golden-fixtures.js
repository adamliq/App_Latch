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

/** Deterministic pseudo-random numbers (mulberry32), so fixtures are reproducible. */
function seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** A fake `document` whose elements just hold a value and the text the code writes to them. */
function fakeDocument() {
    const elements = new Map();
    return {
        elements,
        getElementById(id) {
            if (!elements.has(id)) elements.set(id, { value: '', textContent: '' });
            return elements.get(id);
        },
    };
}

function viabilityCalculator() {
    const calculator = JSON.parse(
        fs.readFileSync(path.join(__dirname, '..', 'packages', 'latch', 'src', 'data', 'generated', 'viability-calculator.json'), 'utf8')
    );
    const allQuestions = (section) => [...section.questions, ...(section.subsections || []).flatMap(allQuestions)];
    const questions = calculator.sections.flatMap(allQuestions);
    const outputIds = [
        ...calculator.scoreOutputs,
        ...calculator.sections.flatMap((section) => (section.subsections || []).flatMap((sub) => sub.outputs)),
    ].flatMap((output) => [output.id, output.noteId].filter(Boolean));

    const document = fakeDocument();
    const fns = upstream.evaluateBindings(
        upstream.dependencyClosure([
            'buildCalculatorResult',
            'updateCalculatorOutputs',
            'calculatorConditions',
            'calculatorPrimaryIssue',
            'calculatorSummaryNextStep',
            'calculatorScoreBand',
            'calculatorRadarRiskScore',
            'calculatorRadarEngineeringScore',
            'calculatorRadarBand',
        ]),
        { document }
    );

    const scenario = (name, answers) => {
        document.elements.clear();
        Object.entries(answers).forEach(([id, value]) => {
            document.getElementById(id).value = value;
        });
        const result = fns.buildCalculatorResult();
        fns.updateCalculatorOutputs();
        return {
            name,
            answers,
            result,
            conditions: fns.calculatorConditions(result),
            primaryIssue: fns.calculatorPrimaryIssue(result),
            summaryNextStep: fns.calculatorSummaryNextStep(result),
            scoreBands: [result.securityValue, result.technicalReadiness, result.operationalAssurance].map(fns.calculatorScoreBand),
            radar: {
                supportability: fns.calculatorRadarRiskScore(result.supportabilityRating),
                engineering: fns.calculatorRadarEngineeringScore(result.engineeringComplexityRating),
                bands: [0, 25, 40, 59, 60, 79, 80, 100].map(fns.calculatorRadarBand),
            },
            outputs: Object.fromEntries(outputIds.map((id) => [id, document.getElementById(id).textContent])),
        };
    };
    const details = { calcPlatform: 'Acme SaaS', calcDataSource: 'Audit log', calcOwner: 'Identity team', calcPattern: 'LP-007-SC' };
    const answersFrom = (pick) => ({ ...details, ...Object.fromEntries(questions.map((q, i) => [q.id, pick(q, i)])) });
    const nonNa = (q) => q.options.filter((o) => o.value !== 'na');

    const cases = [
        scenario('typical', answersFrom((q) => q.typical ?? q.options[0].value)),
        scenario('best', answersFrom((q) => q.options[0].value)),
        scenario('worst', answersFrom((q) => nonNa(q)[nonNa(q).length - 1].value)),
        scenario('all N/A where offered', answersFrom((q) => (q.options.some((o) => o.value === 'na') ? 'na' : q.options[0].value))),
        scenario('blank details', { ...answersFrom((q) => q.typical ?? q.options[0].value), calcPlatform: '', calcDataSource: '', calcOwner: '', calcPattern: '' }),
    ];
    const random = seededRandom(20261128);
    for (let i = 0; i < 25; i += 1) {
        // Bias half the runs towards strong answers so the "proceed" decisions are exercised too.
        const strength = i % 2 === 0 ? 0.95 : 0;
        cases.push(
            scenario(
                `random ${i + 1}`,
                answersFrom((q) => {
                    const options = random() < strength ? q.options.slice(0, 2) : q.options;
                    return options[Math.floor(random() * options.length)].value;
                })
            )
        );
    }
    const decisions = {};
    cases.forEach((c) => {
        decisions[c.result.decision] = (decisions[c.result.decision] || 0) + 1;
    });
    console.log('viability decisions covered:', JSON.stringify(decisions));
    write('upstream-viability', cases);
}

restApiRequests();
rolesAudit();
assuranceRecords();
viabilityCalculator();
