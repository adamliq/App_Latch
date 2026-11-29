import React, { useMemo, useState } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Heading from '@splunk/react-ui/Heading';
import Menu from '@splunk/react-ui/Menu';
import P from '@splunk/react-ui/Paragraph';
import Select from '@splunk/react-ui/Select';
import Text from '@splunk/react-ui/Text';
import Tree from '@splunk/react-ui/Tree';
import ChevronDown from '@splunk/react-icons/ChevronDown';
import ChevronRight from '@splunk/react-icons/ChevronRight';
import { mixins, variables } from '@splunk/themes';

import CopyButton from '../CopyButton';
import { InternalLink } from '../RichContent';
import { StatusBadge } from '../StatusDisplay';
import { confFileById, configFiles } from '../../services/confMergeService';
import type { ConfFileRecord, ConfTier } from '../../services/confMergeService';
import { findReferenceArticle } from '../../services/referenceArticleService';
import { mutedText } from '../../theme';

export interface ConfTreeState {
    platform: string;
    role: string;
    activeId: string;
    category: string;
    purpose: string;
    query: string;
    /** User-entered $SPLUNK_HOME, or null for the platform/role default. */
    rootOverride: string | null;
}

export const INITIAL_TREE: ConfTreeState = {
    platform: 'linux',
    role: 'splunk-enterprise',
    activeId: 'props-conf',
    category: '',
    purpose: '',
    query: '',
    rootOverride: null,
};

const Workspace = styled.div`
    display: grid;
    grid-template-columns: minmax(220px, 280px) minmax(0, 1fr) minmax(260px, 340px);
    gap: ${variables.spacingLarge};
    align-items: start;

    @media (max-width: 1200px) {
        grid-template-columns: minmax(220px, 280px) minmax(0, 1fr);
    }
    @media (max-width: 800px) {
        grid-template-columns: 1fr;
    }
`;

const Panel = styled.section`
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};
    min-width: 0;
`;

const FileList = styled.div`
    margin-top: ${variables.spacingSmall};
    max-height: 520px;
    overflow-y: auto;
`;

const Muted = styled.span`
    display: block;
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const Controls = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingMedium};
    align-items: flex-end;
    margin-bottom: ${variables.spacingMedium};

    > div {
        min-width: 180px;
    }
`;

const Breadcrumb = styled.p`
    font-family: ${variables.monoFontFamily};
    overflow-wrap: anywhere;
`;

const Pre = styled.pre`
    overflow-x: auto;
    padding: ${variables.spacingSmall};
    background: ${variables.backgroundColorSection};
    border-radius: ${variables.borderRadius};
    font-family: ${variables.monoFontFamily};
    white-space: pre-wrap;
`;

const Chips = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingXSmall};

    > code {
        border: 1px solid ${variables.borderColor};
        border-radius: ${variables.borderRadius};
        padding: 0 ${variables.spacingXSmall};
        background: ${variables.backgroundColorSection};
    }
