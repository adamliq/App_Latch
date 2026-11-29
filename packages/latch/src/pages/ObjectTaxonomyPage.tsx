import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import ChevronDown from '@splunk/react-icons/ChevronDown';
import ChevronRight from '@splunk/react-icons/ChevronRight';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import DefinitionList from '@splunk/react-ui/DefinitionList';
import Heading from '@splunk/react-ui/Heading';
import List from '@splunk/react-ui/List';
import P from '@splunk/react-ui/Paragraph';
import Select from '@splunk/react-ui/Select';
import TabLayout from '@splunk/react-ui/TabLayout';
import Text from '@splunk/react-ui/Text';
import Tree from '@splunk/react-ui/Tree';
import { mixins, variables } from '@splunk/themes';

import { renderDefinitionRows } from '../components/DefinitionRows';
import FilterableTable from '../components/FilterableTable';
import type { TableColumn, TableFilter } from '../components/FilterableTable';
import { InternalLink } from '../components/RichContent';
import SunburstExplorer from '../components/sunburst/SunburstExplorer';
import { SOT_SUNBURST } from '../components/sunburst/configs';
import StaticContentPage from './StaticContentPage';
import {
    getSotObject,
    referenceSlugs,
    resolveSotObject,
    sotAttributes,
    sotComponents,
    sotLinks,
    sotObjects,
    sotObjectsByLeaf,
    sotPath,
    sotTree,
    sotUsedBy,
    unlinkedSotObjects,
} from '../services/objectTaxonomyService';
import type { SotObject } from '../services/objectTaxonomyService';
import { findReferenceArticle } from '../services/referenceArticleService';
import { resolveNodeReference } from '../services/taxonomyService';
import { accentText, mutedText } from '../theme';

const Layout = styled.div`
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(320px, 1fr);
    gap: ${variables.spacingLarge};
    align-items: start;

    @media (max-width: 1000px) {
        grid-template-columns: 1fr;
    }
`;

const Panel = styled.div`
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};
    max-height: 70vh;
    overflow: auto;
`;

const Pills = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingXSmall};
`;

const Muted = styled.span`
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const Code = styled.span`
    font-family: monospace;
    color: ${accentText};
    margin-inline-end: ${variables.spacingXSmall};
`;

const Toolbar = styled.div`
    display: flex;
    gap: ${variables.spacingMedium};
    flex-wrap: wrap;
    margin-bottom: ${variables.spacingMedium};

    > * {
        min-width: 260px;
    }
`;

type Selection = { level: 'domain' | 'class' | 'subclass'; code: string } | { level: 'object'; name: string };

/** Object names as buttons that select that object (or plain text if it isn't in the taxonomy). */
function ObjectRefs({ names, onSelect }: { names: string[]; onSelect: (name: string) => void }): React.JSX.Element {
    if (!names.length) return <Muted>None recorded</Muted>;
    return (
        <Pills>
            {names.map((name) => {
                const target = resolveSotObject(name);
                return target ? (
                    <Button key={name} appearance="secondary" label={name} onClick={() => onSelect(target.name)} />
                ) : (
                    <Muted key={name} title="Not an object in this taxonomy">
                        {name}
                    </Muted>
                );
            })}
        </Pills>
    );
}

