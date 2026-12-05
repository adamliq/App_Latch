# Release notes

## 1.4.0

Brings the app's title and images in line with the LATCH web page it is
ported from (`adamliq/Splunk_Taxonomy`, same source snapshot as 1.1.0 to
1.3.0: the page's release v2026.11.08 · build 183), and ports two tools that
a page-by-page comparison with the web page found missing.

**Title and images, as the web page's:**

- The app is named **LATCH** (it was "Latch") wherever Splunk shows its
  name, and the browser tab's title is the web page's: "LATCH — SIEM
  Onboarding & Assurance".
- The app's header is the web page's header: its corner icon, the LATCH
  logo and wordmark (the link home), a version badge, the tagline "SIEM
  Onboarding & Assurance" and search, on the page's navy in both the light
  and the dark theme. The version badge shows this app's version; its
  tooltip, the home page and About also give the web page release the
  content comes from. Splunk's own grey app bar is no longer shown above it:
  for this single-view app it only repeated the name.
- Splunk's app icons and app-bar logo are now the LATCH logo. Until this
  release they were placeholders (a white "L" on navy) left from 1.0.0.
- The home page has the web page's hero, with the logo.
- All of this is generated from the web page by a new script,
  `scripts/extract-brand.js`, so it follows the page when the source is
  refreshed. It reads the page's title, wordmark, tagline, release, logo and
  corner icon, and scales the logo to Splunk's icon sizes itself
  (`scripts/lib/png.js`), with no image library. It replaces the placeholder
  generator.

**Home page:** the sixth at-a-glance tile (onboarding steps, with its stages
and gates) is back, each tile carries the web page's chevron, the initials
of the four capability cards that spell LATCH are picked out, and "Start
here" lays its six steps out side by side instead of in one tall column.

**Two tools ported:**

- **Naming convention: name validator.** Choose an object type, type a
  proposed name, and see at once whether it matches that governed pattern,
  or what a valid name needs. In earlier releases the page showed the
  validator's heading with nothing under it.
- **CLI commands:** an A-Z index of the commands, a **Copy** button for each
  example command, a shareable link per command (`?command=clean` opens the
  page at that row), and a **Removes** badge on commands whose own examples
  say they remove something. A CLI command found through search now opens
  at its row. The page's introduction already promised the Copy buttons and
  links; now they are there.

Both are checked against the web page's own code, as the other ports are:
the validator's verdict and message for 216 names, and every pattern's
example against every pattern; the CLI page's commands, copyable commands,
caution badges, and which commands each of a set of searches leaves. One
deliberate difference: the web page's CLI search also matches its Copy
buttons' own label, so "copy" finds every command with an example. Here only
the reference's text is searched.

**Also:** the About page's sections are spaced apart, and it shows the
content release.

**Accessibility:** an axe-core scan of 51 page states in a live Splunk
instance reports no WCAG 2.1 A/AA violations in the light or the dark
theme. See `ACCESSIBILITY.md`.

**Still different from the web page:** the log assessment lifecycle page
shows its layers and assessment domains as boxes rather than the web page's
pyramid and wheel drawings (everything on them is there and selectable);
there is no breadcrumb above each page; and the browser tab's icon is
Splunk's, which an app cannot change.

**Upgrading:** Splunk caches an app's name and icons. After installing
1.4.0 over an earlier version the app list may still say "Latch" with the
old icon until Splunk is restarted, and browsers may hold the old scripts;
see `TROUBLESHOOTING.md`.

## 1.3.0

Ports the interactive extras that 1.2.0 listed as not yet ported, so every
page and tool of the upstream tool (`adamliq/Splunk_Taxonomy`, same source
snapshot as 1.1.0 and 1.2.0) now has a Splunk UI Toolkit (SUIT) equivalent.

**New:**

- **Search across all pages**, in the app header (Ctrl/Cmd+K focuses it).
  It searches pages, taxonomy terms, schema fields, API endpoints, roles,
  CISA questions, logging patterns, health checks, SOC metrics, ports,
  catalogue sources, concepts, reference cards, configuration settings, the
  lifecycle, the onboarding and detection journeys, CLI commands, prompts and
  Splunk objects. Results are grouped by source with the match highlighted,
  six per source with **Show more**, and close matches are offered when
  nothing matches exactly. A result opens its page with the record
  selected, searched for or highlighted. The search index loads the first
  time search is used.
- **Onboarding flow: journey map and tracker.** The log source onboarding
  journey and the detection lifecycle, drawn as a route of stages and
  decision gates in phase bands, with loop-backs, stop points, the lifecycle
  state lane and feeds (on the detection route, also the log source journey
  steps it meets). A phase stepper, search, switchable layers, arrow-key
  stepping and an inspector for the selected stage or gate (outcomes, TAX
  codes, links between the routes and to the log assessment lifecycle). On
  narrow screens the map becomes a list. The tracker records log sources and
  detections at a step with a lifecycle state and notes, ticks go / no-go
  checklists, advances items, and exports and imports CSV; it is kept in
  this browser and shown as counts on the map.
- **Component ports matrix: interactive grid.** The matrix (52 components,
  191 flow cells) is now built from data, with upstream's tools: highlight a
  logging pattern or validated topology, isolate a component group, search
  component names, hide empty rows and columns, the TLS defaults overlay, a
  dialog per flow cell, export of the visible matrix and of firewall
  change-request rules (CSV), and your environment's custom listener ports
  (kept in this browser), applied to the grid, the flow schema table, the
  cell dialog and every export. The view is kept in the page address, with a
  copy-link button.
- **Logging pattern advisor: implementation checklist and report exports.**
  The recommended pattern's implementation steps by phase, ticked off per
  pattern (kept in this browser) and exported as Markdown or CSV; and the
  suggested final pattern exported as a Markdown report, a standalone HTML
  report, a JSON record or a CSV field list.
- **Logging patterns:** **Export CSV** of the visible rows.
- **Input coverage: coverage trackers.** Each vendor's new **Coverage** tab
  is an editable table with a row per Microsoft tenant/subscription, AWS
  account, Zscaler tenant or FortiGate device and a Y / N column per add-on
  input, grouped by add-on (a collapsed group shows its Y and N counts).
  Add and remove rows, clear all, import CSV (matched by header, Y/N values
  normalised, confirmed before replacing your rows) and export CSV. Kept in
  this browser.
- **Taxonomy sunbursts.** The Onboard taxonomy and the Splunk object
  taxonomy gain a **Sunburst** view: rings sized by what lies beneath each
  arc (Splunk objects; for the Onboard taxonomy, terms or current records),
  zoom on selection, labels where they fit and a tooltip. Colour by a
  category (object type, term status) or highlight one value of a field
  against the rest, with a legend and counts. A panel beside the chart lists
  the same rings as buttons (zoom path, details, children), and **Find**
  jumps to a node.

**The viability assessment's exports** (the calculator result and the
assessment register, both CSV) were already in 1.2.0. Upstream has no HTML
or Markdown export for the viability assessment, so listing one as not yet
ported in the 1.2.0 notes was an error.

