/**
 * The journey map's drawing: upstream's renderOnboardingJourneyMap as a pure
 * function that returns the SVG as a tree of elements (tag, attributes,
 * children) rather than a string, so the page renders it with React and the
 * tests compare it with upstream's SVG element by element. One route as a
 * line of stations in phase bands; loop-backs as lanes to its left; stop
 * points, lifecycle states and, for the detection route, the log source
 * journey steps it meets, to its right.
 */
import { STATE_COLORS, itemMatches, journeyRoutes, trackedProgress, visibleItems } from './journey';
import type { JourneyItem, JourneyShow, RouteKey, TrackedItem } from './journey';

export interface SvgNode {
    tag: string;
    /** Attribute values exactly as upstream writes them. */
    attrs: Record<string, string>;
    children: Array<SvgNode | string>;
}

/** Measures text in a CSS font (canvas measureText in the browser). */
export type MeasureText = (text: string, font: string) => number;

export const JOURNEY_FONT = 'system-ui,-apple-system,Segoe UI,sans-serif';

export interface JourneyMapOptions {
    route: RouteKey;
    show: JourneyShow;
    query: string;
    selected: string;
    /** Items tracked at each step. */
    tracker: TrackedItem[];
    measure: MeasureText;
}

export interface JourneyMapDrawing {
    width: number;
    height: number;
    label: string;
    nodes: SvgNode[];
}

const n = (value: number) => String(value);

function el(tag: string, attrs: Record<string, string | number | undefined | false>, ...children: Array<SvgNode | string | null | false | undefined>): SvgNode {
    const clean: Record<string, string> = {};
    Object.entries(attrs).forEach(([key, value]) => {
        if (value !== undefined && value !== false) clean[key] = typeof value === 'number' ? n(value) : value;
    });
    return { tag, attrs: clean, children: children.filter((c): c is SvgNode | string => c !== null && c !== false && c !== undefined) };
}

const title = (text: string) => el('title', {}, text);

const ARROW = (id: string, fill: string) =>
    el('marker', { id, viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '6', markerHeight: '6', orient: 'auto' }, el('path', { d: 'M0,0L10,5L0,10z', fill }));

