import React, { lazy } from 'react';
import pagePaths from './routing/pagePaths.json';

export type PageKey = keyof typeof pagePaths;

export type NavGroupId =
    | 'assess'
    | 'patterns'
    | 'calculators'
    | 'taxonomies'
    | 'coverage'
    | 'splunkref'
    | 'framework';

export interface NavGroup {
    id: NavGroupId;
    label: string;
}

/** Sidebar groups, in display order (mirrors the upstream tool's main menu). */
export const navGroups: NavGroup[] = [
    { id: 'assess', label: 'Assess' },
    { id: 'patterns', label: 'Patterns & checks' },
    { id: 'calculators', label: 'Calculators' },
    { id: 'taxonomies', label: 'Taxonomies' },
    { id: 'coverage', label: 'Coverage & metrics' },
    { id: 'splunkref', label: 'Splunk reference' },
    { id: 'framework', label: 'Framework & methods' },
];

export interface AppRoute {
    key: PageKey;
    path: string;
    label: string;
    /** Sidebar group, or null for a top-level item. */
    group: NavGroupId | null;
    element: React.ComponentType;
    /** Additional route patterns rendered by the same page (e.g. detail views). */
    childPaths?: string[];
}

function route(
    key: PageKey,
    label: string,
    group: NavGroupId | null,
    element: React.ComponentType,
    childPaths?: string[]
): AppRoute {
    return { key, path: pagePaths[key], label, group, element, childPaths };
}

const HomePage = lazy(() => import('./pages/HomePage'));
const TaxonomyPage = lazy(() => import('./pages/TaxonomyPage'));
const SourceCataloguePage = lazy(() => import('./pages/SourceCataloguePage'));
const LoggingPatternsPage = lazy(() => import('./pages/LoggingPatternsPage'));
const HealthChecksPage = lazy(() => import('./pages/HealthChecksPage'));
const ConceptsPage = lazy(() => import('./pages/ConceptsPage'));
const ReferenceArticlesPage = lazy(() => import('./pages/ReferenceArticlesPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));

/**
 * Single source of truth for navigation: every entry is both a route and a
 * sidebar item, so a page can never be reachable from one but not the other.
 * Paths come from routing/pagePaths.json, which the content extractor also
 * uses to rewrite upstream cross-links.
 */
export const appRoutes: AppRoute[] = [
    route('info', 'Home', null, HomePage),
    route('patterns', 'Logging patterns', 'patterns', LoggingPatternsPage),
    route('catalogue', 'Data source catalogue', 'patterns', SourceCataloguePage),
    route('health', 'Health checks', 'patterns', HealthChecksPage),
    route('taxonomy', 'Onboard taxonomy', 'taxonomies', TaxonomyPage),
    route('reference', 'Reference articles', 'framework', ReferenceArticlesPage, ['/reference/:slug']),
    route('refConceptDefinitions', 'Concepts & definitions', 'framework', ConceptsPage),
    route('about', 'About', null, AboutPage),
];

/** Top-level items shown above the groups vs. after them. */
export const leadingRouteKeys: PageKey[] = ['info'];

/** The route that owns a URL path (exact match, or a child path below it). */
export function routeForPath(pathname: string): AppRoute | undefined {
    if (pathname === '/' || pathname === '') return appRoutes.find((r) => r.path === '/');
    return appRoutes.find(
        (r) => r.path !== '/' && (pathname === r.path || pathname.startsWith(`${r.path}/`))
    );
}