**Fixes:**

- Home page (1.2.0 regressions): the coverage and quick-action cards render
  as cards again, the "Start here" steps are numbered and compact, the
  release number fills in, and external card links no longer show their
  icon twice.
- The log assessment lifecycle's journey links now open the matching step on
  the onboarding journey map.
- Browser storage is read defensively everywhere: an entry that isn't what a
  tool expects (for example edited by hand) is ignored rather than breaking
  the page. This covers the S3 calculator's saved scenarios, which 1.2.0
  read without checking.

**How the new tools are checked:** as in 1.2.0, golden fixtures produced by
running upstream's own code pin each port:

- the advisor's checklist and report exports, byte for byte, on every
  pattern's checklist and 125 distinct advisor outcomes;
- the ports matrix, by running upstream's grid code on its own markup in
  jsdom: 70 views, the TLS badges, custom-port rewrites and both exports;
- the coverage trackers' saved-row loading, CSV parsing, Y/N normalisation,
  import and export, for all four vendors;
- the journey map drawing, element for element in five scenarios, and the
  tracker's logic;
- the sunburst hierarchies, and search matching (a test also checks that
  every search result opens a page the app registers).

`jsdom` is now a development dependency of the workspace, used only by the
fixture generator; it does not ship in the app.

**Deliberate differences from upstream:**

