import React from 'react';
import styled from 'styled-components';
import DefinitionList from '@splunk/react-ui/DefinitionList';
import Heading from '@splunk/react-ui/Heading';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import TabLayout from '@splunk/react-ui/TabLayout';
import Table from '@splunk/react-ui/Table';
import { mixins, variables } from '@splunk/themes';

import { renderDefinitionRows } from '../components/DefinitionRows';
import FilterableTable from '../components/FilterableTable';
import type { TableColumn, TableFilter } from '../components/FilterableTable';
import { InternalLink } from '../components/RichContent';
import { BadgeRow, KpiCards, ScoreBar, StatusBadge } from '../components/StatusDisplay';
import StaticContentPage from './StaticContentPage';
import {
    assuranceKpis,
    assuranceOnboardingNodes,
    assuranceRecords,
    coverageDimensions,
    fieldValue,
} from '../services/assuranceService';
import type { AssuranceRecord } from '../services/assuranceService';
import { healthCheckRows } from '../services/healthCheckService';
import type { TaxonomyNode } from '../types/taxonomy';
import { mutedText } from '../theme';

const Sub = styled.span`
    display: block;
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const Flow = styled.ol`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingXSmall};
    list-style: none;
    padding: 0;
    margin: 0 0 ${variables.spacingMedium};

    li {
        border: 1px solid ${variables.borderColor};
        border-radius: ${variables.borderRadius};
        padding: ${variables.spacingXSmall} ${variables.spacingSmall};
    }
    li + li::before {
        content: '→';
        margin-inline-end: ${variables.spacingSmall};
        color: ${mutedText};
    }
`;

const Dimensions = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: ${variables.spacingSmall};
    margin-bottom: ${variables.spacingMedium};

    > div {
        border: 1px solid ${variables.borderColorWeak};
        border-radius: ${variables.borderRadius};
        padding: ${variables.spacingXSmall} ${variables.spacingSmall};
    }
    span {
        display: block;
        ${mixins.typography('smallBody')};
        color: ${mutedText};
    }
`;

function MiniTable({ headers, rows, empty }: { headers: string[]; rows: React.ReactNode[][]; empty: string }): React.JSX.Element {
    if (!rows.length) return <P>{empty}</P>;
    return (
        <Table stripeRows>
            <Table.Head>
                {headers.map((header) => (
                    <Table.HeadCell key={header}>{header}</Table.HeadCell>
                ))}
            </Table.Head>
            <Table.Body>
                {rows.map((row, i) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <Table.Row key={i}>
                        {row.map((cell, j) => (
                            // eslint-disable-next-line react/no-array-index-key
                            <Table.Cell key={j}>{cell}</Table.Cell>
                        ))}
                    </Table.Row>
                ))}
            </Table.Body>
        </Table>
    );
}

const f = fieldValue;
const isAttention = (node: TaxonomyNode) => ['FAIL', 'WARN'].includes(f(node, 'Result').toUpperCase());

function Overview({ record }: { record: AssuranceRecord }): React.JSX.Element {
    const failing = record.results.filter(isAttention);
    return (
        <div>
            <DefinitionList layout="auto" termWidth="170px">
                {renderDefinitionRows([
                    ['Platform', `${record.platformName} (${record.platformId})`],
                    ['Owner', record.owner],
                    ['Index', record.index],
                    ['Sourcetype', record.sourceType],
                    ['Expected EPS', record.expectedEps],
                    ['Last validated', record.lastValidated],
                    ['Input type', record.inputType],
                    ['App / TA', record.appName],
                    ['Stanza / protocol', <code key="stanza">{record.stanzaProtocol}</code>],
                    ['Component status', <StatusBadge key="status" value={record.status} />],
                    ['Health result', <StatusBadge key="health" value={record.health} />],
                    ['CIM score', record.cimScore === null ? 'Not assessed' : `${record.cimScore}%`],
                    ['Detection coverage', record.detectionScore === null ? 'Not assessed' : `${record.detectionScore}%`],
                    ['Latest event', record.lastEvent || 'Not recorded'],
                    ['Open tickets', record.tickets.join(', ') || 'None'],
                ])}
            </DefinitionList>
            <Heading level={4}>Items requiring attention</Heading>
            <MiniTable
                headers={['Result', 'Test', 'Measured', 'Threshold', 'Ticket']}
                rows={failing.map((node) => [
                    <StatusBadge key="r" value={f(node, 'Result')} />,
                    f(node, 'Test Name'),
                    f(node, 'Measured Value'),
                    f(node, 'Threshold'),
                    f(node, 'Ticket') || '—',
                ])}
                empty="No warning or failure results are linked to this component."
            />
        </div>
    );
}