function ObjectDetail({ obj, onSelect }: { obj: SotObject; onSelect: (name: string) => void }): React.JSX.Element {
    const { known, unknown } = sotAttributes(obj);
    const components = sotComponents(obj);
    const usedBy = sotUsedBy(obj);
    const references = referenceSlugs(obj).filter((slug) => findReferenceArticle(slug));
    return (
        <div>
            <DefinitionList layout="auto" termWidth="190px">
                {renderDefinitionRows([
                    ...known,
                    ['Definition', obj.def],
                    ...(obj.notes ? ([['Notes', obj.notes]] as Array<[string, string]>) : []),
                    ...(obj.parent
                        ? ([['Part of', <ObjectRefs key="parent" names={[obj.parent]} onSelect={onSelect} />]] as Array<[string, React.ReactNode]>)
                        : []),
                    ...(components.length
                        ? ([
                            ['Components', <ObjectRefs key="components" names={components.map((o) => o.name)} onSelect={onSelect} />],
                        ] as Array<[string, React.ReactNode]>)
                        : []),
                    ['Depends on', <ObjectRefs key="deps" names={obj.deps || []} onSelect={onSelect} />],
                    ['Feeds / consumers', <ObjectRefs key="feeds" names={obj.feeds || []} onSelect={onSelect} />],
                    ...(usedBy.length
                        ? ([
                            ['Used by (lists it as a dependency)', <ObjectRefs key="usedby" names={usedBy.map((o) => o.name)} onSelect={onSelect} />],
                        ] as Array<[string, React.ReactNode]>)
                        : []),
                    ...(obj.relatedTax && obj.relatedTax.length
                        ? ([
                            [
                                'Related LATCH taxonomy',
                                <Pills key="tax">
                                    {obj.relatedTax.map((code) => {
                                        const node = resolveNodeReference(code.split(' ')[0]);
                                        return node ? (
                                            <InternalLink key={code} to={`/taxonomy?code=${encodeURIComponent(node.code)}`}>
                                                {code}
                                            </InternalLink>
                                        ) : (
                                            <Muted key={code}>{code}</Muted>
                                        );
                                    })}
                                </Pills>,
                            ],
                        ] as Array<[string, React.ReactNode]>)
                        : []),
                    ...(references.length
                        ? ([
                            [
                                references.length > 1 ? 'Detailed references' : 'Detailed reference',
                                <Pills key="refs">
                                    {references.map((slug) => (
                                        <InternalLink key={slug} to={`/reference/${slug}`}>
                                            {findReferenceArticle(slug)?.title ?? slug}
                                        </InternalLink>
                                    ))}
                                </Pills>,
                            ],
                        ] as Array<[string, React.ReactNode]>)
                        : []),
                ])}
            </DefinitionList>
            {unknown.length > 0 && (
                <P>
                    <Muted>Not yet recorded: {unknown.join(', ')}.</Muted>
                </P>
            )}
        </div>
    );
}

function objectMatches(obj: SotObject, needle: string): boolean {
    return `${obj.name} ${obj.instanceId} ${obj.sotCode} ${obj.def} ${obj.config}`.toLowerCase().includes(needle);
}

interface TreeViewProps {
    selection: Selection | null;
    onSelect: (selection: Selection) => void;
}

