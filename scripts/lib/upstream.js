/*
 * Shared access to the upstream single-file HTML tool
 * (adamliq/Splunk_Taxonomy) that this app is ported from.
 *
 * The upstream tool embeds its reference data as JavaScript declarations
 * (array/object literals, plus a few values computed from other
 * declarations) inside one large <script> block. Rather than slicing that
 * script by line number, this module parses it with a real JavaScript
 * parser and evaluates only the named top-level declarations a caller asks
 * for, in an isolated VM context. The source file is part of this
 * repository, not external input, so evaluating it at build time is safe.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const parse5 = require('parse5');
const babelParser = require('@babel/parser');

const SOURCE_PATH = path.join(
    __dirname,
    '..',
    '..',
    'SplunkTaxonomy-LATCH-TAX07-ICD-CDC-INP-What-Activity-Target.html'
);

let cachedHtml = null;
let cachedDocument = null;
let cachedScript = null;
let cachedBindings = null;
let cachedMutations = null;

function loadHtml() {
    if (cachedHtml === null) {
        cachedHtml = fs.readFileSync(SOURCE_PATH, 'utf8');
    }
    return cachedHtml;
}

function parseDocument() {
    if (cachedDocument === null) {
        cachedDocument = parse5.parse(loadHtml());
    }
    return cachedDocument;
}

function attr(node, name) {
    const found = (node.attrs || []).find((a) => a.name === name);
    return found ? found.value : undefined;
}

function hasClass(node, className) {
    return (attr(node, 'class') || '').split(/\s+/).includes(className);
}

function textContent(node) {
    if (node.nodeName === '#text') return node.value;
    return (node.childNodes || []).map(textContent).join('');
}

function findAll(node, predicate, results = []) {
    if (predicate(node)) results.push(node);
    (node.childNodes || []).forEach((child) => findAll(child, predicate, results));
    if (node.content) findAll(node.content, predicate, results);
    return results;
}

function findFirst(node, predicate) {
    if (predicate(node)) return node;
    for (const child of node.childNodes || []) {
        const found = findFirst(child, predicate);
        if (found) return found;
    }
    if (node.content) return findFirst(node.content, predicate);
    return null;
}

function getElementById(id) {
    return findFirst(parseDocument(), (node) => attr(node, 'id') === id);
}

/** The text of the single large inline <script> holding the app's code and data. */
function getScriptSource() {
    if (cachedScript === null) {
        const scripts = findAll(parseDocument(), (node) => node.tagName === 'script' && !attr(node, 'src'));
        const largest = scripts
            .map((node) => textContent(node))
            .sort((a, b) => b.length - a.length)[0];
        if (!largest) throw new Error('No inline <script> found in the upstream HTML.');
        cachedScript = largest;
    }
    return cachedScript;
}

/**
 * Index of the script's top-level bindings: name -> the source text of the
 * whole statement that declares it, plus its position (so dependent
 * statements can be replayed in their original order).
 */
function topLevelBindings() {
    if (cachedBindings === null) {
        const source = getScriptSource();
        const program = babelParser.parse(source, {
            sourceType: 'script',
            errorRecovery: false,
            allowReturnOutsideFunction: false,
        }).program;
        cachedBindings = new Map();
        cachedMutations = new Map();
        program.body.forEach((statement, index) => {
            const record = { index, start: statement.start, end: statement.end, type: statement.type };
            if (statement.type === 'VariableDeclaration') {
                statement.declarations.forEach((declarator) => {
                    if (declarator.id.type === 'Identifier') {
                        cachedBindings.set(declarator.id.name, { ...record, kind: statement.kind });
                    }
                });
            } else if (statement.type === 'FunctionDeclaration' || statement.type === 'ClassDeclaration') {
                cachedBindings.set(statement.id.name, { ...record, kind: statement.type });
            } else if (statement.type === 'ExpressionStatement') {
                mutatedIdentifiers(statement.expression).forEach((target) => {
                    if (!cachedMutations.has(target)) cachedMutations.set(target, []);
                    cachedMutations.get(target).push(record);
                });
            }
        });
    }
    return cachedBindings;
}

/**
 * For a top-level expression statement, the identifier it mutates in place
 * (`X.push(...)`, `X.unshift(...)`, `X.splice(...)`, `X.prop = ...`,
 * `X[key] = ...`), if any — so evaluating a binding can replay the
 * statements that add to it after its declaration (e.g. `nodes.push(...)`).
 */
function mutatedIdentifier(expression) {
    if (
        expression.type === 'CallExpression' &&
        expression.callee.type === 'MemberExpression' &&
        expression.callee.object.type === 'Identifier' &&
        ['push', 'unshift', 'splice'].includes(expression.callee.property.name)
    ) {
        return expression.callee.object.name;
    }
    if (
        expression.type === 'AssignmentExpression' &&
        expression.left.type === 'MemberExpression' &&
        expression.left.object.type === 'Identifier'
    ) {
        return expression.left.object.name;
    }
    return null;
}

/**
 * Identifiers a top-level expression statement fills in: the direct forms
 * above, plus the index-building idiom `A.forEach(x => { B[key] = ... })`
 * (e.g. portsFlowIdByEdgeKey), so replaying B includes the loop that fills it.
 */
