#!/usr/bin/env node
/*
 * Extracts the reference data embedded in the upstream static HTML tool
 * (adamliq/Splunk_Taxonomy) into standalone JSON files consumed by the SUIT
 * frontend. Not part of the production build: run it (and
 * scripts/extract-content.js) whenever the source HTML is refreshed, then
 * review and commit the regenerated JSON.
 *
 * Declarations are located by name with a real JavaScript parser (see
 * scripts/lib/upstream.js), so this keeps working when the upstream file's
 * line numbers shift between versions.
 */
const fs = require('fs');
const path = require('path');
const upstream = require('./lib/upstream');
const { withoutExcludedEndpoints } = require('./lib/apiAtlas');

const OUT_DIR = path.join(__dirname, '..', 'packages', 'latch', 'src', 'data', 'generated');

function writeJson(fileName, value) {
    fs.writeFileSync(path.join(OUT_DIR, fileName), JSON.stringify(upstream.toPlain(value)));
}

function count(value) {
    if (Array.isArray(value)) return `${value.length} rows`;
    return `${Object.keys(value).length} keys`;
}

/** Each output file and the upstream declaration(s) it's produced from. */
const SIMPLE_OUTPUTS = [
    // [output file, declaration name]
    ['logging-patterns.json', 'loggingPatternTableData'],
    ['source-catalogue.json', 'siemSourceCatalogueData'],
    ['framework-concepts.json', 'frameworkConcepts'],
    ['splunk-ports.json', 'splunkPortsTableData'],
    ['network-flows.json', 'networkFlowsTableData'],
    ['cisa-questions.json', 'questionsTableData'],
    ['soc-metrics.json', 'socMetricsTableData'],
    ['conf-spec-index.json', 'CONF_SPEC_INDEX'],
    ['viability-register.json', 'viabilityAssessmentData'],
    ['catalogue-mappings.json', 'sourceCatalogueMappings'],
    ['restmap-capability-rules.json', 'RESTMAP_CAPABILITY_RULES'],
];

const clean = (text) => (text || '').replace(/\s+/g, ' ').trim();
const childElements = (node) => (node.childNodes || []).filter((child) => child.tagName);
const directChild = (node, predicate) => childElements(node).find(predicate);

/** A labelled <select> as a question: id, label, help text, typical answer and options (without the blank one). */
function selectQuestion(select, field) {
    const label = upstream.findFirst(field, (n) => n.tagName === 'label');
    const help = upstream.findFirst(field, (n) => upstream.hasClass(n, 'calc-help'));
    const options = upstream
        .findAll(select, (n) => n.tagName === 'option')
        .map((option) => ({ value: upstream.attr(option, 'value') ?? '', label: clean(upstream.textContent(option)) }));
    const blank = options.find((option) => option.value === '');
    const question = {
        id: upstream.attr(select, 'id'),
        label: clean(label && upstream.textContent(label)),
        options: options.filter((option) => option.value !== ''),
    };
    if (blank) question.placeholder = blank.label;
    if (help) question.help = clean(upstream.textContent(help));
    const typical = upstream.attr(select, 'data-typical');
    if (typical !== undefined) question.typical = typical;
    return question;
}

/** A calculated output: its label, the output and note element ids, and their initial texts. */
function calcOutput(field) {
    const label = upstream.findFirst(field, (n) => n.tagName === 'label');
    const out = upstream.findFirst(field, (n) => upstream.hasClass(n, 'calc-output'));
    const note = upstream.findFirst(field, (n) => upstream.hasClass(n, 'calc-readiness-note'));
    return {
        id: upstream.attr(out, 'id'),
        label: clean(label && upstream.textContent(label)),
        initial: clean(upstream.textContent(out)),
        noteId: note ? upstream.attr(note, 'id') : undefined,
        noteInitial: note ? clean(upstream.textContent(note)) : undefined,
    };
}

/** The questions and calculated outputs directly inside one calculator section body. */
function sectionContents(body) {
    const fields = upstream.findAll(body, (n) => upstream.hasClass(n, 'calc-field'));
    const nested = upstream.findAll(body, (n) => upstream.hasClass(n, 'calc-nested-complexity-section'));
    const inNested = (field) => nested.some((section) => upstream.findFirst(section, (n) => n === field));
    const own = fields.filter((field) => !inNested(field));
    return {
        questions: own
            .map((field) => [field, upstream.findFirst(field, (n) => n.tagName === 'select')])
            .filter(([, select]) => select)
            .map(([field, select]) => selectQuestion(select, field)),
        outputs: own.filter((field) => upstream.findFirst(field, (n) => upstream.hasClass(n, 'calc-output'))).map(calcOutput),
    };
}

