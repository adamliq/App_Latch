/**
 * The S3 & Federated Search cost and size calculator: a port of the upstream
 * tool's model (s3cCompute and the functions that render its scenarios,
 * projection, break-even point and recommendations), kept as pure functions
 * of the calculator state. Golden fixtures generated from the upstream code
 * (src/test/fixtures/upstream-s3-calculator.json) pin the behaviour.
 *
 * A planning model, not a quote: every price is user-supplied.
 */
import s3Json from '../data/generated/s3-calculator.json';

export type S3cState = typeof s3Json.defaultState;
export type S3cStorageClass = S3cState['s3Storage']['classes'][number];

export interface S3cField {
    /** Dotted path into the state, e.g. "volume.rawGbDay". */
    path: string;
    kind: 'text' | 'number' | 'checkbox' | 'select';
    label: string;
    min?: number;
    max?: number;
    step?: number;
    options?: Array<{ value: string; label: string }>;
}

/** Every control bound to the state, in page order (slot `s3c-field-<index>`). */
export const S3C_FIELDS = s3Json.fields as S3cField[];
export const S3C_RETENTION_PRESETS = s3Json.retentionPresets;

const DAYS_PER_MONTH = 30.44;

export function defaultS3cState(): S3cState {
    return JSON.parse(JSON.stringify(s3Json.defaultState)) as S3cState;
}

/* ---------- state paths ---------- */

export function getPath(state: unknown, path: string): unknown {
    return path.split('.').reduce<unknown>((obj, key) => (obj == null ? obj : (obj as Record<string, unknown>)[key]), state);
}

/** A copy of `state` with the value at `path` replaced (array indexes allowed). */
export function setPath<T>(state: T, path: string, value: unknown): T {
    const [key, ...rest] = path.split('.');
    const current = state as unknown as Record<string, unknown> | unknown[];
    const next = rest.length ? setPath((current as Record<string, unknown>)[key], rest.join('.'), value) : value;
    if (Array.isArray(current)) {
        const copy = [...current];
        copy[Number(key)] = next;
        return copy as unknown as T;
    }
    return { ...current, [key]: next } as T;
}

/**
 * `override` merged onto `base` as upstream does when loading saved state
 * (arrays are replaced whole). Values a select stored as strings, where the
 * default is a number, become numbers, as upstream's arithmetic treats them.
 */
export function deepMerge<T>(base: T, override: unknown): T {
    if (Array.isArray(base)) return (Array.isArray(override) ? override : base) as T;
    if (typeof base !== 'object' || base === null) {
        if (override === undefined) return base;
        if (typeof base === 'number' && typeof override === 'string') {
            const parsed = Number(override);
            return (override.trim() !== '' && Number.isFinite(parsed) ? parsed : base) as T;
        }
        return override as T;
    }
    const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
    if (override && typeof override === 'object') {
        Object.keys(override).forEach((key) => {
            out[key] = deepMerge((base as Record<string, unknown>)[key], (override as Record<string, unknown>)[key]);
        });
    }
    return out as T;
}

export function normalizeS3cState(loaded: unknown): S3cState {
    return deepMerge(defaultS3cState(), loaded);
}

/** A scenario saved by name (its inputs are normalised when it is loaded). */
export interface S3cSavedScenario {
    id: string;
    name: string;
    state: unknown;
}

/** Saved scenarios from browser storage: entries with a string id and name; anything else is dropped. */
export function restoreSavedScenarios(stored: unknown): S3cSavedScenario[] {
    if (!Array.isArray(stored)) return [];
    return stored
        .filter((sc): sc is Record<string, unknown> => Boolean(sc) && typeof sc === 'object' && typeof sc.id === 'string' && typeof sc.name === 'string')
        .map((sc) => ({ id: sc.id as string, name: sc.name as string, state: sc.state }));
}

/* ---------- formatting ---------- */

export function s3cNum(n: number, dp = 2): string {
    if (!Number.isFinite(n)) return '0';
    return Number(n).toLocaleString(undefined, {
        minimumFractionDigits: dp,
        maximumFractionDigits: dp,
    });
}

export function s3cInt(n: number): string {
    if (!Number.isFinite(n)) return '0';
    return Math.round(n).toLocaleString();
}

export function currencySymbol(meta: S3cState['meta']): string {
    return meta.currency === 'USD' ? 'US$' : 'A$';
}

export function s3cMoney(n: number, meta: S3cState['meta'], dp = 2): string {
    return currencySymbol(meta) + s3cNum(Number.isFinite(n) ? n : 0, dp);
}

/** Money, plus the other currency when "show both currencies" is on. */
export function s3cMoneyBoth(n: number, meta: S3cState['meta']): string {
    const primary = s3cMoney(n, meta);
    if (!meta.showBothCurrencies) return primary;
    const rate = meta.usdToAud || 1;
    const other = meta.currency === 'USD' ? n * rate : n / rate;
    return `${primary} (${meta.currency === 'USD' ? 'A$' : 'US$'}${s3cNum(other)})`;
}

export function s3cPct(n: number): string {
    return `${s3cNum(n, 1)}%`;
}

/** Formats a result the way the page's data-s3c-fmt attribute asks. */
export function formatOutput(value: unknown, format: string, meta: S3cState['meta']): string {
    if (typeof value !== 'number') return String(value ?? '');
    switch (format) {
        case 'money':
            return s3cMoney(value, meta);
        case 'moneyBoth':
            return s3cMoneyBoth(value, meta);
        case 'int':
            return s3cInt(value);
        case 'pct':
            return s3cPct(value);
        case 'num0':
            return s3cNum(value, 0);
        case 'num1':
            return s3cNum(value, 1);
        case 'num3':
            return s3cNum(value, 3);
        case 'raw':
            return String(value);
        default:
            return s3cNum(value, 2);
    }
}

function clamp(n: number, lo: number, hi: number): number {
    if (!Number.isFinite(n)) return lo;
    return Math.min(hi, Math.max(lo, n));
}

function safeDiv(a: number, b: number): number {
    return b ? a / b : 0;
}

/* ---------- the model ---------- */

/** Upstream's risk tiers (CSS classes there): excellent, good, moderate, high, severe. */
export type S3cTone = 'excellent' | 'good' | 'moderate' | 'high' | 'severe';

export interface S3cCostCategory {
    key: string;
    label: string;
    monthly: number;
    group: 'write' | 'search' | 'both';
    annual: number;
    pct: number;
}

