import fixtures from '../test/fixtures/upstream-conf-merge.json';
import { confMergeBtool, confMergeResolve, ordinalSuffix } from './confMergeService';
import type { MergeLayer, MergeResult } from './confMergeService';

function project(result: MergeResult) {
    return {
        placed: result.placed.map((p) => ({
            index: p.index,
            name: p.name,
            path: p.path,
            tier: p.tier,
            app: p.app,
            dir: p.dir,
            sub: p.sub,
            ignored: p.ignored,
            rank: p.rank,
        })),
        active: result.active.map((p) => p.index),
        stanzas: result.stanzas.map((s) => ({
            name: s.name,
            settings: s.settings.map((x) => ({
                key: x.key,
                value: x.value,
                line: x.line,
                layer: x.layer.index,
                overridden: x.overridden.map((o) => ({ value: o.value, line: o.line, layer: o.layer.index, why: o.why })),
            })),
            layers: s.layers.map((p) => p.index),
            inherits: s.inherits.map((x) => x.key),
        })),
        dups: result.dups.map((d) => ({ stanza: d.stanza, key: d.key, first: d.first, line: d.line, layer: d.layer.index })),
        btool: confMergeBtool(result),
    };
}

describe('confMergeService (against the upstream tool)', () => {
    it.each(fixtures.cases.map((c) => [c.name, c] as const))('resolves "%s" exactly as upstream', (_name, c) => {
        const result = confMergeResolve(c.file, c.ctx, c.layers as MergeLayer[]);
        // JSON round trip drops undefined fields, as the fixture's did.
        expect(JSON.parse(JSON.stringify(project(result)))).toEqual(c.expected);
    });

    it('formats ordinals as upstream', () => {
        fixtures.ordinals.forEach(([n, expected]) => expect(ordinalSuffix(Number(n))).toBe(expected));
    });
});