export function journeyMapDrawing({ route: routeKey, show, query, selected, tracker, measure }: JourneyMapOptions): JourneyMapDrawing {
    const route = journeyRoutes[routeKey];
    const { onboarding } = journeyRoutes;
    const items = visibleItems(route, show);
    const { X } = route;
    const BX = X + 30;
    const rail = Boolean(route.railX && show.links);
    const font = (spec: string) => `${spec} ${JOURNEY_FONT}`;
    const here = (id: string) => (show.tracked ? tracker.filter((t) => t.route === routeKey && t.step === id) : []);

    // A long rail link title wraps onto two lines, split where the halves are closest in width.
    const railTitle = (text: string): string[] => {
        if (measure(text, font('600 12.5px')) <= 225) return [text];
        const words = text.split(' ');
        let best = [text];
        let diff = Infinity;
        for (let k = 1; k < words.length; k += 1) {
            const a = words.slice(0, k).join(' ');
            const b = words.slice(k).join(' ');
            const d = Math.abs(measure(a, font('600 12.5px')) - measure(b, font('600 12.5px')));
            if (d < diff) {
                diff = d;
                best = [a, b];
            }
        }
        return best;
    };
    const W = Math.ceil(
        Math.max(
            route.W,
            ...(rail
                ? items.flatMap((i) =>
                    i.links.map(
                        (l) =>
                            (route.railX as number) +
                                22 +
                                Math.max(measure(onboarding.byId.get(l.to)?.name || '', font('700 12.5px')), ...railTitle(l.title).map((t) => measure(t, font('600 12.5px'))))
                    )
                )
                : [])
        )
    );
    // "Feeds in" chips (an index shortened to its initials) drop below the TAX codes when they'd meet.
    const feedChip = (f: { title: string; tags: string[] }) =>
        /Index$/.test(f.title)
            ? f.title
                .split(/\s+/)
                .filter((w) => /^[A-Z]/.test(w))
                .map((w) => w[0])
                .join('') + (f.tags[0] ? ` · ${f.tags[0]}` : '')
            : f.title;
    const feedDrop = (item: JourneyItem) => {
        const feeds = item.feeds || [];
        if (item.type !== 'stage' || !show.feeds || !feeds.length || !item.tags.length) return 0;
        const tagEnd = (item.branch ? BX : X) + 24 + measure(item.tags[0], '12.5px ui-monospace,Menlo,monospace') + 10;
        const chipStart = route.pillRight - Math.max(...feeds.map((f) => measure(feedChip(f), font('700 12.5px')) + 26));
        return tagEnd > chipStart ? 21 : 0;
    };

    const pos = new Map<string, number>();
    const bands: Array<{ p: string; start: number; end: number }> = [];
    let y = 14;
    let phase: string | null = null;
    items.forEach((item) => {
        if (item.phase !== phase) {
            if (bands.length) bands[bands.length - 1].end = y - 4;
            bands.push({ p: item.phase, start: y, end: 0 });
            y += 34;
            phase = item.phase;
        }
        pos.set(item.id, y + (item.type === 'stage' ? 16 : 14));
        const feeds = item.feeds || [];
        const withSubline = item.tags.length || (show.feeds && feeds.length);
        let rowHeight = 36;
        if (item.type === 'stage') rowHeight = withSubline ? 50 : 40;
        y +=
            rowHeight +
            (rail ? Math.max(0, item.links.length - 1) * 34 + item.links.reduce((a, l) => a + (railTitle(l.title).length - 1) * 15, 0) : 0) +
            (show.feeds && feeds.length > 1 ? (feeds.length - 1) * 21 : 0) +
            feedDrop(item);
    });
    const lastSides = show.states && !route.sideRight ? 34 : 0;
    if (bands.length) bands[bands.length - 1].end = y + 6 + lastSides;
    const H = y + 14 + lastSides;
    const bandRight = Math.min(rail ? (route.railX as number) - 24 : W - 10, show.states ? route.laneX - 14 : Infinity);
    const at = (id: string) => pos.get(id) as number;
    const nameOf = (id: string) => route.byId.get(id)?.name || id;
    const phaseOf = (letter: string) => route.phases.find((p) => p.letter === letter) ?? route.phases[0];

    const nodes: SvgNode[] = [el('defs', {}, ARROW('objArrowHold', '#c2410c'), ARROW('objArrowCycle', '#15803d'), ARROW('objArrowLink', '#0e7490'))];

    bands.forEach((b) => {
        const p = phaseOf(b.p);
        nodes.push(
            el('rect', { x: 10, y: b.start, width: bandRight - 10, height: b.end - b.start, rx: '12', fill: p.color, opacity: '.8' }),
            el('circle', { cx: '34', cy: b.start + 17, r: '12', fill: p.tab }),
            el('text', { x: '34', y: b.start + 21.5, 'text-anchor': 'middle', 'font-size': '13', 'font-weight': '800', fill: '#fff' }, p.letter),
            el(
                'text',
                { x: X + 24, y: b.start + 21.5, 'font-size': '12.5', 'font-weight': '800', fill: p.tab, 'letter-spacing': '.06em' },
                p.label.replace(/^[A-F] · /, '').toUpperCase()
            )
        );
    });

    const main = items.filter((i) => !i.branch);
    nodes.push(el('path', { d: `M ${X} ${at(main[0].id)} V ${at(main[main.length - 1].id)}`, stroke: route.line, 'stroke-width': '5', 'stroke-linecap': 'round', fill: 'none' }));
    if (items.some((i) => i.branch) && pos.get('ob-sustainment') && pos.get('ob-review90')) {
        const fy = at('ob-sustainment');
        const jy = at('ob-review90');
        nodes.push(
            el('path', {
                d: `M ${X} ${fy + 22} C ${X} ${fy + 34}, ${BX} ${fy + 26}, ${BX} ${fy + 40} V ${jy - 30} C ${BX} ${jy - 10}, ${X} ${jy - 20}, ${X} ${jy}`,
                stroke: '#7030a0',
                'stroke-width': '4',
                fill: 'none',
            })
        );
    }

    if (show.loops) {
        // Each loop-back takes the innermost lane free over its span.
        const lanes: Array<Array<{ lo: number; hi: number; to: string }>> = [];
        const paths = route.loops
            .filter((l) => pos.get(l.from) && pos.get(l.to))
            .map((l) => {
                const fromY = at(l.from);
                const toY = at(l.to);
                let lane = lanes.findIndex((L) => L.every((o) => o.to === l.to || o.hi < toY - 6 || o.lo > fromY + 6));
                if (lane === -1) {
                    lanes.push([]);
                    lane = lanes.length - 1;
                }
                lanes[lane].push({ lo: toY, hi: fromY, to: l.to });
                const lx = X - 26 - lane * 15;
                const r = 8;
                return { l, lx, d: `M ${X - 9} ${fromY} H ${lx + r} Q ${lx} ${fromY} ${lx} ${fromY - r} V ${toY + r} Q ${lx} ${toY} ${lx + r} ${toY} H ${X - 10}` };
            });
        const focus = selected && route.byId.get(selected)?.type === 'gate' ? selected : '';
        paths.forEach(({ l, d, lx }) => {
            const on = focus ? l.from === focus : true;
            const emphasised = Boolean(focus) && l.from === focus;
            let opacity = 0.25;
            if (on) opacity = emphasised ? 1 : 0.7;
            const color = l.tone === 'cycle' ? '#15803d' : '#c2410c';
            if (emphasised) nodes.push(el('path', { d, stroke: '#fdba74', 'stroke-width': '8', fill: 'none', opacity: '.55' }));
            nodes.push(
                el(
                    'path',
                    {
                        class: 'obj-loop',
                        'data-loop-from': l.from,
                        'data-loop-to': l.to,
                        d,
                        stroke: color,
                        'stroke-width': emphasised ? 2.8 : 1.6,
                        fill: 'none',
                        'stroke-dasharray': l.tone === 'expire' ? '5 4' : undefined,
                        'marker-end': `url(#${l.tone === 'cycle' ? 'objArrowCycle' : 'objArrowHold'})`,
                        opacity,
                    },
                    title(l.label || 'Loop-back')
                )
            );
            if (l.tone === 'expire') {
                const mid = (at(l.from) + at(l.to)) / 2;
                nodes.push(
                    el(
                        'text',
                        { x: lx - 5, y: mid, 'font-size': '12.5', fill: '#c2410c', 'font-style': 'italic', 'text-anchor': 'middle', transform: `rotate(-90 ${lx - 5} ${mid})` },
                        'approval expires'
                    )
                );
            }
        });
    }

    // Lifecycle state lane: states named on stages run as coloured segments from where they
    // start; states a stage's text, a loop-back or a gate outcome moves to sit beside it.
    if (show.states) {
        const L = route.laneX;
        const mainStates: Array<{ id: string; st: string }> = [];
        items.forEach((i) => (i.lifecycle || []).forEach((st) => mainStates.push({ id: i.id, st })));
        const named = new Set(mainStates.map((m) => m.st));
        const endY = at(items[items.length - 1].id);
        const color = (st: string) => STATE_COLORS[st] || '#475569';
        nodes.push(
            el('text', { x: L, y: bands[0].start + 12, 'text-anchor': 'middle', 'font-size': '12.5', 'font-weight': '800', fill: '#475569', 'letter-spacing': '.04em' }, 'STATE'),
            el(
                'text',
                { x: L, y: bands[0].start + 26, 'text-anchor': 'middle', 'font-size': '12.5', fill: '#475569', 'font-family': 'ui-monospace,Menlo,monospace' },
                route.stateCode.replace(/^TAX-/, '')
            )
        );
        mainStates.forEach((m, k) => {
            const a = at(m.id);
            const z = k + 1 < mainStates.length ? at(mainStates[k + 1].id) : endY;
            nodes.push(
                el(
                    'g',
                    { class: 'obj-state-seg', 'data-item-link': m.id, 'data-state': m.st },
                    title(`${m.st} from ${nameOf(m.id)}`),
                    el('rect', { x: L - 4, y: a, width: '8', height: Math.max(z - a, 8), rx: '4', fill: color(m.st) }),
                    z - a > measure(m.st, font('800 12.5px')) + 18 &&
                        el(
                            'text',
                            { x: L + 14, y: a + 6, transform: `rotate(90 ${L + 14} ${a + 6})`, 'font-size': '12.5', 'font-weight': '800', fill: color(m.st), 'letter-spacing': '.06em' },
                            m.st
                        )
                )
            );
        });
        const sides = new Map<string, Array<{ st: string; end: boolean }>>();
        const addSide = (id: string, st: string, end: boolean) => {
            if (pos.get(id) && !named.has(st)) sides.set(id, [...(sides.get(id) || []), { st, end }]);
        };
        items.forEach((i) => {
            (i.sideStates || []).forEach((st) => addSide(i.id, st, false));
            (i.outcomes || []).forEach((o) => o.states.forEach((st) => addSide(i.id, st, o.tone === 'stop')));
        });
        route.loops.forEach((l) => (l.states || []).forEach((st) => addSide(l.from, st, false)));
        sides.forEach((list, id) => {
            // Stacked beside the lane (onboarding), or in a row under the item (detection).
            const widths = list.map((sd) => measure(sd.st, font('800 12.5px')) + 16);
            let x = L - 10 - widths.reduce((a, b) => a + b + 6, -6);
            list.forEach((sd, k) => {
                const w = widths[k];
                const y0 = route.sideRight ? at(id) + k * 22 - 10 : at(id) + 20;
                const x0 = route.sideRight ? L + 12 : x;
                if (!route.sideRight) x += w + 6;
                const c = color(sd.st);
                nodes.push(
                    el(
                        'g',
                        { class: 'obj-state-side', 'data-item-link': id, 'data-state': sd.st },
                        title(`${sd.st} at ${nameOf(id)}`),
                        route.sideRight && el('path', { d: `M ${L + 4} ${y0 + 9.5} H ${x0}`, stroke: c, 'stroke-width': '1.5' }),
                        el('rect', { x: x0, y: y0, width: w, height: '19', rx: '9.5', fill: sd.end ? '#fee2e2' : '#fff', stroke: c, 'stroke-dasharray': sd.end ? undefined : '3 2' }),
                        el('text', { x: x0 + w / 2, y: y0 + 13.5, 'text-anchor': 'middle', 'font-size': '12.5', 'font-weight': '800', fill: c }, sd.st)
                    )
                );
            });
        });
    }

    // Detection route: the log source journey steps it meets, on a rail to the right.
    if (rail) {
        const R = route.railX as number;
        nodes.push(
            el('text', { x: R - 10, y: bands[0].start + 12, 'font-size': '12.5', 'font-weight': '800', fill: '#1f4e78', 'letter-spacing': '.04em' }, 'LOG SOURCE'),
            el('text', { x: R - 10, y: bands[0].start + 27, 'font-size': '12.5', 'font-weight': '800', fill: '#1f4e78', 'letter-spacing': '.04em' }, 'JOURNEY'),
            el('path', { d: `M ${R} ${bands[0].start + 34} V ${H - 12}`, stroke: '#1f4e78', 'stroke-width': '3', 'stroke-dasharray': '2 5', 'stroke-linecap': 'round', opacity: '.55' })
        );
        items.forEach((item) =>
            item.links.forEach((link, k) => {
                const target = onboarding.byId.get(link.to);
                if (!target) return;
                const ly = at(item.id) + k * 34 + item.links.slice(0, k).reduce((a, l) => a + (railTitle(l.title).length - 1) * 15, 0);
                const from = route.pillRight + 12;
                const lines = railTitle(link.title);
                const d = link.dir === 'out' ? `M ${from} ${at(item.id)} V ${ly} H ${R - 11}` : `M ${R - 11} ${ly} H ${from + 4}${k ? ` V ${at(item.id) + 6}` : ''}`;
                nodes.push(
                    el('path', { class: 'obj-link-line', d, stroke: '#0e7490', 'stroke-width': '1.8', 'stroke-dasharray': '6 4', fill: 'none', 'marker-end': 'url(#objArrowLink)' }),
                    el(
                        'g',
                        { class: 'obj-item obj-rail', 'data-route-link': link.to, tabindex: '0', role: 'button', 'aria-label': `Log source journey: ${target.name} -- ${link.title}` },
                        el('rect', { class: 'obj-hit', x: R - 12, y: ly - 15, width: W - R + 8, height: 34 + (lines.length - 1) * 15, rx: '8' }),
                        el('circle', { cx: R, cy: ly, r: '7', fill: '#fff', stroke: '#1f4e78', 'stroke-width': '3' }),
                        el('text', { x: R + 14, y: ly + 1, 'font-size': '12.5', 'font-weight': '700', fill: '#1f4e78' }, target.name),
                        el(
                            'text',
                            { x: R + 14, y: ly + 16, 'font-size': '12.5', 'font-weight': '600', fill: '#0e7490' },
                            ...lines.map((t, i) => el('tspan', { x: R + 14, dy: i ? '15' : '0' }, t))
                        )
                    )
                );
            })
        );
    }

    const trackedBadge = (item: JourneyItem, x: number, cy: number): SvgNode | null => {
        const list = here(item.id);
        if (!list.length) return null;
        const label = String(list.length);
        const w = label.length * 8 + 16;
        const describe = list
            .map((t) => {
                const p = trackedProgress(t);
                return `${t.name} (${t.state}${p ? `, checklist ${p.done}/${p.total}` : ''})`;
            })
            .join(', ');
        return el(
            'g',
            { class: 'obj-tracked' },
            title(`Tracked here: ${describe}`),
            el('rect', { x, y: cy - 10, width: w, height: '20', rx: '10', fill: '#be185d' }),
            el('text', { x: x + w / 2, y: cy + 4.5, 'text-anchor': 'middle', 'font-size': '12.5', 'font-weight': '800', fill: '#fff' }, label)
        );
    };

    items.forEach((item) => {
        const cy = at(item.id);
        const sx = item.branch ? BX : X;
        const tx = sx + 24;
        const dim = query && !itemMatches(item, query) ? ' obj-dim' : '';
        const isSelected = item.id === selected;
        const tracked = here(item.id).length;
        const label = (item.type === 'stage' ? `Stage: ${item.name}` : `Gate: ${item.name}`) + (tracked ? `, ${tracked} tracked` : '');
        const feeds = item.feeds || [];
        const children: Array<SvgNode | null | false> = [];
        const hitH =
            item.type === 'stage' && (item.tags.length || (show.feeds && feeds.length))
                ? 32 + 14 + feedDrop(item) + (show.feeds ? Math.max(0, feeds.length - 1) * 21 : 0)
                : 32;
        children.push(
            el('rect', {
                class: 'obj-hit',
                x: X - 16,
                y: cy - 16,
                width: route.pillRight - X + 26,
                height: hitH,
                rx: '9',
                style: isSelected ? 'fill:#fff7ed;stroke:#f59e0b;stroke-width:2' : undefined,
            })
        );
        if (item.type === 'stage') {
            const golive = item.id === 'ob-golive';
            let color = golive || (item.states || []).includes('PRODUCTION') ? '#15803d' : route.line;
            if (item.branch) color = '#7030a0';
            children.push(
                el('circle', { cx: sx, cy, r: golive ? '10' : '8', fill: '#fff', stroke: color, 'stroke-width': '4' }),
                el('text', { x: tx, y: cy + 4.5, 'font-size': '13.5', 'font-weight': golive ? '800' : '650', fill: golive ? '#15803d' : '#0f172a' }, item.name)
            );
            if (tracked) children.push(trackedBadge(item, tx + measure(item.name, `${golive ? 800 : 650} 13.5px ${JOURNEY_FONT}`) + 8, cy));
            if (item.tags.length) {
                children.push(el('text', { x: tx, y: cy + 22, 'font-size': '12.5', fill: '#64748b', 'font-family': 'ui-monospace,Menlo,monospace' }, item.tags[0]));
            }
            const state = (item.states || []).filter((s) => s !== 'GO-LIVE').pop();
            if (state) {
                const w = measure(state, font('800 12.5px')) + 18;
                const r = route.pillRight;
                children.push(
                    el('rect', { x: r - w, y: cy - 10.5, width: w, height: '21', rx: '10.5', fill: '#fff', stroke: '#94a3b8' }),
                    el('text', { x: r - w / 2, y: cy + 4.5, 'text-anchor': 'middle', 'font-size': '12.5', 'font-weight': '800', fill: '#475569' }, state)
                );
            }
            if (show.feeds) {
                feeds.forEach((f, k) => {
                    const chip = feedChip(f);
                    const fy = cy + 22 + feedDrop(item) + k * 21;
                    const tw = measure(chip, font('700 12.5px')) + 26;
                    const fx = route.pillRight - tw;
                    children.push(
                        el(
                            'g',
                            { class: 'obj-feed' },
                            title(`Feeds in: ${f.title}`),
                            el('rect', { x: fx, y: fy - 9.5, width: tw, height: '19', rx: '9.5', fill: '#ecfeff', stroke: '#67e8f9' }),
                            el('path', { d: `M ${fx + 10} ${fy - 4} L ${fx + 6} ${fy} L ${fx + 10} ${fy + 4}`, stroke: '#0e7490', 'stroke-width': '1.6', fill: 'none' }),
                            el('text', { x: fx + 15, y: fy + 4.5, 'font-size': '12.5', 'font-weight': '700', fill: '#0e7490' }, chip)
                        )
                    );
                });
            }
        } else {
            children.push(
                el('polygon', { points: `${X},${cy - 8} ${X + 8},${cy} ${X},${cy + 8} ${X - 8},${cy}`, fill: '#fffbeb', stroke: '#b45309', 'stroke-width': '2' }),
                el('text', { x: tx, y: cy + 4.5, 'font-size': '12.5', 'font-weight': '700', fill: '#b45309' }, item.name)
            );
            if (tracked) children.push(trackedBadge(item, tx + measure(item.name, font('700 12.5px')) + 8, cy));
            const c = route.stopX;
            if (show.stops && (item.outcomes || []).some((o) => o.tone === 'stop')) {
                children.push(
                    el(
                        'g',
                        { class: 'obj-stop' },
                        title('Stop point'),
                        el('line', { x1: c - 34, y1: cy, x2: c - 8, y2: cy, stroke: '#b91c1c', 'stroke-width': '2' }),
                        el('circle', { cx: c, cy, r: '8', fill: '#fee2e2', stroke: '#b91c1c', 'stroke-width': '2' }),
                        el('line', { x1: c - 5, y1: cy + 5, x2: c + 5, y2: cy - 5, stroke: '#b91c1c', 'stroke-width': '2' })
                    )
                );
            }
        }
        nodes.push(
            el(
                'g',
                { class: `obj-item${dim}`, 'data-item': item.id, tabindex: '0', role: 'button', 'aria-label': label, 'aria-pressed': String(isSelected) },
                ...children
            )
        );
    });

    return { width: W, height: H, label: `${route.label} route: ${items.length} stages and gates`, nodes };
}
