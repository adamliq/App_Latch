# User guide

LATCH is organised like the LATCH web page it is ported from: a sidebar on the left with
**Home**, seven groups of pages, **Companion tools** and **About**. Select a
group to expand it; the group holding the current page is always expanded.

## Header

The bar at the top is the LATCH web page's header: the LATCH logo and name
(select them to return to **Home**), this app's version (hover for the web
page release its content comes from), and search.

## Search

The search box in the app header (Ctrl+K, or Cmd+K on a Mac, from anywhere
in the app) searches every page and the records behind them: taxonomy terms,
schema fields, API endpoints, roles, CISA questions, logging patterns, health
checks, SOC metrics, ports, catalogue sources, concepts, reference cards,
configuration settings, the lifecycle, the onboarding and detection
journeys, CLI commands, prompts and Splunk objects. Type at least two
characters. Results are grouped by source with the match highlighted; each
source shows six, with **Show more** for the rest. If nothing matches
exactly, close matches are shown instead. Use the arrow keys and Enter, or
select a result, to open its page with that record selected or highlighted.

## Home

What LATCH covers, a suggested "Start here" path through the app, quick
actions, and at-a-glance counts (taxonomy terms, health-check templates,
logging patterns, catalogue sources, reference articles, onboarding steps),
each linking to its page. The release line gives this app's version and the
LATCH web page release its content comes from.

## Assess

- **Viability assessment** — answer the calculator's questions (pre-filled
  with typical answers) to get a decision, the blockers behind it, and a
  radar of the scored dimensions; the assessment register lists recorded
  assessments.
- **Assessment hub** — the six Assessment Centre calculators: timestamp
  quality, log format quality, INP (information-to-noise), CDC (context
  dimension coverage), ICD (identifier coverage density) and cyber value.
  Each opens at its own address, e.g. `#/assessments/icd`.
- **Data source assurance** — assurance evidence and roll-up views per data
  source.
- **Onboarding flow** — the end-to-end path from viability through go-live
  and the 90-day value review, with its stages and gates, and the **journey
  map**: **Log source onboarding** or **Detection lifecycle**, drawn as
  stages and decision gates in phase bands. Select a stage or gate (or Tab
  to it and press Enter) to see its outcomes, TAX codes and links in the
  inspector; the arrow keys step along the route. The phase buttons jump to
  a phase, the search box highlights matching steps, and the **Show**
  checkboxes turn layers on or off (loop-backs, stop points, lifecycle
  states, feeds, tracked items and, per route, the post-go-live branch or
  the links to the log source journey). On a narrow screen the map is shown
  as a list.
- **Journey tracker** — on the same page, record the log sources and
  detections you are onboarding: each sits at a step with a lifecycle state
  and notes, can tick off a gate's go / no-go checklist and be advanced to
  the next step, and is counted on the map. **Export CSV** and **Import
  CSV** move the tracker between browsers or people.

## Patterns & checks

- **Logging pattern advisor** — answer the questions to get a recommended
  logging pattern with its confidence, companion patterns, a comparison
  radar and the implementation items. **Implementation** includes a
  checklist of the pattern's steps by phase: tick steps off as they're done
  (remembered per pattern) and **Export checklist** as Markdown or CSV.
  Under **Export suggested final pattern**, choose a format and select
  **Export final result** for a Markdown report, a standalone HTML report,
  a JSON record or a CSV field list.
- **Logging patterns**, **Data source catalogue** and **Health checks** —
  searchable, filterable reference tables. Select **View details** on a row
  for the full record; catalogue event types show their MITRE ATT&CK data
  component and Splunk CIM mappings. A health check can be linked to
  directly (`#/health?test=<id>`) and opened in the taxonomy.

## Calculators

- **Index sizing** — storage and indexer estimates from daily ingest,
  retention and replication settings.
- **S3 & Federated Search cost** — models writing data from Ingest Processor
  to Amazon S3 and searching it with Federated Search: volume, compression,
  retention, storage classes and lifecycle, requests, KMS, Glue, SQS,
  transfer, replication, the cost summary and drivers, a capacity dashboard
  with charts, four architecture scenarios, a long-term projection and a
  break-even point. Every price is yours to enter (defaults are illustrative
  only). Sections collapse; **Go to section** jumps to one, and the bar
  keeps the monthly and annual totals in view. Inputs are remembered in this
  browser; **Save current inputs as a named scenario** keeps named copies,
  and the export buttons download JSON, CSV or a Markdown report.

