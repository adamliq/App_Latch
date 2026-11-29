# User guide

Latch is organised like the upstream LATCH tool: a sidebar on the left with
**Home**, seven groups of pages, **Companion tools** and **About**. Select a
group to expand it; the group holding the current page is always expanded.

## Home

What LATCH covers, a suggested "Start here" path through the app, quick
actions, and at-a-glance counts (taxonomy terms, health-check templates,
logging patterns, catalogue sources, reference articles), each linking to
its page.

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
  and the 90-day value review, with its stages and gates.

## Patterns & checks

- **Logging pattern advisor** — answer the questions to get a recommended
  logging pattern with its confidence, companion patterns, a comparison
  radar and the implementation items.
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

## Coverage & metrics

- **Input coverage** — per vendor (Microsoft cloud, Amazon AWS, Zscaler,
  Fortinet): the add-ons and their inputs (select one for its details and
  documented fields), the field schemas, required permissions, CIM coverage
  and, for Microsoft, how each Azure resource is best collected.
- **SOC metrics** — the SOC metrics catalogue, as a table and a pivot
  explorer.

## Splunk reference

**Configuration files** (each `.conf` file's reference, a search over every
documented setting, where each file lives, a `.conf` checker and an
effective-configuration explainer), **Data pipeline**, **Splunk ports &
flows**, **Component ports matrix**, **Roles & capabilities**, **REST API**
(with a request builder), **CLI commands** and **Time zones**.

## Framework & methods

**Reference articles** (101 articles, each with an on-this-page menu),
**Monitoring effectiveness framework**, **Framework overview**,
**Assessment methodologies**, **Log assessment lifecycle**, **Concepts &
definitions**, **Naming convention**, **Standards & references**, **Prompt
library** and **CISA logging questions**.

## About

App version, Splunk version and build, where the data comes from, and the
interactive extras from the upstream tool not yet ported (see
`RELEASE_NOTES.md`).

## Tips

- Every page's address (the part after `#`) is a direct link to it. Many
  pages keep their current tab or item in the address too, so a bookmark or
  shared link reopens the same view.
- The browser back and forward buttons move between pages you've visited.
- Most reference tables offer **Export CSV** for the rows currently shown,
  and charts offer **Show data table** for their values as text.
