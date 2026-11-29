import fixtures from '../test/fixtures/upstream-coverage-trackers.json';
import coverageJson from '../data/generated/input-coverage.json';
import { IDENTITY_GROUP, allColumns, importTrackerCsv, newTrackerRow, normalizeYn, parseCsv, restoreCollapsed, restoreRows, trackerCsv } from './coverageTracker';
import type { TrackerColumns, TrackerRow } from './coverageTracker';

interface VendorFixture {
    identity: string[];
    columns: string[];
    loads: Array<{ stored: string | null; rows: TrackerRow[]; count: number }>;
    collapses: Array<{ stored: string | null; collapsed: string[] }>;
    imports: Array<{ text: string; status: string; rows: TrackerRow[]; count: number }>;
    exported: { fileName: string; content: string };
}

interface VendorData {
    trackerIdentity: string[];
    inputs: Array<{ key: string }>;
    groups: Array<{ tag: string }>;
}

const vendors = fixtures.vendors as unknown as Record<string, VendorFixture>;
const coverage = coverageJson as unknown as Record<string, VendorData>;

const columnsOf = (id: string): TrackerColumns => ({ identity: coverage[id].trackerIdentity, inputs: coverage[id].inputs.map((i) => i.key) });
const parse = (stored: string | null): unknown => {
    if (stored === null) return null;
    try {
        return JSON.parse(stored);
    } catch {
        return null;
    }
};
const compact = (rows: TrackerRow[]) => rows.map((row) => Object.fromEntries(Object.entries(row).filter(([, value]) => value !== '')));

describe('coverage tracker CSV and spreadsheet formulas', () => {
    it('defuses typed formulas on export and restores them on import', () => {
        const columns = { identity: ['Account'], inputs: ['A [x]'] };
        const csv = trackerCsv([{ Account: '=HYPERLINK("http://x")', 'A [x]': 'Y' }, { Account: '-1', 'A [x]': '' }], columns);
        expect(csv.split('\r\n')[1]).toBe('"\'=HYPERLINK(""http://x"")",Y');
        expect(csv.split('\r\n')[2]).toBe("'-1,");
        const result = importTrackerCsv(csv, columns);
        expect(result.ok && result.rows.map((r) => r.Account)).toEqual(['=HYPERLINK("http://x")', '-1']);
    });
});

describe('coverage trackers (against upstream)', () => {
    it('parses CSV and Y/N values the same way', () => {
        fixtures.csv.forEach(([text, expected]) => expect(parseCsv(text as string)).toEqual(expected));
        fixtures.yn.forEach(([value, expected]) => expect(normalizeYn(value === '__undefined__' ? undefined : value)).toBe(expected));
    });

    Object.entries(vendors).forEach(([id, vendor]) => {
        describe(id, () => {
            const columns = columnsOf(id);

            it('has the same columns', () => {
                expect(columns.identity).toEqual(vendor.identity);
                expect(allColumns(columns)).toEqual(vendor.columns);
            });

            it('reads saved rows back the same way', () => {
                vendor.loads.forEach(({ stored, rows, count }) => {
                    const restored = restoreRows(parse(stored), columns);
                    expect(restored).toHaveLength(count);
                    expect(compact(restored)).toEqual(rows);
                });
            });

            it('reads saved collapsed groups back the same way', () => {
                const tags = [...(id === 'microsoft' ? [IDENTITY_GROUP] : []), ...coverage[id].groups.map((g) => g.tag)];
                vendor.collapses.forEach(({ stored, collapsed }) => expect(restoreCollapsed(parse(stored), tags)).toEqual(collapsed));
            });

            it('imports CSV with the same checks and results, and exports it again', () => {
                let rows = restoreRows(parse(vendor.loads[vendor.loads.length - 1].stored), columns);
                vendor.imports.forEach(({ text, status, rows: expected, count }) => {
                    // Upstream starts each import from the last saved rows.
                    rows = restoreRows(parse(vendor.loads[vendor.loads.length - 1].stored), columns);
                    const result = importTrackerCsv(text, columns);
                    expect(result.status).toBe(status);
                    if (result.ok) rows = result.rows;
                    expect(rows).toHaveLength(count);
                    expect(compact(rows)).toEqual(expected);
                });
                expect(`\uFEFF${trackerCsv(rows, columns)}`).toBe(vendor.exported.content);
                expect(newTrackerRow(columns)).toEqual(Object.fromEntries(vendor.columns.map((c) => [c, ''])));
            });
        });
    });
});
