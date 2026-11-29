/**
 * The taxonomy sunbursts: a hierarchy drawn as rings, each arc sized by what
 * lies beneath it. The hierarchies are upstream's (sbBuildSot: Splunk object
 * taxonomy domain > class > subclass > object > component; tbBuildTax: the
 * Onboard taxonomy's terms, with the current records each classifies);
 * sunburst.test.ts compares them with upstream's builders. Upstream draws
 * them with the sunburst-chart library; the layout here is the same
 * partition (each child gets its share of its parent's angle, a parent's
 * own size leaves the rest of its span empty), zoomed by focusing a node.
 */
import { sotComponents, sotObjects, sotObjectsByLeaf, sotTree } from './objectTaxonomyService';
import type { SotObject } from './objectTaxonomyService';
import { taxonomyNodes } from './taxonomyService';
import type { TaxonomyNode } from '../types/taxonomy';

export interface SbNode {
    key: string;
    kind: string;
    name: string;
    code?: string;
    desc?: string;
    /** Other keys that find it (a one-object subclass is drawn as its object). */
    aliases?: string[];
    /** Its own size (objects count 1 each). */
    value?: number;
    obj?: SotObject;
    term?: TaxonomyNode;
    records?: TaxonomyNode[];
    children?: SbNode[];
}

// ---------------------------------------------------------------------------
// Hierarchies

/** Splunk object taxonomy: a one-object subclass is drawn as its object; an object's components sit outside it. */
export function buildSotTree(): SbNode {
    const objectNode = (o: SotObject): SbNode => {
        const parts = sotComponents(o).map((c) => ({ key: c.instanceId, kind: 'object', name: c.name, obj: c, value: 1 }));
        return { key: o.instanceId, kind: 'object', name: o.name, obj: o, value: 1, ...(parts.length ? { children: parts } : {}) };
    };
    return {
        key: '',
        kind: 'root',
        name: 'All domains',
        children: Object.entries(sotTree).map(([dc, dom]) => ({
            key: dc,
            kind: 'domain',
            name: dom.label,
            code: dc,
            desc: dom.desc,
            children: Object.entries(dom.classes).map(([cc, cls]) => ({
                key: cc,
                kind: 'class',
                name: cls.label,
                code: cc,
                desc: cls.desc,
                children: Object.entries(cls.subclasses).map(([sc, label]) => {
                    const roots = (sotObjectsByLeaf[sc] || []).filter((o) => !o.parent);
                    if (roots.length === 1) return { ...objectNode(roots[0]), aliases: [sc] };
                    return { key: sc, kind: 'subclass', name: label, code: sc, children: roots.map(objectNode) };
                }),
            })),
        })),
    };
}

/** Onboard taxonomy: the TAX terms, domain outwards, each with the current records it classifies. */
export function buildTaxTree(): SbNode {
    const terms = taxonomyNodes.filter((n) => n.nodeType === 'taxonomy');
    const kids = new Map<string, TaxonomyNode[]>();
    terms.forEach((t) => kids.set(t.parentCode, [...(kids.get(t.parentCode) || []), t]));
    const groups = new Map(taxonomyNodes.filter((n) => n.nodeType === 'group').map((g) => [g.code, g.parentCode]));
    const records = new Map<string, TaxonomyNode[]>();
    taxonomyNodes
        .filter((n) => n.nodeType === 'instance')
        .forEach((i) => {
            const term = groups.get(i.parentCode) as string;
            records.set(term, [...(records.get(term) || []), i]);
        });
    const make = (t: TaxonomyNode): SbNode => {
        const children = (kids.get(t.code) || []).map(make);
        return { key: t.code, kind: 'term', name: t.term, term: t, records: records.get(t.code) || [], ...(children.length ? { children } : {}) };
    };
    return { key: '', kind: 'root', name: 'All domains', children: (kids.get('') || []).map(make) };
}

export const sotItems = (): SotObject[] => sotObjects;
export const taxTerms = (): TaxonomyNode[] => taxonomyNodes.filter((n) => n.nodeType === 'taxonomy');

// ---------------------------------------------------------------------------
// Layout

export interface Arc {
    node: SbNode;
    depth: number;
    /** Share of the full circle, 0-1. */
    x0: number;
    x1: number;
    /** Its size with everything beneath it. */
    value: number;
    parent: Arc | null;
    children: Arc[];
}

export interface SunburstLayout {
    root: Arc;
    byKey: Map<string, Arc>;
    arcs: Arc[];
}

/** Partition: each child takes its share of its parent's span, by size. */
export function layoutSunburst(root: SbNode, ownSize: (n: SbNode) => number): SunburstLayout {
    const byKey = new Map<string, Arc>();
    const arcs: Arc[] = [];
    const total = (n: SbNode): number => ownSize(n) + (n.children || []).reduce((sum, c) => sum + total(c), 0);
    const place = (node: SbNode, depth: number, x0: number, x1: number, parent: Arc | null): Arc => {
        const arc: Arc = { node, depth, x0, x1, value: total(node), parent, children: [] };
        arcs.push(arc);
        byKey.set(node.key, arc);
        (node.aliases || []).forEach((alias) => byKey.set(alias, arc));
        let at = x0;
        (node.children || []).forEach((child) => {
            const share = arc.value ? ((x1 - x0) * total(child)) / arc.value : 0;
            arc.children.push(place(child, depth + 1, at, at + share, arc));
            at += share;
        });
        return arc;
    };
    const top = place(root, 0, 0, 1, null);
    return { root: top, byKey, arcs };
}

