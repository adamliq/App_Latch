#!/usr/bin/env node
/*
 * Generates "golden" test fixtures by running the upstream tool's own
 * JavaScript functions (in a VM sandbox, see scripts/lib/upstream.js) on
 * sample inputs. The app's TypeScript ports are tested against these, so any
 * behavioural difference from the original tool shows up as a failing test.
 *
 * Run after refreshing the upstream HTML; commit the regenerated fixtures.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const upstream = require('./lib/upstream');
const { withoutExcludedEndpoints } = require('./lib/apiAtlas');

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
    // The endpoint list the app ships (indexes must match).
    const atlas = withoutExcludedEndpoints(api.splunkApiAtlas);
    const cases = [];
    atlas.endpoints.forEach((endpoint, index) => {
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
    const endpoints = atlas.endpoints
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

function confChecker() {
    const fns = upstream.evaluateBindings(
        upstream.dependencyClosure(['confParseText', 'confDetectFile', 'confCheck', 'CONF_SPEC_INDEX'])
    );
    const inputs = [
        {
            name: 'inputs with typos, wrong stanzas and deprecations',
            text: [
                '# Example inputs.conf',
                '[monitor:///var/log/secure]',
                'sourcetype = linux_secure',
                'index = os',
                'disabled = false',
                'crcSalt = <SOURCE>',
                'whitelist = \\.log$',
                'ignoreOlderThan = 7d',
                'host_segmnt = 3',
                'INDEX = main',
                'index = security',
                '_whitelist = foo',
                '',
                '[tcp://9514]',
                'connection_host = dns',
                'queueSize = 1MB',
                'sourcetype=syslog',
                'followTail = 1',
                '',
                '[splunktcp://9997]',
                'negotiateNewProtocol = true',
                '',
                '[tcp]',
                'acceptFrom = 10.0.0.0/8',
                '',
                '[SSL]',
                'password = secret',
                'rootCA = /opt/ca.pem',
                '',
                '[udp:514]',
                'no_appending_timestamp = true',
                '',
                '[monitr:///tmp]',
                'not a setting line',
                '[default]',
                'host = myhost',
                'multi = line one \\',
                '  continued line',
                'after = continuation',
            ].join('\n'),
        },
        {
            name: 'authorize roles and capabilities',
            text: [
                '[role_analyst]',
                'importRoles = user',
                'srchIndexesAllowed = main;security',
                'schedule_search = enabled',
                'schedul_search = enabled',
                'edit_tcp = enabled',
                'foo_bar_capability = enabled',
                '',
                '[capability::my_custom]',
                '',
                '[default]',
                'srchMaxTime = 8640000',
                'list_inputs = enabled',
                '',
                '[tokens_auth]',
                'disabled = false',
                'expiration = +30d',
            ].join('\n'),
        },
        {
            name: 'outputs groups and servers',
            text: [
                'indexAndForward = false',
                '[tcpout]',
                'defaultGroup = indexers',
                'indexAndForward = false',
                '',
                '[tcpout:indexers]',
                'server = idx1:9997, idx2:9997',
                'autoLB = true',
                'useACK = true',
                'sslPassword = secret',
                'compressed = true',
                '',
                '[tcpout-server://idx1:9997]',
                'sslCertPath = /opt/cert.pem',
                'clientCert = /opt/client.pem',
            ].join('\n'),
        },
        {
            name: 'props classes and attributes',
            text: [
                '[linux_secure]',
                'TIME_PREFIX = ^',
                'TIME_FORMAT = %b %d %H:%M:%S',
                'MAX_TIMESTAMP_LOOKAHEAD = 15',
                'SHOULD_LINEMERGE = false',
                'LINE_BREAKER = ([\\r\\n]+)',
                'TRANSFORMS-null = setnull',
                'TRANSFORMS = setnull',
                'REPORT-fields = extract_fields',
                'EXTRACT-user = user=(?<user>\\w+)',
                'FIELDALIAS-src = src_ip AS src',
                'EVAL-action = if(x, "a", "b")',
                'KV_MODE = json',
                'TRUNCATE = 0',
                'time_prefix = ^',
                '',
                '[source::/var/log/*.log]',
                'sourcetype = os_log',
                '',
                '[host::web*]',
                'TZ = UTC',
            ].join('\n'),
        },
        {
            name: 'limits removed and deprecated settings',
            text: [
                '[search]',
                'max_bucket_bytes = 100',
                'batch_wait_after_end = 900',
                'phased_execution = true',
                'rr_min_sleep_ms = 10',
                '',
                '[inputproc]',
                'tailing_proc_speed = 0',
                'time_before_close = 3',
                '',
                '[thruput]',
                'maxKBps = 0',
                '',
                '[nonexistent_stanza]',
                'whatever = 1',
            ].join('\n'),
        },
        { name: 'comments only', text: '# just a comment\n; another\n\n' },
        { name: 'nothing recognisable', text: 'foo = bar\nbaz = qux' },
        { name: 'props text checked as transforms.conf', text: '[linux_secure]\nTIME_PREFIX = ^\nREGEX = (?<x>.+)\nFORMAT = x::$1', file: 'transforms.conf' },
    ];
    const cases = inputs.map((input) => {
        const entries = fns.confParseText(input.text);
        const detected = fns.confDetectFile(entries);
        const file = input.file || detected;
        return {
            ...input,
            entries: upstream.toPlain(entries),
            detected,
            findings: file ? upstream.toPlain(fns.confCheck(file, entries)) : null,
        };
    });
    write('upstream-conf-check', cases);
}

function confMerge() {
    const fns = upstream.evaluateBindings(
        upstream.dependencyClosure(['confMergeResolve', 'confMergeBtool', 'CONF_MERGE_EXAMPLE', 'ordinalSuffix'])
    );
    const layer = (type, text, extra = {}) => ({ type, app: '', user: '', exported: false, text, ...extra });
    const example = fns.CONF_MERGE_EXAMPLE;
    const appUserLayers = [
        layer('system-default', '[default]\ndispatch.earliest_time = -24h\nalert.track = 0\n[my_search]\ncron_schedule = */5 * * * *'),
        layer('system-local', '[my_search]\ncron_schedule = */10 * * * *'),
        layer('app-default', '[my_search]\nsearch = index=main\nalert.track = 1', { app: 'search' }),
        layer('app-local', '[my_search]\nsearch = index=security\ndescription = local', { app: 'search' }),
        layer('app-local', '[my_search]\ndescription = from alpha', { app: 'alpha_app', exported: true }),
        layer('app-default', '[my_search]\ndescription = from zulu\nextra = 1', { app: 'zulu_app', exported: true }),
        layer('app-local', '[my_search]\ndescription = not exported', { app: 'beta_app' }),
        layer('user-local', '[my_search]\nsearch = index=user', { app: 'search', user: 'admin' }),
        layer('user-local', '[my_search]\nsearch = index=other', { app: 'search', user: 'bob' }),
        layer('peer-local', '[x]\ny = 1', { app: 'peer_app' }),
    ];
    const peerLayers = [
        layer('system-default', '[main]\nmaxTotalDataSizeMB = 500000\nfrozenTimePeriodInSecs = 188697600'),
        layer('peer-default', '[main]\nmaxTotalDataSizeMB = 100000', { app: 'cluster_indexes' }),
        layer('peer-local', '[main]\nfrozenTimePeriodInSecs = 7776000', { app: 'cluster_indexes' }),
        layer('app-default', '[main]\nmaxTotalDataSizeMB = 200000', { app: 'zz_indexes' }),
        layer('app-default', '[main]\nmaxTotalDataSizeMB = 300000', { app: 'AA_indexes' }),
        layer('app-local', '[main]\nhomePath = $SPLUNK_DB/main/db', { app: '' }),
        layer('system-local', '[main]\nfrozenTimePeriodInSecs = 1\nfrozenTimePeriodInSecs = 2\ncoldPath = a \\\nb'),
        layer('system-local', '[main]\nignored = same location'),
        layer('user-local', '[main]\nx = 1', { app: 'a', user: 'b' }),
    ];
    const singleAppLayers = [
        layer('app-default', '[settings]\nlevel = INFO\nkeep = 1', { app: 'my_app' }),
        layer('app-local', '[settings]\nlevel = DEBUG', { app: 'my_app' }),
        layer('app-local', '[settings]\nlevel = WARN', { app: 'other_app' }),
        layer('system-local', '[settings]\nlevel = ERROR'),
    ];
    const inputs = [
        { name: 'upstream example', file: 'inputs.conf', ctx: { id: example.context, app: '', user: '' }, layers: example.layers },
        { name: 'upstream example on a cluster peer', file: 'inputs.conf', ctx: { id: 'global-indexer-cluster-peer', app: '', user: '' }, layers: example.layers },
        { name: 'app/user context', file: 'savedsearches.conf', ctx: { id: 'app-user', app: 'search', user: 'admin' }, layers: appUserLayers },
        { name: 'app/user context without current app', file: 'savedsearches.conf', ctx: { id: 'app-user', app: '', user: '' }, layers: appUserLayers },
        { name: 'global, same layers', file: 'savedsearches.conf', ctx: { id: 'global', app: '', user: '' }, layers: appUserLayers },
        { name: 'cluster peer indexes', file: 'indexes.conf', ctx: { id: 'global-indexer-cluster-peer', app: '', user: '' }, layers: peerLayers },
        { name: 'global indexes', file: 'indexes.conf', ctx: { id: 'global', app: '', user: '' }, layers: peerLayers },
        { name: 'single app', file: 'app.conf', ctx: { id: 'single-app', app: 'my_app', user: '' }, layers: singleAppLayers },
        { name: 'single app, other app current', file: 'app.conf', ctx: { id: 'single-app', app: 'other_app', user: '' }, layers: singleAppLayers },
        { name: 'empty layers', file: 'inputs.conf', ctx: { id: 'global', app: '', user: '' }, layers: [layer('system-default', ''), layer('system-local', '')] },
    ];
    const project = (result) => ({
        placed: result.placed.map((p) => ({
            index: p.index,
            name: p.name,
            path: p.path,
            tier: p.tier,
            app: p.app,
            dir: p.dir,
            sub: p.sub,
            ignored: p.ignored,
            rank: p.rank,
        })),
        active: result.active.map((p) => p.index),
        stanzas: result.stanzas.map((s) => ({
            name: s.name,
            settings: s.settings.map((x) => ({
                key: x.key,
                value: x.value,
                line: x.line,
                layer: x.layer.index,
                overridden: x.overridden.map((o) => ({ value: o.value, line: o.line, layer: o.layer.index, why: o.why })),
            })),
            layers: s.layers.map((p) => p.index),
            inherits: s.inherits.map((x) => x.key),
        })),
        dups: result.dups.map((d) => ({ stanza: d.stanza, key: d.key, first: d.first, line: d.line, layer: d.layer.index })),
        btool: fns.confMergeBtool(result),
    });
    const cases = inputs.map((input) => ({
        ...input,
        expected: upstream.toPlain(project(fns.confMergeResolve(input.file, input.ctx, input.layers))),
    }));
    const ordinals = Array.from({ length: 30 }, (_, i) => i + 1).concat([101, 102, 103, 111, 112, 113, 121]);
    write('upstream-conf-merge', { cases, ordinals: ordinals.map((n) => [n, fns.ordinalSuffix(n)]) });
}

