/**
 * What search across all pages searches: upstream's search domains
 * (GLOBAL_SEARCH_DOMAINS), each mapped to this app's data and to the page
 * (with its own search or selection pre-set) a result opens. Loaded only
 * when search is first used, since it pulls in most of the app's data.
 */
import inputCoverageJson from '../data/generated/input-coverage.json';
import cisaQuestions from '../data/generated/cisa-questions.json';
import socMetrics from '../data/generated/soc-metrics.json';
import splunkPorts from '../data/generated/splunk-ports.json';
import searchPagesJson from '../data/generated/global-search-pages.json';
import pagePaths from '../routing/pagePaths.json';
import type { RichNode } from '../types/richContent';
import { richText } from '../components/RichContent';
import { frameworkConcepts } from './frameworkConceptService';
import { healthCheckRows } from './healthCheckService';
import { ROUTE_KEYS, journeyRoutes, phaseOf } from './journey';
import { lifecycle } from './lifecycleService';
import { loggingPatterns } from './loggingPatternService';
import { sotObjects } from './objectTaxonomyService';
import { roleRows } from './rolesService';
import { getEventTypesForSource, sourceCatalogue } from './sourceCatalogueService';
import { apiAtlas, apiEndpointRefs } from './splunkApiService';
import { loadStaticPage } from './staticContentService';
import { taxonomyNodes } from './taxonomyService';
import type { SearchDomain, SearchItem, SearchPage } from './globalSearch';

type Row = Record<string, string>;
const paths = pagePaths as Record<string, string>;

/** A route with query parameters, e.g. link('/health', { test: 'HC-1' }). */
export function link(path: string, params: Record<string, string> = {}): string {
    const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== '')).toString();
    return query ? `${path}?${query}` : path;
}

const join = (...values: unknown[]) => values.filter((value) => value !== undefined && value !== null && value !== '').join(' ');

/** Pages by name (and upstream's aliases). */
/** Pages that are a view of another page (upstream gives the sunbursts pages of their own). */
const PAGE_VIEWS: Record<string, string> = { taxSunburst: 'view=sunburst', sotSunburst: 'view=sunburst' };

export const searchPages: SearchPage[] = (searchPagesJson as Array<{ key: string; label: string; aliases?: string[] }>).map((page) => ({
    label: page.label,
    aliases: page.aliases,
    to: `${paths[page.key] ?? '/'}${PAGE_VIEWS[page.key] ? `?${PAGE_VIEWS[page.key]}` : ''}`,
}));

interface CoverageInput {
    label: string;
    tag: string;
    appName: string;
    sourcetype: string;
    fields?: Array<{ name: string; type?: string; description?: string }>;
}

const coverage = inputCoverageJson as unknown as {
    microsoft: { inputs: CoverageInput[] };
    aws: { schema: Row[] };
};