function CollectionPath({ record }: { record: AssuranceRecord }): React.JSX.Element {
    const collectors = record.collectors.length
        ? record.collectors.map((node) => `${f(node, 'Hostname')} (${f(node, 'Collector Type')})`)
        : ['No collector record linked'];
    const flow = [record.sourceType, record.stanzaProtocol, ...collectors, `${record.platformName} (${record.platformId})`];
    const { app } = record;
    return (
        <div>
            <Heading level={4}>Collection path</Heading>
            <Flow aria-label="Collection path">
                {flow.map((step, i) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <li key={i}>{step}</li>
                ))}
            </Flow>
            <Heading level={4}>App or technology add-on</Heading>
            {app ? (
                <DefinitionList layout="auto" termWidth="170px">
                    {renderDefinitionRows([
                        ['App ID', f(app, 'App ID')],
                        ['App name', f(app, 'App Name')],
                        ['Current version', f(app, 'Current Version')],
                        ['Required version', f(app, 'Required Version')],
                        ['Status', <StatusBadge key="s" value={f(app, 'Status')} />],
                        ['CIM version', f(app, 'CIM Version')],
                    ])}
                </DefinitionList>
            ) : (
                <P>
                    The configured value <strong>{record.appName}</strong> is not linked to an App ID in the current
                    registry.
                </P>
            )}
            <Heading level={4}>Configured stanzas</Heading>
            <MiniTable
                headers={['ID', 'Stanza', 'Configuration', 'Host', 'Last event', 'Status']}
                rows={record.stanzas.map((node) => [
                    f(node, 'Stanza ID'),
                    <code key="n">{f(node, 'Stanza Name')}</code>,
                    f(node, 'Configuration File'),
                    f(node, 'Host'),
                    f(node, 'Last Event'),
                    <StatusBadge key="s" value={f(node, 'Status')} />,
                ])}
                empty="No stanza records are linked to this component."
            />
            <Heading level={4}>Dependencies and impact</Heading>
            <MiniTable
                headers={['ID', 'Depends on', 'Type', 'Criticality', 'Impact if down', 'Failover']}
                rows={record.dependencies.map((node) => [
                    f(node, 'Dep ID'),
                    `${f(node, 'Depends On ID')} — ${f(node, 'Depends On Name')}`,
                    f(node, 'Dependency Type'),
                    <StatusBadge key="c" value={f(node, 'Criticality')} />,
                    f(node, 'Impact if Down'),
                    f(node, 'Failover Available'),
                ])}
                empty="No dependency records are linked to this component."
            />
        </div>
    );
}

