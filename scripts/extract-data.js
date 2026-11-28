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
    ['splunk-api-atlas.json', 'splunkApiAtlas'],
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

    const calculator = extractViabilityCalculator();
    writeJson('viability-calculator.json', calculator);
    const questionCount = (section) =>
        section.questions.length + (section.subsections || []).reduce((sum, sub) => sum + questionCount(sub), 0);
    console.log(`viability-calculator.json: ${calculator.sections.map(questionCount).join(' + ')} questions`);

    console.log('Done.');
}

main();
