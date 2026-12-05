# LATCH

A Splunk UI Toolkit (SUIT) app that turns the LATCH SIEM onboarding tool —
originally a single static HTML reference tool — into an installable Splunk
app running natively inside Splunk Web: the LATCH taxonomy, onboarding and
assessment calculators, logging patterns, health checks, coverage reference
and Splunk reference material.

The app is entirely self-contained. All reference data ships as static
assets inside the app; there are no credentials, indexes, modular inputs, or
outbound network calls.

## Repository layout

```
package.json                 Workspace root (build/test/package orchestration)
scripts/                      clean / build / package / validate-release / data-extraction scripts
releases/                     Published .spl packages, with checksums and their AppInspect results
packages/latch/               SUIT frontend source (React + TypeScript, built with webpack)
splunk-app/latch/             The Splunk app itself — this directory is what gets packaged
SplunkTaxonomy-*.html         Original static HTML tool this app is derived from (kept for reference)
```

See `packages/latch/README.md` for frontend development, and
`splunk-app/latch/README/` for installation, configuration, user, and
security documentation for the packaged app.

## Quick start

```bash
npm install          # installs the whole workspace (root + packages/latch)
npm run build         # lint, typecheck, test, production build, package the app assets
npm run package        # produce splunk-app/latch → release/latch-<version>.spl
SLIM_BIN=/path/to/slim npm run validate-release
```

`npm run validate-release` requires the real Splunk Packaging Toolkit
(`slim`) to be installed and will **fail the release if it isn't**, since
Classic Splunk Cloud refuses to install an app SLIM rejects — see
`splunk-app/latch/README/APPINSPECT.md` for how to install it and why one
specific, narrowly-matched SLIM finding is treated as non-fatal.

Install the resulting `release/latch-<version>.spl` into Splunk Enterprise
or Splunk Cloud Platform as you would any other app. See
`splunk-app/latch/README/INSTALL.md` for details.

Published packages are committed under `releases/`, each with its SHA-256
checksum and the AppInspect (including Splunk Cloud) and SLIM results it
passed; see `releases/README.md`. The `release/` folder, by contrast, is
build output: git ignores it and every build empties it.

## What was ported from the original tool, and what wasn't (yet)

Every page and interactive tool of the upstream tool
(`adamliq/Splunk_Taxonomy`) has a SUIT/React equivalent, including search
across all pages, the onboarding journey map and tracker, the component
ports matrix's tools, the advisor's report exports, the input coverage
trackers and the taxonomy sunbursts. Reference data and content are
extracted from the upstream source by `scripts/extract-data.js` and
`scripts/extract-content.js`, and each calculator's model and each tool's
logic and exports are pinned to the upstream implementation by golden
fixtures (`scripts/generate-golden-fixtures.js`, which runs upstream's own
functions, in jsdom where they need a page). The app's title, header text,
logo and Splunk app icons come from the same page, by
`scripts/extract-brand.js`. See
`splunk-app/latch/README/RELEASE_NOTES.md` for what changed in each
release and the few deliberate differences.