export interface S3cLifecycleTier {
    name: string;
    days: number;
    gb: number;
    monthly: number;
}

type NumericResult =
    | 'rawGbHour'
    | 'rawGbDay'
    | 'rawGbMonth'
    | 'rawTbMonth'
    | 'rawGbYear'
    | 'rawTbYear'
    | 'eventsPerSec'
    | 'peakEps'
    | 'eventsPerHour'
    | 'eventsPerDay'
    | 'eventsPerMonth'
    | 'eventsPerYear'
    | 'storedPercent'
    | 'compressedGbDay'
    | 'compressedGbMonth'
    | 'compressedTbMonth'
    | 'compressedGbYear'
    | 'compressedTbYear'
    | 'storageSavedGbYear'
    | 'compressionReductionPct'
    | 'retentionDays'
    | 'storedGb'
    | 'storedTb'
    | 'rawRetainedTb'
    | 'avgStoredGb'
    | 'monthlyGrowthGb'
    | 'annualGrowthTb'
    | 'ingestProcessorDaily'
    | 'ingestProcessorMonthly'
    | 'ingestProcessorAnnual'
    | 'indexedGbDay'
    | 'indexedPct'
    | 'indexedStoredGb'
    | 'splunkIndexMonthly'
    | 'splunkIndexAnnual'
    | 's3StorageClassPctSum'
    | 's3StorageMonthly'
    | 's3StorageAnnual'
    | 's3CostPerTbMonth'
    | 's3CostPerTbYear'
    | 'objectsPerDay'
    | 'objectsPerHour'
    | 'objectsPerMonth'
    | 'objectsPerYear'
    | 'objectsPerGb'
    | 'putRequestsMonth'
    | 'putRequestsYear'
    | 's3PutMonthly'
    | 's3PutAnnual'
    | 'getsPerDay'
    | 'getsPerMonth'
    | 'getsPerYear'
    | 'listsPerDay'
    | 'listsPerMonth'
    | 'listsPerYear'
    | 's3GetListMonthly'
    | 's3GetListAnnual'
    | 'kmsEncryptMonth'
    | 'kmsDecryptMonth'
    | 'kmsMonthly'
    | 'kmsAnnual'
    | 'newPartitionsMonth'
    | 'glueMonthly'
    | 'glueAnnual'
    | 'sqsRequestsMonth'
    | 'sqsRequestsYear'
    | 'sqsMonthly'
    | 'sqsAnnual'
    | 'writeTransferMonthly'
    | 'writeTransferAnnual'
    | 'searchTransferMonthly'
    | 'searchTransferAnnual'
    | 'transferMonthly'
    | 'transferAnnual'
    | 'pruningEfficiencyPct'
    | 'unoptimisedScanGbSearch'
    | 'effectiveScanGbSearch'
    | 'scanDataAvoidedGbSearch'
    | 'scanReductionPct'
    | 'bytesScannedPerSearch'
    | 'bytesReturnedPerSearch'
    | 'amplificationRatio'
    | 'poorScanTotalGb'
    | 'constrainedScanTotalGb'
    | 'guardrailReductionFactor'
    | 'tbScannedDay'
    | 'tbScannedMonth'
    | 'tbScannedYear'
    | 'tbReturnedMonth'
    | 'searchesPerMonth'
    | 'searchesPerYear'
    | 'federatedSearchMonthly'
    | 'federatedSearchAnnual'
    | 'costPerSearch'
    | 'costPerAnalyst'
    | 'replicaStorageMonthly'
    | 'replicationPutMonthly'
    | 'replicationTransferMonthly'
    | 'replicationMonthly'
    | 'replicationAnnual'
    | 'primaryStorageMonthly'
    | 'totalMonthly'
    | 'totalAnnual'
    | 'writeMonthly'
    | 'writeAnnual'
    | 'searchMonthly'
    | 'searchAnnual'
    | 'tcoMonthly'
    | 'tcoAnnual'
    | 'costPerRawGb'
    | 'costPerStoredGb'
    | 'costPerTbRetained'
    | 'costPerMillionEvents'
    | 'costPerSearchTotal'
    | 'costPerAnalystTotal'
    | 'costPerDatasource'
    | 'costPerYearRetention';

export type S3cResults = Record<NumericResult, number> & {
    lifecycleTiers?: S3cLifecycleTier[];
    archiveWarning: boolean;
    smallFileRisk: string;
    smallFileRiskClass: S3cTone;
    amplificationLabel: string;
    amplificationClass: S3cTone;
    categories: S3cCostCategory[];
    costDrivers: S3cCostCategory[];
};

const ARCHIVE_CLASSES = ['glacierIr', 'glacierFr', 'deepArchive'];

