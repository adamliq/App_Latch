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
