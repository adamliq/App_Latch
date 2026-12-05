# AppInspect and SLIM validation

## AppInspect: how to run it locally

`splunk-appinspect`'s own dependency pin (`painter`) fails to build against
current `setuptools` unless an older `setuptools` is installed first. A
throwaway virtualenv avoids touching your main Python environment:

```bash
python3 -m venv /tmp/appinspect-venv
/tmp/appinspect-venv/bin/pip install "setuptools<81" wheel
/tmp/appinspect-venv/bin/pip install splunk-appinspect

npm run build && npm run package   # produces release/latch-<version>.spl
/tmp/appinspect-venv/bin/splunk-appinspect inspect release/latch-1.4.0.spl --mode precert
```

`--mode precert` runs the same, stricter rule set used for Splunkbase
pre-certification (a superset of `--mode test`).

## Last recorded result (splunk-appinspect 4.4.0, `--mode precert`, app v1.4.0)

```
error:  0
failure:  0
future_failure:  0
skipped:  0
not_applicable: 152
warning:  3
success: 99
Total: 254
```

`check_for_custom_mako_templates` reports `N/A` (not applicable) —
confirming the Mako-template migration (see below) left no custom Mako
template in the package.

All 3 warnings are known, accepted, and explained below — none require a
code change:

| Check | Warning | Why it's accepted |
| --- | --- | --- |
| `check_for_updates_disabled` | `check_for_updates` is `True` in `[package]`, which AppInspect flags for *private, unlisted* apps | Intentional: `check_for_updates` must stay enabled for a real Splunkbase-listed app (this is also an explicit requirement of this project). The warning only fires because AppInspect assumes a private/unlisted test context; it does not apply once the app is actually listed on Splunkbase. |
| `check_for_splunk_js` | Detects the string `splunkjs/mvc` inside the compiled JS bundle | Comes from `@splunk/react-page`'s own internal layout-detection code (`document.querySelector('header[data-view="splunkjs/mvc/headerview"]')`), not from any code in this app. AppInspect's own message says: *"Please ignore this warning as it has no impact to your Splunk app."* |
| `check_hostnames_and_ips` | Private or documentation IP addresses in lazily-loaded content chunks (`10.1.2.3`, `10.1.5.25`, `10.50.12.81`, `192.168.1.1`, `192.168.1.2`, `192.168.1.10`, `192.0.2.3`, `198.51.100.0`, `198.51.100.42`, `203.0.113.20`) | Example values in the bundled reference content — `.conf` setting examples, network flow and REST request examples. `192.0.2.0/24`, `198.51.100.0/24` and `203.0.113.0/24` are the RFC 5737 documentation ranges, and the `10.x`/`192.168.x` values are illustrative RFC 1918 addresses. None identifies a real system, and the app never connects to any of them. |

1.4.0 and 1.3.0 report exactly what 1.2.0 did: the same counts, the same
three warnings and the same example addresses. 1.1.0 reported
`check_for_splunk_js_header_and_footer_view` instead of
`check_hostnames_and_ips`; the former no longer fires, and the latter is new
since 1.2.0, which ships the Splunk reference content those examples come
from.

### Splunk Cloud check sets

The run above uses every check. Splunk Cloud vetting uses subsets, selected
with `--included-tags`; 1.4.0 passes each with no errors and no failures:

| Check set | Error | Failure | Warning | Success | Not applicable | Total |
| --- | --- | --- | --- | --- | --- | --- |
| `cloud` (Splunk Cloud) | 0 | 0 | 2 | 96 | 150 | 248 |
| `private_victoria` (private app, Victoria) | 0 | 0 | 3 | 93 | 148 | 244 |
| `private_classic` (private app, Classic) | 0 | 0 | 3 | 94 | 148 | 245 |

```bash
/tmp/appinspect-venv/bin/splunk-appinspect inspect release/latch-1.4.0.spl --mode precert --included-tags cloud
```

The warnings are the three in the table above; `check_for_updates_disabled`
does not appear in the `cloud` set. Splunk's hosted AppInspect service, which
vets Splunkbase uploads and Splunk Cloud installs, needs a splunk.com account
and is not run from here; its report is the one that counts if the two ever
differ.

### A failure this release avoided: `check_for_app_install_endpoint`