function calcSection(details) {
    const summary = directChild(details, (n) => n.tagName === 'summary');
    const [title, meta] = childElements(summary).map((n) => clean(upstream.textContent(n)));
    const body = directChild(details, (n) => n.tagName === 'fieldset');
    const intro = directChild(body, (n) => upstream.hasClass(n, 'calc-section-intro'));
    const section = { title, meta, intro: clean(upstream.textContent(intro)), ...sectionContents(body) };
    const group = upstream.findFirst(body, (n) => upstream.hasClass(n, 'calc-complexity-group'));
    if (group) {
        const groupIntro = directChild(group, (n) => upstream.hasClass(n, 'calc-section-intro'));
        section.groupIntro = clean(upstream.textContent(groupIntro));
        section.subsections = childElements(group)
            .filter((n) => upstream.hasClass(n, 'calc-nested-complexity-section'))
            .map(calcSection);
    }
    return section;
}

/**
 * The viability calculator's form, as data: the free-text details, the
 * calculated score outputs, and the question sections (with the technical
 * readiness section's nested complexity sub-sections). The scoring itself is
 * ported in services/viabilityService.ts and tested against the upstream code.
 */
function extractViabilityCalculator() {
    const form = upstream.getElementById('viabilityCalculatorForm');
    const topFields = childElements(form).filter((n) => upstream.hasClass(n, 'calc-field'));
    const details = topFields
        .map((field) => upstream.findFirst(field, (n) => n.tagName === 'input'))
        .filter(Boolean)
        .map((input) => {
            const label = upstream.findFirst(form, (n) => n.tagName === 'label' && upstream.attr(n, 'for') === upstream.attr(input, 'id'));
            return { id: upstream.attr(input, 'id'), label: clean(upstream.textContent(label)), defaultValue: upstream.attr(input, 'value') || '' };
        });
    const patternField = topFields.find((field) => upstream.findFirst(field, (n) => n.tagName === 'select'));
    const pattern = selectQuestion(upstream.findFirst(patternField, (n) => n.tagName === 'select'), patternField);
    delete pattern.options;
    const scoreOutputs = topFields.filter((field) => upstream.findFirst(field, (n) => upstream.hasClass(n, 'calc-output'))).map(calcOutput);
    const sections = childElements(form).filter((n) => n.tagName === 'details' && upstream.hasClass(n, 'calc-question-section')).map(calcSection);
    return { details, pattern, scoreOutputs, sections };
}

const CONTROL_TAGS = new Set(['input', 'select', 'textarea']);

/** A label's own text, without the text of the controls it wraps (e.g. a select's options). */
function labelText(node) {
    return (node.childNodes || [])
        .map((child) => {
            if (child.nodeName === '#text') return child.value;
            return child.tagName && !CONTROL_TAGS.has(child.tagName) ? labelText(child) : '';
        })
        .join('');
}

function ancestor(node, predicate) {
    for (let current = node.parentNode; current; current = current.parentNode) {
        if (predicate(current)) return current;
    }
    return null;
}

const numberAttr = (node, name) => {
    const value = upstream.attr(node, name);
    return value === undefined || value === '' ? undefined : Number(value);
};

/**
 * The S3 cost calculator: its default state and every control bound to it
 * (data-s3c="path"), in document order. scripts/extract-content.js replaces
 * each bound control in the page content with a slot named
 * `s3c-field-<index>` into this list, so the page renders it in place.
 */
function extractS3Calculator() {
    const page = upstream.getElementById('s3CalcPage');
    const { s3cDefaultState } = upstream.evaluateBindings(upstream.dependencyClosure(['s3cDefaultState']));
    const fields = upstream
        .findAll(page, (n) => upstream.attr(n, 'data-s3c') !== undefined)
        .map((control) => {
            const label = ancestor(control, (n) => n.tagName === 'label');
            const field = {
                path: upstream.attr(control, 'data-s3c'),
                kind: control.tagName === 'select' ? 'select' : upstream.attr(control, 'type') || 'text',
                // Controls in a table cell (the pricing table) have no <label>, only an aria-label.
                label: clean(label ? labelText(label) : upstream.attr(control, 'aria-label')),
            };
            ['min', 'max', 'step'].forEach((name) => {
                const value = numberAttr(control, name);
                if (value !== undefined) field[name] = value;
            });
            if (control.tagName === 'select') {
                field.options = upstream
                    .findAll(control, (n) => n.tagName === 'option')
                    .map((option) => ({ value: upstream.attr(option, 'value') ?? '', label: clean(upstream.textContent(option)) }));
            }
            return field;
        });
    const preset = upstream.getElementById('s3cRetentionPreset');
    return {
        defaultState: s3cDefaultState(),
        fields,
        retentionPresets: upstream
            .findAll(preset, (n) => n.tagName === 'option' && upstream.attr(n, 'value'))
            .map((option) => ({ value: Number(upstream.attr(option, 'value')), label: clean(upstream.textContent(option)) })),
    };
}

