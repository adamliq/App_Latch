import React from 'react';

import StaticContentPage from './StaticContentPage';
import type { RichNode } from '../types/richContent';

/** The upstream interactive journey map (built by script) isn't ported; the flows below it are. */
function keepNode(node: RichNode): boolean {
    if (!Array.isArray(node)) return true;
    const props = node[1];
    return !(typeof props === 'object' && !Array.isArray(props) && (props as { id?: string }).id === 'onboardingJourney');
}

/**
 * Onboarding flow, end to end: the log source onboarding journey and the
 * detection lifecycle, stage by stage, with every gate and its branches.
 */
function OnboardingFlowPage(): React.JSX.Element {
    return <StaticContentPage pageKey="onboarding" title="Onboarding flow" bodyFilter={keepNode} />;
}

export default OnboardingFlowPage;