/** The full model: state -> results (upstream s3cCompute). */
export function computeS3c(state: S3cState): S3cResults {
    const r = {} as S3cResults;
    const v = state.volume;
    const c = state.compression;

    /* ---- 1. Data volume ---- */
    let rawGbDay = Math.max(0, v.rawGbDay);
    let eventsPerDay: number;
    if (v.inputMode === 'events') {
        eventsPerDay = Math.max(0, v.eventsPerSec) * 86400;
        rawGbDay = safeDiv(eventsPerDay * Math.max(1, v.avgEventBytes), 1e9);
    } else {
        eventsPerDay = v.avgEventBytes > 0 ? safeDiv(rawGbDay * 1e9, v.avgEventBytes) : 0;
    }
    const eventsPerSec = eventsPerDay / 86400;
    r.rawGbHour = rawGbDay / 24;
    r.rawGbDay = rawGbDay;
    r.rawGbMonth = rawGbDay * DAYS_PER_MONTH;
    r.rawTbMonth = r.rawGbMonth / 1000;
    r.rawGbYear = rawGbDay * 365;
    r.rawTbYear = r.rawGbYear / 1000;
    r.eventsPerSec = eventsPerSec;
    r.peakEps = eventsPerSec * Math.max(1, v.peakMultiplier);
    r.eventsPerHour = eventsPerDay / 24;
    r.eventsPerDay = eventsPerDay;
    r.eventsPerMonth = eventsPerDay * DAYS_PER_MONTH;
    r.eventsPerYear = eventsPerDay * 365;

    /* ---- 2. Compression ---- */
    let storedPercent: number;
    if (c.mode === 'none') storedPercent = 100;
    else if (c.mode === 'ratio') storedPercent = c.ratio > 0 ? 100 / c.ratio : 100;
    else if (c.mode === 'custom') storedPercent = rawGbDay > 0 ? clamp((100 * c.customGbDay) / rawGbDay, 0, 100) : 0;
    else storedPercent = clamp(c.storedPercent, 0, 100);
    r.storedPercent = storedPercent;
    const compressedGbDay = (rawGbDay * storedPercent) / 100;
    r.compressedGbDay = compressedGbDay;
    r.compressedGbMonth = compressedGbDay * DAYS_PER_MONTH;
    r.compressedTbMonth = r.compressedGbMonth / 1000;
    r.compressedGbYear = compressedGbDay * 365;
    r.compressedTbYear = r.compressedGbYear / 1000;
    r.storageSavedGbYear = r.rawGbYear - r.compressedGbYear;
    r.compressionReductionPct = r.rawGbYear > 0 ? (100 * r.storageSavedGbYear) / r.rawGbYear : 0;

    /* ---- 3. Retention & stored capacity ---- */
    const retentionDays = Math.max(0, state.retention.days);
    r.retentionDays = retentionDays;
    const storedGb = compressedGbDay * retentionDays;
    r.storedGb = storedGb;
    r.storedTb = storedGb / 1000;
    r.rawRetainedTb = (rawGbDay * retentionDays) / 1000;
    r.avgStoredGb = storedGb / 2;
    r.monthlyGrowthGb = compressedGbDay * DAYS_PER_MONTH;
    r.annualGrowthTb = r.compressedTbYear;

    /* ---- 4. Ingest Processor ---- */
    const ip = state.ingestProcessor;
    let ipMonthly: number;
    if (ip.model === 'perGb') ipMonthly = r.compressedGbMonth * ip.costPerGb;
    else if (ip.model === 'workloadUnit') ipMonthly = ip.workloadUnits * ip.costPerWorkloadUnit;
    else if (ip.model === 'flat') ipMonthly = ip.flatMonthly;
    else ipMonthly = ip.customMonthlyCost;
    ipMonthly *= 1 - clamp(ip.contractDiscountPct, 0, 100) / 100;
    r.ingestProcessorDaily = ipMonthly / DAYS_PER_MONTH;
    r.ingestProcessorMonthly = ipMonthly;
    r.ingestProcessorAnnual = ipMonthly * 12;

    /* ---- 5. Splunk indexed copy ---- */
    const si = state.splunkIndex;
    const indexedPct = si.enabled ? clamp(si.indexedPercent, 0, 100) : 0;
    const indexedGbDay = (compressedGbDay * indexedPct) / 100;
    r.indexedGbDay = indexedGbDay;
    r.indexedPct = indexedPct;
    r.indexedStoredGb = indexedGbDay * Math.min(si.retentionDaysIndex, retentionDays);
    const splunkIndexMonthly = si.enabled ? indexedGbDay * DAYS_PER_MONTH * si.costPerGb + si.workloadCost + si.otherMonthly : 0;
    r.splunkIndexMonthly = splunkIndexMonthly;
    r.splunkIndexAnnual = splunkIndexMonthly * 12;

    /* ---- 6. S3 storage classes & lifecycle ---- */
    let s3StorageMonthly = 0;
    let pctSum = 0;
    const classById: Record<string, S3cStorageClass | undefined> = {};
    state.s3Storage.classes.forEach((cl) => {
        classById[cl.id] = cl;
    });
    if (state.lifecycle.enabled) {
        const lc = state.lifecycle;
        const t1 = Math.min(lc.tier1Days, retentionDays);
        const t2 = Math.min(lc.tier2Days, retentionDays) - t1;
        const t3 = Math.min(lc.tier3Days, retentionDays) - t1 - t2;
        const tiers = [
            { days: Math.max(0, t1), cls: classById[lc.tier1Class] },
            { days: Math.max(0, t2), cls: classById[lc.tier2Class] },
            { days: Math.max(0, t3), cls: classById[lc.tier3Class] },
            {
                days: Math.max(0, retentionDays - lc.tier3Days),
                cls: classById[lc.tier4Class],
            },
        ];
        r.lifecycleTiers = tiers.map((t) => {
            const gb = compressedGbDay * Math.max(0, t.days);
            const monthly = gb * (t.cls ? t.cls.costPerGbMonth : 0);
            s3StorageMonthly += monthly;
            return {
                name: t.cls ? t.cls.name : '-',
                days: Math.max(0, t.days),
                gb,
                monthly,
            };
        });
    } else {
        state.s3Storage.classes.forEach((cl) => {
            pctSum += cl.pctOfData;
            s3StorageMonthly += ((storedGb * cl.pctOfData) / 100) * cl.costPerGbMonth;
        });
    }
    r.s3StorageClassPctSum = pctSum;
    r.s3StorageMonthly = s3StorageMonthly;
    r.s3StorageAnnual = s3StorageMonthly * 12;
    r.s3CostPerTbMonth = safeDiv(s3StorageMonthly, r.storedTb);
    r.s3CostPerTbYear = r.s3CostPerTbMonth * 12;
    const anyArchive = state.s3Storage.classes.some((cl) => cl.pctOfData > 0 && ARCHIVE_CLASSES.includes(cl.id));
    r.archiveWarning =
        anyArchive ||
        (state.lifecycle.enabled && [state.lifecycle.tier3Class, state.lifecycle.tier4Class].some((id) => ARCHIVE_CLASSES.includes(id)));

    /* ---- 7. Object sizing & PUT ---- */
    const objMb = Math.max(0.001, state.objectSize.targetMb);
    const objectsPerDay = safeDiv(compressedGbDay * 1000, objMb);
    r.objectsPerDay = objectsPerDay;
    r.objectsPerHour = objectsPerDay / 24;
    r.objectsPerMonth = objectsPerDay * DAYS_PER_MONTH;
    r.objectsPerYear = objectsPerDay * 365;
    let risk: [string, S3cTone];
    if (objMb < 1) risk = ['Severe', 'severe'];
    else if (objMb < 8) risk = ['High', 'high'];
    else if (objMb < 32) risk = ['Moderate', 'moderate'];
    else if (objMb < 128) risk = ['Good', 'good'];
    else risk = ['Excellent', 'excellent'];
    [r.smallFileRisk, r.smallFileRiskClass] = risk;
    r.objectsPerGb = safeDiv(objectsPerDay, compressedGbDay);
    r.putRequestsMonth = r.objectsPerMonth;
    r.putRequestsYear = objectsPerDay * 365;
    r.s3PutMonthly = safeDiv(r.putRequestsMonth, 1000) * state.s3Put.costPer1000;
    r.s3PutAnnual = r.s3PutMonthly * 12;

    /* ---- 8. GET/LIST (Federated Search requests) ---- */
    const gl = state.s3GetList;
    const fs = state.federatedSearch;
    const searchesPerDay = (fs.searchesPerDay * clamp(fs.pctSearchesTargetS3, 0, 100)) / 100;
    const getsPerDay = searchesPerDay * gl.objectsPerSearch * gl.getsPerSearchObject;
    const listsPerDay = searchesPerDay * gl.listsPerSearch;
    r.getsPerDay = getsPerDay;
    r.getsPerMonth = getsPerDay * DAYS_PER_MONTH;
    r.getsPerYear = getsPerDay * 365;
    r.listsPerDay = listsPerDay;
    r.listsPerMonth = listsPerDay * DAYS_PER_MONTH;
    r.listsPerYear = listsPerDay * 365;
    r.s3GetListMonthly = safeDiv(r.getsPerMonth, 1000) * gl.getCostPer1000 + safeDiv(r.listsPerMonth, 1000) * gl.listCostPer1000;
    r.s3GetListAnnual = r.s3GetListMonthly * 12;

    /* ---- 9. KMS ---- */
    const { kms } = state;
    let kmsMonthly = 0;
    let kmsEncryptMonth = 0;
    let kmsDecryptMonth = 0;
    if (kms.enabled) {
        kmsEncryptMonth = r.objectsPerMonth;
        kmsDecryptMonth = r.getsPerMonth;
        kmsMonthly = kms.keyMonthlyCost + safeDiv(kmsEncryptMonth + kmsDecryptMonth, 10000) * kms.costPer10000;
    }
    r.kmsEncryptMonth = kmsEncryptMonth;
    r.kmsDecryptMonth = kmsDecryptMonth;
    r.kmsMonthly = kmsMonthly;
    r.kmsAnnual = kmsMonthly * 12;

    /* ---- 10. Glue / metadata ---- */
    const { glue } = state;
    let glueMonthly = 0;
    if (glue.enabled) {
        const crawlerMonthly = glue.crawlerRunsPerDay * (glue.crawlerDurationMinutes / 60) * glue.costPerDpuHour * DAYS_PER_MONTH;
        // Roughly a few catalog calls per new partition.
        const catalogRequests = glue.newPartitionsPerDay * DAYS_PER_MONTH * 4;
        glueMonthly = crawlerMonthly + safeDiv(catalogRequests, 1e6) * glue.catalogRequestCostPerMillion + glue.flatMonthly;
    }
    r.newPartitionsMonth = glue.newPartitionsPerDay * DAYS_PER_MONTH;
    r.glueMonthly = glueMonthly;
    r.glueAnnual = glueMonthly * 12;

    /* ---- 11. SQS ---- */
    const { sqs } = state;
    let sqsMonthly = 0;
    if (sqs.enabled) {
        const requestsPerDay = objectsPerDay * sqs.messagesPerObject * sqs.requestsPerMessage;
        r.sqsRequestsMonth = requestsPerDay * DAYS_PER_MONTH;
        r.sqsRequestsYear = requestsPerDay * 365;
        sqsMonthly = safeDiv(r.sqsRequestsMonth, 1e6) * sqs.costPerMillion;
    } else {
        r.sqsRequestsMonth = 0;
        r.sqsRequestsYear = 0;
    }
    r.sqsMonthly = sqsMonthly;
    r.sqsAnnual = sqsMonthly * 12;

    /* ---- 12. Data transfer ---- */
    const tr = state.transfer;
    const writeTransferMonthly = r.compressedGbMonth * (tr.writeIngressCostPerGb + tr.writeEgressCostPerGb + tr.crossCloudCostPerGb);
    const fedGbReturnedMonth = searchesPerDay * fs.avgGbReturnedPerSearch * DAYS_PER_MONTH;
    let searchTransferRate = tr.searchSameRegionCostPerGb;
    if (tr.searchTransferModel === 'crossRegion') searchTransferRate = tr.searchCrossRegionCostPerGb;
    else if (tr.searchTransferModel === 'internet') searchTransferRate = tr.searchInternetEgressCostPerGb;
    const searchTransferMonthly = fedGbReturnedMonth * searchTransferRate;
    r.writeTransferMonthly = writeTransferMonthly;
    r.writeTransferAnnual = writeTransferMonthly * 12;
    r.searchTransferMonthly = searchTransferMonthly;
    r.searchTransferAnnual = searchTransferMonthly * 12;
    r.transferMonthly = writeTransferMonthly + searchTransferMonthly;
    r.transferAnnual = r.transferMonthly * 12;

    /* ---- 13. Partitioning & search amplification ---- */
    const part = state.partitioning;
    const pruningPct = clamp(part.pruningEfficiencyPct, 0, 99.999);
    r.pruningEfficiencyPct = pruningPct;
    const unoptimisedScanGbSearch = fs.avgGbScannedPerSearch;
    const effectiveScanGbSearch = unoptimisedScanGbSearch * (1 - pruningPct / 100);
    r.unoptimisedScanGbSearch = unoptimisedScanGbSearch;
    r.effectiveScanGbSearch = effectiveScanGbSearch;
    r.scanDataAvoidedGbSearch = unoptimisedScanGbSearch - effectiveScanGbSearch;
    r.scanReductionPct = unoptimisedScanGbSearch > 0 ? (100 * r.scanDataAvoidedGbSearch) / unoptimisedScanGbSearch : 0;
    const bytesReturned = Math.max(0.000001, fs.avgGbReturnedPerSearch);
    const amplification = safeDiv(effectiveScanGbSearch, bytesReturned);
    r.bytesScannedPerSearch = effectiveScanGbSearch;
    r.bytesReturnedPerSearch = bytesReturned;
    r.amplificationRatio = amplification;
    let amp: [string, S3cTone];
    if (amplification > 10000) amp = ['Severe', 'severe'];
    else if (amplification > 1000) amp = ['Poor', 'high'];
    else if (amplification > 100) amp = ['Moderate', 'moderate'];
    else if (amplification > 10) amp = ['Good', 'good'];
    else amp = ['Excellent', 'excellent'];
    [r.amplificationLabel, r.amplificationClass] = amp;
    // Guardrail: unconstrained versus constrained searches.
    r.poorScanTotalGb = unoptimisedScanGbSearch * fs.searchesPerDay;
    r.constrainedScanTotalGb = part.constrainedGbPerSearch * fs.searchesPerDay;
    r.guardrailReductionFactor = r.constrainedScanTotalGb > 0 ? r.poorScanTotalGb / r.constrainedScanTotalGb : 0;

    /* ---- 14. Federated Search ---- */
    r.tbScannedDay = (searchesPerDay * effectiveScanGbSearch) / 1000;
    r.tbScannedMonth = r.tbScannedDay * DAYS_PER_MONTH;
    r.tbScannedYear = r.tbScannedDay * 365;
    r.tbReturnedMonth = fedGbReturnedMonth / 1000;
    const searchesMonth = searchesPerDay * DAYS_PER_MONTH;
    r.searchesPerMonth = searchesMonth;
    r.searchesPerYear = fs.searchesPerDay * 365;
    const fedSearchMonthly = searchesMonth * fs.searchWorkloadCostPerSearch + fs.entitlementMonthly + fs.customMonthly;
    r.federatedSearchMonthly = fedSearchMonthly;
    r.federatedSearchAnnual = fedSearchMonthly * 12;
    r.costPerSearch = safeDiv(fedSearchMonthly, searchesMonth);
    r.costPerAnalyst = safeDiv(fedSearchMonthly, Math.max(1, fs.analysts));

    /* ---- 15. Replication ---- */
    const rep = state.replication;
    let replicaStorageMonthly = 0;
    let replicationPutMonthly = 0;
    let replicationTransferMonthly = 0;
    if (rep.mode !== 'none') {
        const share = clamp(rep.replicaPercent, 0, 100) / 100;
        replicaStorageMonthly = storedGb * share * rep.secondaryStorageCostPerGbMonth;
        replicationPutMonthly = safeDiv(objectsPerDay * DAYS_PER_MONTH * share, 1000) * rep.putCostPer1000;
        if (rep.mode === 'crr') replicationTransferMonthly = compressedGbDay * DAYS_PER_MONTH * share * rep.transferCostPerGb;
    }
    r.replicaStorageMonthly = replicaStorageMonthly;
    r.replicationPutMonthly = replicationPutMonthly;
    r.replicationTransferMonthly = replicationTransferMonthly;
    r.replicationMonthly = replicaStorageMonthly + replicationPutMonthly + replicationTransferMonthly;
    r.replicationAnnual = r.replicationMonthly * 12;
    r.primaryStorageMonthly = s3StorageMonthly;

    /* ---- 16. Cost summary ---- */
    const categories: Array<Omit<S3cCostCategory, 'annual' | 'pct'>> = [
        {
            key: 'ingest',
            label: 'Splunk Ingest Processor',
            monthly: r.ingestProcessorMonthly,
            group: 'write',
        },
        {
            key: 'splunkIndex',
            label: 'Splunk indexing',
            monthly: r.splunkIndexMonthly,
            group: 'write',
        },
        {
            key: 's3Storage',
            label: 'S3 storage',
            monthly: r.s3StorageMonthly,
            group: 'write',
        },
        { key: 's3Put', label: 'S3 PUT', monthly: r.s3PutMonthly, group: 'write' },
        {
            key: 's3GetList',
            label: 'S3 GET / LIST',
            monthly: r.s3GetListMonthly,
            group: 'search',
        },
        { key: 'kms', label: 'AWS KMS', monthly: r.kmsMonthly, group: 'both' },
        { key: 'glue', label: 'AWS Glue', monthly: r.glueMonthly, group: 'both' },
        { key: 'sqs', label: 'Amazon SQS', monthly: r.sqsMonthly, group: 'write' },
        {
            key: 'transfer',
            label: 'Data transfer',
            monthly: r.transferMonthly,
            group: 'both',
        },
        {
            key: 'replication',
            label: 'Replication',
            monthly: r.replicationMonthly,
            group: 'write',
        },
        {
            key: 'federatedSearch',
            label: 'Federated Search',
            monthly: r.federatedSearchMonthly,
            group: 'search',
        },
    ];
    const totalMonthly = categories.reduce((sum, category) => sum + category.monthly, 0);
    r.categories = categories.map((category) => ({
        ...category,
        annual: category.monthly * 12,
        pct: totalMonthly > 0 ? (100 * category.monthly) / totalMonthly : 0,
    }));
    r.totalMonthly = totalMonthly;
    r.totalAnnual = totalMonthly * 12;
    // KMS and Glue serve both paths, so each is split half and half.
    r.writeMonthly =
        r.ingestProcessorMonthly +
        r.splunkIndexMonthly +
        r.s3StorageMonthly +
        r.s3PutMonthly +
        r.kmsMonthly * 0.5 +
        r.glueMonthly * 0.5 +
        r.sqsMonthly +
        r.writeTransferMonthly +
        r.replicationMonthly;
    r.searchMonthly = r.s3GetListMonthly + r.federatedSearchMonthly + r.kmsMonthly * 0.5 + r.glueMonthly * 0.5 + r.searchTransferMonthly;
    r.writeAnnual = r.writeMonthly * 12;
    r.searchAnnual = r.searchMonthly * 12;
    r.tcoMonthly = r.writeMonthly + r.searchMonthly;
    r.tcoAnnual = r.tcoMonthly * 12;
    r.costPerRawGb = safeDiv(totalMonthly, r.rawGbMonth);
    r.costPerStoredGb = safeDiv(totalMonthly, storedGb);
    r.costPerTbRetained = safeDiv(totalMonthly, r.storedTb);
    r.costPerMillionEvents = safeDiv(totalMonthly, r.eventsPerMonth / 1e6);
    r.costPerSearchTotal = safeDiv(r.searchMonthly, searchesMonth);
    r.costPerAnalystTotal = safeDiv(r.searchMonthly, Math.max(1, fs.analysts));
    r.costPerDatasource = safeDiv(totalMonthly, Math.max(1, v.numSources));
    r.costPerYearRetention = safeDiv(r.totalAnnual, Math.max(1, retentionDays / 365));
    r.costDrivers = [...r.categories].sort((a, b) => b.monthly - a.monthly).filter((category) => category.monthly > 0);
    return r;
}

