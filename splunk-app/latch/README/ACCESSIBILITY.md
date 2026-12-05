# Accessibility guide

## Target standard

WCAG 2.1 AA, achieved primarily by relying on Splunk UI Toolkit's own
accessible component implementations (`Tree`, `Table`, `Modal`, `Select`,
`ControlGroup`, `Paginator`, etc.) rather than recreating controls with
custom HTML/CSS/JS.

## Keyboard navigation

- The sidebar is a navigation landmark: each group is a disclosure button
  (Enter/Space expands or collapses it, `aria-expanded` reports its state)
  and each page is a link, marked `aria-current="page"` when open. In-page
  tabs are SUIT `TabLayout` tablists (arrow keys move between tabs).
- Long calculators (the S3 cost calculator) fold into SUIT
  `CollapsiblePanel` sections, each headed by its own disclosure button.
- Charts are keyboard-operable: each bar is focusable and announces its
  name and value; a line chart takes focus and the left/right arrow keys
  move its crosshair from point to point.
- The Taxonomy Explorer's tree implements the W3C treeview keyboard pattern
  (arrow keys to move, Enter/Space to expand/select) via SUIT's `Tree`
  component.
- Every table's "View details" action and every filter control is a real
  `<button>`, `<input>`, or `<select>`-equivalent, reachable and operable by
  keyboard alone.