/**
 * The ports matrix grid (upstream's static #portsMatrixTable): the components
 * in row/column order (the matrix is square) with their group, and each
 * populated cell's flow type and text lines; plus the wording of the legends
 * and the custom-port panel, and the TLS defaults overlay's data.
 */
function extractPortsGrid() {
    const table = upstream.getElementById('portsMatrixTable');
    const headers = upstream.findAll(upstream.findFirst(table, (n) => n.tagName === 'thead'), (n) => n.tagName === 'th').slice(1);
    const groups = [];
    const components = headers.map((th) => {
        const group = upstream.attr(th, 'data-component-group');
        if (!groups.includes(group)) groups.push(group);
        return { name: clean(upstream.textContent(th)), group: groups.indexOf(group) };
    });
    components.forEach((c, i) => {
        if (i && c.group < components[i - 1].group) throw new Error(`ports grid: groups are not contiguous at "${c.name}"`);
    });
    const flowTitles = {};
    const cells = [];
    const rows = upstream.findAll(upstream.findFirst(table, (n) => n.tagName === 'tbody'), (n) => n.tagName === 'tr');
    rows.forEach((tr, src) => {
        const [rowHeader, ...tds] = childElements(tr);
        if (clean(upstream.textContent(rowHeader)) !== components[src].name) throw new Error(`ports grid: row ${src} is not "${components[src].name}"`);
        tds.forEach((td, dst) => {
            const badges = upstream.findAll(td, (n) => n.tagName && upstream.hasClass(n, 'flow-badge'));
            if (!badges.length) {
                if (clean(upstream.textContent(td)) !== '\u2014') throw new Error(`ports grid: unexpected empty cell text at ${src},${dst}`);
                return;
            }
            if (badges.length > 1) throw new Error(`ports grid: more than one flow badge at ${src},${dst}`);
            const [badge] = badges;
            const type = clean(upstream.textContent(badge));
            flowTitles[type] = upstream.attr(badge, 'title');
            // The text after the badge, one entry per <br>-separated line.
            const lines = [''];
            td.childNodes.forEach((child) => {
                if (child === badge) return;
                if (child.tagName === 'br') lines.push('');
                else if (child.tagName) throw new Error(`ports grid: unexpected <${child.tagName}> at ${src},${dst}`);
                else lines[lines.length - 1] += child.value;
            });
            cells.push([src, dst, type, lines.map(clean)]);
        });
    });

    // Flow-type legend: each badge followed by its name.
    const view = upstream.getElementById('portsMatrixGridView');
    const legends = upstream.findAll(view, (n) => n.tagName && upstream.hasClass(n, 'ports-matrix-legend'));
    const typeLegend = legends.find((n) => !upstream.attr(n, 'id'));
    const flowTypes = [];
    typeLegend.childNodes.forEach((child, i) => {
        if (child.tagName && upstream.hasClass(child, 'flow-badge')) {
            const type = clean(upstream.textContent(child));
            flowTypes.push({ type, label: clean(typeLegend.childNodes[i + 1].value), title: flowTitles[type] || '' });
        }
    });
    // TLS legend: each status badge followed by what it means, then a note on the sources.
    const tlsLegendNode = upstream.getElementById('portsMatrixTLSLegend');
    const tlsLegend = { items: [], note: '' };
    tlsLegendNode.childNodes.forEach((child, i) => {
        if (!child.tagName) return;
        const status = (upstream.attr(child, 'class') || '').split(/\s+/).find((c) => c.startsWith('tls-') && c !== 'tls-badge');
        if (status) tlsLegend.items.push({ status: status.slice('tls-'.length), description: clean(tlsLegendNode.childNodes[i + 1].value) });
        else if (child.tagName === 'span') tlsLegend.note = clean(upstream.textContent(child));
    });
    const panel = upstream.getElementById('portsOverridePanel');
    const tls = upstream.evaluateBindings(upstream.dependencyClosure(['portsMatrixTLSDefaults', 'TLS_STATUS_META']));
    return {
        groups,
        components,
        cells,
        flowTypes,
        tlsLegend,
        tlsDefaults: tls.portsMatrixTLSDefaults,
        tlsStatus: tls.TLS_STATUS_META,
        overrideIntro: clean(upstream.textContent(upstream.findFirst(panel, (n) => n.tagName === 'p'))),
    };
}