## Taxonomies

- **Onboard taxonomy** — the LATCH TAX07 taxonomy as a browsable, searchable
  tree. Search filters the tree to matching records and their ancestors;
  selecting a record shows its breadcrumb path, definition and fields. The
  tree is keyboard-operable (Tab to reach it, arrow keys to move,
  Enter/Space to expand or select).
- **Splunk object taxonomy** — Splunk's own knowledge objects, as a tree
  explorer, a table and their relationships.
- **Sunburst** (a view on both taxonomy pages) — the taxonomy as rings,
  domain innermost, each arc sized by what lies beneath it: Splunk objects,
  or for the Onboard taxonomy the terms at the ends of its branches or the
  current records (**Size by**). Select an arc to zoom into it and the
  centre to zoom out; **Reset zoom** returns to the whole taxonomy. **Colour
  by** colours a category (object type, term status) or highlights one value
  of a field against the rest; the legend gives each colour's count. The
  panel beside the chart lists the same rings as buttons (the zoom path, the
  selected node's details and its children), and **Find** jumps to a code or
  name.

## Coverage & metrics

- **Input coverage** — per vendor (Microsoft cloud, Amazon AWS, Zscaler,
  Fortinet): the add-ons and their inputs (select one for its details and
  documented fields), the field schemas, required permissions, CIM coverage
  and, for Microsoft, how each Azure resource is best collected. The
  **Coverage** tab is an editable tracker: a row per Microsoft
  tenant/subscription, AWS account, Zscaler tenant or FortiGate device, and
  a Y / N column per add-on input, grouped by add-on. Select a group's
  header to collapse it to its Y and N counts. **+ Add row**, **Clear all
  rows**, **Export CSV** and **Import CSV** (columns matched by header name;
  Y/N, yes/no and true/false all accepted; you confirm before your rows are
  replaced).
- **SOC metrics** — the SOC metrics catalogue, as a table and a pivot
  explorer.

## Splunk reference

**Configuration files** (each `.conf` file's reference, a search over every
documented setting, where each file lives, a `.conf` checker and an
effective-configuration explainer), **Data pipeline**, **Splunk ports &
flows**, **Component ports matrix**, **Roles & capabilities**, **REST API**
(with a request builder), **CLI commands** and **Time zones**.

The **Component ports matrix** grid shows which component talks to which,
on what port. Highlight a logging pattern or a validated architecture
topology, isolate a component group (the coloured group buttons), show only
components matching a search, **Hide fully-empty rows/columns**, or **Show
TLS defaults** for each flow. Select a cell for the flow's details. **Your
environment's ports** replaces Splunk's default listener ports with yours,
everywhere on the page and in its exports (**Reset to Splunk defaults**
undoes it). **Export visible CSV** downloads the matrix as shown; **Export
firewall rules** downloads change-request rules for the flows in view.
**Copy link to this view** copies an address that reopens the same view.

**CLI commands** lists every `splunk` command with the objects it operates
on and worked examples. Search narrows the list; the row of command names
above the table jumps to a command; each example command has a **Copy**
button; a command's name is a link you can share (it reopens the page at
that command); and a **Removes** badge marks commands whose examples say
they remove something (hover for which).

## Framework & methods

**Reference articles** (101 articles, each with an on-this-page menu),
**Monitoring effectiveness framework**, **Framework overview**,
**Assessment methodologies**, **Log assessment lifecycle**, **Concepts &
definitions**, **Naming convention**, **Standards & references**, **Prompt
library** and **CISA logging questions**.

**Naming convention** includes a **name validator**: choose an object type
(a platform ID, an index, a sourcetype, a detection search and so on), type
a proposed name, and it says whether the name matches that pattern or what
a valid one needs, with an example.

## About

App version, the LATCH web page release the content comes from, Splunk
version and build, and which tools keep what you enter in this browser.

## Tips

- Every page's address (the part after `#`) is a direct link to it. Many
  pages keep their current tab or item in the address too, so a bookmark or
  shared link reopens the same view.
- The browser back and forward buttons move between pages you've visited.
- Most reference tables offer **Export CSV** for the rows currently shown,
  and charts offer **Show data table** for their values as text.
- What you enter in the S3 calculator, the advisor's checklist, the ports
  matrix's custom ports, the coverage trackers and the journey tracker is
  kept in this browser only (see `PRIVACY.md`). It doesn't follow you to
  another browser or computer: use the tool's export to keep a copy, and
  its import, where it has one, to load it elsewhere.