function patternAdvisor() {
    const advisorData = JSON.parse(
        fs.readFileSync(path.join(__dirname, '..', 'packages', 'latch', 'src', 'data', 'generated', 'advisor.json'), 'utf8')
    );
    const fns = upstream.evaluateBindings(
        upstream.dependencyClosure([
            'scoreLoggingPatterns',
            'confidenceFor',
            'findCompanionPattern',
            'findProcessingOverlay',
            'resultWarning',
            'implementationItems',
            'advisorSecurityZoneItems',
        ])
    );
    const keys = {
        advisorDestination: 'destination',
        advisorSource: 'source',
        advisorAppSupport: 'appSupport',
        advisorPushCapability: 'pushCapability',
        advisorRuntime: 'runtime',
        advisorConnectivity: 'connectivity',
        advisorCollector: 'collector',
        advisorAgent: 'agent',
        advisorProcessing: 'processing',
        advisorLatency: 'latency',
    };
    const options = Object.fromEntries(advisorData.questions.map((q) => [keys[q.id], q.options.map((o) => o.value)]));
    const defaults = Object.fromEntries(Object.entries(options).map(([k, values]) => [k, values[0]]));
    const scenario = (answers) => {
        const scored = fns.scoreLoggingPatterns(answers);
        const primary = scored[0].pattern;
        const companion = fns.findCompanionPattern(answers, primary);
        const overlay = fns.findProcessingOverlay(answers, primary);
        return {
            answers,
            ranking: scored.map((item) => [item.pattern.id, item.score]),
            topReasons: scored.slice(0, 4).map((item) => item.reasons),
            confidence: fns.confidenceFor(scored),
            companion: companion ? companion.id : null,
            overlay: overlay ? overlay.id : null,
            warning: fns.resultWarning(answers, primary),
            implementation: fns.implementationItems(primary),
            securityZone: fns.advisorSecurityZoneItems(primary),
        };
    };
    const cases = [];
    // Every source for each destination with otherwise-default answers...
    options.destination.forEach((destination) =>
        options.source.forEach((source) => cases.push(scenario({ ...defaults, destination, source })))
    );
    // ...then random combinations.
    const random = seededRandom(424242);
    const pick = (values) => values[Math.floor(random() * values.length)];
    for (let i = 0; i < 120; i += 1) {
        cases.push(scenario(Object.fromEntries(Object.entries(options).map(([k, values]) => [k, pick(values)]))));
    }
    const primaries = new Set(cases.map((c) => c.ranking[0][0]));
    console.log(`advisor: ${cases.length} scenarios, ${primaries.size} distinct recommendations`);
    write('upstream-advisor', cases);

    // Per-pattern metrics shown with a recommendation and in the pattern comparison.
    const metrics = upstream.evaluateBindings(
        upstream.dependencyClosure([
            'loggingPatternCatalogue',
            'implementationComplexityScore',
            'implementationComplexityTier',
            'configFootprintScore',
            'configFootprintTier',
            'radarAxisScores',
            'radarAxisNote',
            'radarHasScores',
            'flowSchemaRowsForPattern',
        ])
    );
    write(
        'upstream-advisor-metrics',
        metrics.loggingPatternCatalogue.map((pattern) => {
            const complexity = metrics.implementationComplexityScore(pattern);
            const footprint = metrics.configFootprintScore(pattern);
            return {
                id: pattern.id,
                complexity,
                complexityTier: metrics.implementationComplexityTier(complexity.score),
                footprint,
                footprintTier: metrics.configFootprintTier(footprint),
                radar: metrics.radarAxisScores(pattern),
                radarNotes: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => metrics.radarAxisNote(pattern, i)),
                radarComplete: metrics.radarHasScores(pattern),
                flows: metrics.flowSchemaRowsForPattern(pattern.id).map((row) => row.id),
            };
        })
    );
}

/** A fake element that records what the code writes to it. */
function fakeElement(id) {
    return {
        id,
        value: '',
        textContent: '',
        innerHTML: '',
        className: '',
        style: {},
        dataset: {},
        hidden: false,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        setAttribute() {},
        addEventListener() {},
        querySelectorAll: () => [],
    };
}

