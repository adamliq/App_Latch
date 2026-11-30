/**
 * The onboarding flow's journey map: the log source onboarding journey and
 * the detection lifecycle as routes of stages and decision gates (with
 * outcomes, go / no-go checklists and loop-backs), and the tracker that
 * records where each log source or detection is on its route. Ported from
 * upstream (onboardingJourneyModel's output, onboardingJourneyMatches and the
 * journeyTracker* functions); journey.test.ts checks them against upstream.
 */
import journeyJson from '../data/generated/onboarding-journey.json';

export type RouteKey = 'onboarding' | 'detection';
export const ROUTE_KEYS: RouteKey[] = ['onboarding', 'detection'];

export interface JourneyPhase {
    letter: string;
    short: string;
    label: string;
    /** Band background and tab (text) colours. */
    color: string;
    tab: string;
}

export interface JourneyLink {
    from: string;
    to: string;
    dir: 'in' | 'out';
    title: string;
    text: string;
}

export interface GateOutcome {
    tone: 'proceed' | 'hold' | 'stop';
    badge: string;
    text: string;
    states: string[];
    /** The step it loops back to, if any. */
    to: string;
}

export interface JourneyItem {
    type: 'stage' | 'gate';
    id: string;
    /** Phase letter. */
    phase: string;
    name: string;
    tags: string[];
    links: JourneyLink[];
    // Stages
    branch?: boolean;
    title?: string;
    states?: string[];
    lifecycle?: string[];
    sideStates?: string[];
    paragraphs?: string[];
    actions?: Array<{ label: string; detail: string }>;
    feeds?: Array<{ title: string; text: string; tags: string[] }>;
    // Gates
    after?: string;
    outcomes?: GateOutcome[];
    checklist?: Array<{ tier: string; items: string[] }>;
}

export interface JourneyLoop {
    gate?: string;
    from: string;
    to: string;
    tone: 'cycle' | 'hold' | 'expire';
    label?: string;
    states?: string[];
}

export interface JourneyRoute {
    key: RouteKey;
    label: string;
    /** Route line colour and layout constants for the map. */
    line: string;
    W: number;
    X: number;
    pillRight: number;
    stopX: number;
    laneX: number;
    sideRight: boolean;
    stateCode: string;
    railX?: number;
    phases: JourneyPhase[];
    items: JourneyItem[];
    loops: JourneyLoop[];
    links: JourneyLink[];
    byId: Map<string, JourneyItem>;
}

interface JourneyData {
    routes: Record<RouteKey, Omit<JourneyRoute, 'key' | 'byId'>>;
    stateColors: Record<string, string>;
    trackerStates: Record<RouteKey, string[]>;
    lifecycleLayers: Record<string, string[]>;
}

const data = journeyJson as unknown as JourneyData;

export const journeyRoutes: Record<RouteKey, JourneyRoute> = Object.fromEntries(
    ROUTE_KEYS.map((key) => {
        const route = data.routes[key];
        return [key, { ...route, key, byId: new Map(route.items.map((item) => [item.id, item])) }];
    })
) as Record<RouteKey, JourneyRoute>;

export const STATE_COLORS = data.stateColors;
export const TRACKER_STATES = data.trackerStates;
/** Log assessment lifecycle layers and the onboarding steps they cover. */
export const LIFECYCLE_LAYER_STEPS = data.lifecycleLayers;

export const isRouteKey = (value: unknown): value is RouteKey => value === 'onboarding' || value === 'detection';

export const phaseOf = (route: JourneyRoute, item: JourneyItem): JourneyPhase => route.phases.find((p) => p.letter === item.phase) ?? route.phases[0];

/** Whether an item's name, title, TAX codes, states, text or outcomes contain the query. */
export function itemMatches(item: JourneyItem, query: string): boolean {
    if (!query) return true;
    const hay = [item.name, item.title || '', ...(item.tags || []), ...(item.states || []), ...(item.paragraphs || []), ...(item.outcomes || []).map((o) => o.text)]
        .join(' ')
        .toLowerCase();
    return hay.includes(query.toLowerCase());
}