function Health({ record }: { record: AssuranceRecord }): React.JSX.Element {
    const definitions = [
        ...new Map(
            record.results
                .map((node) => healthCheckRows.find((row) => row.testId === f(node, 'Test ID')))
                .filter((row): row is NonNullable<typeof row> => Boolean(row))
                .map((row) => [row.testId, row] as const)
        ).values(),
    ];
    return (
        <div>
            <DefinitionList layout="auto" termWidth="170px">
                {renderDefinitionRows([
                    ['Health roll-up', <StatusBadge key="h" value={record.health} />],
                    ['Executed tests', String(record.results.length)],
                    ['Warnings / failures', String(record.results.filter(isAttention).length)],
                    ['Open tickets', record.tickets.join(', ') || 'None'],
                ])}
            </DefinitionList>
            <Heading level={4}>Latest results</Heading>
            <MiniTable
                headers={['Test', 'Name', 'Result', 'Measured', 'Threshold', 'Deviation', 'Ticket', 'Notes']}
                rows={record.results.map((node) => {
                    const testId = f(node, 'Test ID');
                    const definition = healthCheckRows.find((row) => row.testId === testId);
                    return [
                        <InternalLink key="t" to={`/health?test=${encodeURIComponent(testId)}`}>
                            {testId}
                        </InternalLink>,
                        <span key="n">
                            {f(node, 'Test Name')}
                            {definition && <Sub>{definition.subcategory}</Sub>}
                        </span>,
                        <StatusBadge key="r" value={f(node, 'Result')} />,
                        f(node, 'Measured Value'),
                        f(node, 'Threshold'),
                        f(node, 'Deviation'),
                        f(node, 'Ticket') || '—',
                        f(node, 'Notes') || '—',
                    ];
                })}
                empty="No executed health results are linked to this component."
            />
            <Heading level={4}>Referenced test definitions</Heading>
            <MiniTable
                headers={['Test', 'Description', 'Pass criteria', 'Frequency', 'Owner']}
                rows={definitions.map((row) => [row.testId, row.testDescription, row.passCriteria, row.frequency, row.owner])}
                empty="No referenced test definitions were found."
            />
        </div>
    );
}

const CIM_EXCLUDED = ['Source ID', 'Sourcetype', 'Data Source', 'Overall Score'];
const DETECTION_EXCLUDED = ['Source ID', 'Data Source', 'Source Type', 'Coverage Score'];

function Coverage({ record }: { record: AssuranceRecord }): React.JSX.Element {
    const cim = coverageDimensions(record.cim, CIM_EXCLUDED);
    const detection = coverageDimensions(record.detection, DETECTION_EXCLUDED);
    const cimAssessed = cim.filter(([, value]) => value && value !== 'N/A').length;
    const detectionAssessed = detection.filter(([, value]) => value && value !== 'No').length;
    const dimensionGrid = (dims: Array<[string, string]>, empty: string) =>
        dims.length ? (
            <Dimensions>
                {dims.map(([key, value]) => (
                    <div key={key}>
                        <span>{key}</span>
                        <strong>{value}</strong>
                    </div>
                ))}
            </Dimensions>
        ) : (
            <P>{empty}</P>
        );
    return (
        <div>
            <DefinitionList layout="auto" termWidth="170px">
                {renderDefinitionRows([
                    [
                        'CIM compliance',
                        <span key="c">
                            <ScoreBar value={record.cimScore} /> ({cimAssessed} of {cim.length} dimensions assessed)
                        </span>,
                    ],
                    [
                        'Detection coverage',
                        <span key="d">
                            <ScoreBar value={record.detectionScore} /> ({detectionAssessed} of {detection.length} dimensions
                            assessed)
                        </span>,
                    ],
                ])}
            </DefinitionList>
            <Heading level={4}>CIM data models</Heading>
            {dimensionGrid(cim, 'No CIM assessment is linked to this component.')}
            <Heading level={4}>MITRE ATT&amp;CK tactic coverage</Heading>
            {dimensionGrid(detection, 'No detection coverage assessment is linked to this component.')}
        </div>
    );
}