function SotTreeView({ selection, onSelect }: TreeViewProps): React.JSX.Element {
    const [query, setQuery] = useState('');
    const [expanded, setExpanded] = useState<Set<string>>(() => {
        if (selection?.level === 'object') {
            const obj = getSotObject(selection.name);
            const path = obj ? sotPath(obj.parent ? getSotObject(obj.parent)?.sotCode ?? obj.sotCode : obj.sotCode) : undefined;
            return new Set([path?.domainCode, path?.classCode, path?.subclassCode].filter(Boolean) as string[]);
        }
        return new Set();
    });
    const needle = query.trim().toLowerCase();
    const toggle = (code: string) =>
        setExpanded((current) => {
            const next = new Set(current);
            if (next.has(code)) next.delete(code);
            else next.add(code);
            return next;
        });
    const isOpen = (code: string) => Boolean(needle) || expanded.has(code);
    const isSelected = (sel: Selection) =>
        selection !== null &&
        selection.level === sel.level &&
        (sel.level === 'object' ? (selection as { name: string }).name === sel.name : (selection as { code: string }).code === (sel as { code: string }).code);

    const item = (id: string, label: React.ReactNode, sel: Selection, children?: React.ReactNode[], count?: number) => {
        const hasChildren = Boolean(children && children.length);
        const open = hasChildren && isOpen(id);
        return (
            <Tree.Item
                key={id}
                id={`sot-${id}`}
                expanded={hasChildren ? open : undefined}
                onToggleExpansion={hasChildren ? () => toggle(id) : undefined}
                content={
                    <span>
                        {hasChildren && (
                            <Button
                                appearance="subtle"
                                icon={open ? <ChevronDown /> : <ChevronRight />}
                                aria-label={`${open ? 'Collapse' : 'Expand'} ${typeof label === 'string' ? label : id}`}
                                onClick={(event) => {
                                    event.stopPropagation();
                                    toggle(id);
                                }}
                            />
                        )}
                        <Button appearance={isSelected(sel) ? 'secondary' : 'subtle'} onClick={() => onSelect(sel)}>
                            {label}
                            {count !== undefined && <Muted> ({count})</Muted>}
                        </Button>
                    </span>
                }
            >
                {open ? children : null}
            </Tree.Item>
        );
    };

    const objectItem = (o: SotObject): React.ReactElement => {
        const kids = sotComponents(o).filter((k) => !needle || objectMatches(k, needle) || objectMatches(o, needle));
        return item(
            `obj-${o.instanceId}`,
            <>
                <Code>{o.instanceId}</Code>
                {o.name}
                {o.lifecycle && o.lifecycle !== 'Active' ? <Muted> · {o.lifecycle}</Muted> : null}
            </>,
            { level: 'object', name: o.name },
            kids.map(objectItem)
        );
    };

    const domains = Object.entries(sotTree)
        .map(([domainCode, domain]) => {
            const classes = Object.entries(domain.classes)
                .map(([classCode, cls]) => {
                    const subclasses = Object.entries(cls.subclasses)
                        .map(([subCode, subLabel]) => {
                            const objects = (sotObjectsByLeaf[subCode] || []).filter((o) => !o.parent);
                            const matching = needle
                                ? objects.filter((o) => objectMatches(o, needle) || sotComponents(o).some((k) => objectMatches(k, needle)))
                                : objects;
                            if (needle && matching.length === 0 && !`${subCode} ${subLabel}`.toLowerCase().includes(needle)) return null;
                            return item(
                                subCode,
                                <>
                                    <Code>{subCode}</Code>
                                    {subLabel}
                                </>,
                                { level: 'subclass', code: subCode },
                                matching.map(objectItem),
                                (sotObjectsByLeaf[subCode] || []).length
                            );
                        })
                        .filter(Boolean) as React.ReactElement[];
                    if (needle && subclasses.length === 0) return null;
                    return item(
                        classCode,
                        <>
                            <Code>{classCode}</Code>
                            {cls.label}
                        </>,
                        { level: 'class', code: classCode },
                        subclasses
                    );
                })
                .filter(Boolean) as React.ReactElement[];
            if (needle && classes.length === 0) return null;
            return item(
                domainCode,
                <>
                    <Code>{domainCode}</Code>
                    {domain.label}
                </>,
                { level: 'domain', code: domainCode },
                classes
            );
        })
        .filter(Boolean);

    return (
        <div>
            <Toolbar>
                <ControlGroup label="Search the object tree" labelPosition="left" hideLabel>
                    <Text placeholder="Search objects, codes and definitions" value={query} onChange={(_event, data) => setQuery(data.value)} canClear />
                </ControlGroup>
            </Toolbar>
            {domains.length === 0 ? <P>No objects match the search.</P> : <Tree aria-label="Splunk object taxonomy tree">{domains}</Tree>}
        </div>
    );
}

function NodeDetail({ selection, onSelect }: { selection: Selection | null; onSelect: (selection: Selection) => void }): React.JSX.Element {
    if (!selection) return <P>Select a domain, class, subclass or object from the tree to see its details.</P>;
    if (selection.level === 'object') {
        const obj = getSotObject(selection.name);
        if (!obj) return <P>That object isn&apos;t in the taxonomy.</P>;
        return (
            <div>
                <Heading level={3}>{obj.name}</Heading>
                <P>
                    <Muted>
                        {obj.instanceId} · {obj.domain} · {obj.type}
                    </Muted>
                </P>
                <ObjectDetail obj={obj} onSelect={(name) => onSelect({ level: 'object', name })} />
            </div>
        );
    }
    const path = sotPath(selection.code);
    if (!path) return <P>Unknown taxonomy code.</P>;
    const domain = sotTree[path.domainCode];
    if (selection.level === 'domain') {
        const classes = Object.entries(domain.classes);
        return (
            <div>
                <Heading level={3}>{domain.label}</Heading>
                <P>{domain.desc}</P>
                <Heading level={4}>Classes ({classes.length})</Heading>
                <Pills>
                    {classes.map(([code, cls]) => (
                        <Button key={code} appearance="secondary" label={`${code} ${cls.label}`} onClick={() => onSelect({ level: 'class', code })} />
                    ))}
                </Pills>
            </div>
        );
    }
    const cls = domain.classes[path.classCode as string];
    if (selection.level === 'class') {
        const subclasses = Object.entries(cls.subclasses);
        return (
            <div>
                <Heading level={3}>{cls.label}</Heading>
                <P>{cls.desc}</P>
                <Heading level={4}>Subclasses ({subclasses.length})</Heading>
                <Pills>
                    {subclasses.map(([code, label]) => (
                        <Button
                            key={code}
                            appearance="secondary"
                            label={`${code} ${label} (${(sotObjectsByLeaf[code] || []).length})`}
                            onClick={() => onSelect({ level: 'subclass', code })}
                        />
                    ))}
                </Pills>
            </div>
        );
    }
    const objects = sotObjectsByLeaf[selection.code] || [];
    return (
        <div>
            <Heading level={3}>{cls.subclasses[selection.code]}</Heading>
            <Heading level={4}>Catalogued objects ({objects.length})</Heading>
            {objects.length ? (
                <Pills>
                    {objects.map((o) => (
                        <Button key={o.name} appearance="secondary" label={`${o.instanceId} ${o.name}`} onClick={() => onSelect({ level: 'object', name: o.name })} />
                    ))}
                </Pills>
            ) : (
                <Muted>None catalogued yet.</Muted>
            )}
        </div>
    );
}

