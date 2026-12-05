# Published packages

The Splunk app packages released from this repository, kept here so a
release can be downloaded, verified and installed without building it.

| Package | Version | Built from | SHA-256 |
| --- | --- | --- | --- |
| `latch-1.4.0.spl` | 1.4.0 | commit `7b51a0a` | `7a0d8e66c9c9a7a5d3bd71f71c0eb9ccb1fefbc4a4ad7c4418359c28a676ea95` |
| `latch-1.3.0.spl` | 1.3.0 | commit `c6cf202` | `55ad2e9c0ed391ff41a3c1fc64ff00cfe75e37ae5a11f6dc7369357b35f25f0b` |

Check a download against its checksum file before installing:

```bash
sha256sum -c latch-1.4.0.spl.sha256          # Linux
shasum -a 256 -c latch-1.4.0.spl.sha256      # macOS
```

To install, see `splunk-app/latch/README/INSTALL.md`: on Splunk Cloud
Platform, **Apps → Manage Apps → Install app from file** (or the Splunkbase
vetting workflow for a public listing); on Splunk Enterprise, extract it to
`$SPLUNK_HOME/etc/apps/latch` and restart Splunk Web.

## Checks run on each package

`latch-1.4.0.spl` and `latch-1.3.0.spl` were each checked as below, with
the same results.

**Splunk AppInspect** 4.4.0 (the current release), `--mode precert`, the
stricter pre-certification mode:

| Check set | Error | Failure | Warning | Success | Not applicable | Total |
| --- | --- | --- | --- | --- | --- | --- |
| All checks (no tags) | 0 | 0 | 3 | 99 | 152 | 254 |
| Splunk Cloud (`--included-tags cloud`) | 0 | 0 | 2 | 96 | 150 | 248 |
| Splunk Cloud private app, Victoria (`--included-tags private_victoria`) | 0 | 0 | 3 | 93 | 148 | 244 |
| Splunk Cloud private app, Classic (`--included-tags private_classic`) | 0 | 0 | 3 | 94 | 148 | 245 |

The warnings, all known and accepted (`splunk-app/latch/README/APPINSPECT.md`
explains each):

- `check_for_splunk_js` (every set): a string inside `@splunk/react-page`'s
  own code; AppInspect's message says to ignore it.
- `check_hostnames_and_ips` (every set): example IP addresses (RFC 5737
  documentation ranges and RFC 1918 private addresses) in the bundled
  reference content; the app never connects to them.
- `check_for_updates_disabled` (all checks and the two private-app sets):
  asks private apps that are not on Splunkbase to set `check_for_updates =
  false`. It stays `true` because the app is meant for a Splunkbase
  listing. A private-only deployment could set it to `false`, which would
  need a new version.

**SLIM** (Splunk Packaging Toolkit) `slim validate`: passes. Splunk's hosted
AppInspect service runs SLIM for Splunk Cloud
(`check_that_app_passes_slim_validation_for_cloud`); the AppInspect command
line doesn't include that check, so the release pipeline runs SLIM itself.

Splunk's hosted AppInspect service, which vets Splunkbase uploads and Splunk
Cloud app installs, needs a splunk.com account and was not run from here.
It runs AppInspect's checks plus SLIM, and Splunk can update it between
command-line releases, so its report is the one that counts if the two ever
differ.

To reproduce the Cloud run (see `APPINSPECT.md` for installing AppInspect):

```bash
splunk-appinspect inspect releases/latch-1.4.0.spl --mode precert --included-tags cloud
```

## Adding a release

`npm run release` builds `release/latch-<version>.spl` and its `.sha256`
file. That `release/` folder is build output: git ignores it and every build
empties it. To publish a package, copy both files here, run the checks
above, add a row to the table, and commit. Never replace a published
package with a different build of the same version; bump the version
instead.