/* ---------- scenario comparison ---------- */

export interface S3cScenario {
    name: string;
    /** Short name for charts ("A", "B", ...). */
    short: string;
    results: S3cResults;
    badges: Array<{ label: string; tone: 'good' | 'severe' }>;
}

/** The four built-in architecture scenarios, varying the indexed share and (for D) pruning. */
export function computeScenarios(state: S3cState): S3cScenario[] {
    const pruning = state.partitioning.pruningEfficiencyPct;
    const definitions = [
        { name: 'A -- Baseline (100% Splunk + S3)', indexedPercent: 100, pruning },
        {
            name: 'B -- Selective Indexing (25% Splunk + 100% S3)',
            indexedPercent: 25,
            pruning,
        },
        {
            name: 'C -- Archive Focused (0% Splunk + 100% S3)',
            indexedPercent: 0,
            pruning,
        },
        {
            name: 'D -- Optimised Federated Search (25% Splunk + aggressive pruning)',
            indexedPercent: 25,
            pruning: Math.max(pruning, 95),
        },
    ];
    const rows = definitions.map((definition) => {
        const scenarioState: S3cState = {
            ...state,
            splunkIndex: {
                ...state.splunkIndex,
                enabled: definition.indexedPercent > 0,
                indexedPercent: definition.indexedPercent,
            },
            partitioning: {
                ...state.partitioning,
                pruningEfficiencyPct: definition.pruning,
            },
        };
        return {
            name: definition.name,
            short: definition.name.split(' -- ')[0],
            results: computeS3c(scenarioState),
        };
    });
    const splunk = (res: S3cResults) => res.splunkIndexMonthly + res.ingestProcessorMonthly;
    const search = (res: S3cResults) => res.federatedSearchMonthly + res.s3GetListMonthly;
    const lowest = (value: (res: S3cResults) => number) => Math.min(...rows.map((row) => value(row.results)));
    const lowestCost = lowest((res) => res.totalMonthly);
    const highestCost = Math.max(...rows.map((row) => row.results.totalMonthly));
    const lowestS3 = lowest((res) => res.s3StorageMonthly);
    const lowestSplunk = lowest(splunk);
    const lowestSearch = lowest(search);
    const lowestScan = lowest((res) => res.tbScannedMonth);
    return rows.map((row) => {
        const res = row.results;
        const badges: S3cScenario['badges'] = [];
        if (res.totalMonthly === lowestCost) badges.push({ label: 'Lowest total cost', tone: 'good' });
        if (res.totalMonthly === highestCost) badges.push({ label: 'Highest total cost', tone: 'severe' });
        if (splunk(res) === lowestSplunk) badges.push({ label: 'Lowest Splunk cost', tone: 'good' });
        if (res.s3StorageMonthly === lowestS3) badges.push({ label: 'Lowest S3 cost', tone: 'good' });
        if (search(res) === lowestSearch) badges.push({ label: 'Lowest search cost', tone: 'good' });
        if (res.tbScannedMonth === lowestScan) badges.push({ label: 'Lowest data scan', tone: 'good' });
        return { ...row, badges };
    });
}

