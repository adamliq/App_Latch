#!/usr/bin/env node
/*
 * Converts the static (non-script-generated) content of the upstream HTML
 * tool into a whitelisted JSON element tree that the SUIT frontend renders
 * with <RichContent> (packages/latch/src/components/RichContent.tsx).
 *
 * Why a JSON tree rather than HTML strings: the app never injects HTML
 * (no dangerouslySetInnerHTML). Every element and attribute here passes an
 * explicit allowlist at extraction time and is checked again by the
 * renderer, and upstream's JavaScript-driven controls (data-* buttons,
 * #hash links) are rewritten into links to this app's own routes.
 *
 * Outputs (packages/latch/src/data/generated/content/):
 *   articles/<slug>.json  one per reference article (101), lazy-loaded
 *   articles-index.json   article metadata for listing and search
 *   pages/<key>.json      static page bodies, keyed by upstream page key
 *   prompts.json          the prompt library
 *
 * Run manually after refreshing the upstream HTML; prints a report of
 * anything it dropped or couldn't resolve so new upstream constructs are
 * noticed rather than silently lost.
 */
const fs = require('fs');
const path = require('path');
const upstream = require('./lib/upstream');

const { attr, hasClass, textContent, findAll, findFirst } = upstream;

const FRONTEND = path.join(__dirname, '..', 'packages', 'latch', 'src');
const OUT_DIR = path.join(FRONTEND, 'data', 'generated', 'content');
const PAGE_PATHS = require(path.join(FRONTEND, 'routing', 'pagePaths.json'));

// Assessment calculators that upstream opens as modals; here each is a route.
const ASSESSMENT_PATHS = {
    timestamp: '/assessments/timestamp-quality',
    format: '/assessments/log-format-quality',
    icd: '/assessments/icd',
    cdc: '/assessments/cdc',
    inp: '/assessments/inp',
    value: '/assessments/cyber-value',
};

// Upstream page sections whose static content is extracted as-is.
const STATIC_PAGES = {
    refFrameworkOverview: 'frameworkOverview',
    refAssessmentMethods: 'assessmentMethods',
    refStandardsReferences: 'standardsReferences',
    refConfigFileReferences: 'configFileReferences',
    dataPipeline: 'dataPipelinePage',
    externalTools: 'externalToolsPage',
    refNamingConvention: 'namingConventionSection',
    refSplunkBin: 'splunkBinSection',
    refSplunkTimezone: 'splunkTimezoneSection',
    cmei: 'cmeiPage',
    assessments: 'assessmentsPage',
    refNetworkReference: 'networkReferenceSection',
    refRoles: 'rolesSection',
    refQuestions: 'questionsSection',
    refLogAssessmentLifecycle: 'logAssessmentLifecyclePage',
    onboarding: 'onboardingPage',
    sizing: 'sizingCalculatorPage',
    s3calc: 's3CalcPage',
    viability: 'viabilityPage',
    assurance: 'assurancePage',
    inputCoverage: 'inputCoveragePage',
    metrics: 'metricsPage',
    splunkApi: 'splunkApiPage',
    portsMatrix: 'portsMatrixPage',
    objectTaxonomy: 'objectTaxonomyPage',
    refLoggingPatternAdvisor: 'loggingPatternAdvisorPage',
    info: 'infoPage',
};

const ALLOWED_TAGS = new Set([
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'ul', 'ol', 'li', 'dl', 'dt', 'dd',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
    'a', 'strong', 'b', 'em', 'i', 'u', 's', 'small', 'sub', 'sup', 'code', 'pre', 'kbd', 'samp',
    'var', 'mark', 'abbr', 'blockquote', 'q', 'cite', 'figure', 'figcaption', 'details', 'summary',
    'span', 'div', 'section', 'article', 'aside', 'header', 'footer', 'nav', 'time',
]);

// Elements that only exist to drive upstream's own JavaScript widgets. SVGs
// in the static markup are either decorative icons or empty canvases that
// upstream's script draws into; pages that need a diagram implement it in
// React instead.
const DROPPED_TAGS = new Set([
    'script', 'style', 'template', 'noscript', 'input', 'select', 'option', 'optgroup',
    'textarea', 'label', 'canvas', 'iframe', 'object', 'embed', 'dialog', 'output', 'progress',
    'meter', 'datalist', 'fieldset', 'legend', 'form', 'svg', 'img',
]);

const BLOCK_TAGS = new Set([
    'address', 'article', 'aside', 'blockquote', 'details', 'dd', 'div', 'dl', 'dt', 'fieldset',
    'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li',
    'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'thead', 'tbody', 'tfoot',
    'tr', 'td', 'th', 'caption', 'ul',
]);