/**
 * The onboarding flow's two journeys (log source onboarding and the detection
 * lifecycle) as upstream's journey map models them: stages, gates (outcomes,
 * checklists), loop-backs, links between the routes and feeds. Upstream
 * builds the model from the page's own markup when it loads, so its own
 * onboardingJourneyModel is run here, in jsdom, on that markup.
 */
function extractJourneys() {
    // eslint-disable-next-line global-require
    const { JSDOM, VirtualConsole } = require('jsdom');
    // eslint-disable-next-line global-require
    const parse5 = require('parse5');
    const flows = upstream.findAll(upstream.parseDocument(), (n) => n.tagName && upstream.hasClass(n, 'onboarding-flow') && upstream.attr(n, 'data-journey'));
    const dom = new JSDOM(`<!DOCTYPE html><body>${flows.map((n) => parse5.serializeOuter(n)).join('')}</body>`, { virtualConsole: new VirtualConsole() });
    const fns = upstream.evaluateBindings(
        upstream.dependencyClosure(['onboardingJourneyModel', 'JOURNEY_ROUTES', 'JOURNEY_STATE_COLORS', 'JOURNEY_TRACKER_STATES', 'LAL_LAYER_JOURNEY'])
    );
    const routes = Object.fromEntries(
        Object.entries(fns.JOURNEY_ROUTES).map(([key, route]) => {
            const flow = dom.window.document.querySelector(`.onboarding-flow[data-journey="${key}"]`);
            const model = fns.onboardingJourneyModel(flow, route);
            const { phases, names, branch, ...layout } = route;
            return [
                key,
                {
                    ...layout,
                    phases: phases.map(({ letter, short, label, color, tab }) => ({ letter, short, label, color, tab })),
                    // Each item's phase by letter (the phases are listed once, above).
                    items: model.items.map((item) => ({ ...item, phase: item.phase.letter })),
                    loops: model.loops,
                    links: model.links,
                },
            ];
        })
    );
    return { routes, stateColors: fns.JOURNEY_STATE_COLORS, trackerStates: fns.JOURNEY_TRACKER_STATES, lifecycleLayers: fns.LAL_LAYER_JOURNEY };
}

