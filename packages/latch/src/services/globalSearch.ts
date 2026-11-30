/**
 * Search across all pages: the matching and ranking of upstream's global
 * search (gsRunSearch and friends), as pure functions over search domains.
 * The domains themselves (what is searched, and where each result leads)
 * are built in searchIndex.ts, which is loaded only when search is used.
 */

/** One searchable record and where selecting it leads. */
export interface SearchItem {
    title: string;
    subtitle: string;
    snippet: string;
    /** Everything the record is matched against. */
    text: string;
    /** App route, with any query string, e.g. "/health?test=HC-001". */
    to: string;
}

export interface SearchDomain {
    id: string;
    label: string;
    items: SearchItem[];
}

export interface SearchPage {
    label: string;
    aliases?: string[];
    to: string;
}

export interface SearchRow {
    title: string;
    subtitle: string;
    snippet: string;
    to: string;
}

export interface SearchGroup {
    /** The domain id, or "pages". */
    id: string;
    label: string;
    rows: SearchRow[];
    /** More exact matches exist than are shown (offer "Show more"). */
    more: boolean;
}

export interface SearchResult {
    groups: SearchGroup[];
    /** No exact match anywhere: these are close (typo-tolerant) matches. */
    fuzzy: boolean;
}

export const RESULT_CAP = 6;
export const RESULT_CAP_EXPANDED = 40;
export const FUZZY_CAP = 5;
/** Queries shorter than this aren't searched. */
export const MIN_QUERY = 2;

/** Levenshtein edit distance (upstream gsLevenshtein). */
export function levenshtein(a: string, b: string): number {
    const m = a.length;
    const n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    let curr = new Array<number>(n + 1);
    for (let i = 1; i <= m; i += 1) {
        curr[0] = i;
        for (let j = 1; j <= n; j += 1) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        }
        [prev, curr] = [curr, prev];
    }
    return prev[n];
}

/** How many edits a query word of this length may be off by. */
export function fuzzyThreshold(length: number): number {
    if (length <= 4) return 1;
    if (length <= 8) return 2;
    return 3;
}

/** Every query word is within its edit threshold of some word in the text (upstream gsFuzzyTextMatch). */
export function fuzzyTextMatch(hayWords: string[], queryWords: string[]): boolean {
    return queryWords.every((qw) => {
        const threshold = fuzzyThreshold(qw.length);
        return hayWords.some((hw) => Math.abs(hw.length - qw.length) <= threshold + 1 && levenshtein(hw, qw) <= threshold);
    });
}

const words = (text: string) => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];

const toRow = ({ title, subtitle, snippet, to }: SearchItem): SearchRow => ({ title, subtitle, snippet, to });

/**
 * Pages whose name (or an alias) contains the query, then each domain's
 * records whose text contains it, up to RESULT_CAP per domain (RESULT_CAP_EXPANDED
 * for domains in `expanded`). With no exact match anywhere, close matches
 * per domain instead.
 */
export function runSearch(rawQuery: string, pages: SearchPage[], domains: SearchDomain[], expanded: ReadonlySet<string> = new Set()): SearchResult {
    const query = rawQuery.trim().toLowerCase();
    if (query.length < MIN_QUERY) return { groups: [], fuzzy: false };
    const groups: SearchGroup[] = [];

    const pageRows = pages
        .filter((page) => [page.label, ...(page.aliases ?? [])].some((label) => label.toLowerCase().includes(query)))
        .map((page) => {
            const viaAlias = page.label.toLowerCase().includes(query) ? undefined : page.aliases?.find((label) => label.toLowerCase().includes(query));
            return { title: page.label, subtitle: viaAlias ? `Matches “${viaAlias}”` : '', snippet: '', to: page.to };
        });
    if (pageRows.length) groups.push({ id: 'pages', label: 'Pages', rows: pageRows, more: false });

    domains.forEach((domain) => {
        const limit = expanded.has(domain.id) ? RESULT_CAP_EXPANDED : RESULT_CAP;
        const rows: SearchRow[] = [];
        // Stops at the first match beyond the cap: that one only shows there are more.
        const more = domain.items.some((item) => {
            if (!item.text.toLowerCase().includes(query)) return false;
            if (rows.length >= limit) return true;
            rows.push(toRow(item));
            return false;
        });
        if (rows.length) groups.push({ id: domain.id, label: domain.label, rows, more });
    });
    if (groups.length) return { groups, fuzzy: false };

    // Nothing matched exactly: a typo-tolerant pass, word by word.
    const queryWords = words(query);
    if (!queryWords.length) return { groups: [], fuzzy: false };
    domains.forEach((domain) => {
        const rows: SearchRow[] = [];
        domain.items.some((item) => {
            if (fuzzyTextMatch(words(item.text), queryWords)) rows.push(toRow(item));
            return rows.length >= FUZZY_CAP;
        });
        if (rows.length) groups.push({ id: domain.id, label: domain.label, rows, more: false });
    });
    return { groups, fuzzy: groups.length > 0 };
}

/** Where the query occurs in a title, for highlighting (first occurrence, as upstream). */
export function matchRange(title: string, rawQuery: string): Array<{ start: number; end: number }> {
    const query = rawQuery.trim().toLowerCase();
    if (!query) return [];
    const start = title.toLowerCase().indexOf(query);
    return start === -1 ? [] : [{ start, end: start + query.length }];
}