/** The map's layers, each switchable. */
export interface JourneyShow {
    loops: boolean;
    stops: boolean;
    branch: boolean;
    links: boolean;
    feeds: boolean;
    states: boolean;
    tracked: boolean;
}

export const SHOW_ALL: JourneyShow = { loops: true, stops: true, branch: true, links: true, feeds: true, states: true, tracked: true };

/** The route's items, without the post-go-live branch when it's hidden. */
export const visibleItems = (route: JourneyRoute, show: JourneyShow): JourneyItem[] => route.items.filter((i) => show.branch || !i.branch);

// ---------------------------------------------------------------------------
// The tracker

export interface TrackedItem {
    id: string;
    name: string;
    route: RouteKey;
    step: string;
    state: string;
    notes: string;
    /** yyyy-mm-dd */
    updated: string;
    /** Go / no-go checklist ticks by gate: "s0" (standard tier, item 0), "e2" (enhanced tier, item 2). */
    checks: Record<string, string[]>;
}

export const TRACKER_STORAGE_KEY = 'latch.journey.tracker.v1';

/** Only well-formed ticks (upstream journeyTrackerCleanChecks). */
export function cleanChecks(checks: unknown): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    if (checks && typeof checks === 'object' && !Array.isArray(checks)) {
        Object.entries(checks as Record<string, unknown>).forEach(([gate, keys]) => {
            if (Array.isArray(keys)) {
                const ok = [...new Set(keys.filter((k): k is string => typeof k === 'string' && /^[se]\d{1,2}$/.test(k)))];
                if (ok.length) out[gate] = ok;
            }
        });
    }
    return out;
}

/** Saved tracked items, keeping only well-formed ones (upstream journeyTrackerLoad). */
export function restoreTracker(stored: unknown): TrackedItem[] {
    if (!Array.isArray(stored)) return [];
    return stored
        .filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string' && typeof t.step === 'string' && isRouteKey(t.route))
        .map((t) => ({
            id: t.id,
            name: t.name,
            route: t.route,
            step: t.step,
            state: String(t.state || ''),
            notes: String(t.notes || ''),
            updated: String(t.updated || ''),
            checks: cleanChecks(t.checks),
        }));
}

/** The state a step implies: the last lifecycle state named on a stage at or before it. */
export function defaultState(route: RouteKey, step: string): string {
    const { items } = journeyRoutes[route];
    const upto = items.slice(0, Math.max(0, items.findIndex((i) => i.id === step)) + 1);
    const named = upto.flatMap((i) => i.lifecycle || []).filter((s) => TRACKER_STATES[route].includes(s));
    return named.pop() || TRACKER_STATES[route][0];
}

/** The gate whose checklist an item is working through: the gate it's at, or the one deciding its stage. */
export function trackedGate(t: TrackedItem): JourneyItem | null {
    const route = journeyRoutes[t.route];
    const item = route?.byId.get(t.step);
    const gate = item?.type === 'gate' ? item : route?.byId.get(`gate-${t.step}`);
    return gate && gate.checklist?.length ? gate : null;
}

export const checklistKey = (tier: string): string => (tier === 'enhanced' ? 'e' : 's');

/** Standard-tier progress at the item's gate. */
export function trackedProgress(t: TrackedItem): { gate: JourneyItem; done: number; total: number } | null {
    const gate = trackedGate(t);
    const standard = gate?.checklist?.find((c) => c.tier !== 'enhanced');
    if (!gate || !standard) return null;
    const ticked = new Set(t.checks?.[gate.id] || []);
    return { gate, done: standard.items.filter((_x, i) => ticked.has(`s${i}`)).length, total: standard.items.length };
}

