import fixtures from '../test/fixtures/upstream-journey.json';
import { cleanChecks, defaultState, importTracker, journeyRoutes, parseTrackerCsv, restoreTracker, trackedProgress, trackerCsv } from './journey';
import type { JourneyShow, RouteKey, TrackedItem } from './journey';
import { journeyMapDrawing } from './journeyMap';
import type { SvgNode } from './journeyMap';

/** Upstream's fallback text measure, used by its fixture too. */
const measure = (text: string) => text.length * 7;

interface Normal {
    tag: string;
    attrs: Record<string, string>;
    children: Array<Normal | string>;
}

const sorted = (attrs: Record<string, string>) => Object.fromEntries(Object.entries(attrs).sort(([a], [b]) => a.localeCompare(b)));

function fromDom(node: Element): Normal {
    const attrs: Record<string, string> = {};
    Array.from(node.attributes).forEach((a) => {
        attrs[a.name] = a.value;
    });
    const children: Array<Normal | string> = [];
    node.childNodes.forEach((child) => {
        if (child.nodeType === 1) children.push(fromDom(child as Element));
        else if (child.nodeType === 3 && (child.textContent || '').trim()) children.push(child.textContent as string);
    });
    return { tag: node.tagName, attrs: sorted(attrs), children };
}

const fromNodes = (node: SvgNode): Normal => ({
    tag: node.tag,
    attrs: sorted(node.attrs),
    children: node.children.map((c) => (typeof c === 'string' ? c : fromNodes(c))),
});

interface Scenario {
    route: RouteKey;
    show: JourneyShow;
    query: string;
    selected: string;
    tracker: TrackedItem[];
    svg: string;
}

describe('journey map (against upstream’s drawing)', () => {
    (fixtures.scenarios as unknown as Scenario[]).forEach((scenario, i) => {
        it(`draws ${scenario.route} scenario ${i + 1} element for element`, () => {
            const upstream = new DOMParser().parseFromString(scenario.svg, 'image/svg+xml').documentElement;
            const ours = journeyMapDrawing({ ...scenario, measure });
            expect(`0 0 ${ours.width} ${ours.height}`).toBe(upstream.getAttribute('viewBox'));
            expect(ours.label).toBe(upstream.getAttribute('aria-label'));
            const expected = fromDom(upstream).children;
            const actual = ours.nodes.map(fromNodes);
            expect(actual).toHaveLength(expected.length);
            actual.forEach((node, k) => expect(node).toEqual(expected[k]));
        });
    });
});

describe('journey tracker (against upstream)', () => {
    it('defaults each step to the state it implies', () => {
        Object.entries(fixtures.steps).forEach(([route, steps]) =>
            (steps as Array<[string, string]>).forEach(([step, state]) => expect([step, defaultState(route as RouteKey, step)]).toEqual([step, state]))
        );
    });

    it('keeps only well-formed checklist ticks and saved items', () => {
        fixtures.checks.forEach(([value, expected]) => expect(cleanChecks(value)).toEqual(expected));
        fixtures.loads.forEach(([stored, expected]) => {
            let parsed: unknown = [];
            try {
                parsed = JSON.parse(stored as string);
            } catch {
                parsed = null;
            }
            expect(restoreTracker(parsed)).toEqual(expected);
        });
    });

    it('measures checklist progress at the deciding gate', () => {
        const tracker = fixtures.tracker as unknown as TrackedItem[];
        expect(
            tracker.map((t) => {
                const p = trackedProgress(t);
                return p ? { gate: p.gate.id, done: p.done, total: p.total } : null;
            })
        ).toEqual(fixtures.progress);
    });

    it('exports, parses and imports CSV the same way', () => {
        const tracker = [
            ...(fixtures.tracker as unknown as TrackedItem[]),
            { id: 't5', name: '=cmd, "quoted"', route: 'onboarding', step: 'ob-candidate', state: 'PLANNED', notes: '+note\nline', updated: '', checks: {} } as TrackedItem,
        ];
        expect(trackerCsv(tracker)).toBe(fixtures.csv);
        fixtures.csvCases.forEach(([text, rows]) => expect(parseTrackerCsv(text as string)).toEqual(rows));
        const result = importTracker(fixtures.importText, () => 'id', () => fixtures.today);
        expect(result.items.map((item) => ({ ...item, id: undefined }))).toEqual(fixtures.imported);
        expect(result.skipped).toBe(fixtures.skipped);
    });

    it('knows every route', () => {
        expect(journeyRoutes.onboarding.items.length).toBeGreaterThan(20);
        expect(journeyRoutes.detection.links.length).toBeGreaterThan(0);
    });
});
