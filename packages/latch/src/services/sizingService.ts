/**
 * Splunk index sizing: storage per tier and, on-premises, the indexer count
 * for a daily ingest and retention. Ported from the upstream tool's sizing
 * calculator: indexed data is raw journal (rawPct of raw) plus tsidx
 * metadata (tsidxPct of raw); on-premises each bucket is kept RF times with
 * SF of those copies searchable; archives keep only the raw journal.
 */

export interface SizingPreset {
    label: string;
    rawPct: number;
    tsidxPct: number;
}

/** Typical-sourcetype starting points (illustrative, not published Splunk figures). */
export const SIZING_PRESETS: SizingPreset[] = [
    { label: 'Custom / Splunk average (15% raw + 35% tsidx)', rawPct: 15, tsidxPct: 35 },
    { label: 'Windows Event Log (verbose XML, highly repetitive)', rawPct: 10, tsidxPct: 30 },
    { label: 'JSON / structured API logs', rawPct: 12, tsidxPct: 33 },
    { label: 'CSV / TSV (structured tabular)', rawPct: 12, tsidxPct: 30 },
    { label: 'Database audit logs (verbose, repetitive SQL text)', rawPct: 12, tsidxPct: 32 },
    { label: 'Syslog / firewall & network flow (semi-structured text)', rawPct: 15, tsidxPct: 35 },
    { label: 'Endpoint / EDR telemetry (high field cardinality, less repetitive)', rawPct: 18, tsidxPct: 38 },
];

export interface SizingInputs {
    cloud: boolean;
    dailyIngestGb: number;
    rawPct: number;
    tsidxPct: number;
    searchableDays: number;
    archiveEnabled: boolean;
    archiveDays: number;
    /** On-premises only. */
    replicationFactor: number;
    searchFactor: number;
    ingestPerIndexerGb: number;
}

export interface SizingResult {
    searchableDays: number;
    archiveDays: number;
    searchableStorageGb: number;
    archiveStorageGb: number;
    totalStorageGb: number;
    /** On-premises only. */
    indexerCount?: number;
    perIndexerStorageGb?: number;
    replicationFactor?: number;
    searchFactor?: number;
}

export function computeSizing(inputs: SizingInputs): SizingResult {
    const dailyIngest = Math.max(0, inputs.dailyIngestGb);
    const rawFraction = Math.max(0, inputs.rawPct) / 100;
    const tsidxFraction = Math.max(0, inputs.tsidxPct) / 100;
    const searchableDays = Math.max(0, inputs.searchableDays);
    const archiveDays = inputs.archiveEnabled ? Math.max(0, inputs.archiveDays) : 0;
    const archiveStorageGb = dailyIngest * archiveDays * rawFraction;
    if (inputs.cloud) {
        const searchableStorageGb = dailyIngest * searchableDays * (rawFraction + tsidxFraction);
        return { searchableDays, archiveDays, searchableStorageGb, archiveStorageGb, totalStorageGb: searchableStorageGb + archiveStorageGb };
    }
    const rf = Math.max(1, inputs.replicationFactor);
    const sf = Math.max(1, Math.min(rf, inputs.searchFactor));
    const ingestPerIndexer = Math.max(1, inputs.ingestPerIndexerGb);
    const searchableStorageGb = dailyIngest * searchableDays * (rf * rawFraction + sf * tsidxFraction);
    const indexerCount = Math.max(1, Math.ceil(dailyIngest / ingestPerIndexer));
    return {
        searchableDays,
        archiveDays,
        searchableStorageGb,
        archiveStorageGb,
        totalStorageGb: searchableStorageGb + archiveStorageGb,
        indexerCount,
        perIndexerStorageGb: searchableStorageGb / indexerCount,
        replicationFactor: rf,
        searchFactor: sf,
    };
}

/** GB below 1 TB, otherwise TB (1 TB = 1024 GB), as upstream. */
export const formatStorage = (gb: number): string => (gb >= 1024 ? `${(gb / 1024).toFixed(2)} TB` : `${gb.toFixed(1)} GB`);
