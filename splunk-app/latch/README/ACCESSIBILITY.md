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
- A "Skip to main content" link is the first focusable element on every
  page, for keyboard users who want to bypass the navigation. The main
  region itself is focusable too, so it can be scrolled with the keyboard
  even on pages without links.
- Modals trap and restore focus (SUIT's `Modal` component; each usage passes
  `returnFocus` pointing back to the control that opened it).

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

## Form validation

Calculator results update as you type. The index sizing calculator marks an
empty or out-of-range number as invalid and explains why in the field's
help text, which `ControlGroup` ties to the input. The S3 cost calculator
instead corrects input the way the upstream tool does (a number outside a
field's range counts as the nearest bound, an empty one as 0, while the box
keeps what you typed until you leave it); its JSON import reports a file it
can't read in the import control's help text. Search/filter controls have
no invalid state.

## Known accessibility limitations

- The main content region of long tables (e.g. Health Checks, at ~680 rows)
  is paginated for performance, but the current page's row count is not
  announced via a live region beyond the visible "Showing X of Y" text.
- Automated checks find only part of what WCAG covers. Manual keyboard
  and screen reader review of every page has not been done for this
  release; see the automated scan below for what was checked.

## Automated scan (axe-core 4.12.1, WCAG 2.1 A and AA rules)

Release 1.2.0 was scanned in a live Splunk Enterprise instance: every page
(40 page states, including the S3 calculator with every section expanded,
two Assessment Centre calculators and an input-coverage sub-view), covering
the sidebar and the main region, in both the light and the dark theme.

- **Light theme:** no violations.
- **Dark theme:** no violations, except that on the first pass one page
  reported two colour-contrast findings on cards that did not reproduce on
  three re-runs (consistent with the cards still fading in when the scan
  ran).

The first scan found these issues, all fixed in this release:

| Finding | Cause | Fix |
| --- | --- | --- |
| Colour contrast on secondary text, most pages | SUIT's muted colour (#818d99) is 3.4:1 on white in the enterprise light theme | A `mutedText` token (`packages/latch/src/theme.ts`): #5f6b77 in enterprise light (4.9–5.4:1), SUIT's own colour elsewhere, where it passes |
| Colour contrast on taxonomy codes | SUIT's enterprise-light accent (#1a8929) is 4.1:1 on the page grey | An `accentText` token (#1a7d3c, 4.7:1) |
| Colour contrast on definition-list terms (e.g. About) | SUIT colours `DefinitionList` terms with its muted colour | A global override to `mutedText`, which also reaches dialogs |
| `aria-label` on a role-less `div` (3 pages) | Upstream sub-tab bars, whose buttons aren't ported, left an empty labelled `div` | The extraction keeps `aria-label` only on elements with a role |
| Scrollable region not keyboard-focusable (pages without links) | The main region, the page's scroll container, was only programmatically focusable | It is now in the tab order, with a focus ring for keyboard focus |

The scan does not cover the Splunk Web chrome around the app (header and
app bar), which Splunk provides.

## Reporting an accessibility defect

See `SUPPORT.md`.