function Lifecycle({ record }: { record: AssuranceRecord }): React.JSX.Element {
    const { platform } = record;
    return (
        <div>
            <DefinitionList layout="auto" termWidth="170px">
                {renderDefinitionRows([
                    ['Component state', <StatusBadge key="s" value={record.status} />],
                    ['Last validated', record.lastValidated],
                    ['Platform state', platform ? f(platform, 'Status') : 'Not linked'],
                    ['Platform updated', platform ? f(platform, 'Last Updated') : 'Not linked'],
                    ['Environment', platform ? f(platform, 'Environment') : 'Not linked'],
                    ['Region', platform ? f(platform, 'Region') : 'Not linked'],
                ])}
            </DefinitionList>
            <Heading level={4}>Onboarding linkage</Heading>
            {record.onboarding.length ? (
                <MiniTable
                    headers={['Request', 'Data source', 'Stage', 'Target', 'UAT', 'Go-live']}
                    rows={record.onboarding.map((node) => [
                        f(node, 'Req ID'),
                        f(node, 'Data Source Name'),
                        <StatusBadge key="s" value={f(node, 'Stage')} />,
                        f(node, 'Target Date'),
                        f(node, 'UAT Status'),
                        f(node, 'Go-Live Date'),
                    ])}
                    empty=""
                />
            ) : (
                <P>
                    No onboarding record is linked by sourcetype or matching input/index. This is expected for legacy
                    operational sources until the onboarding tracker carries a stable Component ID or Data Source ID.
                </P>
            )}
            <Message type="info">
                <P>
                    Recommended identifier improvement: add <strong>Component ID</strong> and future{' '}
                    <strong>Data Source ID</strong> columns to the onboarding tracker. This will replace heuristic matching
                    and create an authoritative lifecycle relationship.
                </P>
            </Message>
        </div>
    );
}

function RecordDetail({ record }: { record: AssuranceRecord }): React.JSX.Element {
    return (
        <div>
            <BadgeRow>
                <StatusBadge value={record.health} />
                <StatusBadge value={record.assurance} />
                <StatusBadge value={record.status} />
                <InternalLink to={`/taxonomy?code=${encodeURIComponent(record.component.code)}`}>Open in taxonomy</InternalLink>
            </BadgeRow>
            <TabLayout defaultActivePanelId="overview">
                <TabLayout.Panel label="Overview" panelId="overview">
                    <Overview record={record} />
                </TabLayout.Panel>
                <TabLayout.Panel label="Collection path" panelId="collection">
                    <CollectionPath record={record} />
                </TabLayout.Panel>
                <TabLayout.Panel label="Health" panelId="health">
                    <Health record={record} />
                </TabLayout.Panel>
                <TabLayout.Panel label="Coverage" panelId="coverage">
                    <Coverage record={record} />
                </TabLayout.Panel>
                <TabLayout.Panel label="Lifecycle" panelId="lifecycle">
                    <Lifecycle record={record} />
                </TabLayout.Panel>
            </TabLayout>
        </div>
    );
}

const recordColumns: TableColumn<AssuranceRecord>[] = [
    { key: 'id', label: 'Component', value: (r) => r.id, render: (r) => <span>{r.id}<Sub>{r.status}</Sub></span> },
    { key: 'source', label: 'Source', value: (r) => r.sourceType, render: (r) => <span>{r.sourceType}<Sub>{r.index}</Sub></span> },
    { key: 'input', label: 'Input', value: (r) => r.inputType, render: (r) => <span>{r.inputType}<Sub>{r.appName}</Sub></span> },
    { key: 'platform', label: 'Platform', value: (r) => r.platformName, render: (r) => <span>{r.platformName}<Sub>{r.platformId}</Sub></span> },
    { key: 'owner', label: 'Owner', value: (r) => r.owner },
    { key: 'health', label: 'Health', value: (r) => r.health, render: (r) => <StatusBadge value={r.health} /> },
    { key: 'cim', label: 'CIM', value: (r) => (r.cimScore === null ? '' : r.cimScore), sortValue: (r) => r.cimScore ?? -1, render: (r) => <ScoreBar value={r.cimScore} /> },
    {
        key: 'detection',
        label: 'Detection',
        value: (r) => (r.detectionScore === null ? '' : r.detectionScore),
        sortValue: (r) => r.detectionScore ?? -1,
        render: (r) => <ScoreBar value={r.detectionScore} />,
    },
    { key: 'assurance', label: 'Assurance', value: (r) => r.assurance, render: (r) => <StatusBadge value={r.assurance} /> },
];