(This was in 1.2.0.) The first 1.2.0 build **failed** `check_for_app_install_endpoint`: the REST
API reference listed the `apps/appinstall` endpoint (install an app from a
file or URL). The app never calls it — it only documents it — but the check
fails any package containing the string, because that endpoint has been
deprecated since Splunk 6.6. Rather than disguise the string, the release
leaves that one deprecated endpoint out of the bundled reference
(`scripts/lib/apiAtlas.js`, applied by both the extraction and the golden
fixtures); its replacement, `apps/local`, is still listed. The REST API page
therefore lists 394 of the upstream atlas's 395 endpoints.

Before a real Splunkbase submission, re-run this check against whatever the
current `splunk-appinspect` release is (rules and trusted-library lists
change over time), and re-verify these three warnings are still the only
findings and still apply for the same reasons.

## Mako templates are deprecated (Splunk Enterprise 10.4) — caught by a newer AppInspect release

Re-running AppInspect with a newer release (4.4.0, vs. 4.2.1 above) surfaced
a deprecation this app's original packaging missed entirely: app-authored
Mako templates under `appserver/templates/*.html`, referenced from a view's
`<view template="appname:/templates/x.html" type="html">`, are deprecated as
of Splunk Enterprise 10.4. This app originally shipped exactly that pattern
(`mako/latch_app.html.template` → `appserver/templates/latch_app.html`).

The fix, verified against a real, current scaffold generated with
`npx @splunk/create@11.2.1` (the official SUIT app generator):

- `default/data/ui/views/latch_app.xml` now references the
  platform-provided `pages/splunk_ui_app.html` template instead of an
  app-owned one. This shared template is built into Splunk Web itself —
  there's no app-side template file to maintain or ship.
- `pages/splunk_ui_app.html` resolves the compiled entry JS bundle by the
  **view's own name** at `appserver/static/pages/<view-name>.js`
  (fixed, unhashed filename) — not a content-hashed name. `webpack.config.js`
  overrides `output.filename` to the fixed name `latch_app.js` for this
  reason, while leaving lazy-loaded route chunks (`output.chunkFilename`)
  content-hashed for normal cache-busting. `scripts/build.js` and
  `scripts/validate-release.js` both assert the entry bundle is named
  exactly `latch_app.js` and fail the build/release otherwise.
- `packages/latch/mako/` (the old template source) and the generated
  `appserver/templates/` output directory are both gone.
- `@splunk/react-page` was bumped to 8.5.0, whose `layout()` accepts
  `theme`/`themeFamily`/`themeDensity` directly; `src/index.tsx` now calls
  `getUserTheme()` (the current recommended API) instead of manually
  wrapping the app in `SplunkThemeProvider` with `getThemeOptions(defaultTheme())`.

Verified end-to-end against a real `splunk/splunk:latest` Docker container:
the app loads, mounts, and renders correctly (Home, Taxonomy Explorer,
Source Catalogue, Health Checks all confirmed) via this new mechanism, and
re-running `splunk-appinspect --mode precert` (4.4.0) after the fix no
longer flags the Mako deprecation.

## Two real findings this caught and fixed during development

AppInspect is not just a formality — it caught two genuine packaging bugs
during development of this app, both now fixed:

1. **`is_configured = true` in `default/app.conf` was rejected.** AppInspect
   requires every shipped package to have `is_configured = false`
   (`check_that_setup_has_not_been_performed`), regardless of whether the
   app actually needs a setup step. This app has no `setup_view` and
   nothing to configure, so the fix has no user-visible effect — Splunk
   just never has a reason to flip it to `true`.
2. **Missing `[id]` stanza in `default/app.conf`.** Newer app.conf
   convention expects an explicit `[id] name = <app_id> / version = <semver>`
   stanza (in addition to the older `[package] id = <app_id>`). Both are
   now present and kept in sync by `scripts/build.js`'s version-consistency
   check.

## SLIM (Splunk Packaging Toolkit): an enforced release gate

`check_that_app_passes_slim_validation_for_cloud` is an AppInspect check
that, in Splunk's hosted AppInspect API service, shells out to the actual
Splunk Packaging Toolkit (`slim`) to validate `app.manifest` and package
structure. It is **not included** in the `splunk-appinspect` PyPI package
(confirmed: it does not appear in `splunk-appinspect list checks` for
4.2.1), so `--mode precert` above cannot exercise it.