const tableColumns: TableColumn<SotObject>[] = [
    { key: 'id', label: 'ID', value: (o) => o.instanceId, width: 100 },
    { key: 'name', label: 'Object', value: (o) => o.name },
    { key: 'code', label: 'SOT code', value: (o) => o.sotCode, width: 130 },
    { key: 'type', label: 'Type', value: (o) => o.type },
    { key: 'scope', label: 'Scope', value: (o) => o.scope },
    { key: 'config', label: 'Config', value: (o) => o.config, sortable: false },
    { key: 'lifecycle', label: 'Lifecycle', value: (o) => o.lifecycle, width: 120 },
];

const tableFilters: TableFilter<SotObject>[] = [
    { key: 'domain', label: 'Domain', values: (o) => o.domain },
    { key: 'type', label: 'Type', values: (o) => o.type },
    { key: 'lifecycle', label: 'Lifecycle', values: (o) => o.lifecycle },
    { key: 'product', label: 'Product', values: (o) => o.product },
];

function RelationshipsView({ selected, onSelect }: { selected: string; onSelect: (name: string) => void }): React.JSX.Element {
    const obj = getSotObject(selected);
    const unlinked = useMemo(() => unlinkedSotObjects(), []);
    const ins = obj ? sotLinks.filter((link) => link.b === obj) : [];
    const outs = obj ? sotLinks.filter((link) => link.a === obj) : [];
    const oneSided = (link: { deps: boolean; feeds: boolean }) => !(link.deps && link.feeds);
    const linkedCount = sotObjects.length - unlinked.length;

    const linkList = (links: typeof sotLinks, side: 'a' | 'b') => (
        <List>
            {links.map((link) => {
                const other = link[side];
                return (
                    <List.Item key={other.instanceId}>
                        <Button appearance="subtle" label={other.name} onClick={() => onSelect(other.name)} />
                        {oneSided(link) && (
                            <Muted>
                                {' '}
                                (one side:{' '}
                                {link.deps ? `${link.a.name} does not list ${link.b.name} under Feeds` : `${link.b.name} does not list ${link.a.name} under Depends on`})
                            </Muted>
                        )}
                    </List.Item>
                );
            })}
        </List>
    );

    return (
        <div>
            <P>
                Every &quot;Depends on&quot; and &quot;Feeds&quot; link between objects: {linkedCount} of {sotObjects.length} objects
                are linked, by {sotLinks.length} links ({sotLinks.filter(oneSided).length} recorded on one object only).
            </P>
            <Toolbar>
                <ControlGroup label="Object" labelPosition="top">
                    <Select value={selected} onChange={(_event, data) => onSelect(String(data.value))} filter>
                        <Select.Option label="Choose an object" value="" />
                        {sotObjects.map((o) => (
                            <Select.Option key={o.name} label={`${o.instanceId} ${o.name}`} value={o.name} />
                        ))}
                    </Select>
                </ControlGroup>
            </Toolbar>
            {obj && (
                <Layout>
                    <div>
                        <Heading level={4}>Depends on ({ins.length})</Heading>
                        {ins.length ? linkList(ins, 'a') : <Muted>None recorded</Muted>}
                    </div>
                    <div>
                        <Heading level={4}>Feeds ({outs.length})</Heading>
                        {outs.length ? linkList(outs, 'b') : <Muted>None recorded</Muted>}
                    </div>
                </Layout>
            )}
            <Heading level={4}>Objects with no links ({unlinked.length})</Heading>
            <P>
                No other object lists these under &quot;Depends on&quot; or &quot;Feeds&quot;, and they list none themselves.
            </P>
            <Pills>
                {unlinked.map((o) => (
                    <Button key={o.name} appearance="secondary" label={o.name} onClick={() => onSelect(o.name)} />
                ))}
            </Pills>
        </div>
    );
}