function assessmentCalculators() {
    const elements = new Map();
    const document = {
        getElementById(id) {
            if (!elements.has(id)) elements.set(id, fakeElement(id));
            return elements.get(id);
        },
        querySelectorAll: () => [],
        addEventListener() {},
        body: { classList: { add() {}, remove() {} } },
    };
    const fns = upstream.evaluateBindings(
        upstream.dependencyClosure(['renderInpAssessment', 'renderCdcAssessment', 'renderIcdAssessment', 'renderValueAssessment', 'qualityBand']),
        { document, Blob: function Blob() {}, URL: {} }
    );
    const run = (render, inputs, outputs) => {
        // Reset in place: upstream holds module-level references to its elements.
        elements.forEach((el) => {
            Object.assign(el, { value: '', textContent: '', innerHTML: '', className: '', style: {} });
        });
        Object.entries(inputs).forEach(([id, value]) => {
            document.getElementById(id).value = value;
        });
        render();
        return Object.fromEntries(
            outputs.map((id) => {
                const el = document.getElementById(id);
                return [id, { text: el.textContent, html: el.innerHTML, className: el.className, width: el.style.width || '' }];
            })
        );
    };
    const inpOutputs = ['inpTotalLines', 'inpValidCount', 'inpInvalidCount', 'inpSignalPercent', 'inpSignalCount', 'inpNoisePercent', 'inpNoiseCount', 'inpRating', 'inpBarSignal', 'inpBarNoise'];
    const inpCases = [
        { inpEventLines: '', inpMinimum: '5', inpMetricName: 'x' },
        { inpEventLines: '7\n6\n5\n4\nnoise\nsignal\nuseful\nnot useful\nmaybe\n\n  Not_Useful \n-3\n5.5', inpMinimum: '5', inpMetricName: 'CDC' },
        { inpEventLines: '1\n2\n3\n4\n5\n6\n7\n8\n9\n10\nyes\nno', inpMinimum: '7.5', inpMetricName: '' },
        { inpEventLines: 'pass\nfail\ny\nn\ntrue\nfalse\n0\n0', inpMinimum: '', inpMetricName: 'Local' },
        { inpEventLines: Array.from({ length: 40 }, (_, i) => String(i % 9)).join('\n'), inpMinimum: '3', inpMetricName: 'ICD' },
    ].map((inputs) => ({ inputs, outputs: run(fns.renderInpAssessment, inputs, inpOutputs) }));
    const cdcOutputs = ['cdcEventCount', 'cdcAverageDimensions', 'cdcAveragePercent', 'cdcFullCount', 'cdcSignalPercent', 'cdcSignalCount', 'cdcNoisePercent', 'cdcNoiseCount', 'cdcRating', 'cdcDimensionCoverage'];
    const cdcCases = [
        { cdcEventLines: '', cdcMinimumDimensions: '5' },
        { cdcEventLines: '6\n7\n2\n9\n0', cdcMinimumDimensions: '5' },
        {
            cdcEventLines: '1,1,1,1,1,0,1\nWhen, Who, Where, What, Outcome, Correlation\nwhen=true | who=true | where=true | what=true | outcome=true | impact=false | correlation=true\ntime;user;host\ny,n,y,n,y,n,y\nfoo, bar\nseverity, session, status, action, location, principal, timestamp',
            cdcMinimumDimensions: '6',
        },
        { cdcEventLines: 'who=no, what, outcome=yes\n3\n4.0', cdcMinimumDimensions: '9' },
        { cdcEventLines: 'when\nwho\nwhere', cdcMinimumDimensions: '0' },
    ].map((inputs) => ({ inputs, outputs: run(fns.renderCdcAssessment, inputs, cdcOutputs) }));
    const icdOutputs = ['icdEventCount', 'icdAverageTypes', 'icdAverageTypesMax', 'icdAveragePercent', 'icdFullCount', 'icdSignalPercent', 'icdSignalCount', 'icdNoisePercent', 'icdNoiseCount', 'icdRating', 'icdDistribution'];
    const icdCases = [
        { icdEventLines: '', icdCatalogueSize: '36', icdMinimumTypes: '5' },
        { icdEventLines: '9\nusername, user_sid, session_id, hostname, source_ip\nevent_time | username | hostname | source_ip | outcome | session_id\n40\na,a,a\n\n3.6', icdCatalogueSize: '36', icdMinimumTypes: '5' },
        { icdEventLines: '1\n2\n3\n4\n5', icdCatalogueSize: '4', icdMinimumTypes: '9' },
        { icdEventLines: 'x;y;z\nx\t y', icdCatalogueSize: '', icdMinimumTypes: '' },
    ].map((inputs) => ({ inputs, outputs: run(fns.renderIcdAssessment, inputs, icdOutputs) }));
    const valueOutputs = ['valueGate', 'valueTotal', 'valueDensity', 'valueVerdict', 'valueBreakdown', 'reviewUse', 'reviewAction'];
    const valueBase = {
        valueSample: '10000', valueGb: '1', valueParse: '95', valueTimestamp: 'Y', valueSchema: 'Y', valueReconstructible: '0', valuePivotDensity: '0',
        valueBreadth: '0', valueAction: '0', valueOutcome: '0', valueEntitiesSample: '0', valueEntitiesEnv: '1', valueDetection: '0',
        reviewDays: '90', reviewInvestigations: '0', reviewDetections: '0', reviewAlerts: '0', reviewTP: '0',
    };
    const random = seededRandom(777);
    const valueCases = [
        valueBase,
        { ...valueBase, valueParse: '94.9' },
        { ...valueBase, valueTimestamp: 'N' },
        { ...valueBase, valueReconstructible: '95', valueGb: '12' },
        { ...valueBase, valueReconstructible: '10', valuePivotDensity: '80', valueBreadth: '4', valueAction: '70', valueOutcome: '50', valueEntitiesSample: '300', valueEntitiesEnv: '1000', valueDetection: '4', valueGb: '2.5', reviewDays: '120', reviewInvestigations: '3', reviewTP: '2' },
        { ...valueBase, reviewDays: '20' },
        ...Array.from({ length: 30 }, () => ({
            ...valueBase,
            valueGb: String(Math.round(random() * 2000) / 100),
            valueParse: String(90 + Math.round(random() * 100) / 10),
            valueTimestamp: random() < 0.85 ? 'Y' : 'N',
            valueReconstructible: String(Math.round(random() * 1000) / 10),
            valuePivotDensity: String(Math.round(random() * 1000) / 10),
            valueBreadth: String(Math.floor(random() * 7)),
            valueAction: String(Math.round(random() * 1000) / 10),
            valueOutcome: String(Math.round(random() * 1000) / 10),
            valueEntitiesSample: String(Math.floor(random() * 500)),
            valueEntitiesEnv: String(1 + Math.floor(random() * 1000)),
            valueDetection: String(Math.floor(random() * 6)),
            reviewDays: String(Math.floor(random() * 200)),
            reviewInvestigations: String(Math.floor(random() * 5)),
            reviewTP: String(Math.floor(random() * 3)),
        })),
    ].map((inputs) => ({ inputs, outputs: run(fns.renderValueAssessment, inputs, valueOutputs) }));
    const quality = [];
    for (let completed = 0; completed <= 6; completed += 1) {
        for (let score = 0; score <= 24; score += 1) quality.push([score, completed, fns.qualityBand(score, completed)]);
    }
    write('upstream-assessments', { inp: inpCases, cdc: cdcCases, icd: icdCases, value: valueCases, quality });
}

/**
 * The S3 cost calculator over the default state and randomised ones: its
 * results, scenario comparison, projection, break-even and recommendations.
 * Upstream renders the last four straight to HTML, so they are captured from
 * a fake DOM, with the money/number formatters swapped for raw-number markers
 * where the numbers are what's compared.
 */
