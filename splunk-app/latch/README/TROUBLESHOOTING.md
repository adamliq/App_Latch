# Troubleshooting guide

## The app page is blank after install or upgrade

1. Hard-refresh the browser (Ctrl/Cmd+Shift+R) to bypass any cached view
   template.
2. Confirm `appserver/static/pages/latch_app.js` exists with that exact
   filename — Splunk Web's own shared `pages/splunk_ui_app.html` template
   (referenced from `data/ui/views/latch_app.xml`) resolves the entry bundle
   by the view's name, so a partial or manually-assembled copy of the app
   with a missing or renamed bundle will fail silently. Re-run
   `npm run build && npm run package` and reinstall if so.
3. Check the browser console for a 404 on the bundle script — this usually
   means the app was extracted with the wrong top-level directory name (it
   must be `latch`, matching `default/app.conf`'s `[package] id`).

## Missing JavaScript or CSS bundle

The app has no separate CSS bundle (styling is handled by `styled-components`
inside the JS bundle), so a missing-CSS symptom usually means the JS bundle
itself failed to load — see the blank-page steps above.

## Blank page only after an upgrade, but fresh install works

Almost always a cache issue. Splunk Web serves app scripts with long-lived
cache headers, and the browser can also cache the *view*
(`data/ui/views/latch_app.xml`, resolved via Splunk Web's own
`pages/splunk_ui_app.html` template) more aggressively than the JS it
references, so after an upgrade a page can load an old bundle that asks for
chunks the new version no longer has.

1. As an admin, open `https://<your-splunk-web>/en-US/_bump` and select
   **Bump version**. This changes the URLs of every app's static assets, so
   browsers fetch the new ones. (Restarting Splunk Web has the same effect.)
2. Hard-refresh the app page, or ask affected users to clear their Splunk
   Web browser cache once.

On Splunk Cloud Platform, app installs and upgrades handle this for you; if
a page is still blank, contact Splunk Cloud support to bump static assets.

## The app list still says "Latch", or shows the old icon, after an upgrade

From 1.4.0 the app is named **LATCH** and uses the LATCH logo. Splunk reads
an app's name when it starts and browsers cache its icons, so after
upgrading from an earlier version the app list can show the old name and
the old icon (a white "L" on navy) for a while. Restart Splunk (on Splunk
Cloud Platform the install does this for you), then hard-refresh the
browser; the bump described above clears cached icons too.

## A calculator or tracker forgot what I entered

The S3 calculator, the advisor's checklist, the ports matrix's custom
ports, the coverage trackers and the journey tracker keep what you enter in
the browser's `localStorage` (see `PRIVACY.md`). So it doesn't follow you to
another browser or computer, and it is lost when the browser's site data for
Splunk Web is cleared or when you browse privately. A private window, or a
browser that blocks site storage, also starts empty every time; the tools
still work there, but don't remember. To keep a copy or move your work:

- S3 calculator: **Export full assessment (JSON)**, then load the file
  anywhere with **Import a previously exported JSON configuration**.
- Coverage trackers and journey tracker: **Export CSV**, then **Import CSV**
  in the other browser.
- Advisor checklist: **Export checklist** keeps a Markdown or CSV record (it
  has no import).
- Custom ports: re-enter them under **Your environment's ports**.

## A CSV import is rejected or skips rows

- Coverage trackers: the file needs a header row containing the vendor's
  first identifying column (for example `AWS Account Number`). Start from a
  file the tracker exported to get the expected headers; columns it doesn't
  know are ignored, and anything other than Y/N, yes/no or true/false in an
  input column is imported as unset.
- Journey tracker: rows whose route or step isn't one of the journey's are
  skipped, and the status message says how many.

## Search is slow to show results the first time

The search index is built the first time you use search in a session, from
the app's own bundled data; later searches are immediate. Type at least two
characters.

## Expired Splunk session

If your Splunk session expires while the app is open, Splunk Web's own
session-handling will redirect you to the login page on your next action
(the same as any other app) — the app does not implement its own session
logic to interfere with this.

## REST endpoint failures / "no data received" / throttling / TLS / proxy issues

Not applicable to this release: the app has no REST handler, modular input,
or outbound network call, so none of these failure modes can occur. If you
are seeing one, you are likely running a different app or a modified build.

## Frontend permission errors

Every page requires only the ability to view the app. If a user cannot see
a page's content, check that they can see the app at all
(Settings → Access controls → the user's role has this app in its list, or
the app isn't hidden for their role).

## Relevant SPL troubleshooting searches

The app writes nothing to any index, so there is no SPL search that reflects
its internal state. To confirm Splunk Web served the app's assets without
error, check `splunkd.log`/`web_service.log` for HTTP errors on requests to
`/static/app/latch/pages/*` or `/app/latch/latch_app` around the time of the
report.
