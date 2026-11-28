#!/usr/bin/env node
/*
 * Generates "golden" test fixtures by running the upstream tool's own
 * JavaScript functions (in a VM sandbox, see scripts/lib/upstream.js) on
 * sample inputs. The app's TypeScript ports are tested against these, so any
 * behavioural difference from the original tool shows up as a failing test.
 *
 * Run after refreshing the upstream HTML; commit the regenerated fixtures.
 */
const fs = require('fs');
const path = require('path');
const upstream = require('./lib/upstream');

const OUT_DIR = path.join(__dirname, '..', 'packages', 'latch', 'src', 'test', 'fixtures');

function write(name, value) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const file = path.join(OUT_DIR, `${name}.json`);
    fs.writeFileSync(file, `${JSON.stringify(upstream.toPlain(value))}\n`);
    console.log(`${name}.json: ${(fs.statSync(file).size / 1024).toFixed(1)} KB`);
}

function restApiRequests() {
    const api = upstream.evaluateBindings([
        'splunkApiAtlas',
        'API_PRODUCT_SHORT',
        'API_METHOD_ORDER',
        'apiProductName',
        'apiBaseUrls',
        'apiFullUrls',
        'apiAuthOptions',
        'apiBaseOptions',
        'apiRequestBody',
        'apiRequestUrl',
        'apiShellQuote',
        'apiPsQuote',
        'apiPyQuote',
        'apiRequestSnippet',
    ]);
    const cases = [];
    api.splunkApiAtlas.endpoints.forEach((endpoint, index) => {
        if (!endpoint.paths || index % 4 !== 0) return;
        const bases = api.apiBaseOptions(endpoint);
        const auths = api.apiAuthOptions(endpoint.component);
        const methods = api.API_METHOD_ORDER.filter((m) => endpoint.methods.includes(m));
        const method = methods[index % methods.length] || endpoint.methods[0];
        const pathIndex = index % endpoint.paths.length;
        const base = bases[index % bases.length];
        const auth = auths.length ? auths[index % auths.length] : null;
        const outputMode = index % 3 === 0;
        const requestPath = endpoint.paths[pathIndex];
        const body = api.apiRequestBody(endpoint, requestPath, method);
        const url = api.apiRequestUrl(base.url, requestPath, outputMode);
        ['curl', 'powershell', 'python'].forEach((format) => {
            cases.push({
                endpointIndex: index,
                pathIndex,
                method,
                baseIndex: bases.indexOf(base),
                authIndex: auth ? auths.indexOf(auth) : -1,
                outputMode,
                format,
                expected: api.apiRequestSnippet({ format, method, url, auth, body }),
            });
        });
    });
    const endpoints = api.splunkApiAtlas.endpoints
        .map((endpoint, index) => ({ endpoint, index }))
        .filter(({ index }) => index % 3 === 0)
        .map(({ endpoint, index }) => ({
            index,
            fullUrls: api.apiFullUrls(endpoint),
            baseOptions: api.apiBaseOptions(endpoint),
            authOptions: api.apiAuthOptions(endpoint.component),
            productName: api.apiProductName(endpoint.component),
        }));
    write('upstream-rest-api', { cases, endpoints });
}

restApiRequests();
