#!/usr/bin/env node
/*
 * One-time extraction of the embedded reference data from the upstream
 * static HTML tool (adamliq/splunk_taxonomy) into standalone JSON files
 * consumed by the SUIT frontend. Not part of the production build; run
 * manually when the source HTML changes, and re-check the line numbers
 * below against the new file first (they're exact-line markers, not a
 * parser, since the source embeds its data as literal JS, not JSON).
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(
    __dirname,
    '..',
    'SplunkTaxonomy-LATCH-TAX07-ICD-CDC-INP-What-Activity-Target.html'
);
const OUT_DIR = path.join(__dirname, '..', 'packages', 'latch', 'src', 'data', 'generated');

const lines = fs.readFileSync(SRC, 'utf8').split('\n');

function extractArrayLiteral(lineNumber1Based, varName) {
    const line = lines[lineNumber1Based - 1];
    const marker = `const ${varName} = `;
    const pushMarker = `${varName}.push(...`;
    let body;
    if (line.startsWith(marker)) {
        body = line.slice(marker.length).replace(/;\s*$/, '');
    } else if (line.startsWith(pushMarker)) {
        body = line.slice(pushMarker.length).replace(/\)\s*;\s*$/, '');
    } else {
        throw new Error(`Line ${lineNumber1Based} does not start with expected marker for ${varName}: ${line.slice(0, 80)}`);
    }
    return JSON.parse(body);
}

/** Extracts a `const NAME = ... ;` or `const NAME = (() => { ... })();` block
 * spanning multiple lines, by slicing between the declaration and a closing
 * line, then evaluating it in a fresh VM context with the given bindings
 * available (the source is part of our own repository, not external input,
 * so evaluating it is safe). */
function extractMultilineExpression(startLine1Based, varName, endMarker, context = {}) {
    const startIdx = startLine1Based - 1;
    const declPrefix = `const ${varName} = `;
    if (!lines[startIdx].startsWith(declPrefix)) {
        throw new Error(`Unexpected start line for ${varName}: ${lines[startIdx]}`);
    }
    let endIdx = startIdx;
    for (let i = startIdx; i < lines.length; i += 1) {
        if (lines[i].trim() === endMarker) {
            endIdx = i;
            break;
        }
    }
    const chunk = [lines[startIdx].slice(declPrefix.length), ...lines.slice(startIdx + 1, endIdx + 1)]
        .join('\n')
        .replace(/;\s*$/, '');
    const sandbox = { ...context, __result: undefined };
    vm.createContext(sandbox);
    vm.runInContext(`__result = (${chunk});`, sandbox);
    return sandbox.__result;
}

fs.mkdirSync(OUT_DIR, { recursive: true });

// Primary taxonomy node array, plus a second push() of supplementary nodes.
const nodesPrimary = extractArrayLiteral(20207, 'nodes');
const nodesExtra = extractArrayLiteral(20230, 'nodes');
const nodes = [...nodesPrimary, ...nodesExtra];
fs.writeFileSync(path.join(OUT_DIR, 'taxonomy-nodes.json'), JSON.stringify(nodes));
console.log(`taxonomy-nodes.json: ${nodes.length} nodes`);

const loggingPatternTableData = extractArrayLiteral(26115, 'loggingPatternTableData');
fs.writeFileSync(
    path.join(OUT_DIR, 'logging-patterns.json'),
    JSON.stringify(loggingPatternTableData)
);
console.log(`logging-patterns.json: ${loggingPatternTableData.length} rows`);

const siemSourceCatalogueData = extractArrayLiteral(26160, 'siemSourceCatalogueData');
fs.writeFileSync(
    path.join(OUT_DIR, 'source-catalogue.json'),
    JSON.stringify(siemSourceCatalogueData)
);
console.log(`source-catalogue.json: ${siemSourceCatalogueData.length} rows`);

// sourceEventTypeMatrixData is now computed (an IIFE over `nodes` and a
// legacy per-source/category lookup table), not a flat literal, so it's
// evaluated rather than JSON.parse'd.
const legacySourceEventTypeMatrixData = extractArrayLiteral(26161, 'legacySourceEventTypeMatrixData');
const sourceEventTypeMatrixData = extractMultilineExpression(
    26162,
    'sourceEventTypeMatrixData',
    '})();',
    { nodes, legacySourceEventTypeMatrixData }
);
fs.writeFileSync(
    path.join(OUT_DIR, 'source-event-types.json'),
    JSON.stringify(sourceEventTypeMatrixData)
);
console.log(`source-event-types.json: ${sourceEventTypeMatrixData.length} rows`);

// frameworkConcepts spans multiple lines and uses unquoted object keys (a JS
// literal, not strict JSON), so it's evaluated rather than JSON.parse'd too.
const frameworkConcepts = extractMultilineExpression(29366, 'frameworkConcepts', '];');
fs.writeFileSync(
    path.join(OUT_DIR, 'framework-concepts.json'),
    JSON.stringify(frameworkConcepts)
);
console.log(`framework-concepts.json: ${frameworkConcepts.length} rows`);

console.log('Done.');