function s3Calculator() {
    const names = ['S3C', 's3cCompute', 's3cDefaultState', 's3cRenderScenarios', 's3cRenderProjection', 's3cRenderBreakEven', 's3cRenderRecommendations'];
    const load = (epilogue = '') => {
        const elements = new Map();
        const document = {
            getElementById(id) {
                if (!elements.has(id)) elements.set(id, fakeElement(id));
                return elements.get(id);
            },
            querySelectorAll: () => [],
            querySelector: () => null,
            addEventListener() {},
        };
        const fns = upstream.evaluateBindings(upstream.dependencyClosure(names), { document, window: {}, localStorage: { getItem: () => null, setItem() {} } }, epilogue);
        return { fns, document };
    };
    // ⟦n⟧ markers keep every number exact.
    const raw = load("s3cMoney = (n) => '⟦' + n + '⟧'; s3cNum = (n) => '⟦' + n + '⟧'; s3cInt = (n) => '⟦' + n + '⟧';");
    const formatted = load();
    const numbers = (html) => [...html.matchAll(/⟦([^⟧]*)⟧/g)].map((m) => Number(m[1]));

    const random = seededRandom(0x53c);
    const pick = (list) => list[Math.floor(random() * list.length)];
    const between = (lo, hi, dp = 2) => Math.round((lo + random() * (hi - lo)) * 10 ** dp) / 10 ** dp;
    const sometimes = (p, value, otherwise) => (random() < p ? value : otherwise);
    const randomState = () => {
        const st = formatted.fns.s3cDefaultState();
        st.meta.currency = pick(['AUD', 'USD']);
        Object.assign(st.volume, {
            inputMode: pick(['volume', 'events']), rawGbDay: sometimes(0.1, 0, between(0, 5000, 1)), avgEventBytes: between(1, 2000, 0),
            eventsPerSec: between(0, 200000, 0), peakMultiplier: between(1, 5, 1), numSources: between(0, 100, 0),
        });
        Object.assign(st.compression, {
            mode: pick(['none', 'storedPercent', 'ratio', 'custom']), storedPercent: between(0, 120, 0), ratio: sometimes(0.1, 0, between(0.5, 20, 1)),
            customGbDay: between(0, 3000, 0),
        });
        st.retention.days = pick([0, 30, 90, 365, 1825, between(1, 3000, 0)]);
        Object.assign(st.ingestProcessor, {
            model: pick(['perGb', 'workloadUnit', 'flat', 'custom']), costPerGb: between(0, 1, 3), workloadUnits: between(0, 100, 0),
            costPerWorkloadUnit: between(0, 500), flatMonthly: between(0, 50000, 0), contractDiscountPct: pick([0, 0, 15, between(0, 110, 0)]),
            customMonthlyCost: between(0, 20000, 0),
        });
        Object.assign(st.splunkIndex, {
            enabled: random() < 0.5, indexedPercent: between(0, 100, 0), costPerGb: between(0, 5, 3), workloadCost: between(0, 10000, 0),
            retentionDaysIndex: between(0, 400, 0), otherMonthly: between(0, 5000, 0),
        });
        st.s3Storage.classes.forEach((cl) => {
            cl.pctOfData = sometimes(0.5, 0, between(0, 100, 0));
            cl.costPerGbMonth = between(0, 0.05, 4);
        });
        if (random() < 0.5) {
            st.s3Storage.classes.forEach((cl) => { cl.pctOfData = 0; });
            st.s3Storage.classes[Math.floor(random() * st.s3Storage.classes.length)].pctOfData = 100;
        }
        Object.assign(st.lifecycle, {
            enabled: random() < 0.4, tier1Days: between(0, 120, 0), tier1Class: pick(['standard', 'intelligent', 'standardIa']),
            tier2Days: between(0, 400, 0), tier2Class: pick(['standardIa', 'oneZoneIa', 'glacierIr']), tier3Days: between(0, 900, 0),
            tier3Class: pick(['glacierIr', 'glacierFr', 'deepArchive']), tier4Class: pick(['deepArchive', 'glacierFr']),
        });
        st.objectSize.targetMb = pick([1, 10, 32, 64, 128, 256, 512, 1024]);
        st.s3Put.costPer1000 = between(0, 0.01, 4);
        Object.assign(st.s3GetList, {
            objectsPerSearch: between(0, 500, 0), getsPerSearchObject: between(0, 3, 0), listsPerSearch: between(0, 20, 0),
            getCostPer1000: between(0, 0.001, 4), listCostPer1000: between(0, 0.01, 4),
        });
        Object.assign(st.kms, { enabled: random() < 0.6, keyMonthlyCost: between(0, 3), costPer10000: between(0, 0.1, 3) });
        Object.assign(st.glue, {
            enabled: random() < 0.6, newPartitionsPerDay: between(0, 500, 0), crawlerRunsPerDay: between(0, 24, 0),
            crawlerDurationMinutes: between(0, 60, 0), costPerDpuHour: between(0, 1), catalogRequestCostPerMillion: between(0, 2),
            flatMonthly: between(0, 300, 0),
        });
        Object.assign(st.sqs, { enabled: random() < 0.4, messagesPerObject: between(0, 3, 0), requestsPerMessage: between(0, 3, 0), costPerMillion: between(0, 1) });
        Object.assign(st.transfer, {
            writeIngressCostPerGb: sometimes(0.6, 0, between(0, 0.1, 3)), writeEgressCostPerGb: sometimes(0.6, 0, between(0, 0.1, 3)),
            crossCloudCostPerGb: sometimes(0.6, 0, between(0, 0.1, 3)), searchSameRegionCostPerGb: sometimes(0.5, 0, between(0, 0.05, 3)),
            searchCrossRegionCostPerGb: between(0, 0.05, 3), searchInternetEgressCostPerGb: between(0, 0.2, 3),
            searchTransferModel: pick(['sameRegion', 'crossRegion', 'internet']),
        });
        Object.assign(st.federatedSearch, {
            searchesPerDay: pick([0, between(1, 50, 0), between(50, 500, 0)]), avgGbScannedPerSearch: between(0, 5000, 0),
            avgGbReturnedPerSearch: sometimes(0.1, 0, between(0, 10, 3)), analysts: between(0, 50, 0),
            searchWorkloadCostPerSearch: sometimes(0.4, 0, between(0, 5, 3)), entitlementMonthly: between(0, 5000, 0),
            customMonthly: between(0, 1000, 0), pctSearchesTargetS3: between(0, 100, 0),
        });
        Object.assign(st.partitioning, { pruningEfficiencyPct: pick([0, 25, 50, 75, 90, 95, 99]), constrainedGbPerSearch: between(0, 1000, 0) });
        Object.assign(st.replication, {
            mode: pick(['none', 'srr', 'crr']), replicaPercent: between(0, 100, 0), putCostPer1000: between(0, 0.01, 4),
            transferCostPerGb: between(0, 0.05, 3), secondaryStorageCostPerGbMonth: between(0, 0.05, 3),
        });
        Object.keys(st.growth).forEach((key) => { st.growth[key] = between(-10, 30, 1); });
        st.breakEven.splunkCostPerGbMonth = between(0, 2, 3);
        return st;
    };
    const run = (state) => {
        formatted.fns.S3C.state = state;
        raw.fns.S3C.state = state;
        const results = formatted.fns.s3cCompute(state);
        raw.fns.s3cRenderScenarios();
        const scenarioRows = raw.document.getElementById('s3cScenarioBody').innerHTML.split('<tr>').slice(1);
        const scenarios = raw.fns.S3C._lastScenarios.map((row, i) => ({
            name: row.name,
            badges: [...scenarioRows[i].matchAll(/<span class="s3c-badge (\w+)">([^<]+)<\/span>/g)].map((m) => [m[2], m[1]]),
            results: Object.fromEntries(
                ['indexedGbDay', 'storedTb', 'tbScannedMonth', 'totalMonthly', 'totalAnnual', 's3StorageMonthly', 'splunkIndexMonthly', 'federatedSearchMonthly']
                    .map((key) => [key, row.res[key]])
            ),
        }));
        raw.fns.s3cRenderProjection(results);
        const projection = numbers(raw.document.getElementById('s3cProjectionBody').innerHTML);
        raw.fns.s3cRenderBreakEven(results);
        const breakEvenHtml = raw.document.getElementById('s3cBreakEvenOutput').innerHTML;
        formatted.fns.s3cRenderRecommendations(results);
        const recommendations = formatted.document
            .getElementById('s3cRecommendations')
            .innerHTML.split('<div class="eccs-note" style="margin-bottom:10px">')
            .slice(1)
            .map((part) => part.replace(/<\/div>$/, ''));
        return {
            state,
            results,
            scenarios,
            // [year, annual, cumulative] per milestone (the year is plain text in the row).
            projection: [1, 2, 3, 5, 7].map((year, i) => [year, projection[i * 2], projection[i * 2 + 1]]),
            breakEven: { numbers: numbers(breakEvenHtml), reachable: !breakEvenHtml.includes('not reachable') },
            recommendations,
        };
    };
    const cases = [formatted.fns.s3cDefaultState(), ...Array.from({ length: 24 }, randomState)].map(run);
    write('upstream-s3-calculator', cases);
}

/** Search across all pages: upstream's edit distance and typo-tolerant word matching. */
/**
 * The advisor's implementation checklist and final-pattern reports. Upstream
 * stamps them with the current time and reads answer labels from its form:
 * a fixed clock and a stand-in for the form make the output reproducible.
 */
/** JSON with object keys sorted, so equal values always serialize the same. */
function canonicalJson(value) {
    if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
    if (value && typeof value === 'object') {
        return `{${Object.keys(value)
            .filter((key) => value[key] !== undefined)
            .sort()
            .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
            .join(',')}}`;
    }
    return JSON.stringify(value);
}

const digest = (value) => crypto.createHash('sha256').update(canonicalJson(value)).digest('hex');

