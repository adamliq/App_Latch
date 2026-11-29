# Splunkbase listing text

## Short description

Assess, design and assure SIEM data source onboarding: the LATCH taxonomy,
onboarding calculators, logging patterns, health checks and Splunk reference
material, built with the Splunk UI Toolkit.

## Full description

**Latch** turns the LATCH SIEM onboarding and assurance tool into an
interactive Splunk app, organised the way onboarding work happens:

- **Assess** — a viability assessment calculator, the Assessment Centre
  calculators (timestamp and log-format quality, INP, CDC, ICD, cyber
  value), data source assurance and the end-to-end onboarding flow.
- **Patterns & checks** — a logging pattern advisor, the governed logging
  patterns, the data source catalogue (with MITRE ATT&CK data components
  and Splunk CIM mappings) and the health-check catalogue.
- **Calculators** — index sizing, and S3 & Federated Search cost and
  capacity planning with scenarios, projections and a break-even point.
- **Taxonomies** — the LATCH TAX07 taxonomy and the Splunk object taxonomy.
- **Coverage & metrics** — add-on input coverage for Microsoft cloud, AWS,
  Zscaler and Fortinet, and SOC metrics.
- **Splunk reference** — configuration files (with a `.conf` checker and an
  effective-configuration explainer), the data pipeline, ports and flows,
  roles and capabilities, the REST API, CLI commands and time zones.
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
- **Privacy:** the app collects and transmits no data; only the S3 cost
  calculator keeps its own inputs in the browser's local storage — see
  `PRIVACY.md`.
- **Accessibility:** targets WCAG 2.1 AA, built on Splunk UI Toolkit's
  accessible components — see `ACCESSIBILITY.md`.
- **Browser support:** current versions of Chrome, Firefox, Safari, and
  Edge (whatever Splunk Web itself supports for the target platform
  version).

See `RELEASE_NOTES.md` for what's included in this release and what's
planned next.