`;

interface DirNode {
    name: string;
    id: string;
    children: Map<string, DirNode>;
    tier?: ConfTier;
}

function buildDirTree(tiers: ConfTier[]): DirNode {
    const root: DirNode = { name: '', id: '', children: new Map() };
    tiers.forEach((tier) => {
        let node = root;
        tier.path.split('/').forEach((segment, i, all) => {
            const id = node.id ? `${node.id}/${segment}` : segment;
            if (!node.children.has(segment)) node.children.set(segment, { name: segment, id, children: new Map() });
            node = node.children.get(segment) as DirNode;
            if (i === all.length - 1) node.tier = tier;
        });
    });
    return root;
}

function folderIds(node: DirNode, out: string[] = []): string[] {
    node.children.forEach((child) => {
        if (child.children.size) {
            out.push(child.id);
            folderIds(child, out);
        }
    });
    return out;
}

const categories = [...new Set(configFiles.files.map((f) => f.category))].sort();
const purposes = [...new Set(configFiles.files.map((f) => f.purpose).filter((p): p is string => Boolean(p)))].sort();

const fileLabel = (file: ConfFileRecord) => configFiles.fileLabels[file.id] || file.category;

/**
 * Where each configuration file lives for a platform and installation role,
 * with its precedence, context and btool command.
 */
function ConfTree({
    value,
    onChange,
    onOpenMerge,
}: {
    value: ConfTreeState;
    onChange: (next: ConfTreeState) => void;
    onOpenMerge: (fileId: string) => void;
}): React.JSX.Element {
    const file = confFileById.get(value.activeId) || configFiles.files[0];
    const applicable = file.tiers.filter((t) => t.roles.includes(value.role));
    const hidden = file.tiers.filter((t) => !t.roles.includes(value.role));
    const dirTree = useMemo(() => buildDirTree(applicable), [file.id, value.role]); // eslint-disable-line react-hooks/exhaustive-deps
    const [expanded, setExpanded] = useState<{ fileId: string; ids: Set<string> }>({ fileId: '', ids: new Set() });
    const [breadcrumb, setBreadcrumb] = useState('');
    // Every folder starts expanded whenever another file is shown.
    const openIds = expanded.fileId === `${file.id}|${value.role}` ? expanded.ids : new Set(folderIds(dirTree));
    const setOpenIds = (ids: Set<string>) => setExpanded({ fileId: `${file.id}|${value.role}`, ids });

    const q = value.query.trim().toLowerCase();
    const visible = configFiles.files.filter(
        (f) =>
            (!value.category || f.category === value.category) &&
            (!value.purpose || f.purpose === value.purpose) &&
            (!q || `${f.filename} ${f.category} ${configFiles.fileLabels[f.id] || ''} ${(f.keywords || []).join(' ')}`.toLowerCase().includes(q))
    );
    const root = value.rootOverride !== null ? value.rootOverride : configFiles.roots[value.platform][value.role];
    const roleLabel = configFiles.roleLabels[value.role];
    const btool = file.btool ? configFiles.btoolTemplates[value.platform].replace('{type}', file.btool) : '';
    const article = findReferenceArticle(file.id);

    const select = (id: string) => {
        onChange({ ...value, activeId: id });
        setBreadcrumb('');
    };

    const renderNode = (node: DirNode): React.ReactElement[] =>
        [...node.children.values()].map((child) => {
            const isFolder = child.children.size > 0;
            const open = isFolder && openIds.has(child.id);
            const toggle = () => {
                const next = new Set(openIds);
                if (next.has(child.id)) next.delete(child.id);
                else next.add(child.id);
                setOpenIds(next);
            };
            return (
                <Tree.Item
                    key={child.id}
                    id={`conf-tree-${child.id}`}
                    expanded={isFolder ? open : undefined}
                    onToggleExpansion={isFolder ? toggle : undefined}
                    content={
                        isFolder ? (
                            <Button
                                appearance="subtle"
                                icon={open ? <ChevronDown /> : <ChevronRight />}
                                label={`${child.name}/`}
                                aria-expanded={open}
                                onClick={toggle}
                            />
                        ) : (
                            <span>
                                <Button appearance="subtle" label={child.name} onClick={() => setBreadcrumb(child.tier?.path || '')} />{' '}
                                {child.tier?.why && <StatusBadge value="role" kind="neutral" />}{' '}
                                <StatusBadge value={child.tier?.editable ? 'editable' : 'do not edit'} kind={child.tier?.editable ? 'good' : 'warn'} />
                            </span>
                        )
                    }
                >
                    {open ? renderNode(child) : null}
                </Tree.Item>
            );
        });

    return (
        <div>
            <P>
                Resolves each file&apos;s locations (from the File locations section of its own detailed reference) against
                a selected installation profile. A location tagged role-dependent is omitted, with the reason given below
                the tree, when it doesn&apos;t apply to the selected role. Everything else defaults to applying across all
                three roles; only the flagged exceptions are verified per file.
            </P>
            <Controls>
                <ControlGroup label="Platform" labelPosition="top">
                    <Select value={value.platform} onChange={(_e, data) => onChange({ ...value, platform: String(data.value) })}>
                        <Select.Option label="Linux" value="linux" />
                        <Select.Option label="Windows" value="windows" />
                    </Select>
                </ControlGroup>
                <ControlGroup label="Installation role" labelPosition="top">
                    <Select value={value.role} onChange={(_e, data) => onChange({ ...value, role: String(data.value) })}>
                        <Select.Option label="Splunk Enterprise / Search Head" value="splunk-enterprise" />
                        <Select.Option label="Heavy Forwarder" value="heavy-forwarder" />
                        <Select.Option label="Universal Forwarder" value="universal-forwarder" />
                    </Select>
                </ControlGroup>
                <ControlGroup label="$SPLUNK_HOME" labelPosition="top">
                    <Text value={root} onChange={(_e, data) => onChange({ ...value, rootOverride: data.value })} />
                </ControlGroup>
                <Button appearance="secondary" label="Reset" onClick={() => onChange(INITIAL_TREE)} />
            </Controls>
            <Workspace>
                <Panel aria-labelledby="confTreeFilesTitle">
                    <Heading level={4} id="confTreeFilesTitle">
                        Files
                    </Heading>
                    <ControlGroup label="Category" labelPosition="top">
                        <Select value={value.category} onChange={(_e, data) => onChange({ ...value, category: String(data.value) })}>
                            <Select.Option label="All categories" value="" />
                            {categories.map((c) => (
                                <Select.Option key={c} label={c} value={c} />
                            ))}
                        </Select>
                    </ControlGroup>
                    <ControlGroup label="Purpose" labelPosition="top">
                        <Select value={value.purpose} onChange={(_e, data) => onChange({ ...value, purpose: String(data.value) })}>
                            <Select.Option label="All purposes" value="" />
                            {purposes.map((p) => (
                                <Select.Option key={p} label={p} value={p} />
                            ))}
                        </Select>
                    </ControlGroup>
                    <ControlGroup label="Find a file" labelPosition="top">
                        <Text value={value.query} canClear placeholder="inputs, TIME_PREFIX…" onChange={(_e, data) => onChange({ ...value, query: data.value })} />
                    </ControlGroup>
                    <Muted role="status">
                        {visible.length} of {configFiles.files.length} shown
                    </Muted>
                    <FileList>
                        {visible.length === 0 ? (
                            <P>No files match.</P>
                        ) : (
                            <Menu aria-label="Configuration files">
                                {visible.map((f) => (
                                    <Menu.Item
                                        key={f.id}
                                        selectable
                                        selected={f.id === file.id}
                                        description={fileLabel(f)}
                                        descriptionPosition="bottom"
                                        onClick={() => select(f.id)}
                                    >
                                        {f.filename}
                                    </Menu.Item>
                                ))}
                            </Menu>
                        )}
                    </FileList>
                </Panel>
                <Panel aria-labelledby="confTreeTitle">
                    <Heading level={4} id="confTreeTitle">
                        {file.filename}
                    </Heading>
                    <Muted>
                        {applicable.length} of {file.tiers.length} location{file.tiers.length === 1 ? '' : 's'}{' '}
                        {file.tiers.length === 1 ? 'applies' : 'apply'} to {roleLabel}
                    </Muted>
                    <Breadcrumb aria-live="polite">
                        {root || '$SPLUNK_HOME'}/{breadcrumb || file.filename}
                    </Breadcrumb>
                    <Button appearance="subtle" label="Collapse all" onClick={() => setOpenIds(new Set())} />
                    <Button appearance="subtle" label="Expand all" onClick={() => setOpenIds(new Set(folderIds(dirTree)))} />
                    {applicable.length ? (
                        <Tree aria-label={`Locations of ${file.filename} under ${root || '$SPLUNK_HOME'}`}>{renderNode(dirTree)}</Tree>
                    ) : (
                        <P>No applicable locations for {roleLabel}.</P>
                    )}
                    {hidden.length > 0 && (
                        <P>
                            <strong>Not shown for {roleLabel}:</strong>
                            {hidden.map((t) => (
                                <span key={t.path}>
                                    <br />
                                    <code>{t.path}</code>
                                    {t.why ? ` — ${t.why}` : ''}
                                </span>
                            ))}
                        </P>
                    )}
                </Panel>
                <Panel aria-labelledby="confTreeDetailTitle">
                    <Heading level={4} id="confTreeDetailTitle">
                        {fileLabel(file)}
                    </Heading>
                    <Muted>{file.category}</Muted>
                    {file.description && (
                        <>
                            <Heading level={5}>Configuration context</Heading>
                            <P>{file.description}</P>
                            {configFiles.contextLabels[file.context] && <P>{configFiles.contextLabels[file.context]}</P>}
                        </>
                    )}
                    {file.keywords && file.keywords.length > 0 && (
                        <>
                            <Heading level={5}>Key stanzas &amp; settings</Heading>
                            <Chips>
                                {file.keywords.map((k) => (
                                    <code key={k}>{k}</code>
                                ))}
                            </Chips>
                        </>
                    )}
                    <Heading level={5}>Effective configuration</Heading>
                    {btool ? (
                        <>
                            <Pre>{btool}</Pre>
                            <CopyButton text={btool} label="Copy command" />
                            <Muted>Displayed only: this view never connects to or changes a Splunk installation.</Muted>
                        </>
                    ) : (
                        <P>{file.filename} is not part of the merged system+app configuration btool inspects.</P>
                    )}
                    <Heading level={5}>Precedence</Heading>
                    {(file.precedence || []).length === 0 ? (
                        <P>
                            {file.id === 'instance-cfg-conf' || file.id === 'log-cfg-conf'
                                ? 'Special file: normal .conf default/local precedence does not apply.'
                                : 'No precedence profile identified for this file.'}
                        </P>
                    ) : (
                        <>
                            {(file.precedence || []).map((pid) => {
                                const profile = configFiles.precedenceProfiles[pid];
                                if (!profile) return null;
                                return (
                                    <div key={pid}>
                                        <strong>{profile.label}</strong>
                                        {profile.order.length > 0 && (
                                            <ol>
                                                {profile.order.map((step) => (
                                                    <li key={step}>{configFiles.stepLabels[step] || step}</li>
                                                ))}
                                            </ol>
                                        )}
                                        {profile.notes.map((note) => (
                                            <Muted key={note}>{note}</Muted>
                                        ))}
                                    </div>
                                );
                            })}
                            <Button
                                appearance="secondary"
                                label={`Work out effective values for ${file.filename}`}
                                onClick={() => onOpenMerge(file.id)}
                            />
                        </>
                    )}
                    <Heading level={5}>Related files</Heading>
                    {file.related && file.related.length ? (
                        <Chips>
                            {file.related
                                .filter((rid) => confFileById.has(rid))
                                .map((rid) => (
                                    <Button key={rid} appearance="subtle" label={confFileById.get(rid)?.filename} onClick={() => select(rid)} />
                                ))}
                        </Chips>
                    ) : (
                        <P>None identified in this file&apos;s own reference text.</P>
                    )}
                    {article && (
                        <P>
                            <InternalLink to={`/reference/${article.slug}`}>Open full reference →</InternalLink>
                        </P>
                    )}
                </Panel>
            </Workspace>
        </div>
    );
}

export default ConfTree;