function advisorReports() {
    const advisorData = JSON.parse(
        fs.readFileSync(path.join(__dirname, '..', 'packages', 'latch', 'src', 'data', 'generated', 'advisor.json'), 'utf8')
    );
    const GENERATED_AT = '2026-03-04T05:06:07.000Z';
    const GENERATED_LOCAL = 'Wednesday 4 March 2026, 05:06';
    class FixedDate extends Date {
        constructor(...args) {
            super(...(args.length ? args : [GENERATED_AT]));
        }

        toLocaleString() {
            return GENERATED_LOCAL;
        }
    }
    const labels = {};
    const fns = upstream.evaluateBindings(
        upstream.dependencyClosure([
            'loggingPatternCatalogue',
            'baseSourceLabels',
            'scoreLoggingPatterns',
            'confidenceFor',
            'findCompanionPattern',
            'findProcessingOverlay',
            'resultWarning',
            'advisorQuestionFields',
            'checklistItemsForPattern',
            'checklistProgress',
            'checklistMarkdown',
            'checklistCsv',
            'buildAdvisorAssessment',
            'advisorFinalPatternMarkdown',
            'advisorFinalPatternCsv',
            'advisorFinalPatternHtml',
        ]),
        { Date: FixedDate, formLabels: labels },
        // The form's selected option labels, set per scenario below.
        'selectedOptionLabel = (id) => formLabels[id] || "";'
    );

    // Every pattern's checklist, with every third item ticked.
    const checklists = fns.loggingPatternCatalogue.map((pattern) => {
        const groups = fns.checklistItemsForPattern(pattern);
        const state = {};
        groups.flatMap((g) => g.items).forEach((item, i) => {
            if (i % 3 === 0) state[item.key] = true;
        });
        return { id: pattern.id, groups, state };
    });
    // The formatted checklist for a few (formatting doesn't depend on the pattern).
    checklists.slice(0, 4).forEach((checklist) => {
        const pattern = fns.loggingPatternCatalogue.find((p) => p.id === checklist.id);
        const progress = fns.checklistProgress(checklist.groups, checklist.state);
        Object.assign(checklist, {
            progress,
            markdown: fns.checklistMarkdown(pattern, checklist.groups, checklist.state, progress),
            csv: fns.checklistCsv(pattern, checklist.groups, checklist.state),
        });
    });

    // Final-pattern assessments, as renderAdvisorResult builds them.
    const keys = Object.fromEntries(fns.advisorQuestionFields.map(([key, , id]) => [id, key]));
    const options = Object.fromEntries(advisorData.questions.map((q) => [keys[q.id], q.options]));
    const defaults = Object.fromEntries(Object.entries(options).map(([k, list]) => [k, list[0].value]));
    const assessmentFor = (answers) => {
        fns.advisorQuestionFields.forEach(([key, , id]) => {
            labels[id] = options[key].find((o) => o.value === answers[key]).label;
        });
        const scored = fns.scoreLoggingPatterns(answers);
        const primary = scored[0];
        const companion = fns.findCompanionPattern(answers, primary.pattern);
        const overlay = fns.findProcessingOverlay(answers, primary.pattern);
        const warning = fns.resultWarning(answers, primary.pattern);
        const reasons = primary.reasons.length
            ? [...new Set(primary.reasons)].slice(0, 6)
            : ['This is the closest governed match across source interface, destination, runtime, collection tier and network constraints.'];
        const alternatives = scored.filter((item) => item.pattern.id !== primary.pattern.id).slice(0, 3);
        const flow =
            primary.pattern.base === 'LP-014' && companion
                ? [fns.baseSourceLabels[companion.base] || 'Source platform', 'Approved Heavy Forwarder intermediary', primary.pattern.destination]
                : primary.pattern.flow;
        return fns.buildAdvisorAssessment(answers, primary, fns.confidenceFor(scored), reasons, alternatives, flow, companion, overlay, warning);
    };
    const candidates = [];
    options.destination.forEach((d) => options.source.forEach((s) => candidates.push({ ...defaults, destination: d.value, source: s.value })));
    const random = seededRandom(97531);
    for (let i = 0; i < 200; i += 1) {
        candidates.push(Object.fromEntries(Object.entries(options).map(([k, list]) => [k, list[Math.floor(random() * list.length)].value])));
    }
    // One scenario per distinct outcome (pattern, pairing, overlay, design note)...
    const seen = new Set();
    const scenarios = [];
    candidates.forEach((answers) => {
        const assessment = upstream.toPlain(assessmentFor(answers));
        const r = assessment.finalPattern;
        const outcome = [r.id, r.companionPattern?.id, r.processingOverlay?.id, r.designNote].join('|');
        if (seen.has(outcome)) return;
        seen.add(outcome);
        scenarios.push({ answers, assessment, digest: digest(assessment) });
    });
    // ...and the formatted reports for a few that between them use every section.
    const traits = (r) => [
        r.companionPattern && 'companion',
        r.processingOverlay && 'overlay',
        r.designNote && 'note',
        r.radarProfile ? 'radar' : 'noRadar',
        r.flowSchema ? 'flows' : 'noFlows',
        r.configFootprint ? 'footprint' : 'noFootprint',
        r.securityZoneControls && 'zone',
        r.implementationRequirements.length ? 'requirements' : 'noRequirements',
        r.transportDeliveryPattern && 'delivery',
        r.latencyTier ? 'latency' : 'noLatency',
    ];
    const covered = new Set();
    scenarios.forEach((scenario) => {
        const fresh = traits(scenario.assessment.finalPattern).filter((t) => t && !covered.has(t));
        if (!fresh.length) return;
        fresh.forEach((t) => covered.add(t));
        assessmentFor(scenario.answers);
        Object.assign(scenario, {
            markdown: fns.advisorFinalPatternMarkdown(scenario.assessment),
            csv: fns.advisorFinalPatternCsv(scenario.assessment),
            html: fns.advisorFinalPatternHtml(scenario.assessment),
        });
    });
    console.log(`advisor reports: ${checklists.length} checklists, ${scenarios.length} assessments, ${scenarios.filter((s) => s.html).length} formatted (${[...covered].join(', ')})`);
    write('upstream-advisor-reports', {
        generatedAt: GENERATED_AT,
        generatedLocal: GENERATED_LOCAL,
        questionFields: fns.advisorQuestionFields,
        checklists,
        // Every outcome is checked by digest; the formatted ones also in full.
        scenarios: scenarios.map(({ answers, assessment, digest: hash, ...formatted }) =>
            formatted.html ? { answers, digest: hash, assessment, ...formatted } : { answers, digest: hash }
        ),
    });
}

/** Rows of a CSV document (RFC 4180 quoting). */
function parseCsv(text) {
    const rows = [[]];
    let field = '';
    let quoted = false;
    for (let i = 0; i < text.length; i += 1) {
        const c = text[i];
        if (quoted) {
            if (c === '"' && text[i + 1] === '"') {
                field += '"';
                i += 1;
            } else if (c === '"') quoted = false;
            else field += c;
        } else if (c === '"') quoted = true;
        else if (c === ',') {
            rows[rows.length - 1].push(field);
            field = '';
        } else if (c === '\r' && text[i + 1] === '\n') {
            rows[rows.length - 1].push(field);
            field = '';
            rows.push([]);
            i += 1;
        } else field += c;
    }
    rows[rows.length - 1].push(field);
    return rows;
}

/**
 * The ports matrix grid, by running upstream's own grid code (filters, TLS
 * overlay, custom ports and both exports) in jsdom on upstream's markup for
 * the grid and the custom-port panel, and recording what it shows.
 */