export const trackedAt = (tracker: TrackedItem[], route: RouteKey, step: string): TrackedItem[] => tracker.filter((t) => t.route === route && t.step === step);

export const stepName = (route: RouteKey, step: string): string => journeyRoutes[route]?.byId.get(step)?.name || step;

export const newTrackedId = (): string => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const today = (): string => new Date().toISOString().slice(0, 10);

/**
 * The tracker as CSV. A leading ' stops a spreadsheet treating text such as
 * "=cmd" as a formula; import removes it.
 */
export function trackerCsv(tracker: TrackedItem[]): string {
    const quote = (v: string) => {
        let x = String(v);
        if (/^[=+\-@\t\r]/.test(x)) x = `'${x}`;
        return /[",\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x;
    };
    const checks = (t: TrackedItem) =>
        Object.entries(t.checks || {})
            .map(([gate, keys]) => `${gate}:${keys.join(' ')}`)
            .join('; ');
    return [
        'name,route,step,step_name,state,notes,updated,checklist',
        ...tracker.map((t) => [t.name, t.route, t.step, stepName(t.route, t.step), t.state, t.notes || '', t.updated, checks(t)].map(quote).join(',')),
    ].join('\n');
}

/** CSV rows (blank rows dropped). */
export function parseTrackerCsv(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let quoted = false;
    for (let i = 0; i < text.length; i += 1) {
        const c = text[i];
        if (quoted) {
            if (c === '"' && text[i + 1] === '"') {
                field += '"';
                i += 1;
            } else if (c === '"') quoted = false;
            else field += c;
        } else if (c === '"') quoted = true;
        else if (c === ',') {
            row.push(field);
            field = '';
        } else if (c === '\n' || c === '\r') {
            if (c === '\r' && text[i + 1] === '\n') i += 1;
            row.push(field);
            rows.push(row);
            row = [];
            field = '';
        } else field += c;
    }
    if (field || row.length) {
        row.push(field);
        rows.push(row);
    }
    return rows.filter((r) => r.some((x) => x.trim()));
}

/** Tracked items from CSV: rows with a name and a route and step that exist; ticks only for real checklist items. */
export function importTracker(text: string, makeId = newTrackedId, now = today): { items: TrackedItem[]; skipped: number } {
    const rows = parseTrackerCsv(text);
    const head = (rows.shift() || []).map((h) => h.trim().toLowerCase());
    const cell = (r: string[], name: string) => (r[head.indexOf(name)] || '').replace(/^'(?=[=+\-@\t\r])/, '');
    const items: TrackedItem[] = [];
    let skipped = 0;
    rows.forEach((r) => {
        const route = cell(r, 'route').trim();
        const step = cell(r, 'step').trim();
        const name = cell(r, 'name').trim();
        if (!name || !isRouteKey(route) || !journeyRoutes[route].byId.has(step)) {
            skipped += 1;
            return;
        }
        const state = cell(r, 'state').trim().toUpperCase();
        const checks: Record<string, string[]> = {};
        cell(r, 'checklist')
            .split(';')
            .forEach((part) => {
                const [gateId, keys = ''] = part.split(':').map((x) => x.trim());
                const gate = journeyRoutes[route].byId.get(gateId);
                if (gate?.type !== 'gate') return;
                const ok = keys.split(/\s+/).filter((k) => {
                    const list = gate.checklist?.find((c) => checklistKey(c.tier) === k[0]);
                    return list && /^[se]\d+$/.test(k) && +k.slice(1) < list.items.length;
                });
                if (ok.length) checks[gateId] = [...new Set(ok)];
            });
        items.push({
            id: makeId(),
            name: name.slice(0, 120),
            route,
            step,
            state: TRACKER_STATES[route].includes(state) ? state : defaultState(route, step),
            notes: cell(r, 'notes').slice(0, 500),
            updated: cell(r, 'updated').trim().slice(0, 32) || now(),
            checks,
        });
    });
    return { items, skipped };
}
