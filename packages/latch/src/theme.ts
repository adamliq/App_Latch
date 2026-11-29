import { pick, variables } from '@splunk/themes';

/**
 * Secondary ("muted") text colour that meets WCAG 2.1 AA (4.5:1) on every
 * surface the app uses. SUIT's own `contentColorMuted` is #818d99 in the
 * enterprise light theme, only 3.4:1 on white (3.1:1 on the page grey);
 * #5f6b77 is 5.4:1 and 4.9:1 there. The enterprise dark and prisma muted
 * colours already pass, so they are kept.
 */
export const mutedText = pick({
    enterprise: { light: '#5f6b77', dark: variables.contentColorMuted },
    prisma: variables.contentColorMuted,
});

/**
 * Accent text (e.g. taxonomy codes) that meets AA on the page grey as well as
 * on white: SUIT's enterprise-light `contentColorAccent` (#1a8929) is 4.5:1 on
 * white but 4.1:1 on #f2f4f5; #1a7d3c is 5.2:1 and 4.7:1.
 */
export const accentText = pick({
    enterprise: { light: '#1a7d3c', dark: variables.contentColorAccent },
    prisma: variables.contentColorAccent,
});

/**
 * CollapsiblePanel descriptions. An open panel's header is darker than a
 * closed one's: #dadee3 in the enterprise light theme, where SUIT's
 * description grey (#5c6773) is 4.3:1, and #3b4148 in enterprise dark, where
 * its grey (#818d99) is 3.0:1. #4f5a66 is 5.3:1 on the light header (7:1 on
 * white) and #b5bdc5 5.5:1 on the dark one (more on the closed header).
 */
export const panelDescriptionText = pick({
    enterprise: { light: '#4f5a66', dark: '#b5bdc5' },
    prisma: variables.contentColorMuted,
});

/**
 * Categorical colours for identity (e.g. the ports matrix's component groups,
 * the sunbursts' top-level branches), in a fixed order: slot n is always the
 * same hue. Light and dark steps of the same eight hues, ordered so adjacent
 * slots stay distinguishable with colour-vision deficiencies; slots 1–5 were
 * checked against Splunk's light (#ffffff) and dark (#171d21, #1e2427,
 * #111215) surfaces (worst adjacent CVD ΔE 11.1). In light mode slots 2–5 are
 * under 3:1 on white, so a categorical colour always sits beside a visible
 * text label, never alone.
 */
const CATEGORICAL_LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const CATEGORICAL_DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

export const categoricalColor = (slot: number) => {
    const light = CATEGORICAL_LIGHT[slot % CATEGORICAL_LIGHT.length];
    const dark = CATEGORICAL_DARK[slot % CATEGORICAL_DARK.length];
    return pick({ enterprise: { light, dark }, prisma: { light, dark } });
};

/** A categorical slot's colour as plain hex, for SVG drawn with the theme from useSplunkTheme(). */
export const categoricalHex = (slot: number, dark: boolean): string => (dark ? CATEGORICAL_DARK : CATEGORICAL_LIGHT)[slot % CATEGORICAL_LIGHT.length];