/** The domains built from data bundled with the app (synchronous). */
function dataDomains(): SearchDomain[] {
    return [
        {
            id: 'taxonomy',
            label: 'Onboard taxonomy',
            items: taxonomyNodes
                .filter((n) => n.nodeType === 'taxonomy')
                .map((n) => ({
                    title: n.term,
                    subtitle: n.displayCode || n.code,
                    snippet: n.definition || '',
                    text: join(n.code, n.displayCode, n.term, n.definition, n.domain),
                    to: link(paths.taxonomy, { code: n.code }),
                })),
        },
        {
            id: 'schema',
            label: 'Schema Explorer fields',
            items: coverage.microsoft.inputs.flatMap((input) =>
                (input.fields ?? []).map((field) => ({
                    title: field.name,
                    subtitle: `${input.appName} · ${input.label}`,
                    snippet: field.description || '',
                    text: join(field.name, input.label, input.appName, field.description, input.sourcetype),
                    to: link(paths.inputCoverage, { view: 'schema', q: field.name }),
                }))
            ),
        },
        {
            id: 'awsSchema',
            label: 'AWS schema fields',
            items: coverage.aws.schema.map((f) => ({
                title: f.name,
                subtitle: `${f.sourcetype} · ${f.category}`,
                snippet: f.description || '',
                text: join(f.sourcetype, f.category, f.name, f.description, f.cimModel, f.notes),
                to: link(paths.inputCoverage, { vendor: 'aws', view: 'schema', q: f.name }),
            })),
        },
        {
            id: 'splunkApi',
            label: 'Splunk API',
            items: apiAtlas.endpoints.map((e) => {
                const refs = apiEndpointRefs(e);
                return {
                    title: refs[0] || e.description,
                    subtitle: `${e.component_name} · ${e.group}`,
                    snippet: e.description || '',
                    text: join(...refs, e.description, e.group, e.component_name),
                    to: link(paths.splunkApi, { q: refs[0] || e.description }),
                };
            }),
        },
        {
            id: 'roles',
            label: 'Roles',
            items: roleRows.map((r) => ({
                title: `${r.Role} — ${r.Capability}`,
                subtitle: r.Platform,
                snippet: r['What it lets you do'] || '',
                text: join(r.Role, r.Platform, r.Capability, r['What it lets you do'], r['Source / Notes']),
                to: link(paths.refRoles, { role: r.Role, capability: r.Capability }),
            })),
        },
        {
            id: 'questions',
            label: 'Questions',
            items: (cisaQuestions as Row[]).map((q) => ({
                title: q.Question,
                subtitle: q.Section,
                snippet: q.Taxonomy || '',
                text: join(q.Question, q.Section, q.Taxonomy, q['Onboarding Phase']),
                to: link(paths.refQuestions, { q: q.Question }),
            })),
        },
        {
            id: 'patterns',
            label: 'Logging patterns',
            items: loggingPatterns.map((p) => ({
                title: p.Pattern,
                subtitle: p['Pattern ID'],
                snippet: p['Source data'] || '',
                text: join(p['Pattern ID'], p.Pattern, p['Source data'], p.Category, p.Transport, p.Destination),
                to: link(paths.patterns, { q: p['Pattern ID'] }),
            })),
        },
        {
            id: 'health',
            label: 'Health checks',
            items: healthCheckRows.map((h) => ({
                title: h.testName,
                subtitle: h.testId,
                snippet: h.testDescription || '',
                text: join(h.testId, h.testName, h.testDescription, h.category, h.inputType),
                to: link(paths.health, { test: h.testId }),
            })),
        },
        {
            id: 'metrics',
            label: 'SOC metrics',
            items: (socMetrics as Row[]).map((m) => ({
                title: m.Metric,
                subtitle: m.Domain,
                snippet: m.description || '',
                text: join(m.Metric, m.Domain, m.description, m['What it measures']),
                to: link(paths.metrics, { q: m.Metric }),
            })),
        },
        {
            id: 'ports',
            label: 'Splunk ports',
            items: (splunkPorts as Row[]).map((p) => ({
                title: `${p.Product} · ${p.Component}`,
                subtitle: `Port ${p['Port(s)']}`,
                snippet: p.Description || '',
                text: join(p.Product, p.Component, p['Port(s)'], p.Type, p.Description),
                to: link(paths.refNetworkReference, { view: 'ports', q: p.Component }),
            })),
        },
        {
            id: 'catalogue',
            label: 'Data source catalogue',
            items: sourceCatalogue.map((r) => ({
                title: r.dataSource,
                subtitle: r.category,
                snippet: r.useCases || '',
                text: join(
                    r.sourceId,
                    r.dataSource,
                    r.category,
                    r.subCategory,
                    r.expectedEvents,
                    r.useCases,
                    r.priority,
                    r.exampleTechnologies,
                    r.coverageState,
                    r.assuranceState,
                    r.note,
                    ...getEventTypesForSource(r.sourceId).flatMap((e) => Object.values(e as unknown as Record<string, unknown>))
                ),
                to: link(paths.catalogue, { q: r.dataSource }),
            })),
        },
        {
            id: 'concepts',
            label: 'Concepts & definitions',
            items: frameworkConcepts.map((c) => ({
                title: c.term,
                subtitle: c.category,
                snippet: c.definition || '',
                text: join(c.term, c.category, c.definition, c.example),
                to: link(paths.refConceptDefinitions, { q: c.term }),
            })),
        },
        {
            id: 'lifecycle',
            label: 'Log assessment lifecycle',
            items: [
                ...lifecycle.layers.map((l) => ({
                    title: `${l.num} · ${l.title}`,
                    subtitle: 'Lifecycle layer',
                    snippet: l.text,
                    text: join(l.title, l.text, ...l.stages, ...l.outputs, ...lifecycle.rows.filter((r) => r.layer === l.id).flatMap((r) => r.terms)),
                    to: link(paths.refLogAssessmentLifecycle, { item: `layer:${l.id}` }),
                })),
                ...lifecycle.domains.map((d) => ({
                    title: d.name,
                    subtitle: `Assessment domain${d.unnumbered ? '' : ` ${d.n}`} · Stage 3`,
                    snippet: d.checks.join(', '),
                    text: join(d.name, ...d.checks),
                    to: link(paths.refLogAssessmentLifecycle, { item: `domain:${d.n}` }),
                })),
            ],
        },
        {
            id: 'journey',
            label: 'Onboarding & detection journeys',
            items: ROUTE_KEYS.flatMap((route) =>
                journeyRoutes[route].items.map((item) => ({
                    title: `${item.type === 'gate' ? '◆ ' : ''}${item.name}`,
                    subtitle: `${journeyRoutes[route].label} · ${phaseOf(journeyRoutes[route], item).label}`,
                    snippet: (item.paragraphs?.[0] || (item.outcomes || []).map((o) => `${o.badge}: ${o.text}`).join(' · ')).slice(0, 140),
                    text: join(item.name, item.title || '', ...item.tags, ...(item.states || []), ...(item.paragraphs || []), ...(item.outcomes || []).map((o) => o.text)),
                    to: link(paths.onboarding, route === 'onboarding' ? { step: item.id } : { route, step: item.id }),
                }))
            ),
        },
        {
            id: 'sot',
            label: 'Splunk object taxonomy',
            items: sotObjects.map((o) => ({
                title: o.name,
                subtitle: o.sotCode || o.domain,
                snippet: o.def || '',
                text: join(o.name, o.domain, o.type, o.scope, o.def, o.notes, o.sotCode, o.instanceId),
                to: link(paths.objectTaxonomy, { object: o.name }),
            })),
        },
    ];
}

