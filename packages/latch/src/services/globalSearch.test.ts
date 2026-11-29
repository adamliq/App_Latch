import { matchPath } from 'react-router-dom';

import fixtures from '../test/fixtures/upstream-global-search.json';
import { FUZZY_CAP, RESULT_CAP, RESULT_CAP_EXPANDED, fuzzyTextMatch, fuzzyThreshold, levenshtein, matchRange, runSearch } from './globalSearch';
import type { SearchDomain, SearchItem } from './globalSearch';
import { configSettingDomain, loadSearchDomains, searchPages } from './searchIndex';
import { appRoutes } from '../routes';

const item = (title: string, text = title): SearchItem => ({ title, subtitle: '', snippet: '', text, to: `/x?q=${title}` });

describe('search matching (against the upstream implementation)', () => {
    it('measures edit distance', () => {
        (fixtures.distances as Array<[string, string, number]>).forEach(([a, b, expected]) => expect(levenshtein(a, b)).toBe(expected));
    });

    it('allows more edits for longer words', () => {
        (fixtures.thresholds as Array<[number, number]>).forEach(([length, expected]) => expect(fuzzyThreshold(length)).toBe(expected));
    });

    it('matches query words to text words within the threshold', () => {
        (fixtures.matches as Array<[string[], string[], boolean]>).forEach(([hay, query, expected]) => expect(fuzzyTextMatch(hay, query)).toBe(expected));
    });
});

describe('runSearch', () => {
    const domain: SearchDomain = {
        id: 'checks',
        label: 'Health checks',
        items: Array.from({ length: 50 }, (_, i) => item(`Freshness check ${i}`)).concat(item('Parsing quality')),
    };
    const pages = [
        { label: 'Health checks', aliases: ['Health checks table'], to: '/health' },
        { label: 'Index sizing', aliases: ['Sizing calculator'], to: '/sizing-calculator' },
    ];

    it('needs two characters', () => {
        expect(runSearch(' f ', pages, [domain]).groups).toEqual([]);
    });

    it('lists matching pages first, noting a match on an alias', () => {
        const result = runSearch('calculator', pages, [domain]);
        expect(result.groups[0]).toEqual({
            id: 'pages',
            label: 'Pages',
            rows: [{ title: 'Index sizing', subtitle: 'Matches “Sizing calculator”', snippet: '', to: '/sizing-calculator' }],
            more: false,
        });
    });

    it('caps each domain and offers more, then the expanded cap', () => {
        const capped = runSearch('freshness', pages, [domain]).groups[0];
        expect(capped.rows).toHaveLength(RESULT_CAP);
        expect(capped.more).toBe(true);
        const expanded = runSearch('freshness', pages, [domain], new Set(['checks'])).groups[0];
        expect(expanded.rows).toHaveLength(RESULT_CAP_EXPANDED);
        expect(expanded.more).toBe(true);
        expect(runSearch('parsing', pages, [domain]).groups[0].more).toBe(false);
    });

    it('falls back to close matches only when nothing matches exactly', () => {
        const result = runSearch('parsng qualty', pages, [domain]);
        expect(result.fuzzy).toBe(true);
        expect(result.groups[0].rows.map((r) => r.title)).toEqual(['Parsing quality']);
        const many = runSearch('freshnes chek', pages, [domain]);
        expect(many.groups[0].rows).toHaveLength(FUZZY_CAP);
        expect(runSearch('zzzz qqqq', pages, [domain])).toEqual({ groups: [], fuzzy: false });
    });

    it('marks the first occurrence of the query in a title', () => {
        expect(matchRange('Data Inputs Configuration', 'input')).toEqual([{ start: 5, end: 10 }]);
        expect(matchRange('Data', 'zz')).toEqual([]);
    });
});

describe('search index', () => {
    const routable = (to: string) => appRoutes.some((r) => [r.path, ...(r.childPaths ?? [])].some((pattern) => matchPath(pattern, to.split('?')[0])));

    it('covers upstream’s domains, and every result opens a page this app has', async () => {
        const domains = await loadSearchDomains();
        expect(domains.map((d) => d.id)).toEqual([
            'taxonomy',
            'schema',
            'awsSchema',
            'splunkApi',
            'roles',
            'questions',
            'patterns',
            'health',
            'metrics',
            'ports',
            'catalogue',
            'concepts',
            'assessmentMethods',
            'standards',
            'lifecycle',
            'journey',
            'splunkbin',
            'cmei',
            'prompts',
            'sot',
        ]);
        domains.forEach((d) => {
            expect(d.items.length).toBeGreaterThan(0);
            d.items.forEach((i) => expect(routable(i.to)).toBe(true));
        });
        searchPages.forEach((p) => expect(routable(p.to)).toBe(true));
        const config = await configSettingDomain();
        expect(config.items.length).toBeGreaterThan(1000);
        expect(routable(config.items[0].to)).toBe(true);
    });

    it('finds records across the app', async () => {
        const domains = await loadSearchDomains();
        const result = runSearch('hec', searchPages, domains);
        expect(result.groups.map((g) => g.id)).toEqual(expect.arrayContaining(['ports', 'patterns']));
        const cards = runSearch('Log Onboarding Viability', searchPages, domains).groups.find((g) => g.id === 'assessmentMethods');
        expect(cards?.rows[0].to).toBe('/assessment-methodologies?highlight=Log+Onboarding+Viability');
    });
});