export interface ArcGeometry {
    arc: Arc;
    /** Radians clockwise from 12 o'clock. */
    a0: number;
    a1: number;
    r0: number;
    r1: number;
}

/** Below this an arc isn't drawn (upstream's minSliceAngle, 0.1°). */
const MIN_ANGLE = (0.1 * Math.PI) / 180;

/**
 * The arcs drawn when zoomed to `focus`: it fills the circle (as the inner
 * ring, unless it's the root, which isn't drawn), its descendants outwards.
 */
export function zoomGeometry(focus: Arc, radius: number, centerRadius = 0.12): ArcGeometry[] {
    const span = focus.x1 - focus.x0;
    const base = focus.parent ? focus.depth : 1;
    const shown: Arc[] = [];
    const walk = (arc: Arc) => {
        if (arc.depth >= base && arc.value > 0) shown.push(arc);
        arc.children.forEach(walk);
    };
    walk(focus);
    if (!shown.length || !span) return [];
    const deepest = Math.max(...shown.map((a) => a.depth));
    const r0 = radius * centerRadius;
    const ring = (radius - r0) / (deepest - base + 1);
    return shown
        .map((arc) => ({
            arc,
            a0: Math.max(0, ((arc.x0 - focus.x0) / span) * 2 * Math.PI),
            a1: Math.min(2 * Math.PI, ((arc.x1 - focus.x0) / span) * 2 * Math.PI),
            r0: r0 + (arc.depth - base) * ring,
            r1: r0 + (arc.depth - base + 1) * ring,
        }))
        .filter((g) => g.a1 - g.a0 >= MIN_ANGLE);
}

const point = (a: number, r: number, c: number) => `${(c + r * Math.sin(a)).toFixed(2)} ${(c - r * Math.cos(a)).toFixed(2)}`;

/** An annular sector as an SVG path (a full ring as two halves). */
export function arcPath({ a0, a1, r0, r1 }: { a0: number; a1: number; r0: number; r1: number }, c: number): string {
    if (a1 - a0 >= 2 * Math.PI - 1e-6) {
        const outer = `M ${point(0, r1, c)} A ${r1} ${r1} 0 1 1 ${point(Math.PI, r1, c)} A ${r1} ${r1} 0 1 1 ${point(0, r1, c)} Z`;
        const inner = r0 > 0 ? ` M ${point(0, r0, c)} A ${r0} ${r0} 0 1 0 ${point(Math.PI, r0, c)} A ${r0} ${r0} 0 1 0 ${point(0, r0, c)} Z` : '';
        return outer + inner;
    }
    const large = a1 - a0 > Math.PI ? 1 : 0;
    return [
        `M ${point(a0, r1, c)}`,
        `A ${r1} ${r1} 0 ${large} 1 ${point(a1, r1, c)}`,
        `L ${point(a1, r0, c)}`,
        r0 > 0 ? `A ${r0} ${r0} 0 ${large} 0 ${point(a0, r0, c)}` : '',
        'Z',
    ]
        .filter(Boolean)
        .join(' ');
}

/**
 * The path a label follows: the arc's middle, drawn so the text reads left
 * to right (reversed on the lower half; across the top for a full ring).
 */
export function labelPath({ a0, a1, r0, r1 }: { a0: number; a1: number; r0: number; r1: number }, c: number): string {
    const r = (r0 + r1) / 2;
    if (a1 - a0 >= 2 * Math.PI - 1e-6) return `M ${point(-Math.PI / 2, r, c)} A ${r} ${r} 0 0 1 ${point(Math.PI / 2, r, c)}`;
    const mid = (a0 + a1) / 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    if (mid > Math.PI / 2 && mid < (3 * Math.PI) / 2) return `M ${point(a1, r, c)} A ${r} ${r} 0 ${large} 0 ${point(a0, r, c)}`;
    return `M ${point(a0, r, c)} A ${r} ${r} 0 ${large} 1 ${point(a1, r, c)}`;
}

/** A label that fits the arc, shortened with an ellipsis (upstream: 6.8px a character, 5 at least), or none. */
export function fitLabel(label: string, g: { a0: number; a1: number; r0: number; r1: number }): string | null {
    const full = g.a1 - g.a0 >= 2 * Math.PI - 1e-6;
    const length = (full ? Math.PI : g.a1 - g.a0) * ((g.r0 + g.r1) / 2) - 8;
    if (g.r1 - g.r0 < 14) return null;
    const chars = Math.floor(length / 6.8);
    if (label.length <= chars) return label;
    return chars >= 5 ? `${label.slice(0, chars - 1).trimEnd()}…` : null;
}