/* ---------- domains read from the extracted page content ---------- */

function parts(node: RichNode): { tag: string; props: Record<string, unknown>; children: RichNode[] } | null {
    if (!Array.isArray(node)) return null;
    const [tag, maybeProps, ...rest] = node as [string, ...unknown[]];
    const hasProps = typeof maybeProps === 'object' && maybeProps !== null && !Array.isArray(maybeProps);
    return {
        tag,
        props: hasProps ? (maybeProps as Record<string, unknown>) : {},
        children: (hasProps ? rest : [maybeProps, ...rest]).filter((child) => child !== undefined) as RichNode[],
    };
}

function findAll(nodes: RichNode[], predicate: (tag: string, props: Record<string, unknown>) => boolean, found: RichNode[][] = []): RichNode[][] {
    nodes.forEach((node) => {
        const p = parts(node);
        if (!p) return;
        if (predicate(p.tag, p.props)) found.push(p.children);
        findAll(p.children, predicate, found);
    });
    return found;
}

const firstText = (children: RichNode[], tags: string[]) => {
    const match = children.map(parts).find((p) => p && tags.includes(p.tag));
    return match ? richText(match.children) : '';
};

/** The reference cards on a static page (method, standards and framework index cards). */
async function cardDomain(id: string, label: string, pageKey: string, withCode = false): Promise<SearchDomain> {
    const page = await loadStaticPage(pageKey);
    const cards = findAll(page.body, (_tag, props) => /\brc-card\b/.test(String(props.className ?? '')));
    return {
        id,
        label,
        items: cards.map((children) => {
            const title = firstText(children, ['h3', 'h4', 'h5']);
            const code = withCode ? firstText(children, ['span']) : '';
            return {
                title: code ? `${code} — ${title}` : title,
                subtitle: '',
                snippet: firstText(children, ['p']),
                text: richText(children),
                to: link(paths[pageKey], { highlight: title }),
            };
        }),
    };
}