Classic Splunk Cloud refuses to install an app SLIM rejects, so
`scripts/validate-release.js` runs `slim validate` against every packaged
release as a **hard, required gate** (`checkSlimValidation`), not a manual
or optional step — `npm run validate-release` fails if SLIM finds a real
problem, *and also* fails if SLIM isn't installed at all (an app that
can't be validated is treated the same as an app that fails validation).
The one narrow exception is documented below.

### Installing SLIM

```bash
python3 -m venv /tmp/spt-venv
/tmp/spt-venv/bin/pip install --upgrade pip
/tmp/spt-venv/bin/pip install splunk-packaging-toolkit
```

Then point the validator at it:

```bash
SLIM_BIN=/tmp/spt-venv/bin/slim npm run validate-release
```

(`SLIM_BIN` defaults to plain `slim`, i.e. whatever's on `PATH`.)

Note: if your shell exports both `NO_PROXY` and `no_proxy`, `slim`'s own
config loader treats them as a single case-insensitive ConfigParser section
and raises `DuplicateOptionError` — a quirk of `slim` itself, unrelated to
this app. `checkSlimValidation` already strips both (and their
`https_proxy`/`HTTPS_PROXY` counterparts) from the subprocess environment
it runs `slim` in, so this doesn't need to be worked around manually when
going through `npm run validate-release`; it only matters if you run `slim`
directly yourself, e.g. `env -u no_proxy -u NO_PROXY /tmp/spt-venv/bin/slim validate splunk-app/latch`.

### What this caught, and a correction

Running it against this app found and led to fixing two real defects. The
second one was initially misdiagnosed — worth recording accurately rather
than quietly overwriting:

1. **`platformRequirements.splunk.Cloud` is not a valid key.** `app.manifest`
   originally declared both `"Enterprise": "^9.1"` and `"Cloud": "*"`. `slim`
   rejected `"Cloud"` outright — `Expected a Splunk edition name, not
   "Cloud"` — because `platformRequirements.splunk` only recognizes the
   pre-Cloud-era edition names (`Enterprise`, `Free`, `Light`). Splunk
   Cloud Platform compatibility is not something `app.manifest` declares at
   all; it's evidenced by passing AppInspect's Cloud-tagged checks (which
   this app does — see above), not by a manifest field. Fixed by removing
   the invalid key.
2. **`"Enterprise": "^9.1"` was rejected too, and this is a real,
   reproducible finding — not a stale-tool artifact.** An earlier version
   of this document claimed the rejection (`Version requirement includes no
   supported version of Splunk Enterprise: ^9.1`) was caused by the locally
   pip-installed `splunk-packaging-toolkit`'s bundled `splunk-releases.json`
   only listing Enterprise releases up to 8.0.0, and that Splunk's
   authoritative SSAI/hosted validation would accept `^9.1` since it uses
   current data. **That was wrong** — the same rejection was independently
   reproduced against the real, authoritative SLIM validation used for SSAI
   (Splunk Self-Service App Install), so the cause was not simply local
   stale data.

   The fix applied: `platformRequirements` is now `null`. `platformRequirements`
   is an optional field — several real Splunk-published apps (e.g.
   [`stamus_for_splunk`](https://github.com/StamusNetworks/stamus_for_splunk/blob/master/app.manifest),
   [`TA-misp_es`](https://github.com/splunk/TA-misp_es/blob/master/app.manifest))
   ship it as `null` or omit it entirely, leaving the minimum-Splunk-version
   claim to prose documentation (see `INSTALL.md`) instead of a manifest
   field. This removes the whole class of "did I get the exact version-range
   syntax the authoritative validator expects" risk, rather than trading one
   guess (`^9.1`) for another (`>=9.1.0`) without being able to verify it
   against the real SSAI validator myself.

After this fix, `slim validate` reports `[INFO] App validation complete`
with no errors, both locally and (per user report) in the real,
authoritative SSAI validation path.

If a future maintainer wants to re-add `platformRequirements`, verify the
exact accepted syntax against the real SSAI/AppInspect API first — this
project doesn't have a reliable way to test against that authoritative
source directly, only against the pip-published `splunk-packaging-toolkit`,
which is not sufficient on its own (see above).

`checkSlimValidation` in `scripts/validate-release.js` reads
`platformRequirements.splunk.Enterprise` from `app.manifest` at run time
(currently absent, so this is inert) and would only ever tolerate a SLIM
error that matches that declared range exactly, as a narrow defensive
allowance if `platformRequirements` is reintroduced later — every other
SLIM error still fails the release unconditionally.
