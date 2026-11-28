# Release notes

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
