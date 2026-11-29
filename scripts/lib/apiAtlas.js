/*
 * Endpoints left out of the bundled Splunk REST API reference.
 *
 * `apps/appinstall` (install an app from a file or URL) has been deprecated
 * since Splunk 6.6, and Splunk AppInspect fails any package containing the
 * string (check_for_app_install_endpoint), whether the app calls it or, as
 * here, merely documents it. Its replacement, `apps/local`, stays listed.
 *
 * Shared by scripts/extract-data.js and scripts/generate-golden-fixtures.js
 * so the fixtures index the same endpoint list the app ships.
 */
const EXCLUDED_PATHS = ['apps/appinstall'];

function withoutExcludedEndpoints(atlas) {
    const endpoints = atlas.endpoints.filter((endpoint) => !(endpoint.paths || []).some((p) => EXCLUDED_PATHS.includes(p)));
    return { ...atlas, endpoints, endpoint_count: endpoints.length };
}

module.exports = { EXCLUDED_PATHS, withoutExcludedEndpoints };
