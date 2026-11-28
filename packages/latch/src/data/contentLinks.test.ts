/**
 * Integrity checks for the content extracted from the upstream tool
 * (scripts/extract-content.js): every internal link must resolve to a route
 * this app actually registers, and every `section` anchor must exist on the
 * page it points at. This catches both extraction regressions and links to
 * pages that haven't been ported.
 */
import fs from 'fs';
import path from 'path';
import { matchPath } from 'react-router-dom';

import { appRoutes } from '../routes';
import type { RichNode } from '../types/richContent';

const CONTENT_DIR = path.join(__dirname, 'generated', 'content');

// Route patterns that upstream content links to but that this app hasn't
// ported yet. Must shrink to empty: the test fails if an entry here is
// actually routable.
const NOT_YET_PORTED: string[] = [
    '/assessments',
    '/assessments/cdc',
    '/assessments/cyber-value',
    '/assessments/icd',
    '/assessments/inp',
    '/assessments/log-format-quality',
    '/assessments/timestamp-quality',
    '/assessment-methodologies',
    '/assurance',
    '/cli-commands',
    '/config-files',
    '/data-pipeline',
    '/framework-overview',
    '/log-assessment-lifecycle',
    '/monitoring-effectiveness',
    '/naming-convention',
    '/network-reference',
    '/object-taxonomy',
    '/onboarding-flow',
    '/pattern-advisor',
    '/ports-matrix',
    '/prompts',
    '/prompts/:slug',
    '/rest-api',
    '/roles',
    '/s3-calculator',
    '/sizing-calculator',
    '/standards-references',
    '/time-zones',
    '/viability',
];

interface LinkTarget {
    to: string;
    section?: string;
    source: string;
}

function readJson(file: string): unknown {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function collect(nodes: unknown, source: string, links: LinkTarget[], ids: Set<string>): void {
    if (!Array.isArray(nodes)) return;
    const [tag, maybeProps, ...rest] = nodes as unknown[];
    if (typeof tag === 'string') {
        const hasProps = typeof maybeProps === 'object' && maybeProps !== null && !Array.isArray(maybeProps);
        const props = (hasProps ? maybeProps : {}) as Record<string, unknown>;
        if (typeof props.id === 'string') ids.add(props.id);
        if (tag === 'a' && typeof props.to === 'string') {
            links.push({ to: props.to, section: props.section as string | undefined, source });
        }
        (hasProps ? rest : [maybeProps, ...rest]).forEach((child) => collect(child, source, links, ids));
        return;
    }
    (nodes as unknown[]).forEach((child) => collect(child, source, links, ids));
}

const links: LinkTarget[] = [];
const idsByRoute = new Map<string, Set<string>>();

const pagePathsByKey: Record<string, string> = readJson(
    path.join(__dirname, '..', 'routing', 'pagePaths.json')
) as Record<string, string>;

fs.readdirSync(path.join(CONTENT_DIR, 'articles')).forEach((file) => {
    const article = readJson(path.join(CONTENT_DIR, 'articles', file)) as { slug: string; body: RichNode[]; summary: RichNode[] };
    const ids = new Set<string>();
    collect([...article.summary, ...article.body], `article ${article.slug}`, links, ids);
    idsByRoute.set(`/reference/${article.slug}`, ids);
});

fs.readdirSync(path.join(CONTENT_DIR, 'pages')).forEach((file) => {
    const page = readJson(path.join(CONTENT_DIR, 'pages', file)) as { key: string; body: RichNode[]; summary: RichNode[] };
    const ids = new Set<string>();
    collect([...page.summary, ...page.body], `page ${page.key}`, links, ids);
    const route = pagePathsByKey[page.key];
    idsByRoute.set(route, new Set([...(idsByRoute.get(route) ?? []), ...ids]));
});

const articleSlugs = new Set(
    (readJson(path.join(CONTENT_DIR, 'articles-index.json')) as Array<{ slug: string }>).map((a) => a.slug)
);
const promptSlugs = new Set(
    (readJson(path.join(CONTENT_DIR, 'prompts.json')) as Array<{ slug: string }>).map((p) => p.slug)
);

function matchesAny(patterns: string[], to: string): boolean {
    return patterns.some((pattern) => matchPath({ path: pattern, end: true }, to) !== null);
}

function isRoutable(to: string): boolean {
    return appRoutes.some((route) => matchesAny([route.path, ...(route.childPaths ?? [])], to));
}

describe('extracted content links', () => {
    it('has internal links to check', () => {
        expect(links.length).toBeGreaterThan(100);
    });

    it('points every internal link at a registered route (or a known not-yet-ported one)', () => {
        const unexpected = [...new Set(links.map((link) => link.to))]
            .filter((to) => !isRoutable(to) && !matchesAny(NOT_YET_PORTED, to))
            .sort();
        expect(unexpected).toEqual([]);
    });

    it('lists no already-ported route as not yet ported', () => {
        const ported = NOT_YET_PORTED.filter((pattern) =>
            links.some((link) => matchPath({ path: pattern, end: true }, link.to) && isRoutable(link.to))
        );
        expect(ported).toEqual([]);
    });

    it('links only to reference articles and prompts that exist', () => {
        const missing = links
            .filter(
                (link) =>
                    (link.to.startsWith('/reference/') && !articleSlugs.has(link.to.slice('/reference/'.length))) ||
                    (link.to.startsWith('/prompts/') && !promptSlugs.has(link.to.slice('/prompts/'.length)))
            )
            .map((link) => `${link.source} -> ${link.to}`);
        expect(missing).toEqual([]);
    });

    it('anchors every section link to an element that exists on the target page', () => {
        const broken = links
            .filter((link) => link.section && idsByRoute.has(link.to))
            .filter((link) => !idsByRoute.get(link.to)?.has(link.section as string))
            .map((link) => `${link.source} -> ${link.to}?section=${link.section}`);
        expect(broken).toEqual([]);
    });
});
