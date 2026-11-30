import React, { useMemo, useState } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import DefinitionList from '@splunk/react-ui/DefinitionList';
import P from '@splunk/react-ui/Paragraph';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';
import Select from '@splunk/react-ui/Select';
import TabLayout from '@splunk/react-ui/TabLayout';
import { mixins, variables } from '@splunk/themes';

import { renderDefinitionRows } from '../components/DefinitionRows';
import FilterableTable from '../components/FilterableTable';
import type { FilterState, TableColumn, TableFilter } from '../components/FilterableTable';
import StaticContentPage from './StaticContentPage';
import metricsData from '../data/generated/soc-metrics.json';
import { useLinkParam } from '../routing/useLinkParam';

interface MetricRow {
    'Top-Level Capability Family': string;
    Domain: string;
    Metric: string;
    Dimension: string;
    'Indicator Timing': string;
    'Management Level': string;
    'Indicator Type': string;
    'What it measures': string;
    description?: string;
    howToCalculate?: string;
}

type Dimension =
    | 'Top-Level Capability Family'
    | 'Domain'
    | 'Dimension'
    | 'Indicator Timing'
    | 'Management Level'
    | 'Indicator Type';

const metrics = metricsData as MetricRow[];

/** Classification dimensions, each also a table filter (keyed by `filterKey`). */
const DIMENSIONS: Array<{ name: Dimension; filterKey: string; label: string }> = [
    { name: 'Top-Level Capability Family', filterKey: 'family', label: 'Capability family' },
    { name: 'Domain', filterKey: 'domain', label: 'Domain' },
    { name: 'Dimension', filterKey: 'dimension', label: 'Dimension' },
    { name: 'Indicator Timing', filterKey: 'timing', label: 'Indicator timing' },
    { name: 'Management Level', filterKey: 'level', label: 'Management level' },
    { name: 'Indicator Type', filterKey: 'type', label: 'Indicator type' },
];

const columns: TableColumn<MetricRow>[] = [
    { key: 'family', label: 'Capability family', value: (row) => row['Top-Level Capability Family'] },
    { key: 'domain', label: 'Domain', value: (row) => row.Domain },
    { key: 'metric', label: 'Metric', value: (row) => row.Metric },
    { key: 'dimension', label: 'Dimension', value: (row) => row.Dimension },
    { key: 'timing', label: 'Timing', value: (row) => row['Indicator Timing'] },
    { key: 'level', label: 'Level', value: (row) => row['Management Level'] },
    { key: 'type', label: 'Type', value: (row) => row['Indicator Type'] },
    { key: 'measures', label: 'What it measures', value: (row) => row['What it measures'], sortable: false },
];

const filters: TableFilter<MetricRow>[] = DIMENSIONS.map(({ name, filterKey, label }) => ({
    key: filterKey,
    label,
    values: (row) => row[name],
}));

const PivotTable = styled.table`
    border-collapse: collapse;
    ${mixins.typography('smallBody')};

    th,
    td {
        border: 1px solid ${variables.borderColorWeak};
        padding: ${variables.spacingXSmall} ${variables.spacingSmall};
        text-align: right;
    }
    th {
        background: ${variables.backgroundColorSection};
        text-align: left;
    }
    tfoot td,
    tfoot th,
    td:last-child {
        font-weight: ${variables.fontWeightSemiBold};
    }
`;

const PivotScroll = styled.div`
    overflow-x: auto;
    margin-top: ${variables.spacingMedium};
`;

const PivotControls = styled.div`
    display: flex;
    gap: ${variables.spacingMedium};
    flex-wrap: wrap;

    > * {
        min-width: 240px;
    }
`;

function sortedValues(dimension: Dimension): string[] {
    return [...new Set(metrics.map((row) => row[dimension]))].sort((a, b) => a.localeCompare(b));
}

function filterKeyFor(dimension: Dimension): string {
    return DIMENSIONS.find((d) => d.name === dimension)?.filterKey ?? '';
}

interface PivotProps {
    onDrilldown: (filters: FilterState) => void;
}