function main() {
    fs.mkdirSync(OUT_DIR, { recursive: true });

    // `nodes` is declared once and then extended by a later top-level
    // nodes.push(...) statement; evaluateBindings replays both.
    const { nodes } = upstream.evaluateBindings(['nodes']);
    writeJson('taxonomy-nodes.json', nodes);
    console.log(`taxonomy-nodes.json: ${nodes.length} nodes`);

    // Computed from `nodes` plus a legacy per-source/category lookup table.
    const { sourceEventTypeMatrixData } = upstream.evaluateBindings(
        ['legacySourceEventTypeMatrixData', 'sourceEventTypeMatrixData'],
        { nodes }
    );
    writeJson('source-event-types.json', sourceEventTypeMatrixData);
    console.log(`source-event-types.json: ${sourceEventTypeMatrixData.length} rows`);

    SIMPLE_OUTPUTS.forEach(([fileName, name]) => {
        const value = upstream.evaluateBinding(name);
        writeJson(fileName, value);
        console.log(`${fileName}: ${count(value)}`);
    });

    // The REST API reference, less the endpoints scripts/lib/apiAtlas.js excludes.
    const atlas = withoutExcludedEndpoints(upstream.evaluateBinding('splunkApiAtlas'));
    writeJson('splunk-api-atlas.json', atlas);
    console.log(`splunk-api-atlas.json: ${atlas.endpoints.length} endpoints`);

    // Roles & capabilities: the role/capability matrix plus the small lookup
    // tables the upstream role tools use alongside it.
    const roles = upstream.evaluateBindings([
        'rolesTableColumns',
        'rolesColumnOrder',
        'rolesTableData',
        'ROLE_UNASSIGNED_CAPABILITIES',
        'ROLE_IMPORTS',
        'ROLE_GRANT_ADDED',
        'ROLE_GRANT_UNRECORDED',
        'CAPABILITY_PREREQUISITES',
    ]);
    writeJson('roles.json', {
        columns: roles.rolesTableColumns,
        columnOrder: roles.rolesColumnOrder,
        rows: roles.rolesTableData,
        unassignedCapabilities: roles.ROLE_UNASSIGNED_CAPABILITIES,
        imports: roles.ROLE_IMPORTS,
        grantAdded: roles.ROLE_GRANT_ADDED,
        grantUnrecorded: roles.ROLE_GRANT_UNRECORDED,
        capabilityPrerequisites: roles.CAPABILITY_PREREQUISITES,
    });
    console.log(`roles.json: ${roles.rolesTableData.length} rows`);

    // Splunk object taxonomy: domains, the domain -> class -> subclass tree,
    // and the catalogued objects.
    const sot = upstream.evaluateBindings(['SOT_DOMAINS', 'SOT_OBJECTS', 'SOT_TREE']);
    writeJson('object-taxonomy.json', { domains: sot.SOT_DOMAINS, tree: sot.SOT_TREE, objects: sot.SOT_OBJECTS });
    console.log(`object-taxonomy.json: ${sot.SOT_OBJECTS.length} objects`);

    // Configuration files: per-file locations, precedence and context for the
    // directory tree and the effective-configuration explainer.
    const conf = upstream.evaluateBindings(
        upstream.dependencyClosure([
            'confFileTreeData',
            'CONF_TREE_ROOTS',
            'CONF_TREE_ROLE_LABEL',
            'CONF_TREE_BTOOL_TEMPLATE',
            'CONF_TREE_STEP_LABELS',
            'CONF_TREE_PRECEDENCE_PROFILES',
            'CONF_TREE_CONTEXT_LABELS',
            'CONF_MERGE_RULES',
            'CONF_MERGE_EXAMPLE',
            'detailViewLabels',
        ])
    );
    const fileIds = new Set(conf.confFileTreeData.map((file) => file.id));
    writeJson('config-files.json', {
        files: conf.confFileTreeData,
        roots: conf.CONF_TREE_ROOTS,
        roleLabels: conf.CONF_TREE_ROLE_LABEL,
        btoolTemplates: conf.CONF_TREE_BTOOL_TEMPLATE,
        stepLabels: conf.CONF_TREE_STEP_LABELS,
        precedenceProfiles: conf.CONF_TREE_PRECEDENCE_PROFILES,
        contextLabels: conf.CONF_TREE_CONTEXT_LABELS,
        mergeRules: conf.CONF_MERGE_RULES,
        mergeExample: conf.CONF_MERGE_EXAMPLE,
        fileLabels: Object.fromEntries(Object.entries(conf.detailViewLabels).filter(([id]) => fileIds.has(id))),
    });
    console.log(`config-files.json: ${conf.confFileTreeData.length} files`);

    // Component ports matrix: the flow schema (one record per component-to-
    // component flow) and the logging-pattern / validated-topology edge lists.
    const ports = upstream.evaluateBindings(
        upstream.dependencyClosure([
            'portsMatrixFlowSchema',
            'PORTS_FLOW_SCHEMA_COLUMNS',
            'portsMatrixPatternEdges',
            'portsMatrixTopologyLabels',
            'portsMatrixTopologyNotes',
            'portsMatrixTopologyEdges',
        ])
    );
    const grid = extractPortsGrid();
    writeJson('ports-matrix.json', {
        flows: ports.portsMatrixFlowSchema,
        columns: ports.PORTS_FLOW_SCHEMA_COLUMNS,
        patternEdges: ports.portsMatrixPatternEdges,
        topologyLabels: ports.portsMatrixTopologyLabels,
        topologyNotes: ports.portsMatrixTopologyNotes,
        topologyEdges: ports.portsMatrixTopologyEdges,
        grid,
    });
    console.log(
        `ports-matrix.json: ${ports.portsMatrixFlowSchema.length} flows; grid of ${grid.components.length} components, ${grid.cells.length} cells, ${grid.tlsDefaults.length} TLS groups`
    );

    // Log assessment lifecycle: layers, assessment domains, outputs, steps and
    // their cross-references. Icons are HTML entities upstream; decode them. The
    // onboarding-journey step names and article section titles the page shows
    // are read from the upstream markup here.
    const lal = upstream.evaluateBindings(
        upstream.dependencyClosure([
            'LAL_LENS',
            'LAL_LAYERS',
            'LAL_ROWS',
            'LAL_DOMAINS',
            'LAL_OUTPUTS',
            'LAL_STEPS',
            'LAL_REFS',
            'LAL_LAYER_REFS',
            'LAL_DOMAIN_SECTIONS',
            'LAL_LAYER_JOURNEY',
            'LAL_DOMAIN_ICONS',
        ])
    );
    const decodeEntities = (value) =>
        JSON.parse(JSON.stringify(value), (_key, v) =>
            typeof v === 'string' ? v.replace(/&#(\d+);/g, (_m, code) => String.fromCodePoint(Number(code))) : v
        );
    const firstHeadingText = (id, tag) => {
        const element = upstream.getElementById(id);
        const heading = element && upstream.findFirst(element, (n) => n.tagName === tag);
        if (!heading) return id;
        const first = (heading.childNodes || []).find((n) => n.nodeName === '#text' && n.value.trim());
        return (first ? first.value : upstream.textContent(heading)).replace(/\s+/g, ' ').trim();
    };
    const journeyIds = [...new Set(Object.values(lal.LAL_LAYER_JOURNEY).flat())];
    const sectionIds = [...new Set(Object.values(lal.LAL_DOMAIN_SECTIONS))];
    writeJson(
        'log-assessment-lifecycle.json',
        decodeEntities({
            lenses: lal.LAL_LENS,
            layers: lal.LAL_LAYERS,
            rows: lal.LAL_ROWS,
            domains: lal.LAL_DOMAINS,
            outputs: lal.LAL_OUTPUTS,
            steps: lal.LAL_STEPS,
            refs: lal.LAL_REFS,
            layerRefs: lal.LAL_LAYER_REFS,
            domainSections: lal.LAL_DOMAIN_SECTIONS,
            layerJourney: lal.LAL_LAYER_JOURNEY,
            domainIcons: lal.LAL_DOMAIN_ICONS,
            journeyNames: Object.fromEntries(journeyIds.map((id) => [id, firstHeadingText(id, 'h4')])),
            sectionTitles: Object.fromEntries(sectionIds.map((id) => [id, firstHeadingText(id, 'h3')])),
        })
    );
    console.log(`log-assessment-lifecycle.json: ${lal.LAL_LAYERS.length} layers, ${lal.LAL_DOMAINS.length} domains`);

    // Logging pattern advisor: its ten questions (from the upstream form), the
    // destination-specific pattern catalogue it scores (derived upstream from the
    // taxonomy) and the source-to-pattern map.
    const advisorForm = upstream.getElementById('advisorForm');
    const advisorQuestions = upstream
        .findAll(advisorForm, (n) => upstream.hasClass(n, 'advisor-question'))
        .map((field) => {
            const select = upstream.findFirst(field, (n) => n.tagName === 'select');
            const label = upstream.findFirst(field, (n) => n.tagName === 'label');
            const help = upstream.findFirst(field, (n) => n.tagName === 'small');
            const question = {
                id: upstream.attr(select, 'id'),
                label: clean(upstream.textContent(label)).replace(/^\d+\.\s*/, ''),
                options: upstream
                    .findAll(select, (n) => n.tagName === 'option')
                    .map((o) => ({ value: upstream.attr(o, 'value'), label: clean(upstream.textContent(o)) })),
            };
            if (help) question.help = clean(upstream.textContent(help));
            return question;
        });
    const advisor = upstream.evaluateBindings(
        upstream.dependencyClosure(['loggingPatternCatalogue', 'sourcePatternMap', 'baseSourceLabels'])
    );
    writeJson('advisor.json', {
        questions: advisorQuestions,
        catalogue: advisor.loggingPatternCatalogue,
        sourcePatternMap: advisor.sourcePatternMap,
        baseSourceLabels: advisor.baseSourceLabels,
    });
    console.log(`advisor.json: ${advisorQuestions.length} questions, ${advisor.loggingPatternCatalogue.length} patterns`);

    // Assessment calculators (timestamp/format quality, INP, CDC, ICD, cyber
    // value): each modal's title, intro, fields (label, default, limits, help,
    // options) and formula notes, so the ported forms keep upstream's wording.
    const quality = upstream.evaluateBinding('qualityAssessmentDefinitions');
    const modalForm = (modalId) => {
        const modal = upstream.getElementById(modalId);
        const text = (node) => (node ? clean(upstream.textContent(node)) : '');
        const header = upstream.findFirst(modal, (n) => upstream.hasClass(n, 'modal-header'));
        const fields = {};
        upstream
            .findAll(modal, (n) => ['input', 'select', 'textarea'].includes(n.tagName) && upstream.attr(n, 'id'))
            .forEach((control) => {
                const id = upstream.attr(control, 'id');
                const label = upstream.findFirst(modal, (n) => n.tagName === 'label' && upstream.attr(n, 'for') === id);
                const container = upstream.findAll(modal, (n) => n.tagName === 'div' && upstream.findFirst(n, (m) => m === control))
                    .filter((n) => /-field\b/.test(upstream.attr(n, 'class') || ''))
                    .pop();
                const help = container ? upstream.findFirst(container, (n) => n.tagName === 'small') : null;
                const field = {
                    kind: control.tagName === 'input' ? upstream.attr(control, 'type') || 'text' : control.tagName,
                    label: text(label) || text(container && upstream.findFirst(container, (n) => n.tagName === 'label')),
                };
                ['value', 'min', 'max', 'step', 'placeholder'].forEach((name) => {
                    const value = upstream.attr(control, name);
                    if (value !== undefined) field[name === 'value' ? 'defaultValue' : name] = value;
                });
                if (control.tagName === 'textarea') field.defaultValue = upstream.textContent(control);
                if (control.tagName === 'select') {
                    field.options = upstream
                        .findAll(control, (n) => n.tagName === 'option')
                        .map((o) => ({ value: upstream.attr(o, 'value') ?? text(o), label: text(o) }));
                    const selected = upstream.findAll(control, (n) => n.tagName === 'option' && upstream.attr(n, 'selected') !== undefined)[0];
                    field.defaultValue = selected ? upstream.attr(selected, 'value') ?? text(selected) : field.options[0]?.value ?? '';
                }
                if (help) field.help = text(help);
                fields[id] = field;
            });
        return {
            title: text(upstream.findFirst(header, (n) => n.tagName === 'h2')),
            subtitle: text(upstream.findFirst(header, (n) => upstream.hasClass(n, 'modal-subtitle'))),
            intros: upstream
                .findAll(modal, (n) => /-head$/.test(upstream.attr(n, 'class') || '') || /\b\w+-head\b/.test(upstream.attr(n, 'class') || ''))
                .map((head) => ({ heading: text(upstream.findFirst(head, (n) => n.tagName === 'h3')), text: text(upstream.findFirst(head, (n) => n.tagName === 'p')) })),
            notes: upstream.findAll(modal, (n) => /-note$/.test(upstream.attr(n, 'class') || '')).map(text),
            fields,
        };
    };
    const cdcDimensions = upstream
        .findAll(upstream.getElementById('cdcAssessmentModal'), (n) => upstream.hasClass(n, 'cdc-dimension'))
        .map((n) => {
            const strong = upstream.findFirst(n, (m) => m.tagName === 'strong');
            const span = upstream.findFirst(n, (m) => m.tagName === 'span');
            return { name: strong ? clean(upstream.textContent(strong)) : '', description: span ? clean(upstream.textContent(span)) : clean(upstream.textContent(n)) };
        });
    writeJson('assessment-calculators.json', {
        quality,
        inp: modalForm('inpAssessmentModal'),
        cdc: { ...modalForm('cdcAssessmentModal'), dimensions: cdcDimensions },
        icd: modalForm('icdAssessmentModal'),
        value: modalForm('valueAssessmentModal'),
    });
    console.log('assessment-calculators.json written');

    // Input coverage: per vendor, the add-on inputs (with their details and
    // sourcetypes), schema fields, permissions, CIM coverage and, for Microsoft,
    // API endpoints and Azure resource collection options.
    const coverage = upstream.evaluateBindings(
        upstream.dependencyClosure([
            'inputCoverageGroups', 'inputCoverageInputColumns', 'inputCoverageColumnDetails', 'inputCoverageSourcetypes',
            'msPermissionsData', 'AZURE_RESOURCE_INPUTS', 'mscsApiEndpointDetails', 'msSecurityApiEndpointDetails',
            'awsInputCoverageGroups', 'awsInputCoverageInputColumns', 'awsInputCoverageColumnDetails', 'awsSchemaFields', 'awsPermissionsData',
            'zscalerInputCoverageGroups', 'zscalerInputCoverageInputColumns', 'zscalerInputCoverageColumnDetails', 'zscalerSchemaFields',
            'zscalerCimCoverageData', 'zscalerCimFieldMappingData', 'zscalerTaExtraSourcetypesData',
            'fortinetInputCoverageGroups', 'fortinetInputCoverageInputColumns', 'fortinetInputCoverageColumnDetails', 'fortinetSchemaData',
            'fortinetCimCoverageData',
            // The editable Coverage trackers' identity columns (tenant, account or device).
            'inputCoverageTenantColumns', 'awsInputCoverageAccountColumns', 'zscalerInputCoverageAccountColumns', 'fortinetInputCoverageAccountColumns',
        ])
    );
    // One flat record per input: its column definition plus its details (the
    // column's own values win where both define a field).
    const vendorInputs = (columns, details, sourcetypes = {}) =>
        columns.map((column) => {
            const record = { ...(details[column.key] || {}), ...column };
            if (!record.sourcetype && sourcetypes[column.key]) record.sourcetype = sourcetypes[column.key];
            return record;
        });
    // The static explanatory text of a view: each section's heading, intro and
    // notes (the Coverage trackers' wording is computed from their columns).
    const viewText = (id) =>
        upstream
            .findAll(upstream.getElementById(id), (n) => n.tagName === 'section' && upstream.hasClass(n, 'reference-section'))
            .map((section) => {
                const heading = upstream.findFirst(section, (n) => upstream.hasClass(n, 'reference-section-heading'));
                const title = heading && upstream.findFirst(heading, (n) => n.tagName === 'h3');
                const intro = heading && upstream.findFirst(heading, (n) => n.tagName === 'p');
                return {
                    title: clean(title && upstream.textContent(title)),
                    intro: clean(intro && upstream.textContent(intro)),
                    notes: upstream
                        .findAll(section, (n) => n.tagName === 'p' && upstream.hasClass(n, 'sot-note'))
                        .map((note) => clean(upstream.textContent(note)))
                        .filter(Boolean),
                };
            });
    const views = (ids) => Object.fromEntries(Object.entries(ids).map(([key, id]) => [key, viewText(id)]));
    writeJson('input-coverage.json', {
        microsoft: {
            groups: coverage.inputCoverageGroups,
            inputs: vendorInputs(coverage.inputCoverageInputColumns, coverage.inputCoverageColumnDetails, coverage.inputCoverageSourcetypes),
            permissions: coverage.msPermissionsData,
            resourceInputs: coverage.AZURE_RESOURCE_INPUTS,
            trackerIdentity: coverage.inputCoverageTenantColumns,
            text: views({ schema: 'schemaExplorerView', permissions: 'msPermissionsView', resources: 'msResourceInputView' }),
        },
        aws: {
            groups: coverage.awsInputCoverageGroups,
            inputs: vendorInputs(coverage.awsInputCoverageInputColumns, coverage.awsInputCoverageColumnDetails),
            schema: coverage.awsSchemaFields,
            permissions: coverage.awsPermissionsData,
            trackerIdentity: coverage.awsInputCoverageAccountColumns,
            text: views({ schema: 'awsSchemaView', permissions: 'awsPermissionsView' }),
        },
        zscaler: {
            groups: coverage.zscalerInputCoverageGroups,
            inputs: vendorInputs(coverage.zscalerInputCoverageInputColumns, coverage.zscalerInputCoverageColumnDetails),
            schema: coverage.zscalerSchemaFields,
            cimCoverage: coverage.zscalerCimCoverageData,
            cimFieldMapping: coverage.zscalerCimFieldMappingData,
            extraSourcetypes: coverage.zscalerTaExtraSourcetypesData,
            trackerIdentity: coverage.zscalerInputCoverageAccountColumns,
            text: views({ schema: 'zscalerSchemaView', permissions: 'zscalerPermissionsView', cim: 'zscalerCimCoverageView' }),
        },
        fortinet: {
            groups: coverage.fortinetInputCoverageGroups,
            inputs: vendorInputs(coverage.fortinetInputCoverageInputColumns, coverage.fortinetInputCoverageColumnDetails),
            schema: coverage.fortinetSchemaData,
            cimCoverage: coverage.fortinetCimCoverageData,
            trackerIdentity: coverage.fortinetInputCoverageAccountColumns,
            text: views({ inputs: 'fortinetInputsListView', schema: 'fortinetSchemaView', permissions: 'fortinetPermissionsView', cim: 'fortinetCimCoverageView' }),
        },
    });
    console.log('input-coverage.json written');

    const calculator = extractViabilityCalculator();
    writeJson('viability-calculator.json', calculator);
    const questionCount = (section) =>
        section.questions.length + (section.subsections || []).reduce((sum, sub) => sum + questionCount(sub), 0);
    console.log(`viability-calculator.json: ${calculator.sections.map(questionCount).join(' + ')} questions`);

    // Search across all pages: the page list (labels and aliases) it matches.
    const searchPages = upstream.evaluateBinding('GLOBAL_SEARCH_PAGES');
    writeJson('global-search-pages.json', searchPages);
    console.log(`global-search-pages.json: ${searchPages.length} pages`);

    const journeys = extractJourneys();
    writeJson('onboarding-journey.json', journeys);
    console.log(
        `onboarding-journey.json: ${Object.entries(journeys.routes)
            .map(([key, r]) => `${key} ${r.items.length} items, ${r.loops.length} loop-backs, ${r.links.length} links`)
            .join('; ')}`
    );

    const s3 = extractS3Calculator();
    writeJson('s3-calculator.json', s3);
    console.log(`s3-calculator.json: ${s3.fields.length} fields`);

    // The naming convention's name validator: each governed pattern as its
    // expression's source and flags (JSON has no regular expressions).
    const namingPatterns = Object.entries(upstream.evaluateBinding('namingPatterns')).map(([key, pattern]) => ({
        key,
        label: pattern.label,
        example: pattern.example,
        pattern: pattern.regex.source,
        flags: pattern.regex.flags,
        help: pattern.help,
    }));
    writeJson('naming-patterns.json', namingPatterns);
    console.log(`naming-patterns.json: ${namingPatterns.length} patterns`);

    console.log('Done.');
}

main();