/* ---------- long-term projection ---------- */

export interface S3cProjectionRow {
    year: number;
    annual: number;
    cumulative: number;
}

/** Annual cost and cumulative TCO at years 1, 2, 3, 5 and 7. */
export function projectCosts(state: S3cState, results: S3cResults): S3cProjectionRow[] {
    const g = state.growth;
    let cumulative = 0;
    let runningMonthly = results.totalMonthly;
    let lastYear = 0;
    return [1, 2, 3, 5, 7].map((year) => {
        for (let yr = lastYear + 1; yr <= year; yr += 1) {
            runningMonthly *=
                (1 + g.annualDataGrowthPct / 100) *
                (1 + g.annualAwsPriceChangePct / 100) *
                (1 + g.annualSplunkPriceChangePct / 100) *
                // Search and analysts drive only part of the total, so they are half-weighted.
                (1 + g.annualSearchGrowthPct / 200) *
                (1 + g.annualAnalystGrowthPct / 200);
            cumulative += runningMonthly * 12;
        }
        lastYear = year;
        return { year, annual: runningMonthly * 12, cumulative };
    });
}

/* ---------- break-even ---------- */

export interface S3cBreakEven {
    splunkCostPerGbMonth: number;
    /** Keeping this volume fully indexed in Splunk, per month. */
    splunkFullMonthly: number;
    /** S3 storage + PUT + KMS + Glue, per month. */
    s3FixedMonthly: number;
    budgetForSearch: number;
    perSearchCost: number;
    /** Infinity when searches cost nothing. */
    breakEvenSearchesMonth: number;
    breakEvenSearchesDay: number;
}

