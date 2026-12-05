# Splunkbase listing text

## Short description

Assess, design and assure SIEM data source onboarding: the LATCH taxonomy,
onboarding calculators, logging patterns, health checks and Splunk reference
material, built with the Splunk UI Toolkit.

## Full description

**LATCH** turns the LATCH SIEM onboarding and assurance web page into an
interactive Splunk app, organised the way onboarding work happens:

- **Search** across every page and the records behind them, from the app
  header.
- **Assess** — a viability assessment calculator, the Assessment Centre
  calculators (timestamp and log-format quality, INP, CDC, ICD, cyber
  value), data source assurance, and the end-to-end onboarding flow with an
  interactive journey map and a tracker for the log sources and detections
  you are onboarding.
- **Patterns & checks** — a logging pattern advisor with an implementation
  checklist and report exports, the governed logging patterns, the data
  source catalogue (with MITRE ATT&CK data components and Splunk CIM
  mappings) and the health-check catalogue.
- **Calculators** — index sizing, and S3 & Federated Search cost and
  capacity planning with scenarios, projections and a break-even point.
- **Taxonomies** — the LATCH TAX07 taxonomy and the Splunk object taxonomy,
  as trees and as zoomable sunbursts.
- **Coverage & metrics** — add-on input coverage for Microsoft cloud, AWS,
  Zscaler and Fortinet, with editable per-tenant, per-account and
  per-device coverage trackers, and SOC metrics.
- **Splunk reference** — configuration files (with a `.conf` checker and an
  effective-configuration explainer), the data pipeline, ports and flows,
  an interactive component ports matrix (pattern and topology highlights,
  TLS defaults, your own listener ports, firewall-rule export), roles and
  capabilities, the REST API, CLI commands and time zones.
- **Framework & methods** — 101 reference articles, the monitoring
  effectiveness framework, assessment methodologies, naming convention,
  standards, a prompt library and the CISA logging questions.

Built with the **Splunk UI Toolkit** (`@splunk/react-ui` 5.18.1) and React
18, running natively inside Splunk Web — no external services, no
credentials, and no configuration required.

- **Supported Splunk versions:** Splunk Cloud Platform; Splunk Enterprise
  9.1+ (verify against current compatibility documentation before
  installing).
- **Splunk Cloud compatible:** yes — no restricted operations are used.
- **Required external services:** none.
- **Required permissions:** none beyond standard app visibility.
- **Installation:** install like any other app; no setup steps.
- **Configuration:** none required.
- **Support:** developer-supported community project — see `SUPPORT.md`.
- **License:** Apache-2.0.
- **Privacy:** the app collects and transmits no data; the calculators and
  trackers keep what you enter in the browser's local storage only — see
  `PRIVACY.md`.
- **Accessibility:** targets WCAG 2.1 AA, built on Splunk UI Toolkit's
  accessible components — see `ACCESSIBILITY.md`.
- **Browser support:** current versions of Chrome, Firefox, Safari, and
  Edge (whatever Splunk Web itself supports for the target platform
  version).

See `RELEASE_NOTES.md` for what's included in this release and what's
planned next.