// Containers in which whitespace-only text is never significant (React also
// rejects whitespace text nodes as children of table structure elements).
const NO_TEXT_CONTAINERS = new Set(['ul', 'ol', 'dl', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'colgroup']);

// Upstream class names that carry layout meaning, mapped onto the small set
// of semantic classes the renderer styles (RichContentRoot). Every other
// upstream class is presentational or a script hook, and is dropped.
/** Tones of a .flow-badge (with that class only). */
const BADGE_TONES = {
    proceed: 'rc-tone-good', hold: 'rc-tone-warn', stop: 'rc-tone-bad', feed: 'rc-tone-info', state: 'rc-tone-neutral',
    gate: 'rc-tone-gate',
};

const CLASS_MAP = {
    // grids of cards / tiles
    'method-grid': 'rc-grid', 'info-action-grid': 'rc-grid', 'assessment-grid': 'rc-grid',
    'cmei-index-grid': 'rc-grid', 'framework-flow': 'rc-grid', 'eccs-dimensions': 'rc-grid',
    'eccs-value-grid': 'rc-grid',
    // cards
    'method-card': 'rc-card', 'info-action-card': 'rc-card', 'assessment-card': 'rc-card',
    'cmei-index-card': 'rc-card', 'framework-step': 'rc-card', 'naming-card': 'rc-card',
    'rule-tile': 'rc-card', 'eccs-dimension': 'rc-card', 'eccs-value-card': 'rc-card',
    'example-panel': 'rc-card',
    // pills / tokens
    'assessment-tag': 'rc-pill', 'valid-pill': 'rc-pill', 'name-token': 'rc-pill', 'xref-chip': 'rc-pill',
    // callouts
    'eccs-note': 'rc-note', 'eccs-interpretation': 'rc-note', 'xref-note': 'rc-note',
    'assessment-note': 'rc-note', 'grandfather-note': 'rc-note', 'cmei-outcome': 'rc-note',
    'cmei-definition': 'rc-note',
    // ordered steps
    'cmei-flow': 'rc-steps', 'tz-precedence': 'rc-steps',
    'cmei-flow-step': 'rc-step', 'tz-step': 'rc-step',
    // rows of actions / links
    'method-actions': 'rc-actions', 'assessment-card-actions': 'rc-actions',
    'eccs-subsection-nav': 'rc-subnav', 'spec-stanza-nav': 'rc-subnav', 'xref-line': 'rc-subnav',
    // de-emphasised text
    'assessment-meta': 'rc-meta', 'naming-lead': 'rc-muted', 'tz-sublabel': 'rc-muted',
    'spec-muted': 'rc-muted', 'spec-source': 'rc-muted', 'xref-label': 'rc-muted', 'framework-more': 'rc-muted',
    'eyebrow': 'rc-eyebrow',
    // monospace blocks
    'eccs-formula': 'rc-mono', 'eccs-score-line': 'rc-mono', 'token-pattern': 'rc-mono',
    'example-line': 'rc-mono', 'cmei-index-code': 'rc-mono',
    // lists of field names / tokens shown as wrapped chips
    'eccs-field-list': 'rc-meta',
    // numbered badges
    'eccs-dimension-number': 'rc-number', 'rule-number': 'rc-number', 'tz-rank': 'rc-number',
    // sections and scrollable table wrappers
    'eccs-detail-section': 'rc-section', 'reference-section': 'rc-section', 'naming-section': 'rc-section',
    'eccs-table-wrap': 'rc-table-wrap', 'naming-table-wrap': 'rc-table-wrap', 'bin-table-wrap': 'rc-table-wrap',
    // onboarding / detection journeys: stages, gates and their branches
    'onboarding-spine': 'rc-grid', 'onboarding-legend': 'rc-legend', 'onboarding-flow': 'rc-flow',
    'onboarding-stage': 'rc-stage', 'onboarding-gate': 'rc-gate', 'onboarding-branches': 'rc-branches',
    'onboarding-branch': 'rc-branch', 'onboarding-arrow': 'rc-arrow', 'onboarding-feed': 'rc-feed', 'flow-badge': 'rc-badge',
    // .conf specification tables
    // The home page's capability cards (their initials spell LATCH) and its "Start here" steps, laid side by side.
    'info-grid': 'rc-grid', 'info-card': 'rc-card rc-feature', 'info-output-grid': 'rc-grid', 'info-output-card': 'rc-card',
    'info-workflow': 'rc-steps rc-steps-grid', 'info-workflow-step': 'rc-step', 'info-note': 'rc-note', 'info-meta': 'rc-muted',
    'sizing-grid': 'rc-form-grid', 's3c-tco-card': 'rc-card', 's3c-arch': 'rc-flow', 's3c-arch-node': 'rc-stage',
    's3c-arch-arrow': 'rc-arrow', 's3c-arch-split': 'rc-branches', 's3c-arch-branch': 'rc-branch',
    'spec-table': 'spec-table', 'spec-stanza': 'spec-stanza', 'spec-stanza-desc': 'spec-stanza-desc',
    'spec-type': 'spec-type', 'spec-first': 'spec-first', 'spec-more': 'spec-more', 'spec-nested': 'spec-nested',
};

