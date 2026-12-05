import React, { useState } from 'react';
import styled from 'styled-components';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import Text from '@splunk/react-ui/Text';
import { variables } from '@splunk/themes';

import PageHeader from '../components/PageHeader';
import PageLoadingFallback from '../components/PageLoadingFallback';
import RichContent, { countTableRows, useHighlight, useScrollToSection, withoutElementIds } from '../components/RichContent';
import { useAsyncResource } from '../hooks/useAsyncResource';
import { loadStaticPage } from '../services/staticContentService';
import type { RichNode, StaticPageContent } from '../types/richContent';
import { useLinkParam } from '../routing/useLinkParam';

const Toolbar = styled.div`
    display: flex;
    gap: ${variables.spacingMedium};
    align-items: center;
    flex-wrap: wrap;
    margin-bottom: ${variables.spacingMedium};

    > :first-child {
        min-width: 320px;
    }
`;

export interface RowFilterConfig {
    /** Accessible label for the search box. */
    label: string;
    placeholder: string;
    /** Plural noun for the result count, e.g. "commands". */
    noun: string;
}

interface StaticContentPageProps {
    pageKey: string;
    /** Adds a search box that filters the page's table rows. */
    rowFilter?: RowFilterConfig;
    /** Components rendered in place of the page's script-populated slots. */
    slots?: Record<string, React.ReactNode>;
    /** Rendered between the page header and the extracted body. */
    children?: React.ReactNode;
    /** Overrides the extracted page title (e.g. to match the navigation label). */
    title?: string;
    /** Replaces the standard title block (e.g. the home page's hero); given the extracted page. */
    renderHeader?: (page: StaticPageContent) => React.ReactNode;
    /** Drops top-level body nodes a page re-implements itself. */
    bodyFilter?: (node: RichNode) => boolean;
    /**
     * Places the rendered body (e.g. inside a tab); defaults to rendering it
     * after the header. Also receives the body's nodes, for pages that render
     * them piecemeal.
     */
    renderBody?: (body: React.ReactNode, nodes: RichNode[]) => React.ReactNode;
    /** Removes elements (at any depth) by id, e.g. legends for upstream controls a page doesn't offer. */
    omitIds?: string[];
}

/**
 * Renders a page whose content is static reference material extracted from
 * the upstream tool: its title block and body, with optional table filtering.
 */
function StaticContentPage({
    pageKey,
    rowFilter,
    slots,
    children,
    title,
    renderHeader,
    bodyFilter,
    renderBody,
    omitIds,
}: StaticContentPageProps): React.JSX.Element {
    const resource = useAsyncResource(pageKey, loadStaticPage);
    const [query, setQuery] = useState(useLinkParam('q'));
    useScrollToSection(resource.status === 'ready');
    useHighlight(resource.status === 'ready');

    if (resource.status === 'loading') return <PageLoadingFallback />;
    if (resource.status === 'error') {
        return (
            <Message type="error">
                <P>This page could not be loaded. Try reloading the page.</P>
            </Message>
        );
    }

    const page = resource.value;
    const filtered = bodyFilter ? page.body.filter(bodyFilter) : page.body;
    const body = omitIds ? withoutElementIds(filtered, omitIds) : filtered;
    const counts = rowFilter ? countTableRows(body, query.trim()) : null;
    return (
        <div>
            {renderHeader ? (
                renderHeader(page)
            ) : (
                <PageHeader eyebrow={page.eyebrow} title={title ?? page.title} summary={page.summary} slots={slots} />
            )}
            {children}
            {rowFilter && counts && (
                <Toolbar>
                    <ControlGroup label={rowFilter.label} labelPosition="left" hideLabel>
                        <Text
                            placeholder={rowFilter.placeholder}
                            value={query}
                            onChange={(_event, data) => setQuery(data.value)}
                            canClear
                        />
                    </ControlGroup>
                    <span role="status" aria-live="polite">
                        Showing {counts.matching} of {counts.total} {rowFilter.noun}
                    </span>
                </Toolbar>
            )}
            {(() => {
                const rendered = <RichContent nodes={body} rowFilter={rowFilter ? query : undefined} slots={slots} />;
                return renderBody ? renderBody(rendered, body) : rendered;
            })()}
        </div>
    );
}

export default StaticContentPage;
