/**
 * The Assessment Centre calculators: timestamp and log-format quality, INP
 * (investigative noise percentage), CDC (context dimension coverage), ICD
 * (investigative context density) and log source cyber value. Ported from the
 * upstream tool's render*Assessment() functions as pure functions;
 * src/services/assessmentCalculators.test.ts compares them with the upstream
 * functions run on the same inputs.
 */
import calculatorsJson from '../data/generated/assessment-calculators.json';

export interface CalculatorField {
    kind: string;
    label: string;
    defaultValue?: string;
    min?: string;
    max?: string;
    step?: string;
    placeholder?: string;
    help?: string;
    options?: Array<{ value: string; label: string }>;
}

export interface CalculatorForm {
    title: string;
    subtitle: string;
    intros: Array<{ heading: string; text: string }>;
    notes: string[];
    fields: Record<string, CalculatorField>;
}

export interface QualityDefinition {
    title: string;
    subtitle: string;
    taxonomy: string;
    /** [criterion, descriptions for scores 0..4]. */
    criteria: Array<[string, string[]]>;
}

interface CalculatorsData {
    quality: Record<'timestamp' | 'format', QualityDefinition>;
    inp: CalculatorForm;
    cdc: CalculatorForm & { dimensions: Array<{ name: string; description: string }> };
    icd: CalculatorForm;
    value: CalculatorForm;
}

export const calculators = calculatorsJson as unknown as CalculatorsData;

/** Default values of a form's fields, keyed by field id. */
export const formDefaults = (form: CalculatorForm): Record<string, string> =>
    Object.fromEntries(Object.entries(form.fields).map(([id, field]) => [id, field.defaultValue ?? '']));

export type Band = [rating: string, meaning: string];

// ---------------------------------------------------------------------------
// Quality (timestamp / log format): six criteria scored 0-4.

export function qualityBand(score: number, completed: number): Band {
    if (completed < 6) return ['Incomplete', 'Complete all six criteria.'];
    if (score >= 22) return ['Exceptional', 'Production-ready and highly reliable.'];
    if (score >= 18) return ['Good', 'Suitable with minor Splunk configuration.'];
    if (score >= 13) return ['Fair', 'Usable, but controlled parsing or time handling is required.'];
    if (score >= 7) return ['Poor', 'Significant parsing or data-quality risk.'];
    return ['Fail', 'Correct, transform or enrich before ingestion.'];
}

// ---------------------------------------------------------------------------
// INP: the share of valid events below a minimum investigative-value threshold.

export interface InpRow {
    line: string;
    index: number;
    score: number | '';
    classification: 'Signal' | 'Noise' | 'Invalid';
    valid: boolean;
}

export function parseInpLine(line: string, threshold: number): Omit<InpRow, 'line' | 'index'> | null {
    const raw = line.trim();
    if (!raw) return null;
    const v = raw.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
    if (/^-?\d+(?:\.\d+)?$/.test(v)) {
        const score = Number(v);
        return { score, classification: score >= threshold ? 'Signal' : 'Noise', valid: true };
    }
    if (['signal', 'useful', 'pass', 'yes', 'y', 'true'].includes(v)) return { score: '', classification: 'Signal', valid: true };
    if (['noise', 'not useful', 'fail', 'no', 'n', 'false'].includes(v)) return { score: '', classification: 'Noise', valid: true };
    return { score: '', classification: 'Invalid', valid: false };
}

export function inpBand(p: number): Band {
    if (p <= 10) return ['Excellent', 'Very low investigative noise.'];
    if (p <= 20) return ['Good', 'Low investigative noise with limited tuning opportunity.'];
    if (p <= 35) return ['Acceptable', 'Material noise is present and should be reviewed.'];
    if (p <= 50) return ['Poor', 'High investigative noise is reducing value density.'];
    return ['Very noisy', 'Most valid events fail the minimum investigative-value threshold.'];
}

export interface InpResult {
    threshold: number;
    rows: InpRow[];
    valid: number;
    invalid: number;
    signal: number;
    noise: number;
    signalPercent: number;
    noisePercent: number;
    band: Band;
}