// Elements upstream's script keeps up to date (live counters, empty-state
// messages, expand/collapse-all controls); their static markup would be stale
// or meaningless here, so they're removed along with their content.
const DROPPED_CLASSES = new Set([
    'patterns-stats', 'patterns-stat', 'reference-empty', 'fold-all-actions', 'concept-stats-row',
]);

const REACT_ATTRIBUTE_NAMES = { colspan: 'colSpan', rowspan: 'rowSpan', tabindex: 'tabIndex', datetime: 'dateTime' };

// Elements that are legitimately empty; never treated as script-populated slots.
const VOID_LIKE_TAGS = new Set(['br', 'hr', 'col', 'colgroup', 'td', 'th']);

const CONTROL_TAGS = new Set(['input', 'select', 'textarea']);

/**
 * The S3 cost calculator's controls bound to its state (data-s3c="path"),
 * numbered in document order, the same numbering as the `fields` list in
 * s3-calculator.json (scripts/extract-data.js).
 */
const s3cFieldIndex = new Map();

const isOutput = (n) => attr(n, 'data-s3c-out') !== undefined;

/**
 * The S3 calculator is a form: its bound controls, live outputs and action
 * buttons become slots the page fills (`s3c-field-<n>`, `s3c-out:<result>:<format>`,
 * `s3c-badge:<result>:<tone result>`, or the element's id), so they stay in
 * place among the static text. Returns undefined for any other node.
 */
function convertCalculatorNode(node, tag, convertChildren) {
    if (isOutput(node)) {
        const toneKey = attr(node, 'data-s3c-class');
        const name = toneKey
            ? `s3c-badge:${attr(node, 'data-s3c-out')}:${toneKey}`
            : `s3c-out:${attr(node, 'data-s3c-out')}:${attr(node, 'data-s3c-fmt') || 'num2'}`;
        return ['slot', { name }];
    }
    if (s3cFieldIndex.has(node)) return ['slot', { name: `s3c-field-${s3cFieldIndex.get(node)}` }];
    if (tag === 'label') {
        const control = findFirst(node, (n) => s3cFieldIndex.has(n));
        if (control) return ['slot', { name: `s3c-field-${s3cFieldIndex.get(control)}` }];
        const other = findFirst(node, (n) => CONTROL_TAGS.has(n.tagName) && attr(n, 'id'));
        if (other && attr(other, 'id').startsWith('s3c')) return ['slot', { name: attr(other, 'id') }];
        // A caption and its live figure ("Cost / raw GB  A$1.23").
        if (findFirst(node, isOutput)) return ['div', { className: 'rc-stat' }, ...convertChildren()];
    }
    // Free-text notes beside the pricing table's values (not part of the calculator's state).
    if (tag === 'input' && ancestorIn(node, 's3CalcPage') && attr(node, 'aria-label')) {
        return ['slot', { name: `s3c-note:${attr(node, 'aria-label')}` }];
    }
    if (tag === 'button' && /^s3c[A-Z]/.test(attr(node, 'id') || '')) return ['slot', { name: attr(node, 'id') }];
    // Rows of live figures (dropped elsewhere, where they are script-maintained counters).
    if (hasClass(node, 'patterns-stats') && findFirst(node, isOutput)) return ['div', { className: 'rc-stats' }, ...convertChildren()];
    if (hasClass(node, 'patterns-stat') && findFirst(node, isOutput)) return ['span', { className: 'rc-stat' }, ...convertChildren()];
    return undefined;
}

function ancestorIn(node, id) {
    for (let current = node.parentNode; current; current = current.parentNode) {
        if (attr(current, 'id') === id) return true;
    }
    return false;
}

const report = {
    slots: {},
    droppedTags: {},
    droppedButtons: {},
    unwrappedTags: {},
    droppedClasses: {},
    unresolvedLinks: {},
};

function tally(bucket, key) {
    report[bucket][key] = (report[bucket][key] || 0) + 1;
}

/* ---------------------------------------------------------------- links */

