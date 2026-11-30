/**
 * The component ports matrix grid: 52 components as both sources (rows) and
 * destinations (columns), with each populated cell's flow type and ports. Ported
 * from upstream's grid (initPortsMatrixPatternHighlighter, the TLS defaults
 * overlay, custom ports and the two exports) as pure functions over the data;
 * portsGrid.test.ts compares them with upstream's own grid code run on its markup.
 */
import portsJson from '../data/generated/ports-matrix.json';
import { loggingPatterns } from './loggingPatternService';
import { flowIdsForEdges, patternEdges, portFlows, topologyEdges, topologyLabels, topologyNotes } from './portsMatrixService';
import type { PortFlow } from './portsMatrixService';
import { toCsv } from '../utils/csv';

interface GridData {
    groups: string[];
    components: Array<{ name: string; group: number }>;
    cells: Array<[number, number, string, string[]]>;
    flowTypes: Array<{ type: string; label: string; title: string }>;
    tlsLegend: { items: Array<{ status: TlsStatus; description: string }>; note: string };
    tlsDefaults: Array<{ scenario: string; status: TlsStatus; source: string; pairs: Array<[string, string]> }>;
    tlsStatus: Record<TlsStatus, { label: string; statusText: string }>;
    overrideIntro: string;
}

export type TlsStatus = 'on' | 'cloud-only' | 'capable';

const { grid } = portsJson as unknown as { grid: GridData };

export const gridGroups = grid.groups;
export const gridComponents = grid.components;
export const { flowTypes, tlsLegend, tlsStatus, overrideIntro } = grid;

export interface GridCell {
    src: number;
    dst: number;
    /** Flow type code, e.g. "ING". */
    type: string;
    /** The cell's text, one entry per line. */
    lines: string[];
}

export const gridCells: GridCell[] = grid.cells.map(([src, dst, type, lines]) => ({ src, dst, type, lines }));
const cellByKey = new Map(gridCells.map((cell) => [`${cell.src}|${cell.dst}`, cell]));
export const cellAt = (src: number, dst: number): GridCell | undefined => cellByKey.get(`${src}|${dst}`);

const indexByName = new Map(gridComponents.map((c, i) => [c.name, i]));
const COUNT = gridComponents.length;
const all = () => gridComponents.map((_c, i) => i);
const nameOf = (i: number) => gridComponents[i].name;

/** The flow schema record behind a cell, if there is one. */
const flowByEdge = new Map(portFlows.map((flow) => [`${flow.srcComponent}|${flow.dstComponent}`, flow]));
export const flowForCell = (cell: GridCell): PortFlow | undefined => flowByEdge.get(`${nameOf(cell.src)}|${nameOf(cell.dst)}`);

/** The cell's text on one line, as upstream reads it ("ING 9997 (…) / …"). */
const cellText = (cell: GridCell, lines = cell.lines) => `${cell.type} ${lines.join(' / ')}`;

// ---------------------------------------------------------------------------
// Filters: a logging pattern, a validated topology, a component group or a
// component-name search, one at a time; "hide empty" applies to the full matrix.

export type GridFilter =
    | { kind: 'none' }
    | { kind: 'pattern'; id: string }
    | { kind: 'topology'; id: string }
    | { kind: 'group'; group: string }
    | { kind: 'search'; query: string };

