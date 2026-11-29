import React from 'react';

import FilterableTable from '../components/FilterableTable';
import type { TableColumn, TableFilter } from '../components/FilterableTable';
import StaticContentPage from './StaticContentPage';
import splunkPortsData from '../data/generated/splunk-ports.json';
import networkFlowsData from '../data/generated/network-flows.json';
import { useLinkParam } from '../routing/useLinkParam';

interface SplunkPortRow {
    'Port(s)': string;
    Product: string;
    Component: string;
    Type: string;
    Description: string;
}

interface NetworkFlowRow {
    Section: string;
    Source: string;
    Destination: string;
    Protocol: string;
    Port: string;
    Purpose: string;
}

const splunkPorts = splunkPortsData as SplunkPortRow[];
const networkFlows = networkFlowsData as NetworkFlowRow[];

function textColumn<T>(key: keyof T & string, label?: string, width?: number): TableColumn<T> {
    return { key, label: label ?? key, value: (row) => String(row[key] ?? ''), width };
}

const portColumns: TableColumn<SplunkPortRow>[] = [
    textColumn('Port(s)', 'Port(s)', 110),
    textColumn('Product'),
    textColumn('Component'),
    textColumn('Type'),
    { ...textColumn('Description'), sortable: false },
];

const portFilters: TableFilter<SplunkPortRow>[] = [
    { key: 'product', label: 'Product', values: (row) => row.Product },
    { key: 'type', label: 'Type', values: (row) => row.Type },
];

const flowColumns: TableColumn<NetworkFlowRow>[] = [
    textColumn('Section'),
    textColumn('Source'),
    textColumn('Destination'),
    textColumn('Protocol', 'Protocol', 110),
    textColumn('Port', 'Port', 100),
    { ...textColumn('Purpose'), sortable: false },
];

const flowFilters: TableFilter<NetworkFlowRow>[] = [
    { key: 'section', label: 'Section', values: (row) => row.Section },
    { key: 'protocol', label: 'Protocol', values: (row) => row.Protocol },
];

/** Splunk ports & flows: the port reference table and the component-to-component flow matrix. */
function NetworkReferencePage(): React.JSX.Element {
    const linkedQuery = useLinkParam('q');
    return (
        <StaticContentPage
            pageKey="refNetworkReference"
            title="Splunk ports & flows"
            slots={{
                splunkPortsTableBody: (
                    <FilterableTable
                        rows={splunkPorts}
                        columns={portColumns}
                        filters={portFilters}
                        initialQuery={linkedQuery}
                        caption="Splunk ports"
                        noun="ports"
                        searchPlaceholder="Search ports, products and components"
                        exportFileName="splunk-ports"
                    />
                ),
                networkFlowsTableBody: (
                    <FilterableTable
                        rows={networkFlows}
                        columns={flowColumns}
                        filters={flowFilters}
                        caption="Splunk network flow matrix"
                        noun="flows"
                        searchPlaceholder="Search sources, destinations and ports"
                        exportFileName="splunk-network-flows"
                    />
                ),
            }}
        />
    );
}

export default NetworkReferencePage;
