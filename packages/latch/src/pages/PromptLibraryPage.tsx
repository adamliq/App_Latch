import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import styled from 'styled-components';
import AnchorMenu from '@splunk/react-ui/AnchorMenu';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Heading from '@splunk/react-ui/Heading';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import Text from '@splunk/react-ui/Text';
import { mixins, variables } from '@splunk/themes';

import CopyButton from '../components/CopyButton';
import PageHeader from '../components/PageHeader';
import { InternalLink } from '../components/RichContent';
import promptsData from '../data/generated/content/prompts.json';
import type { PromptLibraryEntry } from '../types/richContent';
import { mutedText } from '../theme';

const prompts = promptsData as PromptLibraryEntry[];

const Layout = styled.div`
    display: flex;
    gap: ${variables.spacingXLarge};
    align-items: flex-start;

    @media (max-width: 1000px) {
        flex-direction: column;
    }
`;

const PromptList = styled.div`
    flex: 0 0 280px;
    position: sticky;
    top: 0;

    @media (max-width: 1000px) {
        position: static;
        flex-basis: auto;
        width: 100%;
    }
`;

const PromptDetail = styled.section`
    flex: 1 1 auto;
    min-width: 0;
`;

const PromptText = styled.pre`
    ${mixins.typography('monoSmallBody')};
    white-space: pre-wrap;
    background: ${variables.backgroundColorSection};
    border: 1px solid ${variables.borderColorWeak};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};
    max-height: 70vh;
    overflow: auto;
    margin: ${variables.spacingMedium} 0 0;

    &:focus-visible {
        outline: 2px solid ${variables.focusColor};
    }
`;

const Description = styled.p`
    ${mixins.typography('body')};
    color: ${mutedText};
    margin: ${variables.spacingXSmall} 0 ${variables.spacingMedium};
`;

function matches(prompt: PromptLibraryEntry, needle: string): boolean {
    return `${prompt.title} ${prompt.description} ${prompt.prompt}`.toLowerCase().includes(needle);
}

/** Prompt library: copy-ready AI analysis prompts, one selectable at a time. */
function PromptLibraryPage(): React.JSX.Element {
    const { slug } = useParams();
    const navigate = useNavigate();
    const [query, setQuery] = useState('');

    const visible = useMemo(() => {
        const needle = query.trim().toLowerCase();
        return needle ? prompts.filter((prompt) => matches(prompt, needle)) : prompts;
    }, [query]);

    const selected = slug ? prompts.find((prompt) => prompt.slug === slug) : prompts[0];

    return (
        <div>
            <PageHeader
                eyebrow="Reusable AI analysis"
                title="Prompt library"
                summary={
                    'Copy-ready prompts for analysing SIEM data quality, investigation value, cyber value and ' +
                    'logging assurance. Each prompt is designed to work only from the supplied sample evidence ' +
                    'and to avoid assuming fields or context that are not present.'
                }
            />
            <Layout>
                <PromptList>
                    <ControlGroup label="Search prompts" labelPosition="left" hideLabel>
                        <Text
                            placeholder="Search prompts"
                            value={query}
                            onChange={(_event, data) => setQuery(data.value)}
                            canClear
                        />
                    </ControlGroup>
                    {visible.length === 0 ? (
                        <P>No prompts match the search.</P>
                    ) : (
                        <AnchorMenu label={`Prompts (${visible.length})`} activeItemId={selected?.slug}>
                            {visible.map((prompt) => (
                                <AnchorMenu.Item
                                    key={prompt.slug}
                                    itemId={prompt.slug}
                                    label={prompt.title}
                                    to={`#/prompts/${prompt.slug}`}
                                    onClick={(event: React.MouseEvent) => {
                                        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
                                        event.preventDefault();
                                        navigate(`/prompts/${prompt.slug}`);
                                    }}
                                />
                            ))}
                        </AnchorMenu>
                    )}
                </PromptList>
                <PromptDetail aria-labelledby="prompt-title">
                    {selected ? (
                        <>
                            <Heading level={3} id="prompt-title">
                                {selected.title}
                            </Heading>
                            <Description>{selected.description}</Description>
                            <CopyButton text={selected.prompt} label="Copy prompt" appearance="primary" />
                            {/* Focusable so keyboard users can scroll long prompts. */}
                            <PromptText tabIndex={0} aria-label={`${selected.title} prompt text`}>
                                {selected.prompt}
                            </PromptText>
                        </>
                    ) : (
                        <Message type="warning">
                            <P>
                                There is no prompt called &quot;{slug}&quot;.{' '}
                                <InternalLink to="/prompts">Show all prompts</InternalLink>.
                            </P>
                        </Message>
                    )}
                </PromptDetail>
            </Layout>
        </div>
    );
}

export default PromptLibraryPage;