function mutatedIdentifiers(expression) {
    const direct = mutatedIdentifier(expression);
    if (direct) return [direct];
    const targets = new Set();
    if (
        expression.type === 'CallExpression' &&
        expression.callee.type === 'MemberExpression' &&
        expression.callee.object.type === 'Identifier' &&
        expression.callee.property.name === 'forEach'
    ) {
        const callback = expression.arguments[0];
        const visit = (node) => {
            if (!node || typeof node !== 'object') return;
            if (Array.isArray(node)) {
                node.forEach(visit);
                return;
            }
            if (
                node.type === 'AssignmentExpression' &&
                node.left.type === 'MemberExpression' &&
                node.left.object.type === 'Identifier'
            ) {
                targets.add(node.left.object.name);
            }
            Object.entries(node).forEach(([key, child]) => {
                if (!['loc', 'start', 'end', 'extra'].includes(key)) visit(child);
            });
        };
        if (callback && /FunctionExpression$/.test(callback.type)) visit(callback.body);
    }
    return [...targets];
}

function mutationsOf(name) {
    topLevelBindings();
    return cachedMutations.get(name) || [];
}

function bindingSource(name) {
    const binding = topLevelBindings().get(name);
    if (!binding) throw new Error(`Upstream script has no top-level declaration named "${name}".`);
    return getScriptSource().slice(binding.start, binding.end);
}

/**
 * Evaluates the named top-level declarations (in their original source
 * order, so later ones can reference earlier ones) inside a fresh VM context
 * and returns their values. `context` supplies any other globals they need,
 * e.g. already-extracted data they're computed from. `epilogue` is code run
 * after them, e.g. to replace a helper with a test double.
 */
function evaluateBindings(names, context = {}, epilogue = '') {
    const bindings = topLevelBindings();
    const statements = [...new Set(names)]
        .flatMap((name) => {
            const binding = bindings.get(name);
            if (!binding) throw new Error(`Upstream script has no top-level declaration named "${name}".`);
            return [binding, ...mutationsOf(name)];
        })
        .filter((binding, i, all) => all.findIndex((other) => other.index === binding.index) === i)
        .sort((a, b) => a.index - b.index)
        .map((binding) => getScriptSource().slice(binding.start, binding.end));
    const sandbox = { ...context };
    vm.createContext(sandbox);
    const exportExpression = `({ ${[...new Set(names)].join(', ')} })`;
    return vm.runInContext(`${statements.join('\n')}\n${epilogue}\n${exportExpression}`, sandbox, {
        timeout: 30000,
    });
}

/** Identifiers referenced anywhere inside an AST node (over-approximate: ignores scoping). */
function referencedIdentifiers(node, found = new Set()) {
    if (!node || typeof node !== 'object') return found;
    if (Array.isArray(node)) {
        node.forEach((child) => referencedIdentifiers(child, found));
        return found;
    }
    if (node.type === 'Identifier') found.add(node.name);
    Object.entries(node).forEach(([key, child]) => {
        if (['loc', 'start', 'end', 'extra', 'leadingComments', 'trailingComments', 'innerComments'].includes(key)) return;
        // obj.prop and { key: value } name a property, not a binding.
        if ((node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') && key === 'property' && !node.computed) return;
        if ((node.type === 'ObjectProperty' || node.type === 'ObjectMethod') && key === 'key' && !node.computed) return;
        referencedIdentifiers(child, found);
    });
    return found;
}

let cachedProgram = null;
function programStatement(index) {
    if (cachedProgram === null) {
        cachedProgram = babelParser.parse(getScriptSource(), { sourceType: 'script' }).program;
    }
    return cachedProgram.body[index];
}

/**
 * The named top-level declarations plus every top-level declaration they
 * (transitively) reference, minus `exclude` — so a function can be
 * evaluated with everything it calls without listing each helper by hand.
 */
function dependencyClosure(names, exclude = []) {
    const bindings = topLevelBindings();
    const excluded = new Set(exclude);
    const result = new Set();
    const queue = [...names];
    while (queue.length) {
        const name = queue.shift();
        if (!result.has(name) && !excluded.has(name) && bindings.has(name)) {
            result.add(name);
            const statements = [bindings.get(name), ...mutationsOf(name)];
            statements.forEach((binding) => {
                referencedIdentifiers(programStatement(binding.index)).forEach((id) => {
                    if (!result.has(id) && !excluded.has(id) && bindings.has(id)) queue.push(id);
                });
            });
        }
    }
    return [...result];
}

/** Convenience wrapper for a single declaration. */
function evaluateBinding(name, context = {}) {
    return evaluateBindings([name], context)[name];
}

/** Round-trips a value through JSON so it's a plain, serialisable structure. */
function toPlain(value) {
    return JSON.parse(JSON.stringify(value));
}

module.exports = {
    SOURCE_PATH,
    loadHtml,
    parseDocument,
    attr,
    hasClass,
    textContent,
    findAll,
    findFirst,
    getElementById,
    getScriptSource,
    topLevelBindings,
    bindingSource,
    evaluateBindings,
    evaluateBinding,
    dependencyClosure,
    toPlain,
};
