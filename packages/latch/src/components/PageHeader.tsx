import React from 'react';
import styled from 'styled-components';
import Heading from '@splunk/react-ui/Heading';
import { mixins, variables } from '@splunk/themes';

import RichContent from './RichContent';
import type { RichNode } from '../types/richContent';
import { mutedText } from '../theme';

const Header = styled.div`
    margin-bottom: ${variables.spacingLarge};

    > p,
    > div {
        max-width: 75ch;
    }
`;

const Eyebrow = styled.div`
    ${mixins.typography('smallBody', { weight: 'semiBold' })};
    color: ${mutedText};
    text-transform: uppercase;
    letter-spacing: 0.04em;
    margin-bottom: ${variables.spacingXSmall};
`;

interface PageHeaderProps {
    title: string;
    eyebrow?: string;
    /** Plain-text summary, or extracted rich content nodes. */
    summary?: string | RichNode[];
    /** Components for slots in the summary (e.g. the home page's release number). */
    slots?: Record<string, React.ReactNode>;
    children?: React.ReactNode;
}

/** Consistent page title block: optional eyebrow, the page's level-2 heading, and a summary. */
function PageHeader({ title, eyebrow, summary, slots, children }: PageHeaderProps): React.JSX.Element {
    return (
        <Header>
            {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
            <Heading level={2}>{title}</Heading>
            {typeof summary === 'string' ? <p>{summary}</p> : null}
            {Array.isArray(summary) && summary.length > 0 ? <RichContent nodes={summary} slots={slots} /> : null}
            {children}
        </Header>
    );
}

export default PageHeader;
