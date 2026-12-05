# Security guide

## Summary

LATCH is a static, read-only reference UI. It has no backend component (no
REST handler, modular input, custom search command, or KV Store collection),
stores no credentials, makes no outbound network calls, and does not write
to any Splunk index. This significantly shrinks its attack surface relative
to a typical integration app.

## Data flow

1. Splunk Web serves the app's compiled JavaScript bundle
   (`appserver/static/pages/latch_app.js`) to the browser, the same
   way it serves any other app's static assets.
2. The bundle runs entirely client-side. All reference data is embedded at
   build time (see `packages/latch/src/data/generated/`) in the bundle or in
   the lazily-loaded chunks beside it, which Splunk Web serves from the
   same `appserver/static/pages/` directory on first use — nothing is
   fetched from anywhere else.
3. The only Splunk-provided data the app reads is the current user's
   session/theme context, exposed by Splunk Web to every app
   (`__splunkd_partials__`, used by `@splunk/react-page`) and
   `window.$C` (used by `@splunk/splunk-utils/config` to show the Splunk
   version on the About page). Neither is logged, persisted, or sent
   anywhere.

## Frontend security controls

- **No unsafe HTML rendering.** The app renders all dynamic content through
  React's normal JSX text interpolation, which HTML-escapes by default.
  There is no `dangerouslySetInnerHTML`, `innerHTML` assignment, or
  equivalent anywhere in the source. The journey map and the sunbursts are
  SVG built from React elements. The logging pattern advisor's standalone
  HTML report export is the one place HTML is produced: it is assembled as
  text with every value HTML-escaped, and only ever downloaded as a file,
  never rendered by the app.
- **No `eval`, `Function`, or dynamic script injection.**
- **No secrets in the browser.** The app has no secrets to store. Its only
  browser storage is the work you enter into the S3 calculator, the
  advisor's checklist, the ports matrix's custom ports, the coverage
  trackers and the journey tracker, in `localStorage` (see `PRIVACY.md` for
  every entry). A stored entry is only ever treated as data: parsed as JSON
  (a malformed one is ignored), checked against what the tool expects
  (unknown fields and values of the wrong type are dropped, custom ports
  must be valid port numbers) or merged onto the tool's defaults, and
  displayed through React's escaped text rendering.
- **Imported files are data only.** The S3 calculator's JSON import and the
  coverage and journey trackers' CSV imports are read in the browser with
  `FileReader` and parsed as JSON or CSV text. JSON is merged onto the
  calculator's defaults; CSV columns are matched by header name, unknown
  columns are ignored, and values are normalised (Y/N, known steps and
  states, length limits on free text). Nothing imported is evaluated or
  uploaded, and the coverage trackers ask before replacing your rows.
- **CSV and spreadsheet formulas.** The coverage and journey trackers' CSV
  files are meant to be passed between people and imported again, so their
  exports put a `'` before any cell a spreadsheet would read as a formula
  (one starting with `=`, `+`, `-`, `@`, a tab or a carriage return), and
  their imports remove it. Other exports hold the app's reference data and
  results, plus, in a few, text you typed into that tool (for example a
  viability assessment's details or an Assessment Centre calculator's input
  lines), exported as entered, as upstream does: a value such as `-1` is
  valid input there.
- **No dev-only code ships to production.** `scripts/build.js` scans the
  compiled output and fails the build if it finds a `localhost` dev-server
  URL, webpack hot-reload code, or a source map.
- **No CDN dependencies.** Every script the app loads comes from the app's
  own `appserver/static/pages/` directory or from Splunk Web's own bundled
  assets (`/config`, `/static/js/i18n.js`, `/i18ncatalog`) — nothing is
  fetched from an external CDN.
- **Console logging.** Production code contains no `console.log` calls.
  `ErrorBoundary` intentionally swallows caught render errors rather than
  logging them, since the app has no backend to correlate a diagnostic ID
  against.

## Backend / packaging controls

- The app writes nothing to `default/` at runtime (there is no runtime
  write path at all).
- `update checking` is not disabled (`check_for_updates = true` in
  `default/app.conf`).
- The release package (`scripts/package.js`) excludes `.git`, `node_modules`,
  `__pycache__`, `.pyc` files, and source maps by pattern, in addition to
  never containing them in the first place because they're never generated
  under `splunk-app/latch/`.
- `metadata/default.meta` grants only `read` access to `[*]` and `write` to
  `admin`; the app defines no custom capability because no page performs a
  privileged action.

## Threat model (summary)

| Threat | Applicable? | Control |
| --- | --- | --- |
| Credential theft | No | App never handles credentials |
| Splunk session-token exposure | Mitigated | Session context is only read by the trusted `@splunk/react-page` / `@splunk/splunk-utils` libraries, never logged or rendered |
| XSS / unsafe HTML rendering | Mitigated | React's default escaping; no raw-HTML injection points |
| CSRF | N/A | App makes no state-changing requests |
| Malicious import file | Mitigated | Imported JSON/CSV is parsed as data, checked against the expected fields and values, never evaluated or uploaded |
| Spreadsheet formula injection via shared CSV | Mitigated | The trackers' CSV exports neutralise cells that start like a formula |
| Tampered browser storage | Mitigated | Stored entries are validated on read; anything unexpected is ignored |
| SSRF | N/A | App makes no outbound requests at all |
| Supply-chain compromise (npm) | Mitigated | Dependencies pinned to exact versions, lockfile committed, `npm ci` used in the build; see `THIRD_PARTY_COMPONENTS.md` |
| Excessive REST permissions | N/A | No REST handler exists |
| Denial of service via unbounded rendering | Mitigated | Large tables (680-row Health Checks) are paginated client-side |
| Clickjacking | Inherited from Splunk Web | The app renders inside Splunk Web's own page chrome and is subject to Splunk Web's own frame-ancestors policy |

## AppInspect

This package has been run through `splunk-appinspect` (`--mode precert`,
the Splunkbase pre-certification rule set): 0 errors, 0 failures, 3 accepted
warnings. See `APPINSPECT.md` for how to reproduce this and why each
warning is accepted.

## Vulnerability reporting

See `SUPPORT.md` for how to report a security issue.