export interface GridState {
    /** Visible rows (sources) and columns (destinations), by component index. */
    rows: number[];
    columns: number[];
    highlightedRows: number[];
    highlightedColumns: number[];
    /** [source, destination] cells of the selected pattern or topology. */
    highlightedCells: Array<[number, number]>;
    caption: string;
    /** "visible / total" components and flows. */
    stats: [string, string];
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function withStats(state: Omit<GridState, 'stats'>): GridState {
    const rows = new Set(state.rows);
    const columns = new Set(state.columns);
    const components = new Set([...state.rows, ...state.columns]);
    const flows = gridCells.filter((cell) => rows.has(cell.src) && columns.has(cell.dst)).length;
    return { ...state, stats: [`${components.size} / ${COUNT}`, `${flows} / ${gridCells.length}`] };
}

/** The full matrix, or without rows and columns that have no flow at all (each axis on its own). */
function fullMatrix(hideEmpty: boolean, caption: string): GridState {
    const rows = hideEmpty ? all().filter((i) => gridCells.some((c) => c.src === i)) : all();
    const columns = hideEmpty ? all().filter((i) => gridCells.some((c) => c.dst === i)) : all();
    return withStats({ rows, columns, highlightedRows: [], highlightedColumns: [], highlightedCells: [], caption });
}

/** Only the components in `edges`, with their cells highlighted (upstream highlightEdges). */
function highlightEdges(edges: Array<[string, string]>, describe: (cells: number, components: number) => string): GridState {
    const involved = new Set(edges.flat());
    const shown = all().filter((i) => involved.has(nameOf(i)));
    const highlightedCells = edges
        .filter(([src, dst]) => indexByName.has(src) && indexByName.has(dst))
        .map(([src, dst]) => [indexByName.get(src), indexByName.get(dst)] as [number, number]);
    return withStats({
        rows: shown,
        columns: shown,
        highlightedRows: shown,
        highlightedColumns: shown,
        highlightedCells,
        caption: describe(highlightedCells.length, involved.size),
    });
}

const flowIdNote = (edges: Array<[string, string]>) => {
    const ids = flowIdsForEdges(edges);
    return ids.length ? ` Flow IDs: ${ids.join(', ')}.` : '';
};

export const patternName = (id: string): string => loggingPatterns.find((row) => row['Pattern ID'] === id)?.Pattern ?? '';

export function gridState(filter: GridFilter, hideEmpty: boolean): GridState {
    if (filter.kind === 'pattern') {
        const edges = patternEdges[filter.id] || [];
        const name = patternName(filter.id);
        if (!edges.length) return fullMatrix(hideEmpty, name ? `No mapped flow for ${filter.id} yet.` : '');
        return highlightEdges(
            edges,
            (cells, components) =>
                `Highlighting ${plural(cells, 'flow')} across ${plural(components, 'component')} for ${filter.id}${name ? ` — ${name}` : ''} -- other rows/columns are hidden; use Clear filters to show the full matrix again.${flowIdNote(edges)}`
        );
    }
    if (filter.kind === 'topology') {
        const edges = topologyEdges[filter.id] || [];
        const label = topologyLabels[filter.id] || filter.id;
        if (!edges.length) return fullMatrix(hideEmpty, `No mapped flow for ${label} yet.`);
        const note = topologyNotes[filter.id] ? ` ${topologyNotes[filter.id]}` : '';
        return highlightEdges(
            edges,
            (cells, components) =>
                `Highlighting ${plural(cells, 'flow')} across ${plural(components, 'component')} for ${filter.id} — ${label} -- other rows/columns are hidden; use Clear filters to show the full matrix again.${note}${flowIdNote(edges)}`
        );
    }
    if (filter.kind === 'group') {
        const shown = all().filter((i) => gridGroups[gridComponents[i].group] === filter.group);
        return withStats({
            rows: shown,
            columns: shown,
            highlightedRows: [],
            highlightedColumns: [],
            highlightedCells: [],
            caption: `Showing ${plural(shown.length, 'component')} in the "${filter.group}" group -- use Clear filters to show the full matrix again.`,
        });
    }
    if (filter.kind === 'search' && filter.query.trim()) {
        // Comma-separated terms; a matching name brings in everything it has a flow with, either way.
        const terms = filter.query
            .split(',')
            .map((term) => term.trim().toLowerCase())
            .filter(Boolean);
        const matched = all().filter((i) => terms.some((term) => nameOf(i).toLowerCase().includes(term)));
        const query = filter.query.trim();
        if (!matched.length) return fullMatrix(false, `No component names match "${query}".`);
        const involved = new Set(matched);
        matched.forEach((i) =>
            gridCells.forEach((cell) => {
                if (cell.src === i) involved.add(cell.dst);
                if (cell.dst === i) involved.add(cell.src);
            })
        );
        const shown = all().filter((i) => involved.has(i));
        const extra = involved.size - matched.length;
        return withStats({
            rows: shown,
            columns: shown,
            highlightedRows: matched,
            highlightedColumns: matched,
            highlightedCells: [],
            caption: `Showing ${matched.length} matching component${matched.length === 1 ? '' : 's'} for "${query}" plus ${extra} connected component${extra === 1 ? '' : 's'} (${involved.size} total) -- clear the search to show the full matrix again.`,
        });
    }
    return fullMatrix(hideEmpty, '');
}

// ---------------------------------------------------------------------------
// TLS defaults overlay

export interface TlsBadge {
    status: TlsStatus;
    /** Where the status comes from and what it means. */
    title: string;
}

/** Ports encrypted by definition or by Splunk default, for cells no scenario covers. */
const PORT_ON_RULES: Array<{ pattern: RegExp; title: string }> = [
    {
        pattern: /\b443\b/,
        title: "TLS status (port definition): On -- port 443 is HTTPS, which is TLS by definition. If this cell also lists a non-443 port, that alternative isn't necessarily encrypted.",
    },
    {
        pattern: /\b8089\b/,
        title: "TLS status (Splunk default): On -- 8089 is splunkd's management/REST API port, which uses HTTPS by default (with Splunk's default certificate unless replaced). If this cell also lists a non-8089 port, that alternative isn't necessarily encrypted.",
    },
];

/** Each populated cell's TLS badges, keyed "source|destination" by index (upstream applyTLSOverlay). */
export const tlsBadges: Map<string, TlsBadge[]> = (() => {
    const badges = new Map<string, TlsBadge[]>();
    grid.tlsDefaults.forEach((group) =>
        group.pairs.forEach(([src, dst]) => {
            const s = indexByName.get(src);
            const d = indexByName.get(dst);
            if (s === undefined || d === undefined || !cellAt(s, d)) return;
            const source = group.source === 'splunk-tls-doc' ? 'Splunk TLS doc' : 'matrix-documented';
            const badge = { status: group.status, title: `TLS status (${source}, "${group.scenario}"): ${tlsStatus[group.status].statusText}` };
            // Each badge goes straight after the flow badge, so a later one comes first.
            badges.set(`${s}|${d}`, [badge, ...(badges.get(`${s}|${d}`) || [])]);
        })
    );
    gridCells.forEach((cell) => {
        const key = `${cell.src}|${cell.dst}`;
        if (badges.has(key)) return;
        // The original text: a custom management port still runs splunkd's HTTPS listener.
        const rule = PORT_ON_RULES.find((r) => r.pattern.test(cellText(cell)));
        if (rule) badges.set(key, [{ status: 'on', title: rule.title }]);
    });
    return badges;
})();

// ---------------------------------------------------------------------------
// Custom ports: listeners moved off Splunk's defaults, applied to flows into
// customer-run Splunk components (the Core Platform Roles group) only.

export interface PortOverrideDef {
    key: string;
    label: string;
    defaultPort: string;
    /** Further limits where the override applies. */
    appliesTo?: (src: string, dst: string) => boolean;
}

export const PORT_OVERRIDE_DEFS: PortOverrideDef[] = [
    { key: 'mgmt', label: 'Management / REST API (splunkd)', defaultPort: '8089' },
    { key: 's2s', label: 'Forwarding receiver (S2S)', defaultPort: '9997' },
    { key: 'hec', label: 'HTTP Event Collector', defaultPort: '8088' },
    { key: 'web', label: 'Splunk Web', defaultPort: '8000' },
    { key: 'kvstore', label: 'KV Store', defaultPort: '8191' },
    // 9887 also appears among the SHC replication ports, as an unrelated example.
    { key: 'idxRepl', label: 'Indexer cluster replication', defaultPort: '9887', appliesTo: (src, dst) => src === 'Indexer / IDX Peer' && dst === 'Indexer / IDX Peer' },
];

/** Custom port by override key. */
export type PortOverrides = Record<string, string>;

export const PORT_OVERRIDE_STORAGE_KEY = 'latch.portsMatrix.portOverrides.v1';

/** Fields that describe Splunk's own defaults rather than this environment's ports. */
const UNTOUCHED_FIELDS = new Set(['id', 'defaultPort', 'enabledByDefault']);

const CUSTOMER_MANAGED = new Set(gridComponents.filter((c) => gridGroups[c.group] === 'Core Platform Roles').map((c) => c.name));

/** A stored override list, keeping only valid ports that differ from the default (upstream loadPortOverrides). */
export function cleanPortOverrides(stored: unknown): PortOverrides {
    const clean: PortOverrides = {};
    if (!stored || typeof stored !== 'object') return clean;
    PORT_OVERRIDE_DEFS.forEach((def) => {
        const value = (stored as Record<string, unknown>)[def.key];
        if (typeof value === 'string' && /^\d{1,5}$/.test(value) && Number(value) >= 1 && Number(value) <= 65535 && String(Number(value)) !== def.defaultPort) {
            clean[def.key] = String(Number(value));
        }
    });
    return clean;
}

/** Whether a typed port is acceptable: blank (the default) or 1-65535. */
export const isValidPortInput = (raw: string): boolean => raw.trim() === '' || (/^\d+$/.test(raw.trim()) && Number(raw) >= 1 && Number(raw) <= 65535);

/** The overrides after typing `raw` for `key` (an invalid entry changes nothing). */
export function withPortInput(overrides: PortOverrides, key: string, raw: string): PortOverrides {
    const def = PORT_OVERRIDE_DEFS.find((d) => d.key === key);
    if (!def || !isValidPortInput(raw)) return overrides;
    const port = raw.trim() === '' ? '' : String(Number(raw.trim()));
    const next = { ...overrides };
    if (!port || port === def.defaultPort) delete next[key];
    else next[key] = port;
    return next;
}

/** [default, custom] port pairs in force for a flow. */
export function activePortOverrides(src: string, dst: string, overrides: PortOverrides): Array<[string, string]> {
    if (!CUSTOMER_MANAGED.has(dst)) return [];
    return PORT_OVERRIDE_DEFS.filter((def) => {
        const custom = overrides[def.key];
        return custom && custom !== def.defaultPort && (!def.appliesTo || def.appliesTo(src, dst));
    }).map((def) => [def.defaultPort, overrides[def.key]]);
}

/** Replaces whole-number default ports in one pass, so swapped ports can't chain. */
export function applyPortOverrides(text: string, pairs: Array<[string, string]>): string {
    if (!text || !pairs.length) return text;
    const map = new Map(pairs);
    const pattern = new RegExp(`\\b(${pairs.map(([from]) => from).join('|')})\\b`, 'g');
    return text.replace(pattern, (match) => map.get(match) ?? match);
}

/** A flow record as this environment's ports show it (upstream portsDisplayRecord). */
export function displayFlow(flow: PortFlow, overrides: PortOverrides): PortFlow {
    const pairs = activePortOverrides(flow.srcComponent, flow.dstComponent, overrides);
    if (!pairs.length) return flow;
    return Object.fromEntries(
        Object.entries(flow).map(([key, value]) => [key, typeof value === 'string' && !UNTOUCHED_FIELDS.has(key) ? applyPortOverrides(value, pairs) : value])
    ) as PortFlow;
}

/** The overrides a flow actually uses, e.g. "9997 → 19997" (upstream portOverrideSummary). */
export function portOverrideSummary(flow: PortFlow, overrides: PortOverrides): string {
    const text = Object.entries(flow)
        .filter(([key]) => !UNTOUCHED_FIELDS.has(key))
        .map(([, value]) => value)
        .join(' ');
    return activePortOverrides(flow.srcComponent, flow.dstComponent, overrides)
        .filter(([from]) => new RegExp(`\\b${from}\\b`).test(text))
        .map(([from, to]) => `${from} → ${to}`)
        .join(', ');
}

/** "Using Splunk defaults", or which custom ports are in force. */
export function overrideStatus(overrides: PortOverrides): string {
    const active = PORT_OVERRIDE_DEFS.filter((def) => overrides[def.key] && overrides[def.key] !== def.defaultPort);
    return active.length
        ? `${plural(active.length, 'custom port')} active: ${active.map((def) => `${def.defaultPort} → ${overrides[def.key]}`).join(', ')}`
        : 'Using Splunk defaults';
}

export interface DisplayedCell {
    lines: string[];
    /** The overrides that changed it ("9997 → 19997"), or empty. */
    overridden: string;
}

/** A cell's lines with custom ports applied. */
export function displayCell(cell: GridCell, overrides: PortOverrides): DisplayedCell {
    const pairs = activePortOverrides(nameOf(cell.src), nameOf(cell.dst), overrides);
    const lines = cell.lines.map((line) => applyPortOverrides(line, pairs));
    if (lines.every((line, i) => line === cell.lines[i])) return { lines: cell.lines, overridden: '' };
    const original = cellText(cell);
    const used = pairs.filter(([from]) => new RegExp(`\\b${from}\\b`).test(original));
    return { lines, overridden: used.map(([from, to]) => `${from} → ${to}`).join(', ') };
}

// ---------------------------------------------------------------------------
// Exports

const DASH = '—';

/**
 * The visible matrix as CSV, each flow cell prefixed with its flow id
 * (upstream exportVisiblePortsMatrix; TLS badges aren't part of the cell text).
 */
export function gridCsv(state: GridState, overrides: PortOverrides): string {
    const header = ['Source ↓ / Destination →', ...state.columns.map(nameOf)];
    const rows = state.rows.map((src) => [
        nameOf(src),
        ...state.columns.map((dst) => {
            const cell = cellAt(src, dst);
            if (!cell) return DASH;
            const text = cellText(cell, displayCell(cell, overrides).lines);
            const flow = flowForCell(cell);
            return flow ? `[${flow.id}] ${text}` : text;
        }),
    ]);
    return toCsv(header, rows);
}

export const GRID_CSV_FILE = 'Splunk-Ports-Matrix-Visible.csv';

/** What a firewall export covers: the selected pattern's or topology's own flows, else the visible ones. */
export function firewallScope(filter: GridFilter, state: GridState): { slug: string; context: string; flowIds: string[] } {
    if (filter.kind === 'pattern') {
        const name = patternName(filter.id);
        return { slug: filter.id, context: `${filter.id}${name ? ` — ${name}` : ''}`, flowIds: flowIdsForEdges(patternEdges[filter.id] || []) };
    }
    if (filter.kind === 'topology') {
        return {
            slug: filter.id.replace(/[^A-Za-z0-9-]+/g, '-'),
            context: `${filter.id} — ${topologyLabels[filter.id] || filter.id}`,
            flowIds: flowIdsForEdges(topologyEdges[filter.id] || []),
        };
    }
    const columns = new Set(state.columns);
    const flowIds = state.rows.flatMap((src) =>
        gridCells
            .filter((cell) => cell.src === src && columns.has(cell.dst))
            .sort((a, b) => a.dst - b.dst)
            .map((cell) => flowForCell(cell)?.id)
            .filter((id): id is string => Boolean(id))
    );
    return { slug: 'Visible', context: 'Flows visible in the Ports Matrix', flowIds };
}

const FIREWALL_COLUMNS = [
    'Rule #',
    'Flow ID',
    'Change context',
    'Source',
    'Source port',
    'Destination',
    'Destination port',
    'Protocol',
    'Application protocol',
    'Direction (initiator → listener)',
    'Return traffic',
    'TLS / encryption',
    'Purpose',
    'Rule text',
    'Custom port applied',
    'Taxonomy code',
];

const flowById = new Map(portFlows.map((flow) => [flow.id, flow]));

/** Firewall change-request rules for the scope, as CSV; null when there's no flow to export. */
export function firewallRulesCsv(filter: GridFilter, state: GridState, overrides: PortOverrides): { fileName: string; content: string; count: number } | null {
    const scope = firewallScope(filter, state);
    const flows = [...new Set(scope.flowIds)].map((id) => flowById.get(id)).filter((flow): flow is PortFlow => Boolean(flow));
    if (!flows.length) return null;
    const rows = flows.map((flow, index) => {
        const shown = displayFlow(flow, overrides);
        const applied = portOverrideSummary(flow, overrides);
        return [
            index + 1,
            flow.id,
            scope.context,
            shown.srcComponent,
            shown.srcPort,
            shown.dstComponent,
            shown.dstPort,
            shown.transport,
            shown.appProtocol,
            shown.fwDirection,
            shown.retRuleRequired,
            shown.encryption,
            shown.purpose,
            shown.firewallRule,
            applied ? `Yes (${applied})` : 'No',
            'TAX-03.02.06 Firewall Rule',
        ];
    });
    return { fileName: `Splunk-Firewall-Rules-${scope.slug}.csv`, content: toCsv(FIREWALL_COLUMNS, rows), count: flows.length };
}