function portsMatrixGrid() {
    // eslint-disable-next-line global-require
    const { JSDOM, VirtualConsole } = require('jsdom');
    // eslint-disable-next-line global-require
    const parse5 = require('parse5');
    const markup = ['portsOverridePanel', 'portsMatrixGridView'].map((id) => parse5.serializeOuter(upstream.getElementById(id))).join('');
    // Quiet: jsdom reports the download links' navigation as "not implemented".
    const dom = new JSDOM(`<!DOCTYPE html><body>${markup}</body>`, { virtualConsole: new VirtualConsole() });
    const { window } = dom;
    const { document } = window;
    const downloads = [];
    const blobs = new Map();
    class FakeBlob {
        constructor(parts) {
            this.text = parts.join('');
        }
    }
    window.HTMLAnchorElement.prototype.click = function click() {
        downloads.push({ fileName: this.download, content: blobs.get(this.getAttribute('href')).text });
    };
    const store = { value: '{}' };
    const fns = upstream.evaluateBindings(
        upstream.dependencyClosure([
            'initPortsMatrixPatternHighlighter',
            'initPortsOverridePanel',
            'applyPortsMatrixHash',
            'loadPortOverrides',
            'loggingPatternTableData',
            'portsMatrixPatternEdges',
            'portsMatrixTopologyLabels',
        ]),
        {
            document,
            window,
            NodeFilter: window.NodeFilter,
            Event: window.Event,
            Blob: FakeBlob,
            URL: {
                createObjectURL: (blob) => {
                    const id = `blob:${blobs.size + 1}`;
                    blobs.set(id, blob);
                    return id;
                },
                revokeObjectURL: () => undefined,
            },
            localStorage: { getItem: () => store.value, setItem: () => undefined },
            URLSearchParams,
            history: { replaceState: () => undefined },
            location: { hash: '' },
            setTimeout: () => 0,
        }
    );
    fns.initPortsMatrixPatternHighlighter();
    fns.initPortsOverridePanel();
    // As when the page opens (with no filters in its URL).
    fns.applyPortsMatrixHash();

    const $ = (id) => document.getElementById(id);
    const table = $('portsMatrixTable');
    const headers = [...table.querySelectorAll('thead th')].slice(1);
    const rows = [...table.querySelectorAll('tbody tr')];
    const indices = (nodes, test) => nodes.map((node, i) => (test(node) ? i : -1)).filter((i) => i !== -1);
    const cellPosition = (td) => [rows.indexOf(td.closest('tr')), [...td.closest('tr').querySelectorAll('td')].indexOf(td)];
    const snapshot = () => ({
        rows: indices(rows, (tr) => !tr.classList.contains('ports-hidden')),
        columns: indices(headers, (th) => !th.classList.contains('ports-hidden')),
        highlightedRows: indices(rows, (tr) => tr.querySelector('th').classList.contains('ports-hl-header')),
        highlightedColumns: indices(headers, (th) => th.classList.contains('ports-hl-header')),
        highlightedCells: [...table.querySelectorAll('td.ports-hl-cell')].map(cellPosition),
        caption: $('portsMatrixPatternCaption').textContent,
        stats: [$('portsMatrixVisibleComponents').textContent, $('portsMatrixVisibleFlows').textContent],
    });
    const lastDownload = () => downloads[downloads.length - 1];
    // A firewall export as its rules' flow ids and change context (the full text for a few).
    const firewallRules = (download) => {
        const rules = parseCsv(download.content.replace(/^\ufeff/, '')).slice(1);
        return { fileName: download.fileName, context: rules[0]?.[2] ?? '', ids: rules.map((rule) => rule[1]) };
    };
    const firewall = (full = false) => {
        const before = downloads.length;
        $('portsMatrixFirewallExportBtn').click();
        // With no flow in scope upstream only relabels the button.
        if (downloads.length === before) return { none: $('portsMatrixFirewallExportBtn').textContent };
        return full ? lastDownload() : firewallRules(lastDownload());
    };
    const gridCsv = () => {
        $('portsMatrixExportBtn').click();
        return lastDownload();
    };
    const setValue = (id, value, event) => {
        $(id).value = value;
        $(id).dispatchEvent(new window.Event(event));
    };
    const setChecked = (id, checked) => {
        $(id).checked = checked;
        $(id).dispatchEvent(new window.Event('change'));
    };
    const clear = () => $('portsMatrixPatternClear').click();

    const scenarios = [];
    const record = (filter, extra = {}) => scenarios.push({ filter, ...snapshot(), ...extra });
    record({}, { gridCsv: gridCsv(), firewall: firewall() });
    const firstPattern = fns.loggingPatternTableData.find((row) => (fns.portsMatrixPatternEdges[row['Pattern ID']] || []).length)['Pattern ID'];
    setChecked('portsMatrixHideEmpty', true);
    record({ hideEmpty: true }, { gridCsv: gridCsv() });
    setChecked('portsMatrixHideEmpty', false);
    fns.loggingPatternTableData.forEach((row, i) => {
        setValue('portsMatrixPatternSelect', row['Pattern ID'], 'change');
        record({ pattern: row['Pattern ID'] }, { firewall: firewall(row['Pattern ID'] === firstPattern), ...(i < 1 ? { gridCsv: gridCsv() } : {}) });
    });
    clear();
    Object.keys(fns.portsMatrixTopologyLabels).forEach((id) => {
        setValue('portsMatrixTopologySelect', id, 'change');
        record({ topology: id }, { firewall: firewall() });
    });
    clear();
    [...document.querySelectorAll('#portsMatrixGroupLegend .legend-swatch-btn')].forEach((button) => {
        button.click();
        record({ group: button.dataset.groupName }, { firewall: firewall() });
    });
    clear();
    ['AWS', 'hf', 'cloud', 'aws, ldap', ' Indexer ', 'zzz', 'Universal Forwarder (UF)', ' , '].forEach((query, i) => {
        // From a cleared view: upstream keeps the previous search's highlights when no name matches.
        clear();
        setValue('portsMatrixComponentSearch', query, 'input');
        record({ search: query }, i < 1 ? { firewall: firewall(), gridCsv: gridCsv() } : {});
        setChecked('portsMatrixHideEmpty', true);
        record({ search: query, hideEmpty: true });
        setChecked('portsMatrixHideEmpty', false);
    });
    clear();

    // The TLS overlay over the whole matrix.
    setChecked('portsMatrixShowTLS', true);
    const tls = [...table.querySelectorAll('td')]
        .filter((td) => td.querySelector('.tls-badge'))
        .map((td) => [...cellPosition(td), [...td.querySelectorAll('.tls-badge')].map((b) => [b.className.replace('tls-badge tls-', ''), b.title])]);
    setChecked('portsMatrixShowTLS', false);

    // Custom ports, typed into the panel: every listener moved, then two swapped.
    // Each populated cell's text lines (as split by <br>, without the badge) and tooltip.
    const cellTexts = () =>
        [...table.querySelectorAll('td')]
            .filter((td) => td.querySelector('.flow-badge'))
            .map((td) => {
                const lines = [''];
                td.childNodes.forEach((child) => {
                    if (child.nodeName === 'BR') lines.push('');
                    else if (child.nodeType === 3) lines[lines.length - 1] += child.nodeValue;
                });
                return [...cellPosition(td), lines.map((line) => line.replace(/\s+/g, ' ').trim()), td.title];
            });
    const overrideRuns = [
        { mgmt: '18089', s2s: '19997', hec: '18088', web: '8443', kvstore: '18191', idxRepl: '19887' },
        { mgmt: '9997', s2s: '8089' },
    ].map((overrides, run) => {
        $('portsOverrideReset').click();
        Object.entries(overrides).forEach(([key, value]) => setValue(`portsOverride-${key}`, value, 'input'));
        const changed = cellTexts().filter(([, , , title]) => title);
        setValue('portsMatrixPatternSelect', firstPattern, 'change');
        const patternFirewall = firewall(true);
        clear();
        return {
            overrides,
            status: $('portsOverrideStatus').textContent,
            changed,
            patternFirewall,
            // The whole matrix: every rule in full once, the grid's own export once.
            ...(run === 0 ? { gridCsv: gridCsv() } : { firewall: firewall(true) }),
        };
    });
    $('portsOverrideReset').click();

    // What a stored override list is read back as.
    const stored = [
        '{}',
        '{"mgmt":"18089","s2s":"9997","hec":"0","web":"65536","kvstore":" 8191","idxRepl":"09887"}',
        '{"mgmt":18089,"s2s":"019997","hec":"8088","web":"abc"}',
        'not json',
        'null',
    ].map((value) => {
        store.value = value;
        return [value, fns.loadPortOverrides()];
    });
    console.log(`ports grid: ${scenarios.length} views, ${tls.length} TLS-badged cells, ${downloads.length} exports`);
    write('upstream-ports-grid', { scenarios, tls, overrideRuns, stored });
}

/**
 * The editable input-coverage trackers (one per vendor): reading saved rows
 * and collapsed groups back, CSV import (header checks, Y/N normalisation)
 * and export, by running upstream's own functions with a stand-in document,
 * file reader and storage.
 */
function coverageTrackers() {
    const VENDORS = {
        microsoft: { prefix: 'inputCoverage', name: 'InputCoverage', constant: 'INPUT_COVERAGE', identity: 'inputCoverageTenantColumns' },
        aws: { prefix: 'awsInputCoverage', name: 'AwsInputCoverage', constant: 'AWS_INPUT_COVERAGE', identity: 'awsInputCoverageAccountColumns' },
        zscaler: { prefix: 'zscalerInputCoverage', name: 'ZscalerInputCoverage', constant: 'ZSCALER_INPUT_COVERAGE', identity: 'zscalerInputCoverageAccountColumns' },
        fortinet: { prefix: 'fortinetInputCoverage', name: 'FortinetInputCoverage', constant: 'FORTINET_INPUT_COVERAGE', identity: 'fortinetInputCoverageAccountColumns' },
    };
    const storage = new Map();
    const statuses = {};
    const downloads = [];
    const hooks = {};
    const element = (id) => ({
        set textContent(text) {
            statuses[id] = text;
        },
    });
    const document = {
        getElementById: (id) => (id.endsWith('Status') ? element(id) : null),
        createElement: () => ({
            click() {
                downloads.push({ fileName: this.download, content: this.href.text });
            },
            remove: () => undefined,
        }),
        body: { appendChild: () => undefined },
    };
    class FileReader {
        readAsText(file) {
            this.result = file.text;
            this.onload();
        }
    }
    const names = Object.values(VENDORS).flatMap((v) => [
        `load${v.name}Rows`,
        `load${v.name}CollapseState`,
        `import${v.name}Csv`,
        `export${v.name}Csv`,
        `${v.prefix}AllColumns`,
        `${v.prefix}Groups`,
        v.identity,
        `${v.constant}_LS_KEY`,
        `${v.constant}_COLLAPSE_LS_KEY`,
    ]);
    const fns = upstream.evaluateBindings(
        upstream.dependencyClosure([...names, 'parseInputCoverageCsv', 'normalizeYnValue']),
        {
            document,
            FileReader,
            hooks,
            Blob: class {
                constructor(parts) {
                    this.text = parts.join('');
                }
            },
            URL: { createObjectURL: (blob) => ({ text: blob.text }), revokeObjectURL: () => undefined },
            localStorage: { getItem: (key) => (storage.has(key) ? storage.get(key) : null), setItem: (key, value) => storage.set(key, value) },
            confirm: () => true,
        },
        // Reads of the module-level row and collapsed-group state.
        Object.entries(VENDORS)
            .map(([id, v]) => `hooks.${id} = () => ({ rows: ${v.prefix}Rows, collapsed: [...${v.prefix}CollapsedGroups] });`)
            .join('\n')
    );

    const csvCases = [
        'a,b,c\r\n1,2,3',
        'a,b\n"x, y","he said ""hi"""\n',
        'a,b\r\n"multi\nline",2\r\n\r\n,\r\n',
        '"unterminated,1\n2,3',
        '\n\n',
        'one',
        'a,,c\r',
    ];
    const ynCases = ['y', 'Y', ' yes ', 'YES', 'true', 'TRUE', 'n', 'No', 'false', '', 'maybe', '1', '0', null, undefined, 'N/A'];

    const vendors = Object.fromEntries(
        Object.entries(VENDORS).map(([id, v]) => {
            const identity = fns[v.identity];
            const columns = fns[`${v.prefix}AllColumns`];
            const inputs = columns.slice(identity.length);
            const rowsKey = fns[`${v.constant}_LS_KEY`];
            const collapseKey = fns[`${v.constant}_COLLAPSE_LS_KEY`];
            const state = () => upstream.toPlain(hooks[id]());
            // Only the non-empty fields, to keep the fixture small.
            const compact = (rows) => rows.map((row) => Object.fromEntries(Object.entries(row).filter(([, value]) => value !== '')));

            const loads = [
                null,
                'not json',
                '{"a":1}',
                '[]',
                JSON.stringify([{ [identity[0]]: 'acct-1', [inputs[0]]: 'Y', [inputs[1]]: 'maybe', [inputs[2]]: 5, bogus: 'x' }, null, 'str']),
            ].map((stored) => {
                if (stored === null) storage.delete(rowsKey);
                else storage.set(rowsKey, stored);
                fns[`load${v.name}Rows`]();
                return { stored, rows: compact(state().rows), count: state().rows.length };
            });

            const tags = fns[`${v.prefix}Groups`].map((g) => g.tag);
            const collapses = [null, 'not json', '[]', JSON.stringify(['bogus', tags[0], '__tenant__'])].map((stored) => {
                if (stored === null) storage.delete(collapseKey);
                else storage.set(collapseKey, stored);
                fns[`load${v.name}CollapseState`]();
                return { stored, collapsed: state().collapsed };
            });

            const statusId = `${v.prefix}Status`;
            const header = [inputs[2], identity[0], 'Unknown column', inputs[0], ...identity.slice(1), inputs[1]];
            const imports = [
                '',
                `${inputs[0]},${inputs[1]}\r\nY,N`,
                `${header.map((h) => `"${h}"`).join(',')}\r\n`,
                [
                    header.map((h) => `"${h}"`).join(','),
                    ['yes', '"acct, one"', 'x', 'TRUE', ...identity.slice(1).map((c, i) => `${c} ${i}`), 'no'].join(','),
                    ['maybe', 'acct-2', '', 'n', ...identity.slice(1).map(() => ''), ''].join(','),
                    ['"Y"', '"multi\nline"'].join(','),
                ].join('\r\n'),
            ].map((text) => {
                fns[`load${v.name}Rows`]();
                fns[`import${v.name}Csv`]({ text });
                const after = state().rows;
                return { text, status: statuses[statusId], rows: compact(after), count: after.length };
            });
            fns[`export${v.name}Csv`]();
            const exported = downloads[downloads.length - 1];
            return [id, { identity, columns, rowsKey, collapseKey, loads, collapses, imports, exported }];
        })
    );
    write('upstream-coverage-trackers', {
        csv: csvCases.map((text) => [text, fns.parseInputCoverageCsv(text)]),
        yn: ynCases.map((value) => [value === undefined ? '__undefined__' : value, fns.normalizeYnValue(value)]),
        vendors,
    });
    console.log(`coverage trackers: ${Object.keys(vendors).length} vendors`);
}