export function computeInp(text: string, thresholdInput: string): InpResult {
    const threshold = Number(thresholdInput) || 0;
    const rows = text
        .split(/\r?\n/)
        .map((line, i) => ({ line, index: i + 1 }))
        .filter((x) => x.line.trim())
        .map((x) => ({ ...x, ...(parseInpLine(x.line, threshold) as Omit<InpRow, 'line' | 'index'>) }));
    const validRows = rows.filter((r) => r.valid);
    const signal = validRows.filter((r) => r.classification === 'Signal').length;
    const noise = validRows.length - signal;
    const signalPercent = validRows.length ? (signal / validRows.length) * 100 : 0;
    const noisePercent = validRows.length ? (noise / validRows.length) * 100 : 0;
    return {
        threshold,
        rows,
        valid: validRows.length,
        invalid: rows.length - validRows.length,
        signal,
        noise,
        signalPercent,
        noisePercent,
        band: validRows.length ? inpBand(noisePercent) : ['No data', 'Enter event scores or classifications.'],
    };
}

// ---------------------------------------------------------------------------
// CDC: how many of the seven investigative context dimensions each event covers.

export const CDC_DIMENSIONS = ['when', 'who', 'where', 'what', 'outcome', 'impact', 'correlation'];

const CDC_ALIASES: Record<string, string> = {
    time: 'when', timestamp: 'when', date: 'when', identity: 'who', user: 'who', principal: 'who', location: 'where', host: 'where',
    source: 'where', activity: 'what', action: 'what', event: 'what', result: 'outcome', status: 'outcome', effect: 'impact',
    severity: 'impact', pivot: 'correlation', session: 'correlation', transaction: 'correlation', trace: 'correlation',
};

function cdcNormaliseName(value: string): string | null {
    const v = String(value || '').trim().toLowerCase().replace(/[ _-]+/g, '');
    return CDC_DIMENSIONS.includes(v) ? v : CDC_ALIASES[v] || null;
}

function cdcBool(value: string | undefined): boolean | null {
    const v = String(value || '').trim().toLowerCase();
    if (['1', 'y', 'yes', 'true', 'present', 'covered', 'x'].includes(v)) return true;
    if (['0', 'n', 'no', 'false', 'missing', 'absent', ''].includes(v)) return false;
    return null;
}

export interface CdcRow {
    event: number;
    source: string;
    count: number;
    /** Per-dimension coverage, or nulls for a plain count. */
    dimensions: Array<boolean | null>;
    named: boolean;
}

export function parseCdcLine(line: string, index: number): CdcRow | null {
    const raw = line.trim();
    if (!raw) return null;
    if (/^\d+(?:\.0+)?$/.test(raw)) {
        const count = Math.max(0, Math.min(7, Math.round(Number(raw))));
        return { event: index + 1, source: raw, count, dimensions: Array(7).fill(null), named: false };
    }
    const parts = raw.split(/[|,;\t]/).map((v) => v.trim()).filter(Boolean);
    if (parts.length === 7 && parts.every((p) => cdcBool(p) !== null)) {
        const dims = parts.map((p) => cdcBool(p) as boolean);
        return { event: index + 1, source: raw, count: dims.filter(Boolean).length, dimensions: dims, named: true };
    }
    const found = new Set<string>();
    const states: Record<string, boolean> = {};
    parts.forEach((part) => {
        const pair = part.split(/[:=]/, 2);
        const name = cdcNormaliseName(pair[0]);
        if (!name) return;
        if (pair.length === 1 || cdcBool(pair[1]) === true) found.add(name);
        if (pair.length > 1 && cdcBool(pair[1]) === false) found.delete(name);
        states[name] = found.has(name);
    });
    if (!found.size && !Object.keys(states).length) return null;
    const dims = CDC_DIMENSIONS.map((d) => found.has(d));
    return { event: index + 1, source: raw, count: dims.filter(Boolean).length, dimensions: dims, named: true };
}

export function cdcBand(percent: number): Band {
    if (percent >= 100) return ['Complete', 'All seven dimensions are represented on average.'];
    if (percent >= 85.7) return ['Strong', 'Most events provide six or more dimensions on average.'];
    if (percent >= 71.4) return ['Acceptable', 'The file averages at least five covered dimensions.'];
    if (percent >= 57.1) return ['Limited', 'Important investigative dimensions are frequently absent.'];
    return ['Sparse', 'The file lacks sufficient investigative dimension coverage.'];
}

