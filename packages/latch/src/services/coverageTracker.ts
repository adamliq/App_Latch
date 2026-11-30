/**
 * The input coverage trackers: an editable table per vendor with a row per
 * tenant, account or device, its identifying columns, then a Y / N / unset
 * column per add-on input, saved in this browser and exchanged as CSV.
 * Ported from upstream (load*InputCoverageRows, load*InputCoverageCollapseState,
 * parseInputCoverageCsv, normalizeYnValue, import*InputCoverageCsv and
 * export*InputCoverageCsv); coverageTracker.test.ts runs the same cases
 * through upstream's functions.
 */
import { toCsv } from '../utils/csv';

export type TrackerRow = Record<string, string>;

/** Microsoft's several tenant/subscription columns collapse like an add-on group. */
export const IDENTITY_GROUP = '__tenant__';

export interface TrackerColumns {
    /** Free-text columns that identify a row (tenant, account or device). */
    identity: string[];
    /** One per input: "Input name [add-on tag]". */
    inputs: string[];
}

export const allColumns = ({ identity, inputs }: TrackerColumns): string[] => [...identity, ...inputs];

export function newTrackerRow(columns: TrackerColumns): TrackerRow {
    return Object.fromEntries(allColumns(columns).map((column) => [column, '']));
}

/** Saved rows (any string value per known column); anything else starts with one empty row. */
export function restoreRows(stored: unknown, columns: TrackerColumns): TrackerRow[] {
    if (!Array.isArray(stored)) return [newTrackerRow(columns)];
    return stored.map((saved) => {
        const row = newTrackerRow(columns);
        allColumns(columns).forEach((column) => {
            const value = saved && typeof saved === 'object' ? (saved as Record<string, unknown>)[column] : undefined;
            if (typeof value === 'string') row[column] = value;
        });
        return row;
    });
}

/** Saved collapsed groups (known tags only); with nothing saved, every group starts collapsed. */
export function restoreCollapsed(stored: unknown, tags: string[]): string[] {
    return Array.isArray(stored) ? stored.filter((tag): tag is string => typeof tag === 'string' && tags.includes(tag)) : tags;
}

/** RFC 4180 CSV: quoted fields with commas, line breaks and "" quotes; blank lines dropped. */
export function parseCsv(text: string): string[][] {
    const rows: string[][] = [];
    let field = '';
    let row: string[] = [];
    let quoted = false;
    for (let i = 0; i < text.length; i += 1) {
        const c = text[i];
        if (quoted) {
            if (c === '"' && text[i + 1] === '"') {
                field += '"';
                i += 1;
            } else if (c === '"') quoted = false;
            else field += c;
        } else if (c === '"') {
            quoted = true;
        } else if (c === ',') {
            row.push(field);
            field = '';
        } else if (c === '\n' || c === '\r') {
            if (c === '\r' && text[i + 1] === '\n') i += 1;
            row.push(field);
            field = '';
            rows.push(row);
            row = [];
        } else {
            field += c;
        }
    }
    if (field.length || row.length) {
        row.push(field);
        rows.push(row);
    }
    return rows.filter((r) => r.length > 1 || (r.length === 1 && r[0] !== ''));
}

/** Y for y/yes/true, N for n/no/false (any case), otherwise unset. */
export function normalizeYn(raw: unknown): '' | 'Y' | 'N' {
    const value = String(raw ?? '')
        .trim()
        .toLowerCase();
    if (value === 'y' || value === 'yes' || value === 'true') return 'Y';
    if (value === 'n' || value === 'no' || value === 'false') return 'N';
    return '';
}

/**
 * A leading ' stops a spreadsheet treating typed text such as "=cmd" as a
 * formula (as upstream's journey tracker does); import removes it.
 */
export const guardFormula = (value: string): string => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);
export const unguardFormula = (value: string): string => value.replace(/^'(?=[=+\-@\t\r])/, '');

/** Every column of every row as CSV, headed by the column names. */
export function trackerCsv(rows: TrackerRow[], columns: TrackerColumns): string {
    const all = allColumns(columns);
    return toCsv(
        all,
        rows.map((row) => all.map((column) => guardFormula(row[column] || '')))
    );
}

export type ImportResult = { ok: true; rows: TrackerRow[]; status: string } | { ok: false; status: string };

/**
 * Rows from a CSV file: matched to columns by header name (in any order,
 * unknown columns ignored), Y/N values normalised. The header must include
 * the first identifying column.
 */
export function importTrackerCsv(text: string, columns: TrackerColumns): ImportResult {
    const parsed = parseCsv(text);
    if (!parsed.length) return { ok: false, status: 'Import failed: file is empty.' };
    const header = parsed[0].map((h) => h.trim());
    const required = columns.identity[0];
    if (!header.includes(required)) return { ok: false, status: `Import failed: header row must include a "${required}" column.` };
    const index = new Map(header.map((h, i) => [h, i]));
    const imported = parsed.slice(1).map((cells) => {
        const row = newTrackerRow(columns);
        columns.identity.forEach((column) => {
            const i = index.get(column);
            if (i !== undefined) row[column] = unguardFormula(cells[i] || '');
        });
        columns.inputs.forEach((column) => {
            const i = index.get(column);
            if (i !== undefined) row[column] = normalizeYn(cells[i]);
        });
        return row;
    });
    return {
        ok: true,
        rows: imported.length ? imported : [newTrackerRow(columns)],
        status: `Imported ${imported.length} row${imported.length === 1 ? '' : 's'}.`,
    };
}

/** How a row stands on a group of inputs (shown when the group is collapsed). */
export function groupCounts(row: TrackerRow, keys: string[]): { yes: number; no: number; unset: number } {
    const yes = keys.filter((key) => row[key] === 'Y').length;
    const no = keys.filter((key) => row[key] === 'N').length;
    return { yes, no, unset: keys.length - yes - no };
}
