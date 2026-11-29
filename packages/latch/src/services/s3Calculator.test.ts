import fixtures from '../test/fixtures/upstream-s3-calculator.json';
import {
    S3C_FIELDS,
    breakEven,
    capacityCsv,
    computeS3c,
    computeScenarios,
    costSummaryCsv,
    defaultS3cState,
    deepMerge,
    formatOutput,
    getPath,
    markdownReport,
    normalizeS3cState,
    projectCosts,
    recommendations,
    restoreSavedScenarios,
    s3cMoneyBoth,
    setPath,
    storageGrowth,
} from './s3Calculator';
import type { S3cState } from './s3Calculator';

/** Equal to within floating-point noise (the port may associate a product differently). */
function expectClose(actual: unknown, expected: unknown, where: string): void {
    if (typeof expected === 'number') {
        expect(typeof actual).toBe('number');
        const tolerance = Math.max(1e-9, Math.abs(expected) * 1e-9);
        if (Math.abs((actual as number) - expected) > tolerance) {
            throw new Error(`${where}: expected ${expected}, got ${String(actual)}`);
        }
        return;
    }
    if (Array.isArray(expected)) {
        expect(Array.isArray(actual)).toBe(true);
        expect((actual as unknown[]).length).toBe(expected.length);
        expected.forEach((item, i) => expectClose((actual as unknown[])[i], item, `${where}[${i}]`));
        return;
    }
    if (expected && typeof expected === 'object') {
        Object.entries(expected).forEach(([key, value]) => expectClose((actual as Record<string, unknown>)[key], value, `${where}.${key}`));
        return;
    }
    expect(actual).toEqual(expected);
}

const cases = fixtures as unknown as Array<{
    state: S3cState;
    results: Record<string, unknown>;
    scenarios: Array<{
        name: string;
        badges: Array<[string, string]>;
        results: Record<string, number>;
    }>;
    projection: Array<[number, number, number]>;
    breakEven: { numbers: number[]; reachable: boolean };
    recommendations: string[];
}>;

describe('S3 calculator (against the upstream implementation)', () => {
    it.each(cases.map((c, i) => [i, c] as const))('case %i: results', (_i, c) => {
        expectClose(computeS3c(c.state), c.results, 'results');
    });

    it.each(cases.map((c, i) => [i, c] as const))('case %i: scenarios, projection, break-even, recommendations', (_i, c) => {
        const results = computeS3c(c.state);
        const scenarios = computeScenarios(c.state);
        expect(scenarios.map((s) => s.name)).toEqual(c.scenarios.map((s) => s.name));
        scenarios.forEach((scenario, i) => {
            expectClose(scenario.results, c.scenarios[i].results, `scenario ${i}`);
            expect(scenario.badges.map((b) => [b.label, b.tone])).toEqual(c.scenarios[i].badges);
        });
        expectClose(
            projectCosts(c.state, results).map((row) => [row.year, row.annual, row.cumulative]),
            c.projection,
            'projection'
        );
        const be = breakEven(c.state, results);
        // Upstream prints: Splunk monthly, $/GB, GB/day, S3 fixed, max(0, budget), per-search cost, then searches/day and /month.
        const expected = [
            be.splunkFullMonthly,
            be.splunkCostPerGbMonth,
            results.compressedGbDay,
            be.s3FixedMonthly,
            Math.max(0, be.budgetForSearch),
            be.perSearchCost,
        ];
        if (Number.isFinite(be.breakEvenSearchesDay)) expected.push(be.breakEvenSearchesDay, be.breakEvenSearchesMonth);
        expectClose(expected, c.breakEven.numbers, 'break-even');
        expect(Number.isFinite(be.breakEvenSearchesDay)).toBe(c.breakEven.reachable);
        expect(recommendations(c.state, results)).toEqual(c.recommendations);
    });
});

describe('S3 calculator helpers', () => {
    it('restores saved scenarios, dropping anything malformed', () => {
        const good = { id: 'sc_1', name: 'Prod', state: { volume: {} } };
        expect(restoreSavedScenarios([good, null, 'x', { id: 2, name: 'n' }, { id: 'sc_2', name: { x: 1 } }, { id: 'sc_3', name: 'Lab' }])).toEqual([
            good,
            { id: 'sc_3', name: 'Lab', state: undefined },
        ]);
        [null, undefined, {}, 'x'].forEach((stored) => expect(restoreSavedScenarios(stored)).toEqual([]));
    });

    it('binds every extracted field to a path in the default state', () => {
        const state = defaultS3cState();
        expect(S3C_FIELDS).toHaveLength(109);
        S3C_FIELDS.forEach((field) => expect(getPath(state, field.path)).not.toBeUndefined());
    });

    it('sets nested values immutably, including inside arrays', () => {
        const state = defaultS3cState();
        const next = setPath(state, 's3Storage.classes.2.pctOfData', 40);
        expect(next.s3Storage.classes[2].pctOfData).toBe(40);
        expect(state.s3Storage.classes[2].pctOfData).toBe(0);
        expect(next.volume).toBe(state.volume);
    });

    it('merges saved state onto the defaults, numbering select values saved as text', () => {
        const merged = normalizeS3cState({
            volume: { rawGbDay: 900 },
            objectSize: { targetMb: '256' },
            partitioning: { pruningEfficiencyPct: 'x' },
            extra: 1,
        });
        expect(merged.volume.rawGbDay).toBe(900);
        expect(merged.volume.avgEventBytes).toBe(500);
        expect(merged.objectSize.targetMb).toBe(256);
        expect(merged.partitioning.pruningEfficiencyPct).toBe(90);
        expect(deepMerge([1, 2], [3])).toEqual([3]);
    });

    it('reports an unreachable break-even when searches cost nothing', () => {
        let state = defaultS3cState();
        ['s3GetList.getCostPer1000', 's3GetList.listCostPer1000'].forEach((path) => {
            state = setPath(state, path, 0);
        });
        const be = breakEven(state, computeS3c(state));
        expect(be.perSearchCost).toBe(0);
        expect(be.breakEvenSearchesDay).toBe(Infinity);
    });

    it('formats outputs in the chosen currency', () => {
        const state = defaultS3cState();
        expect(formatOutput(1234.5, 'money', state.meta)).toBe('A$1,234.50');
        expect(formatOutput(0.30441, 'num3', state.meta)).toBe('0.304');
        expect(formatOutput(12.34, 'pct', state.meta)).toBe('12.3%');
        expect(formatOutput('Excellent', 'raw', state.meta)).toBe('Excellent');
        expect(s3cMoneyBoth(150, { ...state.meta, showBothCurrencies: true })).toBe('A$150.00 (US$100.00)');
        expect(
            s3cMoneyBoth(100, {
                ...state.meta,
                currency: 'USD',
                showBothCurrencies: true,
            })
        ).toBe('US$100.00 (A$150.00)');
    });

    it('builds the exports and charts from the results', () => {
        const state = defaultS3cState();
        const results = computeS3c(state);
        const costs = costSummaryCsv(results);
        expect(costs).toHaveLength(12);
        expect(costs[11][0]).toBe('TOTAL');
        expect(capacityCsv(state, results)[0]).toEqual(['Raw GB/day', '500.000']);
        expect(storageGrowth(state, results)[11].value).toBeCloseTo((150 * 365) / 1000, 6);
        const report = markdownReport(state, results);
        expect(report).toContain('## Cost summary');
        expect(report).toContain('No Splunk-indexed copy is modelled');
        expect(report).toContain('- No automatic flags raised');
    });
});
