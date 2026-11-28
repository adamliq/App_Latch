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

    console.log('Done.');
}

main();
