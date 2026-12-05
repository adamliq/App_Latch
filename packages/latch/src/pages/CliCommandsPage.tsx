import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import Text from '@splunk/react-ui/Text';
import { mixins, variables } from '@splunk/themes';

import CopyButton from '../components/CopyButton';
import PageHeader from '../components/PageHeader';
import PageLoadingFallback from '../components/PageLoadingFallback';
import RichContent, { InternalLink, RichContentRoot } from '../components/RichContent';
import { useAsyncResource } from '../hooks/useAsyncResource';
import pagePaths from '../routing/pagePaths.json';
import { useLinkParam } from '../routing/useLinkParam';
import { cautionTitle, cliCountText, cliIntroduction, filterCliCommands, parseCliCommands } from '../services/cliCommands';
import type { CliCommand } from '../services/cliCommands';
import { loadStaticPage } from '../services/staticContentService';

const PATH = pagePaths.refSplunkBin;
const commandLink = (command: string) => `${PATH}?command=${encodeURIComponent(command)}`;
const rowId = (command: string) => `latch-bin-${command}`;

const Toolbar = styled.div`
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: ${variables.spacingMedium};
    margin-bottom: ${variables.spacingSmall};

    > :first-child {
        min-width: 320px;
    }
`;

/** The commands, A to Z: each a link to its row. */
const Index = styled.nav`
    display: flex;
    flex-wrap: wrap;
    gap: 2px ${variables.spacingSmall};
    margin-bottom: ${variables.spacingMedium};
    ${mixins.typography('monoSmallBody')};
`;

const Reference = styled(RichContentRoot)`
    table {
        width: 100%;
    }
    tbody th {
        text-align: start;
        vertical-align: top;
        white-space: nowrap;
    }
    tbody tr {
        scroll-margin-top: ${variables.spacingLarge};
    }
    .rc-badge {
        margin-inline-start: ${variables.spacingSmall};
    }
`;

/** The table's scroll container: a labelled region that keyboard users can focus and scroll. */
const TableScroll = styled.div`
    max-width: 100%;
    overflow-x: auto;

    &:focus-visible {
        outline: 2px solid ${variables.focusColor};
        outline-offset: 2px;
    }
`;

/** An example's description, then its command on a line of its own with its Copy button. */
const Prose = styled.div`
    &:not(:first-child) {
        margin-top: ${variables.spacingSmall};
    }
`;

const CommandLine = styled.div`
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: ${variables.spacingSmall};
    margin-top: ${variables.spacingXSmall};

    > code {
        flex: 1 1 auto;
        min-width: 0;
        padding: ${variables.spacingXSmall} ${variables.spacingSmall};
        overflow-wrap: anywhere;
    }
    > span {
        flex: 0 0 auto;
    }
`;

function CommandRow({ command, isTarget }: { command: CliCommand; isTarget: boolean }): React.JSX.Element {
    return (
        <tr id={rowId(command.command)} className={isTarget ? 'rc-highlight' : undefined}>
            <th scope="row">
                <InternalLink to={commandLink(command.command)}>
                    <code>{command.command}</code>
                </InternalLink>
                {command.removes.length > 0 && (
                    <span className="rc-badge rc-tone-warn" title={cautionTitle(command)}>
                        Removes
                    </span>
                )}
            </th>
            <td>{command.objects}</td>
            <td>
                {command.examples.length === 0 && '—'}
                {command.examples.map((part, index) =>
                    part.kind === 'command' ? (
                        // eslint-disable-next-line react/no-array-index-key
                        <CommandLine key={index}>
                            <code>{part.command}</code>
                            <CopyButton text={part.command} ariaLabel={`Copy: ${part.command}`} />
                        </CommandLine>
                    ) : (
                        // eslint-disable-next-line react/no-array-index-key
                        <Prose key={index}>
                            <RichContent nodes={part.nodes} />
                        </Prose>
                    )
                )}
            </td>
        </tr>
    );
}

/**
 * CLI commands: upstream's reference of every `splunk` command, with its
 * tools: a search over commands, objects and examples, an A-Z index, a
 * shareable link per command (`?command=clean` opens the page at that row),
 * a Copy button for each example command, and a caution badge on commands
 * whose own examples say they remove something.
 */
function CliCommandsPage(): React.JSX.Element {
    const resource = useAsyncResource('refSplunkBin', loadStaticPage);
    const [searchParams] = useSearchParams();
    const target = searchParams.get('command') ?? '';
    const [query, setQuery] = useState(useLinkParam('q'));
    const scrolledTo = useRef('');
    const ready = resource.status === 'ready';
    const commands = useMemo(() => (resource.status === 'ready' ? parseCliCommands(resource.value.body) : []), [resource]);
    const known = commands.some((c) => c.command === target);

    // A link to a command clears the search (so its row is there) and brings the row into view.
    useEffect(() => {
        if (!ready || !known || scrolledTo.current === target) return;
        scrolledTo.current = target;
        setQuery('');
        window.requestAnimationFrame(() => document.getElementById(rowId(target))?.scrollIntoView({ block: 'start' }));
    }, [ready, known, target]);

    if (resource.status === 'loading') return <PageLoadingFallback />;
    if (resource.status === 'error') {
        return (
            <Message type="error">
                <P>This page could not be loaded. Try reloading the page.</P>
            </Message>
        );
    }

    const page = resource.value;
    const shown = filterCliCommands(commands, query);
    return (
        <div>
            <PageHeader eyebrow={page.eyebrow} title={page.title} summary={page.summary} />
            <RichContent nodes={cliIntroduction(page.body)} />
            <Toolbar>
                <ControlGroup label="Search CLI commands" labelPosition="left" hideLabel>
                    <Text placeholder="Find a command, object or example" value={query} onChange={(_event, data) => setQuery(data.value)} canClear />
                </ControlGroup>
                <span role="status" aria-live="polite">
                    {cliCountText(shown.length, commands.length, query)}
                </span>
            </Toolbar>
            <Index aria-label="Commands A to Z">
                {shown.map((command) => (
                    <InternalLink key={command.command} to={commandLink(command.command)}>
                        {command.command}
                    </InternalLink>
                ))}
            </Index>
            <Reference>
                <TableScroll role="region" aria-label="Complete Splunk CLI command reference" tabIndex={0}>
                    <table>
                        <thead>
                            <tr>
                                <th scope="col">Command</th>
                                <th scope="col">Objects</th>
                                <th scope="col">Examples</th>
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map((command) => (
                                <CommandRow key={command.command} command={command} isTarget={known && command.command === target} />
                            ))}
                            {shown.length === 0 && (
                                <tr>
                                    <td colSpan={3}>No command matches “{query.trim()}”.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </TableScroll>
            </Reference>
        </div>
    );
}

export default CliCommandsPage;