export interface CdcResult {
    minimum: number;
    rows: Array<CdcRow & { cdc: number; useful: boolean }>;
    average: number;
    percent: number;
    full: number;
    useful: number;
    noise: number;
    band: Band;
    /** Per-dimension coverage over the events that name their dimensions (null if none do). */
    dimensionCoverage: { events: number; percents: number[] } | null;
}

export function computeCdc(text: string, minimumInput: string): CdcResult {
    const minimum = Math.max(1, Math.min(7, Math.round(Number(minimumInput) || 5)));
    const rows = text
        .split(/\r?\n/)
        .map(parseCdcLine)
        .filter((row): row is CdcRow => row !== null)
        .map((row) => ({ ...row, cdc: (row.count / 7) * 100, useful: row.count >= minimum }));
    const total = rows.length;
    const average = total ? rows.reduce((sum, row) => sum + row.count, 0) / total : 0;
    const percent = (average / 7) * 100;
    const useful = rows.filter((row) => row.useful).length;
    const named = rows.filter((row) => row.named);
    return {
        minimum,
        rows,
        average,
        percent,
        full: rows.filter((row) => row.count === 7).length,
        useful,
        noise: total - useful,
        band: total ? cdcBand(percent) : ['No data', 'Enter event coverage values.'],
        dimensionCoverage: named.length
            ? { events: named.length, percents: CDC_DIMENSIONS.map((_d, i) => (named.filter((row) => row.dimensions[i]).length / named.length) * 100) }
            : null,
    };
}

// ---------------------------------------------------------------------------
// ICD: distinct investigative context types per event against a catalogue.

export function parseIcdEventLine(line: string, catalogueSize: number): number | null {
    const trimmed = line.trim();
    if (!trimmed) return null;
    if (/^\d+(?:\.\d+)?$/.test(trimmed)) return Math.max(0, Math.min(catalogueSize, Math.round(Number(trimmed))));
    const parts = trimmed.split(/[\t,;|]+/).map((value) => value.trim().toLowerCase()).filter(Boolean);
    return Math.min(catalogueSize, new Set(parts).size);
}

export function icdBand(percent: number): Band {
    if (percent >= 81) return ['Very rich', 'Extensive investigative context breadth across the assessed events.'];
    if (percent >= 61) return ['Rich', 'High investigative context availability.'];
    if (percent >= 41) return ['Moderate', 'Useful context, with material enrichment opportunities.'];
    if (percent >= 21) return ['Basic', 'Limited investigative context breadth.'];
    return ['Sparse', 'Very little investigative context is present.'];
}

export interface IcdResult {
    catalogueSize: number;
    minimum: number;
    rows: Array<{ event: number; source: string; contextTypes: number; icd: number; useful: boolean }>;
    averageTypes: number;
    averagePercent: number;
    signal: number;
    noise: number;
    signalPercent: number;
    noisePercent: number;
    full: number;
    band: Band;
    distribution: Array<{ count: number; events: number }>;
}

export function computeIcd(text: string, catalogueInput: string, minimumInput: string): IcdResult {
    const catalogueSize = Math.max(1, Math.round(Number(catalogueInput) || 1));
    const minimum = Math.min(catalogueSize, Math.max(1, Math.round(Number(minimumInput) || 1)));
    const rows = text
        .split(/\r?\n/)
        .map((line, index) => {
            const count = parseIcdEventLine(line, catalogueSize);
            return count == null
                ? null
                : { event: index + 1, source: line.trim(), contextTypes: count, icd: (count / catalogueSize) * 100, useful: count >= minimum };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null);
    const total = rows.length;
    const averageTypes = total ? rows.reduce((sum, row) => sum + row.contextTypes, 0) / total : 0;
    const averagePercent = total ? (averageTypes / catalogueSize) * 100 : 0;
    const signal = rows.filter((row) => row.useful).length;
    return {
        catalogueSize,
        minimum,
        rows,
        averageTypes,
        averagePercent,
        signal,
        noise: total - signal,
        signalPercent: total ? (signal / total) * 100 : 0,
        noisePercent: total ? ((total - signal) / total) * 100 : 0,
        full: rows.filter((row) => row.contextTypes >= catalogueSize).length,
        band: total ? icdBand(averagePercent) : ['No data', 'Enter event counts or context-type lists.'],
        distribution: Array.from({ length: catalogueSize + 1 }, (_v, count) => ({
            count,
            events: rows.filter((row) => row.contextTypes === count).length,
        })).filter((bucket) => bucket.events > 0),
    };
}

// ---------------------------------------------------------------------------
// Log source cyber value: gates, six weighted 0-5 scores, and the 90-day review.

export type Tone = 'good' | 'warn' | 'bad' | 'neutral';

const num = (value: string | undefined) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
};

