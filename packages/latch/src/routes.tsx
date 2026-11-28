import React, { lazy } from 'react';
import pagePaths from './routing/pagePaths.json';
import type { RowFilterConfig } from './pages/StaticContentPage';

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

/** A page that renders extracted static content (see pages/StaticContentPage). */
function staticPage(pageKey: PageKey, rowFilter?: RowFilterConfig): React.ComponentType {
    return lazy(() =>
        import('./pages/StaticContentPage').then((module) => ({
            default: function BoundStaticContentPage() {
                return <module.default pageKey={pageKey} rowFilter={rowFilter} />;
            },
        }))
    );
}

const HomePage = lazy(() => import('./pages/HomePage'));
const TaxonomyPage = lazy(() => import('./pages/TaxonomyPage'));
const SourceCataloguePage = lazy(() => import('./pages/SourceCataloguePage'));
const LoggingPatternsPage = lazy(() => import('./pages/LoggingPatternsPage'));
const HealthChecksPage = lazy(() => import('./pages/HealthChecksPage'));
const ConceptsPage = lazy(() => import('./pages/ConceptsPage'));
const ReferenceArticlesPage = lazy(() => import('./pages/ReferenceArticlesPage'));
const PromptLibraryPage = lazy(() => import('./pages/PromptLibraryPage'));
const NetworkReferencePage = lazy(() => import('./pages/NetworkReferencePage'));
const RestApiPage = lazy(() => import('./pages/RestApiPage'));
const CisaQuestionsPage = lazy(() => import('./pages/CisaQuestionsPage'));
const SocMetricsPage = lazy(() => import('./pages/SocMetricsPage'));
const RolesPage = lazy(() => import('./pages/RolesPage'));
const ObjectTaxonomyPage = lazy(() => import('./pages/ObjectTaxonomyPage'));
const AssurancePage = lazy(() => import('./pages/AssurancePage'));
const ViabilityPage = lazy(() => import('./pages/ViabilityPage'));
const ConfigFilesPage = lazy(() => import('./pages/ConfigFilesPage'));
const PortsMatrixPage = lazy(() => import('./pages/PortsMatrixPage'));
const LifecyclePage = lazy(() => import('./pages/LifecyclePage'));
const OnboardingFlowPage = lazy(() => import('./pages/OnboardingFlowPage'));
const PatternAdvisorPage = lazy(() => import('./pages/PatternAdvisorPage'));
const SizingCalculatorPage = lazy(() => import('./pages/SizingCalculatorPage'));
const AssessmentsPage = lazy(() => import('./pages/AssessmentsPage'));
const InputCoveragePage = lazy(() => import('./pages/InputCoveragePage'));
const S3CalculatorPage = lazy(() => import('./pages/S3CalculatorPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));

/**
 * Single source of truth for navigation: every entry is both a route and a
 * sidebar item, so a page can never be reachable from one but not the other.
 * Paths come from routing/pagePaths.json, which the content extractor also
 * uses to rewrite upstream cross-links.
 */
export const appRoutes: AppRoute[] = [
    route('info', 'Home', null, HomePage),

    route('viability', 'Viability assessment', 'assess', ViabilityPage),
    route('assessments', 'Assessment hub', 'assess', AssessmentsPage, ['/assessments/:id']),
    route('assurance', 'Data source assurance', 'assess', AssurancePage),
    route('onboarding', 'Onboarding flow', 'assess', OnboardingFlowPage),

    route('refLoggingPatternAdvisor', 'Logging pattern advisor', 'patterns', PatternAdvisorPage),
    route('patterns', 'Logging patterns', 'patterns', LoggingPatternsPage),
    route('catalogue', 'Data source catalogue', 'patterns', SourceCataloguePage),
    route('health', 'Health checks', 'patterns', HealthChecksPage),

    route('sizing', 'Index sizing', 'calculators', SizingCalculatorPage),
    route('s3calc', 'S3 & Federated Search cost', 'calculators', S3CalculatorPage),

    route('taxonomy', 'Onboard taxonomy', 'taxonomies', TaxonomyPage),
    route('objectTaxonomy', 'Splunk object taxonomy', 'taxonomies', ObjectTaxonomyPage),

    route('inputCoverage', 'Input coverage', 'coverage', InputCoveragePage),
    route('metrics', 'SOC metrics', 'coverage', SocMetricsPage),

    route('refConfigFileReferences', 'Configuration files', 'splunkref', ConfigFilesPage),
    route(
        'dataPipeline',
        'Data pipeline',
        'splunkref',
        staticPage('dataPipeline', {
            label: 'Search pipeline stages',
            placeholder: 'Search stages, queues and settings',
            noun: 'stages',
        })
    ),
    route('refNetworkReference', 'Splunk ports & flows', 'splunkref', NetworkReferencePage),
    route('portsMatrix', 'Component ports matrix', 'splunkref', PortsMatrixPage),
    route('refRoles', 'Roles & capabilities', 'splunkref', RolesPage),
    route('splunkApi', 'REST API', 'splunkref', RestApiPage),
    route(
        'refSplunkBin',
        'CLI commands',
        'splunkref',
        staticPage('refSplunkBin', {
            label: 'Search CLI commands',
            placeholder: 'Find a command, object or example',
            noun: 'commands',
        })
    ),
    route('refSplunkTimezone', 'Time zones', 'splunkref', staticPage('refSplunkTimezone')),

    route('reference', 'Reference articles', 'framework', ReferenceArticlesPage, ['/reference/:slug']),
    route('cmei', 'Monitoring effectiveness framework', 'framework', staticPage('cmei')),
    route('refFrameworkOverview', 'Framework overview', 'framework', staticPage('refFrameworkOverview')),
    route('refAssessmentMethods', 'Assessment methodologies', 'framework', staticPage('refAssessmentMethods')),
    route('refLogAssessmentLifecycle', 'Log assessment lifecycle', 'framework', LifecyclePage),
    route('refConceptDefinitions', 'Concepts & definitions', 'framework', ConceptsPage),
    route('refNamingConvention', 'Naming convention', 'framework', staticPage('refNamingConvention')),
    route('refStandardsReferences', 'Standards & references', 'framework', staticPage('refStandardsReferences')),
    route('prompts', 'Prompt library', 'framework', PromptLibraryPage, ['/prompts/:slug']),
    route('refQuestions', 'CISA logging questions', 'framework', CisaQuestionsPage),

    route('externalTools', 'Companion tools', null, staticPage('externalTools')),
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