- The header's wordmark is the app's level-1 heading and, with the logo, a
  link home. On the header's navy, keyboard focus shows as a white ring
  (the theme's focus colour is too dark there). The logo and corner icon
  are decorative and hidden from assistive technology; the wordmark beside
  them carries the name.
- A "Skip to main content" link is the first focusable element on every
  page, for keyboard users who want to bypass the navigation. The main
  region itself is focusable too, so it can be scrolled with the keyboard
  even on pages without links.
- Modals trap and restore focus (SUIT's `Modal` component; each usage passes
  `returnFocus` pointing back to the control that opened it).
- **Search** is SUIT's `Search` combobox: Ctrl/Cmd+K focuses it from
  anywhere in the app (declared with `aria-keyshortcuts`), the arrow keys
  move through the results and Enter opens one.
- **Journey map:** each stage and gate is a focusable button (Tab to reach
  it, Enter or Space to select it), and the arrow keys step along the route.
  The inspector beside the map is a polite live region, so a screen reader
  hears the selected step. On narrow screens the map becomes a list.
- **Component ports matrix:** each flow cell is a button that opens the
  flow's dialog, and focus returns to the cell when it closes; the component
  group buttons report their state with `aria-pressed`; the grid sits in a
  focusable, labelled region so it can be scrolled from the keyboard.
- **Coverage trackers:** native text inputs and selects, each labelled with
  its column and row (e.g. "AWS Account Number, row 1"); group headers are
  buttons with `aria-expanded`, and a collapsed group's cell is a button
  that announces its Y, N and unset counts. Import confirmation is a modal.
- **Sunbursts:** the chart is a single image with a text summary
  (`role="img"`). The panel beside it lists the same rings as buttons (the
  zoom path, the selected node's details and its children), so every zoom
  is reachable from the keyboard; **Find** and Enter jump to the first
  match.
- The advisor's implementation checklist uses SUIT `Switch` checkboxes, with
  its progress exposed as a `progressbar`.
- **Name validator:** a labelled SUIT `Select` and text box; the verdict is
  a polite live region and carries an icon and the words "Valid." or "Not
  valid.", so it never rests on colour.
- **CLI commands:** the A-Z index is a navigation landmark of links; each
  Copy button is named for its command ("Copy: ./splunk clean eventdata")
  and announces the result; a command's name is its row's header.

## Screen reader considerations

- Each page has exactly one `<h2>` page heading, in a consistent position,
  announced on navigation.
- Filter controls that are visually unlabelled (to save space in a compact
  toolbar) still carry a programmatic label via `ControlGroup`/`aria-label`.
- Tables that don't have a visible caption still have an accessible name via
  a screen-reader-only `Table.Caption`.
- Icon-only controls (tree expand/collapse toggles) have an `aria-label`
  describing the action and the record it applies to (e.g. "Expand
  Platforms").

## Use of colour

Status/priority/coverage values are always shown as text (in `Badge`s or
table cells), never conveyed by colour alone. Charts plot a single series in
one hue, checked for at least 3:1 contrast against both the light and dark
Splunk themes, and every value is also printed beside its mark or available
through the chart's **Show data table** toggle.

Where colour identifies a category (the ports matrix's component groups,
the sunbursts' categories), it comes from a fixed-order categorical palette
with separate light and dark steps, checked for separation under the common
colour-vision deficiencies and against Splunk's light and dark surfaces.
Several of its light-theme colours are under 3:1 on white, so a categorical
colour always sits beside a visible text label (the group name, the legend
entry with its count) and is never the only cue. The tracker's lifecycle
states and the TLS overlay are likewise named in text.

The header keeps the web page's navy (#0f2034) in both themes. On it the
wordmark is white (16.5:1), the version badge 12.8:1 and the tagline 9.3:1,
and the search box takes the theme's own input surface so typed text reads.
The web page's purple accent (the home page's eyebrow and the initials that
spell LATCH) is 8:1 on white and at least 7:1 on the hero's wash; the dark
theme uses a lighter step of the hue, at least 8:1 on its surfaces.

## Form validation

Calculator results update as you type. The index sizing calculator marks an
empty or out-of-range number as invalid and explains why in the field's
help text, which `ControlGroup` ties to the input. The S3 cost calculator
instead corrects input the way the upstream tool does (a number outside a
field's range counts as the nearest bound, an empty one as 0, while the box
keeps what you typed until you leave it); its JSON import reports a file it
can't read in the import control's help text. The ports matrix's custom
ports mark an entry that isn't a port from 1 to 65535 as invalid and say so
in the field's error text, leaving the matrix unchanged until it is valid.
The trackers' CSV imports report what they imported, skipped or rejected
(and why) in a status message. Search/filter controls have no invalid state.

## Known accessibility limitations

- The main content region of long tables (e.g. Health Checks, at ~680 rows)
  is paginated for performance, but the current page's row count is not
  announced via a live region beyond the visible "Showing X of Y" text.
- On the sunbursts, the arcs themselves respond to the mouse only; keyboard
  and screen reader users zoom and read details through the panel beside
  the chart, which offers the same actions.
- Automated checks find only part of what WCAG covers. Manual keyboard
  and screen reader review of every page has not been done for this
  release; see the automated scan below for what was checked.

## Automated scan (axe-core 4.12.1, WCAG 2.1 A and AA rules)

Release 1.4.0 was scanned in a live Splunk Enterprise instance, covering the
sidebar, the header and the main region, in both the light and the dark
theme: 51 page states, namely every page plus the S3 calculator with
every section expanded, an Assessment Centre calculator, an input-coverage
sub-view, the journey map's detection route with the tracker open, the
ports matrix with a pattern highlighted, the TLS overlay on and the custom
ports open, its flow schema table, the Microsoft and AWS coverage trackers
(one with a group expanded), the advisor's result with its checklist, both
sunbursts, the name validator with a rejected and an empty name, the CLI
commands with a search and opened at a linked command, and search with
results open.

- **Light theme:** no violations.
- **Dark theme:** no violations.

Release 1.3.0 (47 page states) and release 1.2.0 (40) were scanned the same
way with the same result, except that on 1.2.0's first dark-theme pass one
page reported two
colour-contrast findings on cards that did not reproduce on three re-runs
(consistent with the cards still fading in when the scan ran).

Issues the scans found, all fixed in the release named:

| Release | Finding | Cause | Fix |
| --- | --- | --- | --- |
| 1.3.0 | Colour contrast on collapsible-panel descriptions (e.g. the ports matrix's custom ports, the advisor's sections) when the panel is open | An open panel's header is darker than a closed one's: SUIT's description grey is 4.3:1 there in the light theme (#5c6773 on #dadee3) and 3.0:1 in the dark theme (#818d99 on #3b4148) | A `panelDescriptionText` token (#4f5a66 light, 5.3:1; #b5bdc5 dark, 5.5:1), applied to every panel description |
| 1.2.0 | Colour contrast on secondary text, most pages | SUIT's muted colour (#818d99) is 3.4:1 on white in the enterprise light theme | A `mutedText` token (`packages/latch/src/theme.ts`): #5f6b77 in enterprise light (4.9–5.4:1), SUIT's own colour elsewhere, where it passes |
| 1.2.0 | Colour contrast on taxonomy codes | SUIT's enterprise-light accent (#1a8929) is 4.1:1 on the page grey | An `accentText` token (#1a7d3c, 4.7:1) |
| 1.2.0 | Colour contrast on definition-list terms (e.g. About) | SUIT colours `DefinitionList` terms with its muted colour | A global override to `mutedText`, which also reaches dialogs |
| 1.2.0 | `aria-label` on a role-less `div` (3 pages) | Upstream sub-tab bars, whose buttons aren't ported, left an empty labelled `div` | The extraction keeps `aria-label` only on elements with a role |
| 1.2.0 | Scrollable region not keyboard-focusable (pages without links) | The main region, the page's scroll container, was only programmatically focusable | It is now in the tab order, with a focus ring for keyboard focus |

The scan does not cover the Splunk Web chrome around the app (header and
app bar), which Splunk provides.

## Reporting an accessibility defect

See `SUPPORT.md`.
