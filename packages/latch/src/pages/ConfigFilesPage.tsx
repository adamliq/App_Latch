import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import TabLayout from '@splunk/react-ui/TabLayout';
import Text from '@splunk/react-ui/Text';
import WaitSpinner from '@splunk/react-ui/WaitSpinner';
import { mixins, variables } from '@splunk/themes';

import ConfChecker, { EMPTY_CHECKER } from '../components/config/ConfChecker';
import type { ConfCheckerState } from '../components/config/ConfChecker';
import ConfMerge, { INITIAL_MERGE } from '../components/config/ConfMerge';
import type { ConfMergeState } from '../components/config/ConfMerge';
import ConfTree, { INITIAL_TREE } from '../components/config/ConfTree';
import type { ConfTreeState } from '../components/config/ConfTree';
import { InternalLink } from '../components/RichContent';
import StaticContentPage from './StaticContentPage';
import { SETTING_RESULT_LIMIT, loadConfigSettingIndex, searchConfigSettings } from '../services/configSettingService';
import type { ConfigSettingEntry } from '../services/configSettingService';
import type { RichNode } from '../types/richContent';
import { mutedText } from '../theme';

const Results = styled.ol`
    list-style: none;
    padding: 0;
    margin: ${variables.spacingMedium} 0;

    li {
        padding: ${variables.spacingSmall} 0;
        border-top: 1px solid ${variables.borderColorWeak};
    }
    code {
        ${mixins.typography('body', { weight: 'semiBold' })};
    }
`;

const Muted = styled.span`
    display: block;
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const SearchBox = styled.div`
    max-width: 640px;
    margin-bottom: ${variables.spacingMedium};
`;

const TOOLS = ['files', 'tree', 'check', 'merge'];

/** Drops the extracted view switch (empty once its buttons are removed); this page's tabs replace it. */
function keepBodyNode(node: RichNode): boolean {
    if (!Array.isArray(node)) return true;
    const props = node[1];
    return !(typeof props === 'object' && !Array.isArray(props) && (props as Record<string, unknown>)['aria-label'] === 'Choose how to view configuration file locations');
}

function SettingResults({ query }: { query: string }): React.JSX.Element {
    const [index, setIndex] = useState<ConfigSettingEntry[] | null>(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        let cancelled = false;
        loadConfigSettingIndex()
            .then((entries) => {
                if (!cancelled) setIndex(entries);
            })
            .catch(() => {
                if (!cancelled) setFailed(true);
            });
        return () => {
            cancelled = true;
        };
    }, []);
    if (failed) {
        return (
            <Message type="error">
                <P>The setting index could not be loaded. Try reloading the page.</P>
            </Message>
        );
    }
    if (!index) return <WaitSpinner size="medium" screenReaderText="Loading the setting index" />;
    const matches = searchConfigSettings(index, query);
    if (!matches.length) return <P>No settings match “{query.trim()}”.</P>;
    return (
        <div>
            <P role="status">
                {matches.length}
                {matches.length === SETTING_RESULT_LIMIT ? '+' : ''} matching setting{matches.length === 1 ? '' : 's'}
            </P>
            <Results>
                {matches.map((entry) => (
                    <li key={`${entry.slug}|${entry.section}|${entry.setting}`}>
                        <InternalLink to={`/reference/${entry.slug}`} section={entry.section || undefined}>
                            <code>{entry.setting}</code>
                        </InternalLink>
                        <Muted>
                            {entry.file}
                            {entry.sectionTitle ? ` — ${entry.sectionTitle}` : ''}
                        </Muted>
                        <span>{entry.desc.length > 170 ? `${entry.desc.slice(0, 170)}…` : entry.desc}</span>
                    </li>
                ))}
            </Results>
        </div>
    );
}

/**
 * Configuration files: the per-file reference cards with a search over every
 * documented setting, plus three tools: where each file lives (directory
 * tree), a .conf checker, and an effective-configuration explainer.
 * `?tool=tree|check|merge` opens a tool directly.
 */
function ConfigFilesPage(): React.JSX.Element {
    const [searchParams, setSearchParams] = useSearchParams();
    const toolParam = searchParams.get('tool') ?? '';
    const tool = TOOLS.includes(toolParam) ? toolParam : 'files';
    const [query, setQuery] = useState('');
    const [checker, setChecker] = useState<ConfCheckerState>(EMPTY_CHECKER);
    const [merge, setMerge] = useState<ConfMergeState>(INITIAL_MERGE);
    const [tree, setTree] = useState<ConfTreeState>(INITIAL_TREE);

    const setTool = (next: string) => {
        const params = new URLSearchParams(searchParams);
        if (next === 'files') params.delete('tool');
        else params.set('tool', next);
        params.delete('section');
        setSearchParams(params, { replace: true });
    };

    return (
        <StaticContentPage
            pageKey="refConfigFileReferences"
            title="Configuration files"
            bodyFilter={keepBodyNode}
            renderBody={(cards) => (
                <TabLayout activePanelId={tool} onChange={(_e, data) => setTool(String(data.activePanelId))}>
                    <TabLayout.Panel label="Files" panelId="files">
                        <SearchBox>
                            <ControlGroup label="Search configuration settings" labelPosition="top">
                                <Text
                                    value={query}
                                    canClear
                                    placeholder="Search individual settings across every .conf file (e.g. srchIndexesAllowed, TIME_PREFIX)"
                                    onChange={(_e, data) => setQuery(data.value)}
                                />
                            </ControlGroup>
                        </SearchBox>
                        {query.trim() ? <SettingResults query={query} /> : cards}
                    </TabLayout.Panel>
                    <TabLayout.Panel label="Directory tree" panelId="tree">
                        <ConfTree
                            value={tree}
                            onChange={setTree}
                            onOpenMerge={(fileId) => {
                                setMerge((current) => ({ ...current, file: fileId }));
                                setTool('merge');
                            }}
                        />
                    </TabLayout.Panel>
                    <TabLayout.Panel label="Check a .conf file" panelId="check">
                        <ConfChecker value={checker} onChange={setChecker} />
                    </TabLayout.Panel>
                    <TabLayout.Panel label="Effective configuration" panelId="merge">
                        <ConfMerge value={merge} onChange={setMerge} />
                    </TabLayout.Panel>
                </TabLayout>
            )}
        />
    );
}

export default ConfigFilesPage;
