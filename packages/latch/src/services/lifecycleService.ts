/**
 * The log assessment lifecycle: lifecycle layers, Stage 3 assessment domains
 * and the output areas they feed, plus which parts light up for a selection
 * (ported from the upstream tool's lalLights()).
 */
import lifecycleJson from '../data/generated/log-assessment-lifecycle.json';

export interface LifecycleLens {
    name: string;
    icon: string;
    color: string;
}

export interface LifecycleLayer {
    id: string;
    num: string;
    title: string;
    lens: string;
    color: string;
    rows: string[];
    stages: string[];
    text: string;
    outputs: string[];
}

export interface LifecycleRow {
    stage: string;
    layer: string;
    label: string;
    terms: string[];
    outputs: string;
}

export interface LifecycleDomain {
    n: number;
    name: string;
    color: string;
    unnumbered?: boolean;
    checks: string[];
}

export interface LifecycleOutput {
    id: string;
    title: string;
    stage: string;
    layer: string;
    icon: string;
    color: string;
    /** [item, the domain numbers that feed it]. */
    items: Array<[string, number[]]>;
}

export interface LifecycleStep {
    text: string;
    light: { domains?: number[]; layers?: string[]; outputs?: string[] };
}

interface LifecycleData {
    lenses: Record<string, LifecycleLens>;
    layers: LifecycleLayer[];
    rows: LifecycleRow[];
    domains: LifecycleDomain[];
    outputs: LifecycleOutput[];
    steps: LifecycleStep[];
    refs: Record<string, string>;
    layerRefs: Record<string, string[]>;
    domainSections: Record<string, string>;
    layerJourney: Record<string, string[]>;
    domainIcons: Record<string, string>;
    journeyNames: Record<string, string>;
    sectionTitles: Record<string, string>;
}

export const lifecycle = lifecycleJson as unknown as LifecycleData;

export type LifecycleSelection =
    | { kind: 'layer'; id: string }
    | { kind: 'domain'; id: number }
    | { kind: 'item'; id: string }
    | { kind: 'area'; id: string };

export interface Lights {
    layers: Set<string>;
    domains: Set<number>;
    outputs: Set<string>;
    items: Set<string>;
    rows: Set<string>;
}

/** The parts related to a selection (or to step `step` of "How it works", when step >= 0). */
export function lifecycleLights(sel: LifecycleSelection, step = -1): Lights {
    const L: Lights = { layers: new Set(), domains: new Set(), outputs: new Set(), items: new Set(), rows: new Set() };
    if (step >= 0) {
        const s = lifecycle.steps[step].light;
        (s.layers || []).forEach((x) => L.layers.add(x));
        (s.domains || []).forEach((x) => L.domains.add(x));
        (s.outputs || []).forEach((x) => L.outputs.add(x));
        return L;
    }
    if (sel.kind === 'layer') {
        L.layers.add(sel.id);
        lifecycle.rows.filter((r) => r.layer === sel.id).forEach((r) => L.rows.add(r.stage));
        if (sel.id === 'L3') lifecycle.domains.forEach((d) => L.domains.add(d.n));
        lifecycle.outputs.filter((o) => o.layer === sel.id).forEach((o) => L.outputs.add(o.id));
    } else if (sel.kind === 'domain') {
        L.domains.add(sel.id);
        L.layers.add('L3');
        L.rows.add('3');
        lifecycle.outputs.forEach((o) =>
            o.items.forEach(([, from], k) => {
                if (from.includes(sel.id)) L.items.add(`${o.id}:${k}`);
            })
        );
    } else if (sel.kind === 'item') {
        const [oid, k] = sel.id.split(':');
        const o = lifecycle.outputs.find((x) => x.id === oid);
        if (o) {
            L.items.add(sel.id);
            o.items[Number(k)][1].forEach((n) => L.domains.add(n));
            L.layers.add(o.layer);
        }
    } else {
        const o = lifecycle.outputs.find((x) => x.id === sel.id);
        if (o) {
            L.outputs.add(o.id);
            L.layers.add(o.layer);
            o.items.forEach(([, from], k) => {
                L.items.add(`${o.id}:${k}`);
                from.forEach((n) => L.domains.add(n));
            });
        }
    }
    return L;
}

export const domainName = (d: LifecycleDomain): string => `${d.unnumbered ? '' : `${d.n} · `}${d.name}`;

/** Text matching for the "Find a term" search. */
export function lifecycleMatches(query: string) {
    const q = query.trim().toLowerCase();
    const matches = (text: string) => Boolean(q) && text.toLowerCase().includes(q);
    return {
        active: Boolean(q),
        text: matches,
        layer: (l: LifecycleLayer) =>
            matches(l.title) ||
            l.outputs.some(matches) ||
            matches(l.text) ||
            lifecycle.rows.filter((r) => r.layer === l.id).some((r) => r.terms.some(matches) || matches(r.label)),
        domain: (d: LifecycleDomain) => matches(d.name) || d.checks.some(matches),
    };
}