/** Cross-tabulates any two classification dimensions; a count drills into the table. */
function MetricsPivot({ onDrilldown }: PivotProps): React.JSX.Element {
    const [rowDim, setRowDim] = useState<Dimension>('Top-Level Capability Family');
    const [colDim, setColDim] = useState<Dimension>('Dimension');

    const { rowValues, colValues, counts } = useMemo(() => {
        const tally = new Map<string, number>();
        metrics.forEach((row) => {
            const key = `${row[rowDim]}\u0000${row[colDim]}`;
            tally.set(key, (tally.get(key) ?? 0) + 1);
        });
        return { rowValues: sortedValues(rowDim), colValues: sortedValues(colDim), counts: tally };
    }, [rowDim, colDim]);

    const count = (rv: string, cv: string) => counts.get(`${rv}\u0000${cv}`) ?? 0;

    const drill = (pairs: Array<[Dimension, string]>) => {
        const next: FilterState = {};
        pairs.forEach(([dimension, value]) => {
            next[filterKeyFor(dimension)] = value;
        });
        // A domain belongs to exactly one family; select it too, as upstream does.
        if (next.domain && !next.family) {
            const owner = metrics.find((row) => row.Domain === next.domain)?.['Top-Level Capability Family'];
            if (owner) next.family = owner;
        }
        onDrilldown(next);
    };

    const countButton = (value: number, pairs: Array<[Dimension, string]>, label: string) =>
        value === 0 ? (
            <span aria-label={`${label}: none`}>0</span>
        ) : (
            <Button appearance="subtle" label={String(value)} aria-label={`${label}: ${value} metrics`} onClick={() => drill(pairs)} />
        );

    const dimensionSelect = (label: string, value: Dimension, onChange: (d: Dimension) => void) => (
        <ControlGroup label={label} labelPosition="top">
            <Select value={value} onChange={(_event, data) => onChange(data.value as Dimension)}>
                {DIMENSIONS.map((d) => (
                    <Select.Option key={d.name} label={d.label} value={d.name} />
                ))}
            </Select>
        </ControlGroup>
    );

    return (
        <div>
            <P>Choose two classification dimensions to cross-tabulate. Select a count to see those metrics in the table.</P>
            <PivotControls>
                {dimensionSelect('Rows', rowDim, setRowDim)}
                {dimensionSelect('Columns', colDim, setColDim)}
            </PivotControls>
            <PivotScroll>
                <PivotTable>
                    <caption>
                        <ScreenReaderContent>{`SOC metrics by ${rowDim} and ${colDim}`}</ScreenReaderContent>
                    </caption>
                    <thead>
                        <tr>
                            <th scope="col">{rowDim}</th>
                            {colValues.map((cv) => (
                                <th scope="col" key={cv}>
                                    {cv}
                                </th>
                            ))}
                            <th scope="col">Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rowValues.map((rv) => {
                            const total = colValues.reduce((sum, cv) => sum + count(rv, cv), 0);
                            return (
                                <tr key={rv}>
                                    <th scope="row">{rv}</th>
                                    {colValues.map((cv) => (
                                        <td key={cv}>{countButton(count(rv, cv), [[rowDim, rv], [colDim, cv]], `${rv}, ${cv}`)}</td>
                                    ))}
                                    <td>{countButton(total, [[rowDim, rv]], `${rv}, all`)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                    <tfoot>
                        <tr>
                            <th scope="row">Total</th>
                            {colValues.map((cv) => {
                                const total = rowValues.reduce((sum, rv) => sum + count(rv, cv), 0);
                                return <td key={cv}>{countButton(total, [[colDim, cv]], `All, ${cv}`)}</td>;
                            })}
                            <td>{metrics.length}</td>
                        </tr>
                    </tfoot>
                </PivotTable>
            </PivotScroll>
        </div>
    );
}

function MetricDetail({ row }: { row: MetricRow }): React.JSX.Element {
    return (
        <DefinitionList layout="auto" termWidth="200px">
            {renderDefinitionRows([
                ['Capability family', row['Top-Level Capability Family']],
                ['Domain', row.Domain],
                ['Dimension', row.Dimension],
                ['Indicator timing', row['Indicator Timing']],
                ['Management level', row['Management Level']],
                ['Indicator type', row['Indicator Type']],
                ['What it measures', row['What it measures']],
                ['Description', row.description || 'To be confirmed'],
                ['How to calculate', row.howToCalculate || 'To be confirmed'],
            ])}
        </DefinitionList>
    );
}

/** SOC metrics: the 724-metric taxonomy as a filterable table and a pivot explorer. */
function SocMetricsPage(): React.JSX.Element {
    const linkedQuery = useLinkParam('q');
    const [activePanel, setActivePanel] = useState('table');
    const [filterState, setFilterState] = useState<FilterState>({});

    const table = (
        <FilterableTable
            rows={metrics}
            columns={columns}
            filters={filters}
            initialQuery={linkedQuery}
            filterState={filterState}
            onFiltersChange={setFilterState}
            caption="SOC metrics"
            noun="metrics"
            searchPlaceholder="Search metrics, domains and descriptions"
            searchText={(row) =>
                [
                    ...columns.map((column) => column.value(row)),
                    row.description ?? '',
                    row.howToCalculate ?? '',
                ].join(' ')
            }
            exportFileName="soc-metrics"
            detail={{
                title: (row) => row.Metric,
                subtitle: (row) => `${row['Top-Level Capability Family']} · ${row.Domain}`,
                render: (row) => <MetricDetail row={row} />,
            }}
        />
    );

    return (
        <StaticContentPage
            pageKey="metrics"
            title="SOC metrics"
            slots={{
                socMetricsTableBody: (
                    <TabLayout activePanelId={activePanel} onChange={(_event, data) => setActivePanel(String(data.activePanelId))}>
                        <TabLayout.Panel label="Metrics table" panelId="table">
                            {table}
                        </TabLayout.Panel>
                        <TabLayout.Panel label="Pivot explorer" panelId="pivot">
                            <MetricsPivot
                                onDrilldown={(next) => {
                                    setFilterState(next);
                                    setActivePanel('table');
                                }}
                            />
                        </TabLayout.Panel>
                    </TabLayout>
                ),
            }}
        />
    );
}

export default SocMetricsPage;
