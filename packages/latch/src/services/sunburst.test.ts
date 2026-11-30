import fixtures from '../test/fixtures/upstream-sunbursts.json';
import { arcPath, buildSotTree, buildTaxTree, fitLabel, labelPath, layoutSunburst, zoomGeometry } from './sunburst';
import type { SbNode } from './sunburst';

interface Slim {
    key: string;
    kind: string;
    name: string;
    aliases?: string[];
    value?: number;
    records?: number;
    children?: Slim[];
}

const slim = (node: SbNode): Slim => ({
    key: node.key,
    kind: node.kind,
    name: node.name,
    ...(node.aliases ? { aliases: node.aliases } : {}),
    ...(node.value !== undefined ? { value: node.value } : {}),
    ...(node.records ? { records: node.records.length } : {}),
    ...(node.children ? { children: node.children.map(slim) } : {}),
});

describe('sunburst hierarchies (against upstream’s builders)', () => {
    it('builds the Splunk object taxonomy the same way', () => {
        expect(slim(buildSotTree())).toEqual(fixtures.sot);
    });

    it('builds the Onboard taxonomy terms, with their records, the same way', () => {
        expect(slim(buildTaxTree())).toEqual(fixtures.tax);
    });
});

describe('sunburst layout', () => {
    const tree: SbNode = {
        key: '',
        kind: 'root',
        name: 'root',
        children: [
            { key: 'a', kind: 'k', name: 'A', children: [{ key: 'a1', kind: 'k', name: 'A1', value: 1 }, { key: 'a2', kind: 'k', name: 'A2', value: 3 }] },
            { key: 'b', kind: 'k', name: 'B', value: 2, children: [{ key: 'b1', kind: 'k', name: 'B1', value: 2 }] },
            { key: 'c', kind: 'k', name: 'C', children: [] },
        ],
    };
    const layout = layoutSunburst(tree, (n) => n.value || 0);

    it('gives each child its share of its parent, and a parent’s own size the rest', () => {
        const at = (key: string) => layout.byKey.get(key)!;
        expect(at('').value).toBe(8);
        expect([at('a').x0, at('a').x1]).toEqual([0, 0.5]);
        expect([at('a2').x0, at('a2').x1]).toEqual([0.125, 0.5]);
        expect([at('b').x0, at('b').x1]).toEqual([0.5, 1]);
        // B's own size leaves half its span empty beyond it.
        expect([at('b1').x0, at('b1').x1]).toEqual([0.5, 0.75]);
        expect(at('c').value).toBe(0);
    });

    it('zooms: the focused node fills the circle as the inner ring, empty nodes aren’t drawn', () => {
        const all = zoomGeometry(layout.root, 100);
        expect(all.map((g) => g.arc.node.key)).toEqual(['a', 'a1', 'a2', 'b', 'b1']);
        expect(all[0]).toMatchObject({ a0: 0, a1: Math.PI, r0: 12, r1: 56 });
        const zoomed = zoomGeometry(layout.byKey.get('a')!, 100);
        expect(zoomed[0]).toMatchObject({ a0: 0, a1: 2 * Math.PI, r0: 12, r1: 56 });
        expect(zoomed.map((g) => g.arc.node.key)).toEqual(['a', 'a1', 'a2']);
        expect(zoomed[2].a0).toBeCloseTo(Math.PI / 2);
    });

    it('draws arcs and label paths, and fits labels to their arcs', () => {
        expect(arcPath({ a0: 0, a1: Math.PI / 2, r0: 10, r1: 20 }, 50)).toBe('M 50.00 30.00 A 20 20 0 0 1 70.00 50.00 L 60.00 50.00 A 10 10 0 0 0 50.00 40.00 Z');
        expect(arcPath({ a0: 0, a1: 2 * Math.PI, r0: 0, r1: 20 }, 50)).toBe('M 50.00 30.00 A 20 20 0 1 1 50.00 70.00 A 20 20 0 1 1 50.00 30.00 Z');
        // Lower half: reversed, so the text isn't upside down.
        expect(labelPath({ a0: Math.PI * 0.75, a1: Math.PI * 1.25, r0: 10, r1: 30 }, 50)).toMatch(/^M 35\.86 64\.14 A 20 20 0 0 0 64\.14 64\.14$/);
        expect(fitLabel('Short', { a0: 0, a1: Math.PI, r0: 40, r1: 80 })).toBe('Short');
        expect(fitLabel('A label far too long for this little arc', { a0: 0, a1: 1.2, r0: 40, r1: 80 })).toBe('A label…');
        expect(fitLabel('Anything', { a0: 0, a1: 0.1, r0: 40, r1: 80 })).toBeNull();
    });
});