export function breakEven(state: S3cState, results: S3cResults): S3cBreakEven {
    const { splunkCostPerGbMonth } = state.breakEven;
    const splunkFullMonthly = results.compressedGbDay * splunkCostPerGbMonth;
    const s3FixedMonthly = results.s3StorageMonthly + results.s3PutMonthly + results.kmsMonthly + results.glueMonthly;
    const gl = state.s3GetList;
    const perSearchCost =
        state.federatedSearch.searchWorkloadCostPerSearch +
        state.federatedSearch.avgGbReturnedPerSearch * (state.transfer.searchSameRegionCostPerGb || 0) +
        (gl.objectsPerSearch / 1000) * gl.getCostPer1000 +
        (gl.listsPerSearch / 1000) * gl.listCostPer1000;
    const budgetForSearch = splunkFullMonthly - s3FixedMonthly;
    const breakEvenSearchesMonth = perSearchCost > 0 ? budgetForSearch / perSearchCost : Infinity;
    return {
        splunkCostPerGbMonth,
        splunkFullMonthly,
        s3FixedMonthly,
        budgetForSearch,
        perSearchCost,
        breakEvenSearchesMonth,
        breakEvenSearchesDay: breakEvenSearchesMonth / DAYS_PER_MONTH,
    };
}

/* ---------- recommendations & assumptions ---------- */