const upstreamData = upstream.evaluateBindings(['pageHashFor', 'PAGE_LABELS', 'REFERENCE_DETAILS']);
const PAGE_KEY_BY_HASH = {};
Object.keys(upstreamData.PAGE_LABELS).forEach((key) => {
    PAGE_KEY_BY_HASH[upstreamData.pageHashFor(key).replace(/^#/, '')] = key;
});
const REFERENCE_DETAILS = upstream.toPlain(upstreamData.REFERENCE_DETAILS);
const ARTICLE_SLUG_BY_VIEW_ID = {};
const ARTICLE_SLUG_BY_HASH = {};
Object.entries(REFERENCE_DETAILS).forEach(([slug, detail]) => {
    ARTICLE_SLUG_BY_VIEW_ID[detail.view] = slug;
    ARTICLE_SLUG_BY_HASH[detail.hash.replace(/^#/, '')] = slug;
});

/** Prompt-card element id (e.g. promptTimestampQuality) -> URL slug (timestamp-quality). */
function promptSlug(promptId) {
    return promptId
        .replace(/^prompt/, '')
        .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
        .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
        .toLowerCase();
}

function pagePath(key) {
    const route = PAGE_PATHS[key];
    if (!route) throw new Error(`No app route configured for upstream page key "${key}" (see routing/pagePaths.json).`);
    return route;
}

// Every element id inside an article or a static page, so "#some-id" links
// can be resolved to the route that renders that element.
const ELEMENT_LOCATIONS = new Map();

function indexElementIds(root, location) {
    findAll(root, (node) => Boolean(attr(node, 'id'))).forEach((node) => {
        const id = attr(node, 'id');
        if (!ELEMENT_LOCATIONS.has(id)) ELEMENT_LOCATIONS.set(id, location);
    });
}

function routeForLocation(location, sectionId) {
    const base = location.kind === 'article' ? `/reference/${location.slug}` : pagePath(location.key);
    return sectionId ? { to: base, section: sectionId } : { to: base };
}

/** Resolves an upstream "#hash" link to an app route, or null. */
function resolveHash(rawHash) {
    const hash = rawHash.replace(/^#/, '');
    const [name] = hash.split('?');
    if (!name) return null;
    if (PAGE_KEY_BY_HASH[name]) return { to: pagePath(PAGE_KEY_BY_HASH[name]) };
    if (ARTICLE_SLUG_BY_HASH[name]) return { to: `/reference/${ARTICLE_SLUG_BY_HASH[name]}`, section: name };
    const location = ELEMENT_LOCATIONS.get(name);
    if (location) {
        const isContainer =
            (location.kind === 'article' && REFERENCE_DETAILS[location.slug]?.view === name) ||
            (location.kind === 'page' && STATIC_PAGES[location.key] === name);
        return routeForLocation(location, isContainer ? undefined : name);
    }
    return null;
}

/** Maps upstream's data-* driven buttons/links to an app route, or null. */
function resolveAction(node) {
    const data = (name) => attr(node, `data-${name}`);
    if (data('open-reference-detail')) return { to: `/reference/${data('open-reference-detail')}` };
    if (data('xref-conf')) return { to: `/reference/${data('xref-conf')}` };
    if (data('open-prompt-panel')) return { to: `/prompts/${promptSlug(data('open-prompt-panel'))}` };
    if (data('prompt-target')) return { to: `/prompts/${promptSlug(data('prompt-target'))}` };
    if (data('info-page')) return { to: pagePath(data('info-page')) };
    if (data('assessment-page')) return { to: pagePath(data('assessment-page')) };
    if (data('go-page')) return { to: pagePath(data('go-page')) };
    if (data('quality-assessment')) {
        const target = ASSESSMENT_PATHS[data('quality-assessment')];
        return target ? { to: target } : null;
    }
    if (data('icd-assessment') !== undefined) return { to: ASSESSMENT_PATHS.icd };
    if (data('cdc-assessment') !== undefined) return { to: ASSESSMENT_PATHS.cdc };
    if (data('inp-assessment') !== undefined) return { to: ASSESSMENT_PATHS.inp };
    if (data('value-assessment') !== undefined || data('open-cyber-value') !== undefined) {
        return { to: ASSESSMENT_PATHS.value };
    }
    if (data('open-lal') !== undefined) return { to: pagePath('refLogAssessmentLifecycle') };
    return null;
}

/* ------------------------------------------------------------ conversion */

function collapseWhitespace(value) {
    return value.replace(/\s+/g, ' ');
}

function isBlockNode(child) {
    return Array.isArray(child) && BLOCK_TAGS.has(child[0]);
}

/**
 * Drops whitespace-only text nodes that a browser wouldn't render: at the
 * start/end of a container, next to a block-level sibling, or anywhere in
 * list/table structure.
 */
function tidyChildren(tag, rawChildren) {
    // Merge adjacent strings first, so a run of whitespace-only text nodes
    // (common around removed elements) is judged as one.
    const children = rawChildren.reduce((merged, child) => {
        if (typeof child === 'string' && typeof merged[merged.length - 1] === 'string') {
            merged[merged.length - 1] += child;
        } else {
            merged.push(child);
        }
        return merged;
    }, []);
    return children.filter((child, index) => {
        if (typeof child !== 'string' || child.trim() !== '') return true;
        if (NO_TEXT_CONTAINERS.has(tag)) return false;
        if (index === 0 || index === children.length - 1) return false;
        return !isBlockNode(children[index - 1]) && !isBlockNode(children[index + 1]);
    }).map((child) => (typeof child === 'string' && child.trim() === '' ? ' ' : child));
}

function convertAttributes(node, tag) {
    const props = {};
    const id = attr(node, 'id');
    if (id) props.id = id;

    const classes = (attr(node, 'class') || '').split(/\s+/).filter(Boolean);
    // A flow badge's tone (proceed / hold / stop ...) only means that on a badge.
    const tone = (name) => (classes.includes('flow-badge') ? BADGE_TONES[name] : undefined);
    const mapped = (name) => CLASS_MAP[name] || tone(name);
    const kept = [...new Set(classes.map(mapped).filter(Boolean))];
    classes.filter((name) => !mapped(name)).forEach((name) => tally('droppedClasses', name));
    if (kept.length) props.className = kept.join(' ');

    if (tag === 'th' || tag === 'td') {
        ['colspan', 'rowspan'].forEach((name) => {
            const value = attr(node, name);
            if (value && /^\d+$/.test(value) && value !== '1') props[REACT_ATTRIBUTE_NAMES[name]] = Number(value);
        });
        const scope = attr(node, 'scope');
        if (tag === 'th' && ['row', 'col', 'rowgroup', 'colgroup'].includes(scope)) props.scope = scope;
    }
    if (tag === 'ol') {
        const start = attr(node, 'start');
        if (start && /^\d+$/.test(start)) props.start = Number(start);
    }
    if (tag === 'abbr' || tag === 'span') {
        const title = attr(node, 'title');
        if (title) props.title = title;
    }
    if (tag === 'details' && attr(node, 'open') !== undefined) props.open = true;
    if (tag === 'time' && attr(node, 'datetime')) props.dateTime = attr(node, 'datetime');

    const ariaLabel = attr(node, 'aria-label');
    // A plain div has no role to name (aria-label is prohibited there), so a
    // div keeps its label only as a region, below.
    if (ariaLabel && ['nav', 'section', 'table', 'ul', 'ol', 'aside'].includes(tag)) props['aria-label'] = ariaLabel;
    // Scrollable table wrappers are keyboard-focusable regions upstream; keep that.
    if (tag === 'div' && attr(node, 'role') === 'region' && ariaLabel) {
        props['aria-label'] = ariaLabel;
        props.role = 'region';
        props.tabIndex = 0;
    }
    return props;
}

/** A link to `target`, keeping the source element's mapped class (e.g. a card that is a link). */
function linkElement(target, children, node) {
    const className = node ? convertAttributes(node, 'a').className : undefined;
    return ['a', className ? { ...target, className } : target, ...children];
}

function convertNode(node, ctx) {
    if (node.nodeName === '#text') {
        return ctx.pre ? node.value : collapseWhitespace(node.value);
    }
    if (node.nodeName === '#comment' || !node.tagName) return null;

    const tag = node.tagName;
    if (attr(node, 'hidden') !== undefined) return null;
    if (attr(node, 'aria-hidden') === 'true') return null;
    const calculatorNode = convertCalculatorNode(node, tag, () => convertNodeList(tag, node.childNodes || [], ctx));
    if (calculatorNode !== undefined) return calculatorNode;
    if (DROPPED_TAGS.has(tag)) {
        tally('droppedTags', tag);
        return null;
    }
    if ((attr(node, 'class') || '').split(/\s+/).some((name) => DROPPED_CLASSES.has(name))) return null;
    if (ctx.skip && ctx.skip(node)) return null;

    const childCtx = { ...ctx, pre: ctx.pre || tag === 'pre' };
    const convertChildren = () => convertNodeList(tag, node.childNodes || [], childCtx);

    if (tag === 'button') {
        const target = resolveAction(node);
        if (!target) {
            tally('droppedButtons', collapseWhitespace(textContent(node)).trim().slice(0, 60) || '(no label)');
            return null;
        }
        return linkElement(target, convertChildren(), node);
    }

    if (tag === 'a') {
        const children = convertChildren();
        const action = resolveAction(node);
        if (action) return linkElement(action, children, node);
        const href = attr(node, 'href') || '';
        if (/^(https?:|mailto:)/i.test(href)) return linkElement({ href }, children, node);
        if (href.startsWith('#') && href.length > 1) {
            const target = resolveHash(href);
            if (target) return linkElement(target, children, node);
        }
        tally('unresolvedLinks', href || '(empty)');
        return { unwrapped: children }; // keep the text, drop the dead link
    }

    if (!ALLOWED_TAGS.has(tag)) {
        tally('unwrappedTags', tag);
        return { unwrapped: convertChildren() };
    }

    const props = convertAttributes(node, tag);
    const children = convertChildren();
    // e.g. the empty paragraph a stray </p> leaves behind.
    if (tag === 'p' && children.length === 0) return null;

    const slotName = scriptPopulatedSlotName(node, tag, children);
    if (slotName) {
        tally('slots', `${slotName}`);
        return ['slot', { name: slotName }];
    }
    // A scroll wrapper around nothing but a slot is replaced by the slot: the
    // component rendered into it brings its own layout.
    if (children.length === 1 && Array.isArray(children[0]) && children[0][0] === 'slot' && tag === 'div') {
        return children[0];
    }

    // Props are omitted when empty: in this format the second item is props
    // only if it's a plain (non-array) object, so there's no ambiguity.
    return Object.keys(props).length ? [tag, props, ...children] : [tag, ...children];
}

function hasText(nodes) {
    return nodes.some((child) => (typeof child === 'string' ? child.trim() !== '' : Array.isArray(child) && child[0] !== 'slot' && hasText(child.slice(1))));
}

/**
 * Upstream fills some elements entirely from script: tables whose <tbody>
 * starts empty, and empty containers with an id (e.g. <div id="conceptGrid">).
 * Those become named slots, which the page component fills with its own
 * React implementation, so the surrounding static content keeps its order.
 */
function scriptPopulatedSlotName(node, tag, children) {
    if (tag === 'table') {
        const tbody = (node.childNodes || []).find((child) => child.tagName === 'tbody');
        const rows = tbody ? (tbody.childNodes || []).filter((child) => child.tagName === 'tr') : [];
        if (tbody && rows.length === 0) return attr(tbody, 'id') || attr(node, 'id') || 'table';
        return null;
    }
    const id = attr(node, 'id');
    if (!id || VOID_LIKE_TAGS.has(tag)) return null;
    // Live counters ("0 visible", "(0)") are always script-maintained, even
    // when their static markup holds a placeholder number.
    if (/Count$/.test(id)) return id;
    // Hints the script shows or hides next to controls this extraction drops.
    if (hasClass(node, 'calc-export-hint')) return id;
    if (hasText(children)) return null;
    return id;
}

/**
 * Converts sibling nodes into a child list. convertNode returns a string, an
 * element array ([tag, props, ...children]), null (dropped), or
 * { unwrapped: [...] } when an element is removed but its children kept, so
 * element arrays are never confused with lists of children.
 */
function convertNodeList(parentTag, nodes, ctx) {
    const children = [];
    nodes.forEach((child) => {
        const converted = convertNode(child, ctx);
        if (converted === null || converted === '') return;
        if (converted && !Array.isArray(converted) && typeof converted === 'object') {
            children.push(...converted.unwrapped);
        } else {
            children.push(converted);
        }
    });
    return tidyChildren(parentTag, children);
}

function convertChildNodes(nodes, ctx = {}) {
    return convertNodeList('div', nodes, ctx);
}

function plainText(value) {
    return collapseWhitespace(value).trim();
}

/* -------------------------------------------------------------- outputs */

function writeJson(relativePath, value) {
    const target = path.join(OUT_DIR, relativePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, `${JSON.stringify(value)}\n`);
    return fs.statSync(target).size;
}

// Upstream's own list of page "hero" (title block) classes (PAGE_HERO_SELECTOR).
const HERO_CLASSES = [
    'patterns-hero', 'reference-hero', 'catalogue-hero', 'assurance-hero', 'viability-hero', 'cmei-hero',
    'assessments-hero', 'info-hero',
];

function extractHero(heroNode) {
    if (!heroNode) return { eyebrow: '', title: '', summary: [] };
    const eyebrowNode = findFirst(heroNode, (n) => hasClass(n, 'eyebrow') || hasClass(n, 'info-kicker'));
    const titleNode = findFirst(heroNode, (n) => n.tagName === 'h2' || n.tagName === 'h1');
    // Paragraphs and notes (e.g. the S3 calculator's "planning tool, not a quote" notice).
    const summaryNodes = findAll(
        heroNode,
        (n) => (n.tagName === 'p' || hasClass(n, 'eccs-note')) && !hasClass(n, 'eyebrow') && textContent(n).trim() !== ''
    );
    return {
        eyebrow: eyebrowNode ? plainText(textContent(eyebrowNode)) : '',
        title: titleNode ? plainText(textContent(titleNode)) : '',
        summary: convertNodeList('div', summaryNodes, {}),
    };
}

function extractToc(navNode) {
    if (!navNode) return [];
    return findAll(navNode, (n) => n.tagName === 'a')
        .map((a) => ({ id: (attr(a, 'href') || '').replace(/^#/, ''), label: plainText(textContent(a)) }))
        .filter((entry) => entry.id && entry.label);
}

function extractArticles() {
    const articles = findAll(
        upstream.parseDocument(),
        (n) => n.tagName === 'article' && hasClass(n, 'eccs-reference')
    );
    const index = [];
    let totalBytes = 0;
    articles.forEach((article) => {
        const viewId = attr(article, 'id');
        const slug = ARTICLE_SLUG_BY_VIEW_ID[viewId];
        if (!slug) throw new Error(`Article #${viewId} has no REFERENCE_DETAILS entry.`);
        const heroNode = findFirst(article, (n) => hasClass(n, 'eccs-reference-hero'));
        const hero = extractHero(heroNode);
        const toc = extractToc(findFirst(heroNode || article, (n) => n.tagName === 'nav' && hasClass(n, 'eccs-anchor-nav')));
        const bodyNodes = (article.childNodes || []).filter(
            (n) => n !== heroNode && !(n.tagName === 'a' && hasClass(n, 'eccs-back'))
        );
        const body = convertChildNodes(bodyNodes);
        const record = { slug, title: hero.title, eyebrow: hero.eyebrow, summary: hero.summary, toc, body };
        totalBytes += writeJson(path.join('articles', `${slug}.json`), record);
        index.push({
            slug,
            title: hero.title,
            eyebrow: hero.eyebrow,
            summary: plainText(heroNode ? findAll(heroNode, (n) => n.tagName === 'p').map(textContent).join(' ') : ''),
            kind: /-conf$/.test(slug) ? 'conf' : 'framework',
            sections: toc.map((entry) => entry.label),
        });
    });
    index.sort((a, b) => a.title.localeCompare(b.title));
    writeJson('articles-index.json', index);
    console.log(`articles: ${articles.length} (${(totalBytes / 1024 / 1024).toFixed(2)} MB JSON)`);
}

/**
 * The app renders each page's title as its only <h2>, so if a page body has
 * its own h2s (e.g. one per panel), every heading in it moves down a level,
 * keeping the document outline valid.
 */
function demoteHeadingsBelowPageTitle(nodes) {
    const containsH2 = (list) => list.some((n) => Array.isArray(n) && (n[0] === 'h2' || containsH2(n.slice(1))));
    if (!containsH2(nodes)) return nodes;
    const demote = (node) => {
        if (!Array.isArray(node)) return node;
        const [tag, ...rest] = node;
        const match = /^h([1-6])$/.exec(tag);
        const newTag = match ? `h${Math.min(6, Number(match[1]) + 1)}` : tag;
        return [newTag, ...rest.map(demote)];
    };
    return nodes.map(demote);
}

function extractStaticPages() {
    Object.entries(STATIC_PAGES).forEach(([key, sectionId]) => {
        const section = upstream.getElementById(sectionId);
        if (!section) throw new Error(`Upstream page section #${sectionId} not found.`);
        // Only a title block that is a direct child is the page's own; pages
        // made of several panels have one per panel, which stay in the body.
        const heroNode = (section.childNodes || []).find((n) => HERO_CLASSES.some((name) => hasClass(n, name)));
        const hero = extractHero(heroNode);
        const bodyNodes = (section.childNodes || []).filter((n) => n !== heroNode);
        const body = demoteHeadingsBelowPageTitle(convertChildNodes(bodyNodes));
        const bytes = writeJson(path.join('pages', `${key}.json`), { key, ...hero, body });
        console.log(`page ${key}: ${(bytes / 1024).toFixed(1)} KB`);
    });
}

function extractPrompts() {
    const section = upstream.getElementById('promptLibraryPage');
    const order = findAll(section, (n) => n.tagName === 'button' && attr(n, 'data-prompt-target')).map((n) =>
        attr(n, 'data-prompt-target')
    );
    const cards = findAll(section, (n) => n.tagName === 'article' && hasClass(n, 'prompt-card'));
    const byId = new Map(
        cards.map((card) => {
            const id = attr(card, 'id');
            const heading = findFirst(card, (n) => n.tagName === 'h4');
            const description = findFirst(card, (n) => n.tagName === 'p');
            const body = findFirst(card, (n) => n.tagName === 'pre');
            return [
                id,
                {
                    slug: promptSlug(id),
                    title: heading ? plainText(textContent(heading)) : id,
                    description: description ? plainText(textContent(description)) : '',
                    prompt: body ? textContent(body).replace(/^\n/, '').replace(/\s+$/, '') : '',
                },
            ];
        })
    );
    const missing = order.filter((id) => !byId.has(id));
    if (missing.length) throw new Error(`Prompt menu references missing prompt cards: ${missing.join(', ')}`);
    const prompts = [...new Set([...order, ...byId.keys()])].map((id) => byId.get(id));
    const bytes = writeJson('prompts.json', prompts);
    console.log(`prompts: ${prompts.length} (${(bytes / 1024).toFixed(1)} KB)`);
}

function printReport() {
    const top = (bucket, n = 25) =>
        Object.entries(report[bucket])
            .sort((a, b) => b[1] - a[1])
            .slice(0, bucket === 'slots' ? 500 : n)
            .map(([k, v]) => `    ${v}\t${k}`)
            .join('\n');
    console.log('\nExtraction report (review when the upstream source changes):');
    ['slots', 'droppedTags', 'unwrappedTags', 'droppedButtons', 'unresolvedLinks', 'droppedClasses'].forEach((bucket) => {
        const total = Object.values(report[bucket]).reduce((s, v) => s + v, 0);
        console.log(`  ${bucket}: ${total}`);
        if (total) console.log(top(bucket));
    });
}

/**
 * Every setting row in the configuration-file articles, for the Configuration
 * files page's setting search (the upstream tool's buildConfigSettingIndex(),
 * which reads the same rows from its DOM): the article, its section, the
 * setting text and its description. Loaded only when someone searches.
 */
function extractConfigSettingIndex() {
    const clean = (text) => text.replace(/\s+/g, ' ').trim();
    const entries = [];
    const articles = findAll(
        upstream.parseDocument(),
        (n) => n.tagName === 'article' && hasClass(n, 'eccs-reference') && /ConfReferenceView$/.test(attr(n, 'id') || '')
    );
    articles.forEach((article) => {
        const slug = ARTICLE_SLUG_BY_VIEW_ID[attr(article, 'id')];
        const titleNode = findFirst(article, (n) => n.tagName === 'h2');
        const fileTitle = titleNode ? clean(textContent(titleNode)) : attr(article, 'id');
        const walk = (node, section) => {
            const here = hasClass(node, 'eccs-detail-section') ? node : section;
            if (node.tagName === 'table' && /\beccs-table\b/.test(attr(node, 'class') || '')) {
                const tbody = (node.childNodes || []).find((child) => child.tagName === 'tbody');
                (tbody ? tbody.childNodes || [] : [])
                    .filter((row) => row.tagName === 'tr')
                    .forEach((row) => {
                        const cells = (row.childNodes || []).filter((cell) => cell.tagName === 'td');
                        if (cells.length < 2) return;
                        const setting = clean(textContent(cells[0]));
                        if (!setting) return;
                        const specFirst = findFirst(cells[1], (n) => hasClass(n, 'spec-first'));
                        const more = findAll(cells[1], (n) => n.tagName === 'li' && findAll(cells[1], (m) => hasClass(m, 'spec-more')).some((list) => findFirst(list, (x) => x === n)));
                        const desc = clean(specFirst ? [textContent(specFirst), ...more.map(textContent)].join(' ') : textContent(cells[1]));
                        const heading = here ? findFirst(here, (n) => n.tagName === 'h3') : null;
                        entries.push({
                            slug,
                            file: fileTitle,
                            section: here ? attr(here, 'id') || '' : '',
                            sectionTitle: heading ? clean(textContent(heading)) : '',
                            setting,
                            desc,
                        });
                    });
                return;
            }
            (node.childNodes || []).forEach((child) => walk(child, here));
        };
        walk(article, null);
    });
    // Compact form: each section once, each row as [section index, setting, description].
    const sections = [];
    const sectionIndex = new Map();
    const rows = entries.map((entry) => {
        const key = [entry.slug, entry.file, entry.section, entry.sectionTitle];
        const id = key.join('\u0000');
        if (!sectionIndex.has(id)) {
            sectionIndex.set(id, sections.length);
            sections.push(key);
        }
        return [sectionIndex.get(id), entry.setting, entry.desc];
    });
    const bytes = writeJson('config-settings.json', { sections, rows });
    console.log(`config settings: ${rows.length} rows in ${sections.length} sections (${(bytes / 1024).toFixed(0)} KB)`);
}

function main() {
    fs.rmSync(OUT_DIR, { recursive: true, force: true });
    const doc = upstream.parseDocument();
    findAll(upstream.getElementById('s3CalcPage'), (n) => attr(n, 'data-s3c') !== undefined).forEach((n, index) => s3cFieldIndex.set(n, index));
    findAll(doc, (n) => n.tagName === 'article' && hasClass(n, 'eccs-reference')).forEach((article) => {
        indexElementIds(article, { kind: 'article', slug: ARTICLE_SLUG_BY_VIEW_ID[attr(article, 'id')] });
    });
    Object.entries(STATIC_PAGES).forEach(([key, sectionId]) => {
        indexElementIds(upstream.getElementById(sectionId), { kind: 'page', key });
    });
    extractArticles();
    extractStaticPages();
    extractPrompts();
    extractConfigSettingIndex();
    printReport();
}

main();
