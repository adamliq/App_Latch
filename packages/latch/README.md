# LATCH frontend (Splunk UI Toolkit)

React + TypeScript frontend for the LATCH Splunk app, built on the Splunk UI
Toolkit (SUIT) component library (`@splunk/react-ui`) and packaged with
`@splunk/webpack-configs` / `@splunk/babel-preset`, the same tooling used by
Splunk's own SUIT example apps.

## Requirements

| Tool | Version used |
| --- | --- |
| Node.js | 22.x (any Node ≥ 18 supported by the toolchain works) |
| npm | 10.x (workspaces) |
| React | 18.3.1 |
| `@splunk/react-ui` | 5.18.1 |
| `@splunk/themes` | 1.13.1 |
| `@splunk/react-page` | 8.5.0 |
| TypeScript | 5.9.3 (type-checking only; Babel does the actual JS transform) |

These are pinned exactly in `package.json` and locked in the workspace-root
`package-lock.json`.

## Local development

From the repository root (this package is an npm workspace member):

```bash
npm install
npm run start --workspace packages/latch   # webpack --watch, development build
npm run lint --workspace packages/latch
npm run typecheck --workspace packages/latch
npm run test --workspace packages/latch
```

There is no dev server / hot-reload flow for viewing the app inside Splunk
Web itself — the app only runs correctly inside a real Splunk Web page
(it needs `__splunkd_partials__` and Splunk Web's own bootstrap scripts).
As of Splunk Enterprise 10.4, app-authored Mako templates are deprecated, so
the view (`default/data/ui/views/latch_app.xml`) references the
platform-provided `pages/splunk_ui_app.html` template, which resolves the
compiled entry bundle at `appserver/static/pages/<view-name>.js` by the
view's own name — there is no app-owned template file to maintain. The
practical development loop is: edit → `npm run build` (from the repo root) →
copy/symlink `splunk-app/latch` into `$SPLUNK_HOME/etc/apps/latch` → restart
Splunk Web → reload the page.

## Project structure

```
src/
  index.tsx               Entry point: mounts <App/> via @splunk/react-page
  App.tsx                 Theme, router, sidebar navigation, error boundary
  routes.tsx              Single source of truth for pages <-> sidebar groups
  routing/pagePaths.json  Page key -> route, shared with scripts/extract-content.js
  appInfo.ts              Version/vendor constants shown in the UI
  assets/                 The LATCH logo and the header's corner icon, generated from the
                          upstream page (scripts/extract-brand.js); imported as URLs
  theme.ts                Colour tokens that meet WCAG AA where SUIT's don't, and the
                          categorical palette (light and dark)
  pages/                  One component per route (lazy-loaded)
  components/             Shared presentational components (search, tables, charts, ...)
  components/<tool>/      A tool's own components: taxonomy, config, roles, viability,
                          ports, coverage, journey, sunburst
  services/                Typed accessors over the bundled reference data, and each
                           calculator's and tool's logic as pure functions
  utils/                   CSV building/download, clipboard, and browser storage (utils/storage.ts:
                           the only place the app touches localStorage)
  types/                   TypeScript interfaces for each data shape
  data/generated/          JSON extracted from the original HTML tool (scripts/extract-data.js)
  data/generated/content/  Page bodies, reference articles and prompts as a whitelisted
                           element tree (scripts/extract-content.js), rendered by RichContent
  test/                    Jest setup, and golden fixtures produced by running upstream's own
                           code (scripts/generate-golden-fixtures.js): calculators, search,
                           tools and exports, in jsdom where they need a page
```

## Data flow

All reference data (`data/generated/*.json`) is extracted from the original
static HTML tool (`scripts/extract-data.js` and `scripts/extract-content.js`
at the repo root) and committed as plain JSON; re-run both, and
`scripts/extract-brand.js` (the title, header text, logo and Splunk's app
icons), after refreshing the upstream HTML, then
`scripts/generate-golden-fixtures.js`. Nothing is
fetched from outside the app at runtime: `services/*.ts` import the JSON
(larger datasets as lazily-loaded chunks) and expose typed, derived views
over it, and each calculator and tool is a pure function tested against the
upstream implementation's own outputs. What a user types into a tracker,
checklist or calculator is kept in the browser's localStorage under
`latch.*` keys (`utils/storage.ts`), validated whenever it is read back.

## Build and package

Run from the repository root, not from this directory, since it orchestrates
lint/typecheck/test/build/package across the whole workspace:

```bash
npm run build             # -> splunk-app/latch/appserver/static/pages/latch_app.js
npm run package            # -> release/latch-<version>.spl + .sha256
npm run validate-release
```

`npm run build` fails the whole build if lint, type-checking, tests, or the
production webpack build fail, or if the compiled output contains a dev-server
URL, hot-reload code, or a source map.

`npm run validate-release` additionally requires the Splunk Packaging
Toolkit (`slim`, `SLIM_BIN` env var) and fails the release if it's missing
or if SLIM rejects the app — see `../../splunk-app/latch/README/APPINSPECT.md`.

## Testing

Tests use Jest + React Testing Library and test user-observable behaviour
(rendered text, accessible roles/names, keyboard and focus behaviour) rather
than component internals. Run with:

```bash
npm run test --workspace packages/latch
```
