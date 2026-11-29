import React from 'react';

import OnboardingJourney from '../components/journey/OnboardingJourney';
import StaticContentPage from './StaticContentPage';
import type { RichNode } from '../types/richContent';

/** Upstream's journey map is drawn by script into an empty element; the map below replaces it. */
function keepNode(node: RichNode): boolean {
    if (!Array.isArray(node)) return true;
    const props = node[1];
    return !(typeof props === 'object' && !Array.isArray(props) && (props as { id?: string }).id === 'onboardingJourney');
}

/**
 * Onboarding flow, end to end: the journey map (log source onboarding and
 * the detection lifecycle, with a tracker of items along them), then each
 * route stage by stage, with every gate and its branches.
 * `?route=detection&step=<id>` selects a step on the map.
 */
function OnboardingFlowPage(): React.JSX.Element {
    return (
        <StaticContentPage pageKey="onboarding" title="Onboarding flow" bodyFilter={keepNode}>
            <OnboardingJourney />
        </StaticContentPage>
    );
}

export default OnboardingFlowPage;
