# Privacy and data-handling statement

## Data collected

None. Latch does not collect or transmit any data about its users or their
environment. The one thing it stores is described under *Browser storage*.

## Data transmitted externally

None. The app makes no outbound network requests.

## Data returned to the browser

Only the app's own bundled reference content (taxonomy, catalogues,
patterns, health checks, reference articles, calculator models), served by
Splunk Web from the app's static directory, and the current Splunk theme and
version, which Splunk Web already exposes to every app for display and
theming purposes.

## Data stored in Splunk

None. The app creates no indexes, lookups, KV Store collections, or saved
searches, and writes nothing at runtime.

## Browser storage

Only the **S3 & Federated Search cost** calculator uses browser storage. It
keeps two `localStorage` entries so its work survives a page reload:

- `latch.s3calc.state.v1` — the calculator's current inputs (volumes, prices,
  options; the scenario name you typed);
- `latch.s3calc.scenarios.v1` — scenarios you chose to save by name.

They stay in that browser, on that computer: they are never sent to Splunk
or anywhere else, and other users can't see them. To remove them, use the
calculator's **Reset to defaults** and **Delete** buttons, or clear the
browser's site data for Splunk Web. No cookies, `sessionStorage` or
`IndexedDB` entries are created, and no other page stores anything.

## Telemetry

None. This app includes no analytics, usage tracking, or telemetry of any
kind, undisclosed or otherwise.

## Personal information

None. The app displays no personal information and asks for none. (A
scenario name you type into the S3 calculator is stored only as described
under *Browser storage*.)

## Data retention

The S3 calculator's two `localStorage` entries remain until you reset or
delete them, or clear the browser's site data. Nothing else is retained.
