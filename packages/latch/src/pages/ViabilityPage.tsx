import React, { useState } from 'react';
import styled from 'styled-components';
import DefinitionList from '@splunk/react-ui/DefinitionList';
import Heading from '@splunk/react-ui/Heading';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import { mixins } from '@splunk/themes';

import { renderDefinitionRows } from '../components/DefinitionRows';
import FilterableTable from '../components/FilterableTable';
import type { TableColumn, TableFilter } from '../components/FilterableTable';
import { InternalLink } from '../components/RichContent';
import { BadgeRow, KpiCards, ScoreBar, StatusBadge } from '../components/StatusDisplay';
import ViabilityCalculator from '../components/viability/ViabilityCalculator';
import StaticContentPage from './StaticContentPage';
import {
    VIABILITY_EXPORT_FIELDS,
    implementationEffortIndex,
    loggingPatternTaxonomyCode,
    viabilityDecisionKind,
    viabilityKpis,
    viabilityRecords,
    viabilityRiskKind,
    viabilityRiskMessage,
    viabilityScore,
    viabilityTaxonomyCode,
} from '../services/viabilityService';
import type { ViabilityRecord } from '../services/viabilityService';
import { mutedText } from '../theme';

const Sub = styled.span`
    display: block;
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const decisionBadge = (value: string) => <StatusBadge value={value || 'Not assessed'} kind={viabilityDecisionKind(value)} />;
const riskBadge = (value: string) => <StatusBadge value={value || 'Not assessed'} kind={viabilityRiskKind(value)} />;

function patternLink(patternId: string): React.ReactNode {
    if (!patternId) return 'Not selected';
    const code = loggingPatternTaxonomyCode(patternId);
    return code ? <InternalLink to={`/taxonomy?code=${encodeURIComponent(code)}`}>{patternId}</InternalLink> : patternId;
}

function RecordDetail({ row }: { row: ViabilityRecord }): React.JSX.Element {
    const code = viabilityTaxonomyCode(row.id);
    const score = viabilityScore(row);
    return (
        <div>
            <P>
                {row.phase} for {row.platform}.
            </P>
            <BadgeRow>
                {decisionBadge(row.decision)}
                {riskBadge(row.supportabilityRating)}
                <StatusBadge value={row.effortRating} />
                {code && <InternalLink to={`/taxonomy?code=${encodeURIComponent(code)}`}>Open in taxonomy</InternalLink>}
            </BadgeRow>
            <Heading level={4}>Viability decision</Heading>
            <DefinitionList layout="auto" termWidth="210px">
                {renderDefinitionRows([
                    ['Viability score', <span key="s"><ScoreBar value={score} /> {row.decision}</span>],
                    ['Security value', `${row.securityValue}%`],
                    ['Technical readiness', `${row.technicalReadiness}%`],
                    ['Operational assurance', `${row.operationalAssurance}%`],
                    ['Gate failures', String(row.mandatoryGateFailures)],
                ])}
            </DefinitionList>
            <Message type="warning">
                <P>
                    <strong>Required next action:</strong> {row.nextAction}
                </P>
            </Message>
            <Heading level={4}>Supportability and implementation effort</Heading>
            <DefinitionList layout="auto" termWidth="210px">
                {renderDefinitionRows([
                    ['Custom solution required', `${row.customSolutionRequired} — ${row.customSolutionType}`],
                    ['Supportability rating', row.supportabilityRating],
                    ['Documentation availability & accessibility', row.documentationAvailability],
                    ['Reverse engineering required', row.reverseEngineeringRequired],
                    [
                        'Difficulty / complexity / time',
                        `${row.difficulty} / ${row.complexity} / ${row.timeRating} · effort index ${implementationEffortIndex(row).toFixed(1)} · ${row.duration}`,
                    ],
                ])}
            </DefinitionList>
            <Heading level={4}>Discovery requirements</Heading>
            <DefinitionList layout="auto" termWidth="210px">
                {renderDefinitionRows([
                    ['Data schema availability & accessibility', row.schemaDiscoveryRequired],
                    ['Field discovery', row.fieldDiscoveryRequired],
                    ['Collection mechanism discovery', row.collectionMechanismDiscoveryRequired],
                    ['Sample events available', row.sampleEventsAvailable],
                    ['Volume known', row.volumeKnown],
                ])}
            </DefinitionList>
            <Message type="info">
                <P>{viabilityRiskMessage(row)}</P>
            </Message>
            <Heading level={4}>Linked taxonomy records</Heading>
            <DefinitionList layout="auto" termWidth="210px">
                {renderDefinitionRows([
                    ['Onboarding record', row.onboardingId],
                    ['Recommended pattern', patternLink(row.recommendedPatternId)],
                    ['Evidence', row.evidence],
                ])}
            </DefinitionList>
        </div>
    );
}

const columns: TableColumn<ViabilityRecord>[] = [
    { key: 'id', label: 'Assessment', value: (r) => r.id, render: (r) => <span>{r.id}<Sub>{r.phase}</Sub></span> },
    { key: 'platform', label: 'Platform', value: (r) => r.platform, render: (r) => <span>{r.platform}<Sub>{r.platformId}</Sub></span> },
    {
        key: 'source',
        label: 'Data source',
        value: (r) => r.dataSource,
        render: (r) => <span>{r.dataSource}<Sub>{`${r.dataSourceId} · ${r.onboardingId}`}</Sub></span>,
    },
    { key: 'decision', label: 'Decision', value: (r) => r.decision, render: (r) => decisionBadge(r.decision) },
    { key: 'supportability', label: 'Supportability', value: (r) => r.supportabilityRating, render: (r) => riskBadge(r.supportabilityRating) },
    { key: 'score', label: 'Score', value: (r) => viabilityScore(r), render: (r) => <ScoreBar value={viabilityScore(r)} /> },
    { key: 'custom', label: 'Custom', value: (r) => r.customSolutionRequired, render: (r) => riskBadge(r.customSolutionRequired) },
    { key: 'reverse', label: 'Reverse eng.', value: (r) => r.reverseEngineeringRequired, render: (r) => riskBadge(r.reverseEngineeringRequired) },
    { key: 'effort', label: 'Effort', value: (r) => r.effortRating, render: (r) => <span>{r.effortRating}<Sub>{r.duration}</Sub></span> },
    { key: 'next', label: 'Next action', value: (r) => r.nextAction, sortable: false },
];

const filters: TableFilter<ViabilityRecord>[] = [
    { key: 'decision', label: 'Decision', values: (r) => r.decision },
    { key: 'custom', label: 'Custom solution', values: (r) => r.customSolutionRequired },
    { key: 'reverse', label: 'Reverse engineering', values: (r) => r.reverseEngineeringRequired },
    { key: 'owner', label: 'Owner', values: (r) => r.owner },
];

const exportColumns = VIABILITY_EXPORT_FIELDS.map((field) => ({
    label: field,
    value: (r: ViabilityRecord) => (field === 'viabilityScore' ? viabilityScore(r) : r[field]),
}));

/** Log onboarding viability: the Phase 1 calculator and the register of assessed sources. */
function ViabilityPage(): React.JSX.Element {
    const [visibleRows, setVisibleRows] = useState<ViabilityRecord[]>(viabilityRecords);
    return (
        <StaticContentPage
            pageKey="viability"
            title="Log onboarding viability assessment"
            slots={{
                viabilityKpis: <KpiCards items={viabilityKpis(visibleRows)} label="Viability register summary" />,
                viabilityExportHint: null,
                viabilityCalculatorResult: <ViabilityCalculator />,
                viabilityVisibleCount: null,
                viabilityDetail: null,
                viabilityTableBody: (
                    <FilterableTable
                        rows={viabilityRecords}
                        columns={columns}
                        filters={filters}
                        caption="Phase 1 viability records"
                        noun="viability records"
                        searchText={(r) => Object.values(r).join(' ')}
                        searchPlaceholder="Search sources, owners, decisions and actions"
                        exportFileName="Splunk-Onboarding-Viability-Visible"
                        exportColumns={exportColumns}
                        onVisibleRowsChange={setVisibleRows}
                        detail={{
                            buttonLabel: 'Open record',
                            title: (r) => r.dataSource,
                            subtitle: (r) => `${r.id} · ${r.platformId} · ${r.dataSourceId}`,
                            render: (r) => <RecordDetail row={r} />,
                        }}
                    />
                ),
            }}
        />
    );
}

export default ViabilityPage;