/**
 * The onboarding journey map and tracker: upstream's renderOnboardingJourneyMap
 * (its SVG for several routes, selections, searches and layer settings, with
 * items tracked) and its tracker functions, on its own models of its own
 * markup. Text is measured with upstream's fallback (7 units a character), as
 * the tests do; in the browser both measure with a canvas.
 */
function journeyFixtures() {
    // eslint-disable-next-line global-require
    const { JSDOM, VirtualConsole } = require('jsdom');
    // eslint-disable-next-line global-require
    const parse5 = require('parse5');
    const flows = upstream.findAll(upstream.parseDocument(), (n) => n.tagName && upstream.hasClass(n, 'onboarding-flow') && upstream.attr(n, 'data-journey'));
    const dom = new JSDOM(`<!DOCTYPE html><body>${flows.map((n) => parse5.serializeOuter(n)).join('')}</body>`, { virtualConsole: new VirtualConsole() });
    const FIXED = '2026-05-06T07:08:09.000Z';
    class FixedDate extends Date {
        constructor(...args) {
            super(...(args.length ? args : [FIXED]));
        }

        static now() {
            return new Date(FIXED).getTime();
        }
    }
    const store = { value: '[]' };
    const hooks = {};
    const fns = upstream.evaluateBindings(
        upstream.dependencyClosure([
            'onboardingJourneyModel',
            'JOURNEY_ROUTES',
            'onboardingJourney',
            'renderOnboardingJourneyMap',
            'journeyTrackerDefaultState',
            'journeyTrackerCleanChecks',
            'journeyTrackerLoad',
            'journeyTrackerProgress',
            'journeyTrackerCsv',
            'journeyTrackerParseCsv',
            'journeyTrackerImport',
        ]),
        {
            document: { createElement: () => ({ getContext: () => null }) },
            localStorage: { getItem: () => store.value, setItem: (key, value) => { store.value = value; } },
            Date: FixedDate,
            hooks,
        },
        'hooks.setTracker = (list) => { journeyTracker = list; }; hooks.getTracker = () => journeyTracker;'
    );
    const j = fns.onboardingJourney;
    Object.entries(fns.JOURNEY_ROUTES).forEach(([key, route]) => {
        j.models[key] = fns.onboardingJourneyModel(dom.window.document.querySelector(`.onboarding-flow[data-journey="${key}"]`), route);
        j.selected[key] = j.models[key].items[0].id;
    });
    // Only gates with a go / no-go checklist take ticks (the detection route's peer review).
    const checkGate = j.models.detection.items.find((i) => i.type === 'gate' && i.checklist.length);
    const tracker = [
        { id: 't1', name: 'Okta system log', route: 'onboarding', step: 'ob-viability', state: 'ONBOARDING', notes: '', updated: '2026-01-02', checks: {} },
        { id: 't2', name: 'Firewall', route: 'onboarding', step: 'ob-viability', state: 'PLANNED', notes: 'n', updated: '2026-01-03', checks: {} },
        { id: 't3', name: 'Detection A', route: 'detection', step: checkGate.after, state: 'TESTING', notes: '', updated: '2026-01-04', checks: { [checkGate.id]: ['s0', 's1', 'e0'] } },
        { id: 't4', name: 'Branch source', route: 'onboarding', step: 'ob-detection', state: 'ACTIVE', notes: '', updated: '2026-01-05', checks: {} },
        { id: 't6', name: 'Detection B', route: 'detection', step: checkGate.id, state: 'PEER REVIEW', notes: '', updated: '2026-01-06', checks: { [checkGate.id]: ['s3'] } },
    ];
    const all = { loops: true, stops: true, branch: true, links: true, feeds: true, states: true, tracked: true };
    const scenarios = [
        { route: 'onboarding', show: all, query: '', selected: j.models.onboarding.items[0].id, tracker: [] },
        { route: 'onboarding', show: { ...all, feeds: false, branch: false }, query: 'TAX-03', selected: 'gate-ob-socready', tracker },
        { route: 'onboarding', show: { ...all, loops: false, stops: false, states: false }, query: '', selected: 'ob-detection', tracker },
        { route: 'detection', show: all, query: '', selected: j.models.detection.items[0].id, tracker },
        { route: 'detection', show: { ...all, links: false, states: false, tracked: false }, query: 'test', selected: checkGate.id, tracker },
    ].map((scenario) => {
        j.route = scenario.route;
        j.show = { ...scenario.show };
        j.query = scenario.query;
        j.selected[scenario.route] = scenario.selected;
        hooks.setTracker(JSON.parse(JSON.stringify(scenario.tracker)));
        return { ...scenario, svg: fns.renderOnboardingJourneyMap() };
    });

    // Tracker logic.
    const steps = Object.fromEntries(Object.keys(fns.JOURNEY_ROUTES).map((route) => [route, j.models[route].items.map((i) => [i.id, fns.journeyTrackerDefaultState(route, i.id)])]));
    const checks = [null, [], 'x', { g: ['s0', 's0', 'e12', 'e123', 'x1', 5, 's1'] }, { a: 'no', b: [] }].map((value) => [value, fns.journeyTrackerCleanChecks(value)]);
    const loads = [
        'not json',
        '{}',
        JSON.stringify([...tracker, { id: 5, name: 'x', route: 'onboarding', step: 's' }, { id: 'z', name: 'n', route: 'nope', step: 's' }, { id: 'y', name: 'm', route: 'detection', step: 'dl-usecase', checks: { a: ['s1', 'bad'] } }]),
    ].map((value) => {
        store.value = value;
        fns.journeyTrackerLoad();
        return [value, upstream.toPlain(hooks.getTracker())];
    });
    const progress = tracker.map((t) => {
        const p = fns.journeyTrackerProgress(t);
        return p ? { gate: p.gate.id, done: p.done, total: p.total } : null;
    });
    hooks.setTracker([...tracker, { id: 't5', name: '=cmd, "quoted"', route: 'onboarding', step: 'ob-candidate', state: 'PLANNED', notes: '+note\nline', updated: '', checks: {} }]);
    const csv = fns.journeyTrackerCsv();
    const csvCases = ['a,b\n"x, y",z\r\n\n , \n"q""uote",2', 'single', ''].map((text) => [text, fns.journeyTrackerParseCsv(text)]);
    const importText = [
        'Name,Route,Step,State,Notes,Updated,Checklist',
        `Imported one,detection,${checkGate.after},testing,'=formula,,${checkGate.id}:s0 s1 s99 e0 e9 x1; nope:s0`,
        "Onboarding one,onboarding,ob-viability,,,,gate-ob-candidate:s0",
        'No route,elsewhere,ob-candidate,PLANNED,,,',
        ',onboarding,ob-candidate,PLANNED,,,',
        `Detection,detection,${j.models.detection.items[2].id},bogus,note,2026-02-02,`,
    ].join('\r\n');
    hooks.setTracker([]);
    const [added, skipped] = fns.journeyTrackerImport(importText);
    const imported = upstream.toPlain(hooks.getTracker()).map(({ id, ...rest }) => rest);
    console.log(`journey: ${scenarios.length} map drawings, ${added} imported / ${skipped} skipped`);
    write('upstream-journey', { scenarios, steps, checks, loads, tracker, progress, csv, csvCases, importText, imported, skipped, today: FIXED.slice(0, 10) });
}