const recordFilters: TableFilter<AssuranceRecord>[] = [
    { key: 'input', label: 'Input type', values: (r) => r.inputType },
    { key: 'platform', label: 'Platform', values: (r) => r.platformName },
    { key: 'owner', label: 'Owner', values: (r) => r.owner },
    { key: 'assurance', label: 'Assurance', values: (r) => r.assurance },
];

const onboardingColumns: TableColumn<TaxonomyNode>[] = [
    { key: 'req', label: 'Request', value: (n) => f(n, 'Req ID') },
    {
        key: 'source',
        label: 'Data source',
        value: (n) => f(n, 'Data Source Name'),
        render: (n) => <span>{f(n, 'Data Source Name')}<Sub>{f(n, 'Notes')}</Sub></span>,
    },
    { key: 'requestor', label: 'Requestor', value: (n) => f(n, 'Requestor') },
    { key: 'owner', label: 'Business owner', value: (n) => f(n, 'Business Owner') },
    { key: 'input', label: 'Input', value: (n) => f(n, 'Input Type') },
    { key: 'platform', label: 'Platform', value: (n) => f(n, 'Platform') },
    { key: 'index', label: 'Index', value: (n) => f(n, 'Index') },
    { key: 'sourcetype', label: 'Sourcetype', value: (n) => f(n, 'Sourcetype') },
    { key: 'stage', label: 'Stage', value: (n) => f(n, 'Stage'), render: (n) => <StatusBadge value={f(n, 'Stage')} /> },
    { key: 'ta', label: 'TA', value: (n) => f(n, 'TA Installed'), render: (n) => <StatusBadge value={f(n, 'TA Installed')} /> },
    { key: 'cim', label: 'CIM', value: (n) => f(n, 'CIM Mapped'), render: (n) => <StatusBadge value={f(n, 'CIM Mapped')} /> },
    { key: 'tests', label: 'Health tests', value: (n) => f(n, 'Health Tests Created'), render: (n) => <StatusBadge value={f(n, 'Health Tests Created')} /> },
    { key: 'uat', label: 'UAT', value: (n) => f(n, 'UAT Status'), render: (n) => <StatusBadge value={f(n, 'UAT Status')} /> },
    { key: 'target', label: 'Target', value: (n) => f(n, 'Target Date') },
];

/** Data source assurance: operational assurance for each configured input component. */
function AssurancePage(): React.JSX.Element {
    return (
        <StaticContentPage
            pageKey="assurance"
            title="Data source assurance"
            slots={{
                assuranceKpis: <KpiCards items={assuranceKpis()} label="Assurance summary" />,
                assuranceVisibleCount: null,
                onboardingVisibleCount: null,
                assuranceTableBody: (
                    <FilterableTable
                        rows={assuranceRecords}
                        columns={recordColumns}
                        filters={recordFilters}
                        caption="Operational sources"
                        noun="sources"
                        searchPlaceholder="Search components, sources, owners and states"
                        exportFileName="data-source-assurance"
                        detail={{
                            buttonLabel: 'Open profile',
                            title: (r) => `${r.id} — ${r.sourceType}`,
                            subtitle: (r) => `${r.inputType} · ${r.index} · ${r.owner}`,
                            render: (r) => <RecordDetail record={r} />,
                        }}
                    />
                ),
                assuranceDetail: null,
                onboardingTableBody: (
                    <FilterableTable
                        rows={assuranceOnboardingNodes}
                        columns={onboardingColumns}
                        filters={[{ key: 'stage', label: 'Stage', values: (n) => f(n, 'Stage') }]}
                        caption="Onboarding pipeline"
                        noun="onboarding records"
                        searchText={(n) => Object.values(n.fields || {}).join(' ')}
                        exportFileName="onboarding-pipeline"
                    />
                ),
            }}
        />
    );
}

export default AssurancePage;