/** The CLI commands table: command, objects and examples. */
async function cliDomain(): Promise<SearchDomain> {
    const page = await loadStaticPage('refSplunkBin');
    const rows = findAll(page.body, (tag) => tag === 'tr').filter((cells) => cells.map(parts).some((c) => c?.tag === 'td'));
    return {
        id: 'splunkbin',
        label: 'Splunk bin CLI commands',
        items: rows.map((cells) => {
            const [command = '', objects = '', examples = ''] = cells.map((cell) => richText(parts(cell)?.children ?? []));
            return {
                title: command,
                subtitle: objects,
                snippet: examples.replace(/\s+/g, ' ').trim().slice(0, 140),
                text: join(command, objects, examples),
                // Opens the page at the command's row.
                to: link(paths.refSplunkBin, { command }),
            };
        }),
    };
}

async function promptDomain(): Promise<SearchDomain> {
    const { default: prompts } = await import('../data/generated/content/prompts.json');
    return {
        id: 'prompts',
        label: 'Prompt library',
        items: (prompts as Array<{ slug: string; title: string; description?: string }>).map((p) => ({
            title: p.title,
            subtitle: '',
            snippet: '',
            text: join(p.title, p.description),
            to: `${paths.prompts}/${p.slug}`,
        })),
    };
}

/** The setting index of the configuration-file reference (large: loaded separately). */
export async function configSettingDomain(): Promise<SearchDomain> {
    const { loadConfigSettingIndex } = await import('./configSettingService');
    const entries = await loadConfigSettingIndex();
    return {
        id: 'config',
        label: 'Configuration file reference',
        items: entries.map(
            (e): SearchItem => ({
                title: e.setting,
                subtitle: e.file + (e.sectionTitle ? ` — ${e.sectionTitle}` : ''),
                snippet: e.desc || '',
                text: join(e.setting, e.desc, e.file, e.sectionTitle),
                to: link(`/reference/${e.slug}`, { section: e.section }),
            })
        ),
    };
}

/**
 * Every domain, in upstream's order. `extra` domains that load more slowly
 * (the configuration settings) are merged in by the caller when ready.
 */
export async function loadSearchDomains(): Promise<SearchDomain[]> {
    const [methods, standards, cli, cmei, prompts] = await Promise.all([
        cardDomain('assessmentMethods', 'Assessment methodologies', 'refAssessmentMethods'),
        cardDomain('standards', 'Standards & references', 'refStandardsReferences'),
        cliDomain(),
        cardDomain('cmei', 'Framework indices', 'cmei', true),
        promptDomain(),
    ]);
    const data = dataDomains();
    const byId = (id: string) => data.find((d) => d.id === id) as SearchDomain;
    return [
        byId('taxonomy'),
        byId('schema'),
        byId('awsSchema'),
        byId('splunkApi'),
        byId('roles'),
        byId('questions'),
        byId('patterns'),
        byId('health'),
        byId('metrics'),
        byId('ports'),
        byId('catalogue'),
        byId('concepts'),
        methods,
        standards,
        byId('lifecycle'),
        byId('journey'),
        cli,
        cmei,
        prompts,
        byId('sot'),
    ];
}