- The sunbursts are drawn by the app as SVG instead of with upstream's
  sunburst-chart library, using the same partition layout. Their colours,
  and the ports matrix's component-group colours, come from a categorical
  palette checked for colour-vision-deficiency separation and against
  Splunk's light and dark surfaces, and always sit beside a text label.
- The coverage trackers' CSV export puts a `'` before any cell that a
  spreadsheet would read as a formula (one starting with `=`, `+`, `-`, `@`,
  a tab or a carriage return), as upstream's journey tracker export already
  does; their import removes it again. Upstream's coverage export doesn't.

**Accessibility:** an axe-core scan of 47 page states (every page plus the
new tools' views) in a live Splunk instance reports no WCAG 2.1 A/AA
violations in the light or the dark theme. One fix came out of it:
collapsible-panel descriptions now meet 4.5:1 contrast when the panel is
open, in both themes. See `ACCESSIBILITY.md`.

**Privacy change:** besides the S3 calculator, the advisor's checklist, the
ports matrix's custom ports, the coverage trackers and the journey tracker
now keep what you enter in the browser's `localStorage`. Nothing leaves the
browser; see `PRIVACY.md` for every entry and how to remove it.

**Upgrading:** after installing 1.3.0 over an earlier version, Splunk Web
may serve cached copies of the app's scripts — see "Blank page only after an
upgrade" in `TROUBLESHOOTING.md`.

## 1.2.0

Ports every remaining page of the upstream tool (`adamliq/Splunk_Taxonomy`,
same source snapshot as 1.1.0), so each upstream page now has a Splunk UI
Toolkit (SUIT) equivalent. The tab bar becomes a grouped sidebar mirroring
the upstream menu, and Home is now the upstream home page (coverage cards,
a "Start here" path, quick actions and at-a-glance counts).

**New pages, by sidebar group:**

- *Assess*: Viability assessment (question-based calculator with decision,
  blockers and radar, plus the assessment register), Assessment hub (the six
  Assessment Centre calculators: timestamp quality, log format quality,
  INP, CDC, ICD and cyber value), Data source assurance, Onboarding flow.
- *Patterns & checks*: Logging pattern advisor (scored recommendation,
  confidence, companions, comparison radar, implementation items).
- *Calculators*: Index sizing; S3 & Federated Search cost (cost, capacity,
  four architecture scenarios, 1–7 year projection, break-even, ranked cost
  drivers, recommendations, charts; JSON/CSV/Markdown export, JSON import
  and named scenarios saved in the browser).
- *Taxonomies*: Splunk object taxonomy.
- *Coverage & metrics*: Input coverage (Microsoft cloud, AWS, Zscaler and
  Fortinet add-on inputs, schemas, permissions and CIM coverage), SOC
  metrics.
- *Splunk reference*: Configuration files (per-file reference, a search
  over every documented setting, a directory tree, a `.conf` checker and an
  effective-configuration explainer), Data pipeline, Splunk ports & flows,
  Component ports matrix, Roles & capabilities, REST API (with a request
  builder), CLI commands, Time zones.
- *Framework & methods*: Reference articles (101, lazily loaded), Monitoring
  effectiveness framework, Framework overview, Assessment methodologies, Log
  assessment lifecycle, Concepts & definitions (formerly Glossary), Naming
  convention, Standards & references, Prompt library, CISA logging
  questions.
- Companion tools.

**How the port is built and checked:**

- Upstream reference content is converted at build time into a whitelisted
  element tree rendered with React elements only — no HTML injection. Where
  upstream fills a page from script, the extraction leaves a named slot that
  the SUIT page renders in place (for the S3 calculator, all 109 of its
  bound controls and its live figures).
- Every calculator's model is a pure TypeScript port. Golden fixtures
  generated by running the upstream functions themselves (default and
  randomised inputs) pin each port: viability, `.conf` checker and merge,
  pattern advisor, Assessment Centre calculators and the S3 calculator.
- A content-integrity test checks that every internal link in the extracted
  content resolves to a page this app registers (none is left unported) and
  that every section anchor exists.
- Deep links: pages keep their state in the URL where upstream links into
  them (`?test=`, `?tool=`, `?vendor=&view=`, `?section=`, …).

**Not yet ported (interactive extras, not pages; all ported in 1.3.0):**

- the onboarding flow's interactive journey map and browser-local progress
  tracker;
- the component ports matrix's custom-port overrides, TLS overlay, cell
  dialog and firewall-rule export;
- the HTML and Markdown report exports of the viability assessment and the
  logging pattern advisor;
- the editable per-tenant coverage trackers on the input coverage page;
- the taxonomy sunburst charts and upstream's search across all pages.

**Accessibility:** an axe-core scan of every page in a live Splunk instance
(light and dark themes) now reports no WCAG 2.1 A/AA violations. Fixes:
secondary text, taxonomy codes and definition-list terms now meet 4.5:1
contrast in the light theme (SUIT's muted and accent colours fall short
there), empty labelled `div`s left by upstream's sub-tab bars are gone, and
the main region can be scrolled from the keyboard. See `ACCESSIBILITY.md`.

**One deliberate content difference:** the REST API reference omits the
`apps/appinstall` endpoint (deprecated since Splunk 6.6), because Splunk
AppInspect fails any package containing it — see `APPINSPECT.md`. Its
replacement, `apps/local`, is listed.

**Privacy change:** the S3 & Federated Search cost calculator keeps its
inputs and saved scenarios in the browser's `localStorage` (see
`PRIVACY.md`). Nothing else is stored, and nothing leaves the browser.

**Upgrading:** after installing 1.2.0 over 1.1.0, Splunk Web may serve
cached copies of the app's scripts — see "Blank page only after an upgrade"
in `TROUBLESHOOTING.md`.

## 1.1.0

Refreshes all bundled reference data from the current upstream source
(`adamliq/Splunk_Taxonomy`, pulled 2026-11-28) and migrates the app off
deprecated Splunk packaging mechanics. No page added or removed; existing
pages gained new fields.

**Data refresh — record counts (old → new):**

| Dataset | 1.0.0 | 1.1.0 |
| --- | --- | --- |
| Taxonomy nodes | 1,221 | 2,970 |
| Source catalogue | 19 sources | 39 sources |
| Source → event-type rows | 145 | 1,180 |
| Logging patterns | 39 | 39 (unchanged) |
| Health-check tests | ~390 | 678 |
| Glossary / framework concepts | 43 | 81 |

**New fields surfaced in already-shipped pages:**

- Source Catalogue → per-source event types now show **MITRE ATT&CK data
  component** and **Splunk CIM** mappings, and the source detail view shows
  **coverage state** / **assurance state** alongside expected events and use
  cases.
- Health Checks gained a broader **Category** grouping (in addition to the
  existing, now-narrower Subcategory), plus an optional **SPL library
  reference** (linked where the upstream source provides a URL) and
  **personal SPL notes** field on tests that have one. The health-check
  parent taxonomy code moved from `CUR::TAX-04.07.01` to `CUR::TAX-04.10.01`
  in the upstream source — `healthCheckService.ts` was updated to match.

**Packaging/architecture change — Mako template deprecation:**

Splunk Enterprise 10.4 deprecates app-authored Mako templates
(`appserver/templates/*.html`, referenced via
`<view template="appname:/templates/x.html">`), which is exactly what this
app's 1.0.0 release used. This release migrates to the current,
platform-provided `pages/splunk_ui_app.html` template mechanism instead (no
app-owned template file at all), verified against a real
`npx @splunk/create@11.2.1` scaffold and end-to-end against a live Splunk
Enterprise Docker container. See `README/APPINSPECT.md` for the full
rationale and what changed (webpack output filename, view XML, `index.tsx`
theming API, `@splunk/react-page` version).

**Still not ported (known limitations, now a longer and more precisely
scoped list now that the upstream source's own navigation structure is
visible):**

The upstream tool has grown substantially since 1.0.0 and now exposes many
more pages via its own sidebar navigation, none of which are part of this
release. Grouped as the upstream tool itself groups them:

- *Assess*: Viability assessment, Assessment hub, Data source assurance
  (rollup dashboard), Onboarding flow.
- *Patterns & checks*: Logging pattern advisor (guided wizard).
- *Calculators*: Index sizing, S3 & Federated Search cost.
- *Taxonomies*: Splunk object taxonomy.
- *Coverage & metrics*: Input coverage, SOC metrics.
- *Splunk reference*: Configuration files (a large set of individual
  `.conf` reference articles — over 100 in the upstream source), Data
  pipeline, Splunk ports & flows, Component ports matrix, Roles &
  capabilities, REST API, CLI commands, Time zones.
- *Framework & methods*: Reference articles, Monitoring effectiveness
  framework (CMEI scoring — carried over from the 1.0.0 list), Framework
  overview, Assessment methodologies, Log assessment lifecycle, Naming
  convention, Standards & references, Prompt library, CISA logging
  questions.
- Companion tools (external tools directory).

These remain out of scope for the same reason as in 1.0.0: shipping a
correct, well-tested SUIT-native port of each is substantial work in its
own right, and silently porting a large surface area without verification
would risk shipping wrong or misleading reference data. They are
candidates for future releases, prioritized by what users actually need.

## 1.0.0

Initial release. Ports the original standalone HTML tool
(`SplunkTaxonomy-LATCH-TAX07-ICD-CDC-INP-What-Activity-Target.html`) into a
Splunk UI Toolkit app.

**Included:**

- Taxonomy Explorer — full LATCH TAX07 taxonomy tree (1,200+ records),
  searchable and filterable by domain, with a detail panel.
- Source Catalogue — table of SIEM data sources with expected events, use
  cases, priority, coverage/assurance state, and required event types.
- Logging Patterns — reference table of approved collection topologies.
- Health Checks — health-check test catalogue, derived from the taxonomy's
  health-test definitions (390+ tests).
- Glossary — searchable framework concept definitions.
- Home and About pages.

**Not yet ported (known limitations):**

The original tool also included several interactive assessment/calculator
features that are not part of this release:

- The **viability-assessment calculator** (security value, technical
  readiness, operational assurance, and engagement/engineering complexity
  scoring engine).
- The **logging-pattern advisor wizard** (a guided questionnaire that
  recommends a pattern).
- The **assurance rollup dashboard** (per-component health/CIM/detection
  coverage rollups derived from the taxonomy's instance records).
- **CMEI scoring assessments** (ICD/CDC/INP/value assessment modals).
- The **prompt library**.

These were intentionally out of scope for this release to ship a correct,
well-tested, genuinely SUIT-native app rather than a partial or unverified
port of several thousand lines of bespoke scoring logic. They are candidates
for a future 1.1.0 release, most likely as additional SUIT pages reusing the
same `taxonomy-nodes.json` / `services/taxonomyService.ts` data layer this
release already established.

**Architecture notes for future contributors:**

- All reference data lives in `packages/latch/src/data/generated/*.json`,
  extracted once from the original HTML via `scripts/extract-data.js`. If
  the source-of-truth taxonomy changes, re-run that script rather than
  hand-editing the JSON.
- The Assurance and Health-Check derivations in the original tool both
  compute their tables by filtering/mapping over the same taxonomy node
  list, keyed by specific `parentCode` values (e.g.
  `CUR::TAX-04.07.01` for health checks). Look for similar
  `nodes.filter(node => node.parentCode === "...")` patterns in the original
  HTML's `<script>` block if you need to port the assurance rollup next.