/**
 * The taxonomy sunbursts' hierarchies, as upstream builds them for its chart:
 * the Splunk object taxonomy (domain > class > subclass > object > component)
 * and the Onboard taxonomy's terms with the current records beneath each.
 */
function sunburstTrees() {
    const fns = upstream.evaluateBindings(upstream.dependencyClosure(['sbBuildSot', 'tbBuildTax']));
    const slim = (node) => ({
        key: node.key,
        kind: node.kind,
        name: node.name,
        ...(node.aliases ? { aliases: node.aliases } : {}),
        ...(node.value !== undefined ? { value: node.value } : {}),
        ...(node.records ? { records: node.records.length } : {}),
        ...(node.children ? { children: node.children.map(slim) } : {}),
    });
    const sot = slim(fns.sbBuildSot());
    const tax = slim(fns.tbBuildTax());
    const count = (n) => 1 + (n.children || []).reduce((a, c) => a + count(c), 0);
    console.log(`sunbursts: object taxonomy ${count(sot)} nodes, onboard taxonomy ${count(tax)} nodes`);
    write('upstream-sunbursts', { sot, tax });
}

function globalSearchMatching() {
    const fns = upstream.evaluateBindings(['gsLevenshtein', 'gsFuzzyThreshold', 'gsFuzzyTextMatch']);
    const random = seededRandom(0x65);
    const letters = 'abcdeilmnorstu0123';
    const word = (min, max) => Array.from({ length: min + Math.floor(random() * (max - min + 1)) }, () => letters[Math.floor(random() * letters.length)]).join('');
    const mutate = (w) => {
        const chars = w.split('');
        const edits = Math.floor(random() * 4);
        for (let e = 0; e < edits; e += 1) {
            const op = Math.floor(random() * 3);
            const at = Math.floor(random() * (chars.length + 1));
            if (op === 0) chars.splice(at, 0, letters[Math.floor(random() * letters.length)]);
            else if (op === 1 && chars.length > 1) chars.splice(Math.min(at, chars.length - 1), 1);
            else if (chars.length) chars[Math.min(at, chars.length - 1)] = letters[Math.floor(random() * letters.length)];
        }
        return chars.join('');
    };
    const distances = Array.from({ length: 300 }, () => {
        const a = word(0, 12);
        const b = random() < 0.6 ? mutate(a) : word(0, 12);
        return [a, b, fns.gsLevenshtein(a, b)];
    });
    const thresholds = Array.from({ length: 16 }, (_, n) => [n, fns.gsFuzzyThreshold(n)]);
    const matches = Array.from({ length: 300 }, () => {
        const hay = Array.from({ length: 1 + Math.floor(random() * 8) }, () => word(1, 11));
        const query = Array.from({ length: 1 + Math.floor(random() * 3) }, () => (random() < 0.7 ? mutate(hay[Math.floor(random() * hay.length)]) : word(1, 10))).filter(Boolean);
        return [hay, query, fns.gsFuzzyTextMatch(hay, query)];
    });
    write('upstream-global-search', { distances, thresholds, matches });
    console.log(`global search fuzzy matches: ${matches.filter((m) => m[2]).length}/${matches.length} true`);
}

/**
 * The naming convention's name validator: upstream's validateNamingValue run
 * on its own page elements, for every pattern's example, blank and broken
 * names, and every example against every pattern.
 */
function namingValidator() {
    // eslint-disable-next-line global-require
    const { JSDOM } = require('jsdom');
    const { window } = new JSDOM(
        '<!DOCTYPE html><body><select id="namingPatternType"></select><input id="namingValue"><div id="namingValidationResult"></div></body>'
    );
    const { document } = window;
    const fns = upstream.evaluateBindings(upstream.dependencyClosure(['validateNamingValue', 'namingPatterns']), { document });
    const select = document.getElementById('namingPatternType');
    const input = document.getElementById('namingValue');
    const result = document.getElementById('namingValidationResult');
    // As upstream fills its select.
    Object.entries(fns.namingPatterns).forEach(([key, pattern]) => {
        const option = document.createElement('option');
        option.value = key;
        option.textContent = pattern.label;
        select.appendChild(option);
    });
    const run = (key, value) => {
        select.value = key;
        input.value = value;
        fns.validateNamingValue();
        const tone = ['good', 'bad'].find((name) => result.classList.contains(name)) || '';
        return { tone, text: result.textContent };
    };
    const keys = Object.keys(fns.namingPatterns);
    const cases = [];
    keys.forEach((key) => {
        const { example } = fns.namingPatterns[key];
        [example, '', '   ', `  ${example}  `, `${example}x`, example.toLowerCase(), example.toUpperCase(), example.replace(/[-_:]/, ' '), '<b>&"x"</b>'].forEach((value) =>
            cases.push({ key, value, ...run(key, value) })
        );
    });
    // Every example against every pattern: which it satisfies.
    const matrix = keys.map((key) => keys.map((other) => (run(key, fns.namingPatterns[other].example).tone === 'good' ? '1' : '0')).join(''));
    write('upstream-naming-validator', {
        // The name upstream's input opens with.
        defaultName: upstream.attr(upstream.getElementById('namingValue'), 'value'),
        keys,
        cases,
        matrix,
    });
}

/**
 * The CLI commands page: upstream's initSplunkBin and binFilter run on its own
 * table in jsdom: each row's command, caution badge and copyable commands,
 * the A-Z index, and which commands a search leaves.
 */
function cliCommands() {
    // eslint-disable-next-line global-require
    const { JSDOM } = require('jsdom');
    // eslint-disable-next-line global-require
    const parse5 = require('parse5');
    const { window } = new JSDOM(`<!DOCTYPE html><body>${parse5.serializeOuter(upstream.getElementById('splunkBinSection'))}</body>`);
    const { document } = window;
    const fns = upstream.evaluateBindings(upstream.dependencyClosure(['initSplunkBin', 'binFilter', 'binRows']), {
        document,
        window,
        NodeFilter: window.NodeFilter,
        navigator: {},
        location: { hash: '' },
        URLSearchParams,
        setTimeout: () => 0,
        requestAnimationFrame: () => 0,
    });
    fns.initSplunkBin();
    const rows = fns.binRows.map((r) => {
        const caution = r.tr.querySelector('.bin-caution');
        return {
            command: r.command,
            text: r.text,
            caution: caution ? caution.getAttribute('title') : null,
            link: r.tr.querySelector('a.bin-link').getAttribute('href'),
            commands: [...r.tr.querySelectorAll('.bin-cmd code')].map((code) => code.textContent),
            copyLabels: [...r.tr.querySelectorAll('.bin-copy')].map((button) => button.getAttribute('aria-label')),
        };
    });
    const index = [...document.querySelectorAll('#binIndex a')].map((a) => ({ text: a.textContent, href: a.getAttribute('href') }));
    const box = document.getElementById('binSearch');
    const searches = ['', 'clean', 'index', 'removes', 'Removes', 'cluster-bundle', 'SPLUNK_HOME', '  apply  ', 'Add', 'copy', 'zzz-nothing', '-auth', 'kvstore', '1.'].map((query) => {
        box.value = query;
        fns.binFilter();
        return {
            query,
            shown: fns.binRows.filter((r) => !r.tr.hidden).map((r) => r.command),
            count: document.getElementById('binCount').textContent,
            indexShown: [...document.querySelectorAll('#binIndex a')].filter((a) => !a.hidden).map((a) => a.textContent),
        };
    });
    write('upstream-cli-commands', { rows, index, searches });
}

restApiRequests();
rolesAudit();
assuranceRecords();
viabilityCalculator();
confChecker();
confMerge();
patternAdvisor();
assessmentCalculators();
s3Calculator();
globalSearchMatching();
advisorReports();
portsMatrixGrid();
coverageTrackers();
journeyFixtures();
sunburstTrees();
namingValidator();
cliCommands();
