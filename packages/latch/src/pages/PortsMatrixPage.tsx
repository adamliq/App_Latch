import React from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import DefinitionList from '@splunk/react-ui/DefinitionList';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import TabLayout from '@splunk/react-ui/TabLayout';
import { mixins } from '@splunk/themes';

import { renderDefinitionRows } from '../components/DefinitionRows';
import FilterableTable from '../components/FilterableTable';
import type { TableColumn, TableFilter } from '../components/FilterableTable';
import StaticContentPage from './StaticContentPage';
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

const Sub = styled.span`
    display: block;
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const CODE_FIELDS = new Set(['srcConfig', 'dstConfig', 'srcStanza', 'dstStanza']);

const columns: TableColumn<PortFlow>[] = [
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
            </span>
        ),
    },
    { key: 'protocol', label: 'Protocol', value: (f) => f.appProtocol },
    { key: 'purpose', label: 'Purpose', value: (f) => f.purpose, sortable: false },
    { key: 'tls', label: 'TLS', value: (f) => f.tlsCapability },
    { key: 'requirement', label: 'Requirement', value: (f) => f.requirement },
];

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

function FlowDetail({ flow }: { flow: PortFlow }): React.JSX.Element {
    const patterns = patternsByFlow.get(flow.id) || [];
    const topologies = topologiesByFlow.get(flow.id) || [];
    return (
        <div>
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

/**
 * Component ports matrix: the expanded component-to-component cross-matrix
 * and the flow schema behind it (191 flows), filterable by the logging
 * pattern or validated architecture topology that uses them.
 * `?view=flows&pattern=<id>` or `&topology=<id>` opens the filtered schema.
 */
function PortsMatrixPage(): React.JSX.Element {
    const [searchParams, setSearchParams] = useSearchParams();
    const view = searchParams.get('view') === 'flows' ? 'flows' : 'grid';
    const pattern = searchParams.get('pattern') ?? '';
    const topology = searchParams.get('topology') ?? '';

    const setView = (next: string) => {
        const params = new URLSearchParams(searchParams);
        if (next === 'flows') params.set('view', 'flows');
        else params.delete('view');
        setSearchParams(params, { replace: true });
    };

    return (
        <StaticContentPage
            pageKey="portsMatrix"
            title="Component ports matrix"
            // The custom-port panel, view switch, TLS overlay legend and group isolation
            // controls belong to upstream features this port doesn't offer.
            bodyFilter={(node) => !(Array.isArray(node) && typeof node[1] === 'object' && !Array.isArray(node[1]) && (node[1] as { id?: string }).id === 'portsOverridePanel')}
            omitIds={['portsMatrixTLSLegend', 'portsMatrixGroupLegend']}
            slots={{ portsMatrixCopyLinkStatus: null, portsOverrideGrid: null, portsMatrixPatternCaption: null }}
            renderBody={(matrix) => (
                <TabLayout activePanelId={view} onChange={(_e, data) => setView(String(data.activePanelId))}>
                    <TabLayout.Panel label="Matrix grid" panelId="grid">
                        {matrix}
                    </TabLayout.Panel>
                    <TabLayout.Panel label="Flow schema table" panelId="flows">
                        <P>
                            One row per component-to-component flow, with its ports, protocols, firewall direction, TLS
                            and configuration. Filter by a logging pattern or a Splunk Validated Architecture topology to
                            see the flows it needs; the export includes every column, including the firewall rule.
                        </P>
                        {topology && topologyNotes[topology] && (
                            <Message type="info">
                                <P>{topologyNotes[topology]}</P>
                            </Message>
                        )}
                        <FilterableTable
                            key={`${pattern}|${topology}`}
                            rows={portFlows}
                            columns={columns}
                            filters={filters}
                            initialFilters={{ pattern, topology }}
                            caption="Component-to-component flow schema"
                            noun="flows"
                            searchText={(f) => Object.values(f).join(' ')}
                            searchPlaceholder="Search components, ports, protocols and rules"
                            exportFileName="splunk-flow-schema"
                            exportColumns={exportColumns}
                            detail={{
                                title: (f) => `${f.srcComponent} → ${f.dstComponent}`,
                                subtitle: (f) => `${f.id} · ${f.transport}/${f.dstPort} · ${f.appProtocol}`,
                                render: (f) => <FlowDetail flow={f} />,
                            }}
                        />
                    </TabLayout.Panel>
                </TabLayout>
            )}
        />
    );
}

export default PortsMatrixPage;