/** Flags raised against the configured thresholds (upstream's wording). */
export function recommendations(state: S3cState, results: S3cResults): string[] {
    const recs: string[] = [];
    if (results.compressionReductionPct < 40) {
        recs.push(
            `Compression represents a significant storage optimisation opportunity -- current stored percentage is ${s3cNum(results.storedPercent, 0)}% of raw. Review parsing/format choices and compression settings.`
        );
    }
    if (results.smallFileRiskClass === 'high' || results.smallFileRiskClass === 'severe') {
        recs.push(
            `Object count is high relative to stored volume (target object size ${s3cNum(state.objectSize.targetMb, 0)} MB). Consider batching objects to reduce PUT/GET/LIST and metadata overhead.`
        );
    }
    if (results.amplificationClass === 'high' || results.amplificationClass === 'severe') {
        recs.push(
            `Searches are scanning substantially more data than they return (amplification ratio ${s3cInt(results.amplificationRatio)}:1). Review partitioning, search time ranges, and SPL constraints.`
        );
    }
    if (results.pruningEfficiencyPct < 75) {
        recs.push(
            `Partition pruning efficiency is only ${s3cNum(results.pruningEfficiencyPct, 0)}%. Increase selectivity using time, dataset, source, sourcetype, tenant, or environment partitions.`
        );
    }
    if (state.federatedSearch.searchesPerDay > 100) {
        recs.push(
            `This dataset may be too frequently queried for an archive-first S3 model at ${state.federatedSearch.searchesPerDay} searches/day. Compare the cost of retaining the most frequently accessed period in Splunk instead.`
        );
    }
    if (results.archiveWarning) {
        recs.push(
            'Archive storage classes are selected while Federated Search may require immediate object access. This can introduce retrieval delay, retrieval charges, minimum storage duration, or restore requirements incompatible with interactive SOC investigations.'
        );
    }
    if (results.s3StorageClassPctSum !== 100 && !state.lifecycle.enabled) {
        recs.push(
            `S3 storage class percentages sum to ${s3cNum(results.s3StorageClassPctSum, 0)}%, not 100%. Storage cost figures will under- or over-state actual spend until this is corrected.`
        );
    }
    if (!recs.length)
        recs.push(
            'No automatic flags raised against the configured thresholds. Review the Assumptions Register before treating any figure as final.'
        );
    return recs;
}

/** The assumptions register: parameter, value, unit, source, entered/calculated, confidence. */
export function assumptions(state: S3cState): string[][] {
    return [
        ['Raw data volume', `${state.volume.rawGbDay} GB/day`, 'GB/day', 'User-entered', 'User-entered', 'Confirmed'],
        ['Compression / stored %', `${state.compression.storedPercent}%`, '% of raw', 'User-entered', 'User-entered', 'Estimated'],
        ['Retention period', `${state.retention.days} days`, 'days', 'User-entered', 'User-entered', 'Confirmed'],
        ['AWS region', 'Asia Pacific (Sydney) ap-southeast-2', 'region', 'User-specified requirement', 'User-entered', 'Confirmed'],
        ['Ingest Processor cost model', state.ingestProcessor.model, 'model', 'User-selected', 'User-entered', 'Assumed'],
        ['Partition pruning efficiency', `${state.partitioning.pruningEfficiencyPct}%`, '%', 'User estimate', 'User-entered', 'Estimated'],
        ['Federated Search frequency', `${state.federatedSearch.searchesPerDay}/day`, 'searches/day', 'User estimate', 'User-entered', 'Estimated'],
        ['All AWS/Splunk unit prices', 'See Pricing Configuration', 'various', 'User-supplied -- not authoritative', 'User-entered', 'Unknown'],
    ];
}

/* ---------- capacity dashboard & charts ---------- */

/** Headline figures, as [label, value] (also the capacity CSV, unformatted). */
export function capacityFigures(state: S3cState, results: S3cResults): Array<{ label: string; display: string; value: number }> {
    const money = (n: number) => s3cMoney(n, state.meta);
    return [
        {
            label: 'Raw GB/day',
            value: results.rawGbDay,
            display: s3cNum(results.rawGbDay, 1),
        },
        {
            label: 'Compressed GB/day',
            value: results.compressedGbDay,
            display: s3cNum(results.compressedGbDay, 1),
        },
        {
            label: 'Raw TB/year',
            value: results.rawTbYear,
            display: s3cNum(results.rawTbYear, 2),
        },
        {
            label: 'Stored TB',
            value: results.storedTb,
            display: s3cNum(results.storedTb, 2),
        },
        {
            label: 'Objects/day',
            value: results.objectsPerDay,
            display: s3cInt(results.objectsPerDay),
        },
        {
            label: 'Objects/year',
            value: results.objectsPerYear,
            display: s3cInt(results.objectsPerYear),
        },
        {
            label: 'Searches/day',
            value: state.federatedSearch.searchesPerDay,
            display: s3cInt(state.federatedSearch.searchesPerDay),
        },
        {
            label: 'TB scanned/month',
            value: results.tbScannedMonth,
            display: s3cNum(results.tbScannedMonth, 2),
        },
        {
            label: 'TB returned/month',
            value: results.tbReturnedMonth,
            display: s3cNum(results.tbReturnedMonth, 3),
        },
        {
            label: 'Search amplification',
            value: results.amplificationRatio,
            display: `${s3cInt(results.amplificationRatio)}:1`,
        },
        {
            label: 'Partition pruning',
            value: results.pruningEfficiencyPct,
            display: `${s3cNum(results.pruningEfficiencyPct, 0)}%`,
        },
        {
            label: 'Monthly cost',
            value: results.totalMonthly,
            display: money(results.totalMonthly),
        },
        {
            label: 'Annual cost',
            value: results.totalAnnual,
            display: money(results.totalAnnual),
        },
    ];
}

export interface ChartPoint {
    label: string;
    value: number;
    display: string;
}

/** Monthly cost over the first year, growing with the annual data growth rate. */
export function costTrend(state: S3cState, results: S3cResults): ChartPoint[] {
    let running = results.totalMonthly;
    return Array.from({ length: 12 }, (_, index) => {
        if (index > 0) running *= 1 + state.growth.annualDataGrowthPct / 1200;
        return {
            label: `M${index + 1}`,
            value: running,
            display: s3cMoney(running, state.meta),
        };
    });
}

/** Stored TB month by month until the retention window fills. */
export function storageGrowth(state: S3cState, results: S3cResults): ChartPoint[] {
    return Array.from({ length: 12 }, (_, index) => {
        const tb = (results.compressedGbDay * Math.min((index + 1) * DAYS_PER_MONTH, state.retention.days)) / 1000;
        return {
            label: `M${index + 1}`,
            value: tb,
            display: `${s3cNum(tb, 1)} TB`,
        };
    });
}

