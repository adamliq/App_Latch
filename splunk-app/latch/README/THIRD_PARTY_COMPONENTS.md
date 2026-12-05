# Third-party components bundled in this app

These are the third-party packages compiled into
`appserver/static/pages/latch_app.js` and its lazily-loaded chunks, taken
from the production webpack build's module list (`webpack --json`), so it
includes the packages that the direct dependencies themselves pull in.
Unused code is tree-shaken out, so a listed package may be only partly
present.

**Direct dependencies**

| Component | Version | License | Role |
| --- | --- | --- | --- |
| React | 18.3.1 | MIT | UI rendering |
| React DOM | 18.3.1 | MIT | UI rendering |
| React Router (`react-router`, `react-router-dom`) | 6.30.4 | MIT | In-app page routing |
| styled-components | 5.3.11 | MIT | Component styling |
| @splunk/react-ui | 5.18.1 | Apache-2.0 | Splunk UI Toolkit components |
| @splunk/react-icons | 5.17.0 | Apache-2.0 | Icons used by SUIT components |
| @splunk/react-page | 8.5.0 | Apache-2.0 | Mounts the app into Splunk Web's page chrome |
| @splunk/themes | 1.13.1 | Apache-2.0 | Design tokens and theme provider |
| @splunk/splunk-utils | 4.2.0 | Apache-2.0 | Splunk config/theme helper utilities |

**Included through those dependencies**

| Component | Version | License | Pulled in by |
| --- | --- | --- | --- |
| @splunk/ui-utils | 1.15.0 | Apache-2.0 | The @splunk packages above |
| @react-spring/animated, core, rafz, shared, types, web | 9.7.5 | MIT | SUIT animated components (collapsible panels, transitions) |
| @dnd-kit/accessibility 3.1.1, core 6.3.1, modifiers 7.0.0, sortable 8.0.0, utilities 3.2.2 | — | MIT | SUIT components with drag and drop |
| @emotion/is-prop-valid 1.4.0, memoize 0.9.0, stylis 0.8.5, unitless 0.7.5 | — | MIT | styled-components |
| @remix-run/router | 1.23.3 | MIT | React Router |
| @babel/runtime | 7.29.7 | MIT | use-typed-event-listener (compiled helpers) |
| scheduler | 0.23.2 | MIT | React DOM |
| react-is | 19.2.7 | MIT | styled-components |
| react-is | 16.13.1 | MIT | hoist-non-react-statics (its own copy) |
| prop-types | 15.8.1 | MIT | Runtime prop validation in SUIT components |
| hoist-non-react-statics | 3.3.2 | BSD-3-Clause | styled-components |
| lodash | 4.18.1 | MIT | The @splunk packages above |
| colorjs.io | 0.6.1 | MIT | @splunk/react-ui, @splunk/themes (colour calculations) |
| color-blend | 2.0.9 | MIT | @splunk/themes |
| dequal | 2.0.3 | MIT | use-deep-compare |
| keycode | 2.2.1 | MIT | @splunk/ui-utils (keyboard handling) |
| scriptjs | 2.5.9 | MIT | @splunk/react-page, @splunk/splunk-utils (script loading) |
| shallowequal | 1.1.0 | MIT | styled-components |
| use-deep-compare | 1.3.0 | MIT | use-typed-event-listener |
| use-sync-external-store | 1.7.0 | MIT | @splunk/react-ui |
| use-typed-event-listener | 3.0.0 | MIT | SUIT components |

Full license texts for these MIT, Apache-2.0 and BSD-3-Clause components are
available from each package's own repository; none requires separate
distribution beyond the attribution this file provides. No component listed here is
modified from its published form.

**Images.** The LATCH logo (Splunk's app icons, the header and the home
page) and the header's corner icon are the LATCH web page's own images,
taken from it by `scripts/extract-brand.js`; they are not third-party
artwork.

For the complete development-time dependency list (build tooling, test
libraries, linters — none of which ship in this package), see the
repository root `THIRD_PARTY_NOTICES.md`.
