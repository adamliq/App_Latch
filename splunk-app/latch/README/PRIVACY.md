# Privacy and data-handling statement

## Data collected

None. Latch does not collect or transmit any data about its users or their
environment. What it keeps in your browser is described under *Browser
storage*.

## Data transmitted externally

None. The app makes no outbound network requests. Files you import (the
S3 calculator's JSON, the trackers' CSV) are read inside the browser and
never uploaded.

## Data returned to the browser

Only the app's own bundled reference content (taxonomy, catalogues,
patterns, health checks, reference articles, calculator models), served by
Splunk Web from the app's static directory, and the current Splunk theme and
version, which Splunk Web already exposes to every app for display and
theming purposes.

## Data stored in Splunk

None. The app creates no indexes, lookups, KV Store collections, or saved
searches, and writes nothing to Splunk at runtime.

## Browser storage

The tools you type your own work into keep it in the browser's
`localStorage`, so it survives a page reload:

| Entry | Tool | What it holds |
| --- | --- | --- |
| `latch.s3calc.state.v1` | S3 & Federated Search cost | The calculator's current inputs (volumes, prices, options, the scenario name you typed) |
| `latch.s3calc.scenarios.v1` | S3 & Federated Search cost | Scenarios you saved by name |
| `latch.advisor.checklist.v1.<pattern>` | Logging pattern advisor | Which implementation-checklist steps you ticked, one entry per logging pattern |
| `latch.portsMatrix.portOverrides.v1` | Component ports matrix | The custom listener ports you entered |
| `latch.coverage.<vendor>.rows.v1` | Input coverage (`microsoft`, `aws`, `zscaler`, `fortinet`) | The coverage tracker's rows: the identifiers you typed (Microsoft tenant and subscription IDs and names, AWS account numbers, Zscaler tenant/org IDs, FortiGate device or cluster IDs) and each input's Y / N |
| `latch.coverage.<vendor>.collapsed.v1` | Input coverage | Which of the tracker's column groups are collapsed |
| `latch.journey.tracker.v1` | Onboarding flow | The journey tracker's items: the name you gave each log source or detection, its step, lifecycle state, notes, checklist ticks and the date it last changed |

These entries stay in that browser, on that computer: they are never sent
to Splunk or anywhere else, and users of other browsers or computers can't
see them. Anyone who uses the same browser profile on that computer can,
though, as with anything a website stores, so take that into account before
entering identifiers on a shared computer.

No cookies, `sessionStorage` or `IndexedDB` entries are created, and no
other page stores anything.

## Exports

Each tool's export button downloads a file (CSV, Markdown, HTML or JSON)
built in the browser from what is on screen. Where it goes, and who sees
it, is then up to you; the app keeps no copy.

## Telemetry

None. This app includes no analytics, usage tracking, or telemetry of any
kind, undisclosed or otherwise.

## Personal information

The app displays no personal information and asks for none. The trackers
and the S3 calculator accept whatever you type into them; it is stored only
as described under *Browser storage*.

## Data retention

What you entered stays in browser storage until you clear it in the tool
(the S3 calculator's **Reset to defaults** and **Delete**, unticking
checklist steps, the ports matrix's **Reset to Splunk defaults**, the
coverage trackers' **Clear all rows**, the journey tracker's **Clear all**
and remove buttons), or until you clear the browser's site data for Splunk
Web, which removes every entry listed above. Nothing else is retained.
