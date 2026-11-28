import { computeSizing, formatStorage } from './sizingService';

const base = {
    cloud: false,
    dailyIngestGb: 100,
    rawPct: 15,
    tsidxPct: 35,
    searchableDays: 90,
    archiveEnabled: false,
    archiveDays: 365,
    replicationFactor: 1,
    searchFactor: 1,
    ingestPerIndexerGb: 300,
};

describe('computeSizing', () => {
    it('sizes a non-clustered on-premises index at ~50% of raw', () => {
        const r = computeSizing(base);
        expect(r.searchableStorageGb).toBeCloseTo(100 * 90 * 0.5);
        expect(r.archiveStorageGb).toBe(0);
        expect(r.indexerCount).toBe(1);
        expect(formatStorage(r.totalStorageGb)).toBe('4.39 TB');
    });

    it('applies replication and search factors per copy, capping SF at RF', () => {
        const r = computeSizing({ ...base, replicationFactor: 3, searchFactor: 5, dailyIngestGb: 1000, archiveEnabled: true });
        expect(r.searchFactor).toBe(3);
        expect(r.searchableStorageGb).toBeCloseTo(1000 * 90 * (3 * 0.15 + 3 * 0.35));
        expect(r.archiveStorageGb).toBeCloseTo(1000 * 365 * 0.15);
        expect(r.indexerCount).toBe(4);
    });

    it('sizes Splunk Cloud without replication or indexers', () => {
        const r = computeSizing({ ...base, cloud: true, replicationFactor: 3, archiveEnabled: true, archiveDays: 30 });
        expect(r.searchableStorageGb).toBeCloseTo(100 * 90 * 0.5);
        expect(r.archiveStorageGb).toBeCloseTo(100 * 30 * 0.15);
        expect(r.indexerCount).toBeUndefined();
    });

    it('formats GB below 1 TB', () => {
        expect(formatStorage(512)).toBe('512.0 GB');
    });
});