/** The sunburst's own URL parameters, dropped when leaving it. */
const SUNBURST_PARAMS = ['view', 'focus', 'color', 'value', 'size'];

/**
 * Splunk object taxonomy: tree explorer, filterable catalogue, relationships
 * and the sunburst (`?view=sunburst`).
 */
function ObjectTaxonomyPage(): React.JSX.Element {
    const [searchParams, setSearchParams] = useSearchParams();
    const linked = searchParams.get('object');
    const [otherTab, setOtherTab] = useState('tree');
    const tab = searchParams.get('view') === 'sunburst' ? 'sunburst' : otherTab;
    const setTab = (next: string) => {
        const params = new URLSearchParams(searchParams);
        if (next === 'sunburst') params.set('view', 'sunburst');
        else {
            SUNBURST_PARAMS.forEach((key) => params.delete(key));
            setOtherTab(next);
        }
        setSearchParams(params, { replace: true });
    };
    const [selection, setSelection] = useState<Selection | null>(
        linked && getSotObject(linked) ? { level: 'object', name: linked } : null
    );
    const [relObject, setRelObject] = useState(linked && getSotObject(linked) ? linked : '');

    const select = (next: Selection) => {
        setSelection(next);
        if (next.level === 'object') setSearchParams({ object: next.name }, { replace: true });
    };
    const selectObjectInTree = (name: string) => {
        select({ level: 'object', name });
        setTab('tree');
    };

    const typeCounts = sotObjects.reduce<Record<string, number>>((acc, o) => ({ ...acc, [o.type]: (acc[o.type] ?? 0) + 1 }), {});

    return (
        <StaticContentPage pageKey="objectTaxonomy" title="Splunk object taxonomy" bodyFilter={() => false}>
            <P>
                {sotObjects.length} objects in {Object.keys(sotTree).length} domains:{' '}
                {Object.entries(typeCounts)
                    .map(([type, count]) => `${count} ${type}`)
                    .join(', ')}
                .
            </P>
            <TabLayout activePanelId={tab} onChange={(_event, data) => setTab(String(data.activePanelId))}>
                <TabLayout.Panel label="Tree explorer" panelId="tree">
                    <Layout>
                        <Panel>
                            <SotTreeView key={selection?.level === 'object' ? selection.name : ''} selection={selection} onSelect={select} />
                        </Panel>
                        <Panel aria-live="polite">
                            <NodeDetail selection={selection} onSelect={select} />
                        </Panel>
                    </Layout>
                </TabLayout.Panel>
                <TabLayout.Panel label="Table view" panelId="table">
                    <FilterableTable
                        rows={sotObjects}
                        columns={tableColumns}
                        filters={tableFilters}
                        caption="Splunk object taxonomy"
                        noun="objects"
                        searchPlaceholder="Search objects, codes, config and definitions"
                        searchText={(o) => `${o.name} ${o.instanceId} ${o.sotCode} ${o.def} ${o.notes} ${o.config} ${o.domain}`}
                        exportFileName="splunk-object-taxonomy"
                        detail={{
                            title: (o) => o.name,
                            subtitle: (o) => `${o.instanceId} · ${o.domain}`,
                            render: (o) => <ObjectDetail obj={o} onSelect={selectObjectInTree} />,
                        }}
                    />
                </TabLayout.Panel>
                <TabLayout.Panel label="Relationships" panelId="relationships">
                    <RelationshipsView selected={relObject} onSelect={setRelObject} />
                </TabLayout.Panel>
                <TabLayout.Panel label="Sunburst" panelId="sunburst">
                    <P>
                        The taxonomy as rings: domain, class, subclass, object, component. Each arc is sized by the objects
                        beneath it; select one to zoom in, the centre to zoom out. The panel lists the same rings.
                    </P>
                    <SunburstExplorer config={SOT_SUNBURST} />
                </TabLayout.Panel>
            </TabLayout>
            <P>
                <Muted>
                    Object names, config files and scopes reflect Splunk Enterprise/Cloud platform conventions as of
                    Splunk 9.x/10.x; verify against your specific version&apos;s documentation before relying on an exact
                    setting name. Attributes shown as &quot;not yet recorded&quot; have no derivable value in the current
                    catalogue and are placeholders for future enrichment.
                </Muted>
            </P>
        </StaticContentPage>
    );
}

export default ObjectTaxonomyPage;
