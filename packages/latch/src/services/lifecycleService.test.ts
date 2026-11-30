import { lifecycle, lifecycleLights, lifecycleMatches } from './lifecycleService';

describe('lifecycleService', () => {
    it('lights the domains, rows and outputs of the analysis layer', () => {
        const lights = lifecycleLights({ kind: 'layer', id: 'L3' });
        expect(lights.domains.size).toBe(lifecycle.domains.length);
        expect([...lights.rows]).toEqual(['3']);
        expect(lights.layers.has('L3')).toBe(true);
    });

    it('traces an output item back to the domains that feed it', () => {
        const lights = lifecycleLights({ kind: 'item', id: 'eng:1' });
        expect([...lights.domains].sort((a, b) => a - b)).toEqual([4, 11]);
        expect(lights.layers.has('L4')).toBe(true);
    });

    it('follows a "How it works" step instead of the selection', () => {
        const lights = lifecycleLights({ kind: 'layer', id: 'L3' }, 4);
        expect([...lights.layers]).toEqual(['L1011']);
        expect([...lights.outputs]).toEqual(['impl']);
    });

    it('finds terms across layers and domains', () => {
        const m = lifecycleMatches('multiline');
        expect(lifecycle.domains.filter(m.domain).map((d) => d.n)).toEqual([5]);
    });
});