/** The highest index whose cut the value reaches (0-5). */
function band(v: number, cuts: number[]): number {
    let s = 0;
    cuts.forEach((c, i) => {
        if (v >= c) s = i;
    });
    return Math.min(5, s);
}

export interface ValueResult {
    gate: boolean;
    scores: Array<{ label: string; score: number; weight: string }>;
    total: number | null;
    density: number | null;
    verdict: string;
    verdictTone: Tone;
    reviewUse: number;
    reviewAction: string;
    reviewTone: Tone;
}

export function computeValue(v: Record<string, string>): ValueResult {
    const gate = num(v.valueParse) >= 95 && v.valueTimestamp === 'Y' && v.valueSchema === 'Y';
    const novelty = band(1 - num(v.valueReconstructible) / 100, [0, 0.1, 0.25, 0.5, 0.75, 0.9]);
    const pivot = band(num(v.valuePivotDensity) / 100, [0, 0.3, 0.5, 0.7, 0.9, 1]);
    const semantics = band((num(v.valueAction) + num(v.valueOutcome)) / 2 / 100, [0, 0.2, 0.4, 0.6, 0.8, 1]);
    const breadth = band(num(v.valueBreadth), [0, 1, 2, 3, 4, 5]);
    const env = Math.max(1, num(v.valueEntitiesEnv));
    const coverage = band(num(v.valueEntitiesSample) / env, [0, 0.05, 0.15, 0.3, 0.6, 0.9]);
    const detection = Math.max(0, Math.min(5, num(v.valueDetection)));
    const total = gate ? novelty * 2 + pivot * 1.5 + semantics * 1.5 + breadth + coverage + detection : null;
    const gb = num(v.valueGb);
    const density = total !== null && gb > 0 ? total / gb : null;
    let verdict = 'Measure it';
    let verdictTone: Tone = 'neutral';
    if (!gate) {
        verdict = 'Fix gates first';
        verdictTone = 'bad';
    } else if (novelty <= 1 && gb >= 5) {
        verdict = 'Sample or filter at ingest';
        verdictTone = 'warn';
    } else if ((total as number) >= 24) {
        verdict = 'Ingest';
        verdictTone = 'good';
    } else if ((total as number) < 12) {
        verdict = 'Reject';
        verdictTone = 'bad';
    } else {
        verdict = 'Hold - revisit';
        verdictTone = 'warn';
    }
    const days = Math.max(0, num(v.reviewDays));
    const reviewUse = days > 0 ? ((num(v.reviewInvestigations) + num(v.reviewTP)) / days) * 90 : 0;
    let reviewAction = 'Retain and compare predicted vs realized value';
    let reviewTone: Tone = 'good';
    if (days < 30) {
        reviewAction = 'More operating evidence required';
        reviewTone = 'warn';
    } else if (reviewUse === 0) {
        reviewAction = 'Retire, or sample at ingest';
        reviewTone = 'bad';
    }
    return {
        gate,
        scores: [
            { label: 'Marginal novelty', score: novelty, weight: '× 2.0' },
            { label: 'Pivot density', score: pivot, weight: '× 1.5' },
            { label: 'Semantics', score: semantics, weight: '× 1.5' },
            { label: 'Pivot breadth', score: breadth, weight: '× 1.0' },
            { label: 'Entity coverage', score: coverage, weight: '× 1.0' },
            { label: 'Detection value', score: detection, weight: '× 1.0' },
        ],
        total,
        density,
        verdict,
        verdictTone,
        reviewUse,
        reviewAction,
        reviewTone,
    };
}