/* ---------- exports ---------- */

const fixed = (n: number, dp: number) => n.toFixed(dp);

export function costSummaryCsv(results: S3cResults): string[][] {
    return [
        ...results.categories.map((c) => [c.label, fixed(c.monthly, 2), fixed(c.annual, 2), fixed(c.pct, 1)]),
        ['TOTAL', fixed(results.totalMonthly, 2), fixed(results.totalAnnual, 2), '100'],
    ];
}

export function capacityCsv(state: S3cState, results: S3cResults): string[][] {
    const items: Array<[string, number]> = [
        ['Raw GB/day', results.rawGbDay],
        ['Compressed GB/day', results.compressedGbDay],
        ['Raw TB/year', results.rawTbYear],
        ['Stored TB', results.storedTb],
        ['Objects/day', results.objectsPerDay],
        ['Objects/year', results.objectsPerYear],
        ['Searches/day', state.federatedSearch.searchesPerDay],
        ['TB scanned/month', results.tbScannedMonth],
        ['TB returned/month', results.tbReturnedMonth],
        ['Search amplification ratio', results.amplificationRatio],
        ['Partition pruning efficiency %', results.pruningEfficiencyPct],
        ['Monthly cost', results.totalMonthly],
        ['Annual cost', results.totalAnnual],
    ];
    return items.map(([label, value]) => [label, fixed(value, 3)]);
}

export function scenarioCsv(scenarios: S3cScenario[]): string[][] {
    return scenarios.map(({ name, results: res }) => [
        name,
        fixed(res.indexedGbDay, 1),
        fixed(res.storedTb, 2),
        fixed(res.tbScannedMonth, 2),
        fixed(res.totalMonthly, 2),
        fixed(res.totalAnnual, 2),
        fixed(res.totalAnnual * 3, 2),
        fixed(res.totalAnnual * 5, 2),
    ]);
}

/** The Markdown report (upstream's "Export Markdown report"). */
export function markdownReport(state: S3cState, results: S3cResults): string {
    const r = results;
    const st = state;
    const money = (n: number) => s3cMoney(n, st.meta);
    const risks = [
        r.archiveWarning ? '- Archive storage classes are selected; Federated Search may need immediate object access.\n' : '',
        r.s3StorageClassPctSum !== 100 && !st.lifecycle.enabled ? '- S3 storage class percentages do not sum to 100%.\n' : '',
    ].join('');
    const drivers = r.costDrivers
        .slice(0, 5)
        .map((c, i) => `${i + 1}. ${c.label} -- ${money(c.monthly)}/mo (${s3cNum(c.pct, 1)}%)`)
        .join('\n');
    const recs = recommendations(st, r)
        .map((text) => `- ${text}`)
        .join('\n');
    return `# Splunk Cloud -> Ingest Processor -> Amazon S3 -> Federated Search Cost & Size Report

## Architecture
Ingest Processor -> Sydney S3 (ap-southeast-2) for write/retention; Splunk Federated Search -> Sydney S3 for search.
${st.splunkIndex.enabled ? `A Splunk-indexed copy is also retained (${st.splunkIndex.indexedPercent}% of data, ${st.splunkIndex.retentionDaysIndex} days).` : 'No Splunk-indexed copy is modelled (S3-only for this run).'}

## AWS region
Amazon Web Services, Asia Pacific (Sydney), ap-southeast-2, data residency Australia.

## Assumptions
- Raw data: ${s3cNum(r.rawGbDay, 1)} GB/day
- Compression: ${s3cNum(r.storedPercent, 1)}% of raw stored
- Retention: ${st.retention.days} days
- Partition pruning efficiency: ${s3cNum(r.pruningEfficiencyPct, 1)}%
- Federated Search: ${st.federatedSearch.searchesPerDay} searches/day, ${s3cNum(st.federatedSearch.avgGbScannedPerSearch, 1)} GB scanned/search (unoptimised), ${s3cNum(st.federatedSearch.avgGbReturnedPerSearch, 3)} GB returned/search
All prices are user-supplied and must be validated against current AWS/Splunk pricing before use in a purchasing decision.

## Data volume
Raw: ${s3cNum(r.rawGbDay, 1)} GB/day, ${s3cNum(r.rawTbYear, 2)} TB/year.
Compressed: ${s3cNum(r.compressedGbDay, 1)} GB/day, ${s3cNum(r.compressedTbYear, 2)} TB/year.

## Retention & storage
Stored capacity: ${s3cNum(r.storedTb, 2)} TB at ${st.retention.days} days retention.

## Object sizing
Target object size: ${st.objectSize.targetMb} MB -> ${s3cInt(r.objectsPerDay)} objects/day (${s3cInt(r.objectsPerYear)}/year). Small file risk: ${r.smallFileRisk}.

## Search behaviour & amplification
Search Amplification Ratio: ${s3cInt(r.amplificationRatio)}:1 (${r.amplificationLabel}). Bytes scanned/search: ${s3cNum(r.bytesScannedPerSearch, 1)} GB. Bytes returned/search: ${s3cNum(r.bytesReturnedPerSearch, 3)} GB.

## Partition pruning
Unoptimised scan: ${s3cNum(r.unoptimisedScanGbSearch, 1)} GB/search. Effective scan after pruning: ${s3cNum(r.effectiveScanGbSearch, 1)} GB/search (${s3cNum(r.pruningEfficiencyPct, 1)}% pruning).

## Cost summary
Monthly: ${money(r.totalMonthly)}. Annual: ${money(r.totalAnnual)}.
Write/Retention cost: ${money(r.writeMonthly)}/mo. Search cost: ${money(r.searchMonthly)}/mo. Combined TCO: ${money(r.tcoMonthly)}/mo.
3-year TCO: ${money(r.tcoAnnual * 3)}. 5-year TCO: ${money(r.tcoAnnual * 5)}.

## Major cost drivers
${drivers}

## Risks
${risks}- All monetary figures depend entirely on user-supplied prices in Pricing Configuration -- none are authoritative Splunk or AWS list prices.

## Recommendations
${recs}

---
Generated by the LATCH S3 Cost & Size Calculator. Planning estimate only -- not a vendor quote.`;
}
