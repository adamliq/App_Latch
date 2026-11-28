import fixtures from '../test/fixtures/upstream-assessments.json';
import { CDC_DIMENSIONS, computeCdc, computeIcd, computeInp, computeValue, qualityBand } from './assessmentCalculators';
import type { Band } from './assessmentCalculators';

const text = (outputs: Record<string, { text: string; html: string; className: string; width: string }>, id: string) => outputs[id].text;
const html = (outputs: Record<string, { text: string; html: string; className: string; width: string }>, id: string) => outputs[id].html;
const bandHtml = ([rating, meaning]: Band) => `<strong>${rating}</strong><span>${meaning}</span>`;
const plural = (n: number) => `${n} event${n === 1 ? '' : 's'}`;
/** [label, value] pairs from upstream's `<span>label</span>...<strong>value</strong>` rows. */
const pairs = (markup: string) => [...markup.matchAll(/<span>([^<]*)(?:<small>[^<]*<\/small>)?<\/span>.*?<strong>([^<]*)<\/strong>/g)].map((m) => [m[1].trim(), m[2]]);

describe('assessment calculators (against the upstream tool)', () => {
    it.each(fixtures.inp.map((c, i) => [i, c] as const))('INP case %i', (_i, c) => {
        const r = computeInp(c.inputs.inpEventLines, c.inputs.inpMinimum);
        const o = c.outputs;
        expect(String(r.rows.length)).toBe(text(o, 'inpTotalLines'));
        expect(String(r.valid)).toBe(text(o, 'inpValidCount'));
        expect(String(r.invalid)).toBe(text(o, 'inpInvalidCount'));
        expect(`${r.signalPercent.toFixed(1)}%`).toBe(text(o, 'inpSignalPercent'));
        expect(plural(r.signal)).toBe(text(o, 'inpSignalCount'));
        expect(`${r.noisePercent.toFixed(1)}%`).toBe(text(o, 'inpNoisePercent'));
        expect(plural(r.noise)).toBe(text(o, 'inpNoiseCount'));
        expect(bandHtml(r.band)).toBe(html(o, 'inpRating'));
        expect(`${r.signalPercent}%`).toBe(o.inpBarSignal.width);
    });

    it.each(fixtures.cdc.map((c, i) => [i, c] as const))('CDC case %i', (_i, c) => {
        const r = computeCdc(c.inputs.cdcEventLines, c.inputs.cdcMinimumDimensions);
        const o = c.outputs;
        const total = r.rows.length;
        expect(String(total)).toBe(text(o, 'cdcEventCount'));
        expect(r.average.toFixed(2)).toBe(text(o, 'cdcAverageDimensions'));
        expect(`${r.percent.toFixed(1)}%`).toBe(text(o, 'cdcAveragePercent'));
        expect(String(r.full)).toBe(text(o, 'cdcFullCount'));
        expect(`${(total ? (r.useful / total) * 100 : 0).toFixed(1)}%`).toBe(text(o, 'cdcSignalPercent'));
        expect(`${plural(r.useful)} at ≥ ${r.minimum} dimensions`).toBe(text(o, 'cdcSignalCount'));
        expect(`${plural(r.noise)} below ${r.minimum} dimensions`).toBe(text(o, 'cdcNoiseCount'));
        expect(bandHtml(r.band)).toBe(html(o, 'cdcRating'));
        const coverage = html(o, 'cdcDimensionCoverage');
        if (r.dimensionCoverage) {
            expect(coverage).toContain(`Per-dimension coverage (${r.dimensionCoverage.events} classifiable events)`);
            expect(pairs(coverage)).toEqual(
                CDC_DIMENSIONS.map((d, i) => [d[0].toUpperCase() + d.slice(1), `${(r.dimensionCoverage as { percents: number[] }).percents[i].toFixed(1)}%`])
            );
        } else {
            expect(coverage).toBe(
                total
                    ? '<small>Per-dimension coverage requires named dimensions or seven binary values; numeric counts support aggregate CDC only.</small>'
                    : ''
            );
        }
    });

    it.each(fixtures.icd.map((c, i) => [i, c] as const))('ICD case %i', (_i, c) => {
        const r = computeIcd(c.inputs.icdEventLines, c.inputs.icdCatalogueSize, c.inputs.icdMinimumTypes);
        const o = c.outputs;
        expect(String(r.rows.length)).toBe(text(o, 'icdEventCount'));
        expect(r.averageTypes.toFixed(2)).toBe(text(o, 'icdAverageTypes'));
        expect(`out of ${r.catalogueSize}`).toBe(text(o, 'icdAverageTypesMax'));
        expect(`${r.averagePercent.toFixed(1)}%`).toBe(text(o, 'icdAveragePercent'));
        expect(String(r.full)).toBe(text(o, 'icdFullCount'));
        expect(`${r.signalPercent.toFixed(1)}%`).toBe(text(o, 'icdSignalPercent'));
        expect(`${plural(r.signal)} at ≥ ${r.minimum} types`).toBe(text(o, 'icdSignalCount'));
        expect(`${r.noisePercent.toFixed(1)}%`).toBe(text(o, 'icdNoisePercent'));
        expect(`${plural(r.noise)} below ${r.minimum} types`).toBe(text(o, 'icdNoiseCount'));
        expect(bandHtml(r.band)).toBe(html(o, 'icdRating'));
        expect(pairs(html(o, 'icdDistribution'))).toEqual(r.distribution.map((b) => [`${b.count} type${b.count === 1 ? '' : 's'}`, String(b.events)]));
    });

    it.each(fixtures.value.map((c, i) => [i, c] as const))('cyber value case %i', (_i, c) => {
        const r = computeValue(c.inputs);
        const o = c.outputs;
        expect(r.gate ? 'PASS' : 'FAIL').toBe(text(o, 'valueGate'));
        expect(r.total === null ? '—' : r.total.toFixed(1)).toBe(text(o, 'valueTotal'));
        expect(r.density === null ? '—' : `${r.density.toFixed(2)} / GB/day`).toBe(text(o, 'valueDensity'));
        expect(r.verdict).toBe(text(o, 'valueVerdict'));
        expect(o.valueVerdict.className).toBe(`value-verdict ${r.verdictTone === 'neutral' ? '' : r.verdictTone}`);
        expect(pairs(html(o, 'valueBreakdown'))).toEqual(r.scores.map((s) => [s.label, `${s.score}/5`]));
        expect(r.reviewUse.toFixed(2)).toBe(text(o, 'reviewUse'));
        expect(r.reviewAction).toBe(text(o, 'reviewAction'));
    });

    it('bands quality scores as upstream', () => {
        fixtures.quality.forEach(([score, completed, expected]) => expect(qualityBand(Number(score), Number(completed))).toEqual(expected));
    });
});
