import fixtures from '../test/fixtures/upstream-rest-api.json';
import {
    apiAtlas,
    apiAuthOptions,
    apiBaseOptions,
    apiFullUrls,
    apiProductName,
    apiRequestBody,
    apiRequestSnippet,
    apiRequestUrl,
    capabilityTokens,
    confFilesForEndpoint,
    requiredCapabilities,
} from './splunkApiService';
import type { SnippetFormat } from './splunkApiService';

describe('splunkApiService (against the upstream tool)', () => {
    it('produces the same full URLs, base, auth and product names as upstream', () => {
        fixtures.endpoints.forEach((expected) => {
            const endpoint = apiAtlas.endpoints[expected.index];
            expect(apiFullUrls(endpoint)).toEqual(expected.fullUrls);
            expect(apiBaseOptions(endpoint)).toEqual(expected.baseOptions);
            expect(apiAuthOptions(endpoint.component)).toEqual(expected.authOptions);
            expect(apiProductName(endpoint.component)).toBe(expected.productName);
        });
    });

    it('builds byte-identical curl, PowerShell and Python request snippets', () => {
        expect(fixtures.cases.length).toBeGreaterThan(100);
        fixtures.cases.forEach((testCase) => {
            const endpoint = apiAtlas.endpoints[testCase.endpointIndex];
            const path = (endpoint.paths ?? [])[testCase.pathIndex];
            const base = apiBaseOptions(endpoint)[testCase.baseIndex];
            const auth = testCase.authIndex >= 0 ? apiAuthOptions(endpoint.component)[testCase.authIndex] : null;
            const snippet = apiRequestSnippet({
                format: testCase.format as SnippetFormat,
                method: testCase.method,
                url: apiRequestUrl(base.url, path, testCase.outputMode),
                auth,
                body: apiRequestBody(endpoint, path, testCase.method),
            });
            expect(snippet).toBe(testCase.expected);
        });
    });
});

describe('splunkApiService cross-references', () => {
    it('extracts capability names from restmap expressions', () => {
        expect(capabilityTokens('(edit_monitor or edit_upload_and_index)')).toEqual(['edit_monitor', 'edit_upload_and_index']);
    });

    it('reports the restmap capability rules for an endpoint', () => {
        const endpoint = apiAtlas.endpoints.find((e) => (e.paths ?? []).includes('search/typeahead'));
        expect(endpoint).toBeDefined();
        // The row lists other paths too, so (as upstream does) the rule names the path it applies to.
        expect(requiredCapabilities(endpoint!)).toEqual([{ path: 'search/typeahead', methods: '', requires: 'get_typeahead' }]);
    });

    it('finds .conf files named by an endpoint', () => {
        const endpoint = apiAtlas.endpoints.find((e) => (e.paths ?? []).some((p) => /^configs\/conf-/.test(p)));
        expect(endpoint).toBeDefined();
        expect(confFilesForEndpoint(endpoint!).every((file) => /\.(conf|cfg)$/.test(file))).toBe(true);
    });
});
