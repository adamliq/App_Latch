import React, { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import DefinitionList from '@splunk/react-ui/DefinitionList';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import TabLayout from '@splunk/react-ui/TabLayout';
import { mixins, variables } from '@splunk/themes';

import CopyButton from '../components/CopyButton';
import { renderDefinitionRows } from '../components/DefinitionRows';
import FilterableTable from '../components/FilterableTable';
import type { TableColumn, TableFilter } from '../components/FilterableTable';
import PortOverridesPanel from '../components/ports/PortOverridesPanel';
import PortsMatrixGrid from '../components/ports/PortsMatrixGrid';
import RichContent from '../components/RichContent';
import StaticContentPage from './StaticContentPage';
import { PORT_OVERRIDE_STORAGE_KEY, cleanPortOverrides, displayFlow, gridGroups, portOverrideSummary } from '../services/portsGrid';
import type { GridFilter, PortOverrides } from '../services/portsGrid';
import {
    PORT_FLOW_COLUMNS,
    loggingPatternIds,
    patternsByFlow,
    portFlows,
    topologiesByFlow,
    topologyIds,
    topologyLabels,
    topologyNotes,
} from '../services/portsMatrixService';
import type { PortFlow } from '../services/portsMatrixService';
import { mutedText } from '../theme';
import type { RichNode } from '../types/richContent';
import { useStoredState } from '../utils/storage';

const Sub = styled.span`
    display: block;
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const Custom = styled.span`
    display: inline-block;
    margin-top: 2px;
    padding: 0 4px;
    border-radius: ${variables.borderRadius};
    background: ${variables.interactiveColorOverlaySelected};
    ${mixins.typography('smallBody', { weight: 'semiBold' })};
`;

const Actions = styled.div`
    display: flex;
    justify-content: flex-end;
    margin-bottom: ${variables.spacingSmall};
`;

const Reference = styled.div`
    margin-top: ${variables.spacingXLarge};
`;

const CODE_FIELDS = new Set(['srcConfig', 'dstConfig', 'srcStanza', 'dstStanza']);

const filters: TableFilter<PortFlow>[] = [
    { key: 'pattern', label: 'Logging pattern', values: (f) => patternsByFlow.get(f.id) || [], options: loggingPatternIds },
    {
        key: 'topology',
        label: 'Validated topology',
        values: (f) => topologiesByFlow.get(f.id) || [],
        options: topologyIds,
        optionLabel: (id) => `${id}: ${topologyLabels[id]}`,
    },
    { key: 'src', label: 'Source', values: (f) => f.srcComponent },
    { key: 'dst', label: 'Destination', values: (f) => f.dstComponent },
    { key: 'transport', label: 'Transport', values: (f) => f.transport },
    { key: 'requirement', label: 'Requirement', values: (f) => f.requirement },
];

const exportColumns = PORT_FLOW_COLUMNS.map(([field, label]) => ({ label, value: (f: PortFlow) => f[field] ?? '' }));

function FlowDetail({ flow, applied }: { flow: PortFlow; applied: string }): React.JSX.Element {
    const patterns = patternsByFlow.get(flow.id) || [];
    const topologies = topologiesByFlow.get(flow.id) || [];
    return (
        <div>
            {applied && (
                <Message type="info">
                    <P>Showing your environment&apos;s ports ({applied}). Splunk&apos;s default stays in Default Destination Port.</P>
                </Message>
            )}
            <DefinitionList layout="auto" termWidth="210px">
                {renderDefinitionRows([
                    ...PORT_FLOW_COLUMNS.filter(([field]) => field !== 'id' && flow[field]).map(
                        ([field, label]) =>
                            [label, CODE_FIELDS.has(field) ? <code key={field}>{flow[field]}</code> : flow[field]] as [string, React.ReactNode]
                    ),
                    ['Logging patterns', patterns.join(', ') || 'None'],
                    ['Validated topologies', topologies.join(', ') || 'None'],
                ])}
            </DefinitionList>
        </div>
    );
}

/** The id of a content element, if it has one. */
const elementId = (node: RichNode): string | undefined =>
    Array.isArray(node) && node[1] && typeof node[1] === 'object' && !Array.isArray(node[1]) ? (node[1] as { id?: string }).id : undefined;

const containsId = (node: RichNode, id: string): boolean =>
    Array.isArray(node) && (elementId(node) === id || node.some((child) => Array.isArray(child) && containsId(child as RichNode, id)));

/** The reference tables that follow the matrix in upstream's grid view (port meanings, other listeners, TLS scenarios). */
function referenceAfterMatrix(gridView: RichNode | undefined): RichNode[] {
    if (!Array.isArray(gridView)) return [];
    const children = gridView.slice(elementId(gridView) === undefined ? 1 : 2) as RichNode[];
    const matrix = children.findIndex((child) => containsId(child, 'portsMatrixTable'));
    return matrix === -1 ? [] : children.slice(matrix + 1);
}

/** The grid's filter, as kept in the page URL (so a copied link shows the same view). */
function filterFromParams(params: URLSearchParams): GridFilter {
    const pattern = params.get('pattern');
    if (pattern && loggingPatternIds.includes(pattern)) return { kind: 'pattern', id: pattern };
    const topology = params.get('topology');
    if (topology && topologyIds.includes(topology)) return { kind: 'topology', id: topology };
    const group = params.get('group');
    if (group && gridGroups.includes(group)) return { kind: 'group', group };
    const search = params.get('search');
    if (search) return { kind: 'search', query: search };
    return { kind: 'none' };
}

/**
 * Component ports matrix: the component-to-component cross-matrix and the
 * flow schema behind it (191 flows), with logging-pattern, topology, group
 * and name filters, a TLS defaults overlay, your environment's custom ports,
 * and CSV / firewall-rule exports. The view is kept in the URL:
 * `?pattern=`, `topology=`, `group=`, `search=`, `hideEmpty=1`, `tls=1`, and
 * `view=flows` with `flowPattern=`, `flowTopology=` and `flowSearch=` (the
 * table follows the grid's pattern or topology unless given its own).
 */
function PortsMatrixPage(): React.JSX.Element {
    const [params, setParams] = useSearchParams();
    const [stored, setStored] = useStoredState<unknown>(PORT_OVERRIDE_STORAGE_KEY, {});
    const overrides = useMemo(() => cleanPortOverrides(stored), [stored]);

    const view = params.get('view') === 'flows' ? 'flows' : 'grid';
    const filter = filterFromParams(params);
    const tablePattern = params.has('flowPattern') ? params.get('flowPattern') ?? '' : (filter.kind === 'pattern' && filter.id) || '';
    const tableTopology = params.has('flowTopology') ? params.get('flowTopology') ?? '' : (filter.kind === 'topology' && filter.id) || '';
    const tableSearch = params.get('flowSearch') ?? '';

    /** Sets (a string, possibly empty) or removes (null) URL parameters. */
    const update = (changes: Record<string, string | null>) => {
        const next = new URLSearchParams(params);
        Object.entries(changes).forEach(([key, value]) => (value === null ? next.delete(key) : next.set(key, value)));
        setParams(next, { replace: true });
    };
    const setFilter = (next: GridFilter) =>
        update({
            pattern: next.kind === 'pattern' ? next.id : null,
            topology: next.kind === 'topology' ? next.id : null,
            group: next.kind === 'group' ? next.group : null,
            search: next.kind === 'search' ? next.query : null,
            // The flow table follows the grid again.
            flowPattern: null,
            flowTopology: null,
            flowSearch: null,
        });

    const rows = useMemo(() => portFlows.map((flow) => displayFlow(flow, overrides)), [overrides]);
    const applied = useMemo(() => new Map(portFlows.map((flow) => [flow.id, portOverrideSummary(flow, overrides)])), [overrides]);
    const columns = useMemo<TableColumn<PortFlow>[]>(
        () => [
            { key: 'id', label: 'Flow ID', value: (f) => f.id, width: 140 },
            { key: 'src', label: 'Source', value: (f) => f.srcComponent },
            { key: 'dst', label: 'Destination', value: (f) => f.dstComponent },
            {
                key: 'port',
                label: 'Port',
                value: (f) => f.dstPort,
                render: (f) => (
                    <span>
                        {f.dstPort}
                        <Sub>{f.transport}</Sub>
                        {applied.get(f.id) && <Custom title={`Custom port applied (${applied.get(f.id)})`}>Custom port</Custom>}
                    </span>
                ),
            },
            { key: 'protocol', label: 'Protocol', value: (f) => f.appProtocol },
            { key: 'purpose', label: 'Purpose', value: (f) => f.purpose, sortable: false },
            { key: 'tls', label: 'TLS', value: (f) => f.tlsCapability },
            { key: 'requirement', label: 'Requirement', value: (f) => f.requirement },
        ],
        [applied]
    );

    return (
        <StaticContentPage
            pageKey="portsMatrix"
            title="Component ports matrix"
            // The grid, its controls and the custom-port panel are rebuilt below;
            // the reference tables after the grid are kept.
            bodyFilter={(node) => elementId(node) === 'portsMatrixGridView'}
            slots={{ portsMatrixPatternCaption: null }}
            renderBody={(_rendered, nodes) => (
                <>
                    <Actions>
                        <CopyButton text={window.location.href} label="Copy link to this view" />
                    </Actions>
                    <PortOverridesPanel overrides={overrides} onChange={(next: PortOverrides) => setStored(next)} />
                    <TabLayout activePanelId={view} onChange={(_e, data) => update({ view: data.activePanelId === 'flows' ? 'flows' : null })}>
                        <TabLayout.Panel label="Matrix grid" panelId="grid">
                            <PortsMatrixGrid
                                filter={filter}
                                hideEmpty={params.get('hideEmpty') === '1'}
                                showTls={params.get('tls') === '1'}
                                overrides={overrides}
                                onFilterChange={setFilter}
                                onHideEmptyChange={(on) => update({ hideEmpty: on ? '1' : null })}
                                onShowTlsChange={(on) => update({ tls: on ? '1' : null })}
                                onOpenFlow={(flowId) => update({ view: 'flows', flowSearch: flowId, flowPattern: '', flowTopology: '' })}
                            />
                            <Reference>
                                <RichContent nodes={referenceAfterMatrix(nodes[0])} />
                            </Reference>
                        </TabLayout.Panel>
                        <TabLayout.Panel label="Flow schema table" panelId="flows">
                            <P>
                                One row per component-to-component flow, with its ports, protocols, firewall direction, TLS
                                and configuration. Filter by a logging pattern or a Splunk Validated Architecture topology to
                                see the flows it needs; the export includes every column, including the firewall rule.
                            </P>
                            {tableTopology && topologyNotes[tableTopology] && (
                                <Message type="info">
                                    <P>{topologyNotes[tableTopology]}</P>
                                </Message>
                            )}
                            <FilterableTable
                                key={`${tablePattern}|${tableTopology}|${tableSearch}`}
                                rows={rows}
                                columns={columns}
                                filters={filters}
                                initialFilters={{ pattern: tablePattern, topology: tableTopology }}
                                initialQuery={tableSearch}
                                caption="Component-to-component flow schema"
                                noun="flows"
                                searchText={(f) => Object.values(f).join(' ')}
                                searchPlaceholder="Search components, ports, protocols and rules"
                                exportFileName="splunk-flow-schema"
                                exportColumns={exportColumns}
                                detail={{
                                    title: (f) => `${f.srcComponent} → ${f.dstComponent}`,
                                    subtitle: (f) => `${f.id} · ${f.transport}/${f.dstPort} · ${f.appProtocol}`,
                                    render: (f) => <FlowDetail flow={f} applied={applied.get(f.id) || ''} />,
                                }}
                            />
                        </TabLayout.Panel>
                    </TabLayout>
                </>
            )}
        />
    );
}

export default PortsMatrixPage;
