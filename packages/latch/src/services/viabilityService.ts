/**
 * The Phase 1 viability register (taxonomy records under TAX-06.01.02) and the
 * roll-ups the upstream tool shows for it.
 */
import register from '../data/generated/viability-register.json';
import { taxonomyNodes } from './taxonomyService';
import type { StatusKind } from './assuranceService';

export interface ViabilityRecord {
    id: string;
    platformId: string;
    platform: string;
    dataSourceId: string;
    dataSource: string;
    onboardingId: string;
    phase: string;
    owner: string;
    decision: string;
    status: string;
    securityValue: number;
    technicalReadiness: number;
    operationalAssurance: number;
    mandatoryGateFailures: number;
    customSolutionRequired: string;
    customSolutionType: string;
    supportabilityRating: string;
    documentationAvailability: string;
    reverseEngineeringRequired: string;
    schemaDiscoveryRequired: string;
    fieldDiscoveryRequired: string;
    collectionMechanismDiscoveryRequired: string;
    sampleEventsAvailable: string;
    volumeKnown: string;
    difficulty: number;
    complexity: number;
    timeRating: number;
    effortRating: string;
    duration: string;
    recommendedPatternId: string;
    nextAction: string;
    evidence: string;
}

export const viabilityRecords = register as ViabilityRecord[];

/** The 30/40/30 weighted viability score. */
export function viabilityScore(row: Pick<ViabilityRecord, 'securityValue' | 'technicalReadiness' | 'operationalAssurance'>): number {
    return Math.round(row.securityValue * 0.3 + row.technicalReadiness * 0.4 + row.operationalAssurance * 0.3);
}

export function implementationEffortIndex(row: ViabilityRecord): number {
    return ((Number(row.difficulty) || 0) + (Number(row.complexity) || 0) + (Number(row.timeRating) || 0)) / 3;
}

export function viabilityDecisionKind(value: string): StatusKind {
    const text = String(value || '').toLowerCase();
    if (text.includes('proceed')) return 'good';
    if (text.includes('conditions') || text.includes('investigation')) return 'warn';
    if (text.includes('not currently') || text.includes('blocked') || text.includes('not justified')) return 'bad';
    return 'neutral';
}

export function viabilityRiskKind(value: string): StatusKind {
    const text = String(value || '').toLowerCase();
    if (['low risk', 'no', 'known', 'strong'].includes(text)) return 'good';
    if (['medium risk', 'partial', 'moderate', 'estimate', 'unknown'].includes(text)) return 'warn';
    if (['high risk', 'yes', 'limited', 'no samples', 'blocked'].includes(text)) return 'bad';
    return 'neutral';
}

const needsDiscovery = (row: ViabilityRecord) =>
    [row.schemaDiscoveryRequired, row.fieldDiscoveryRequired, row.collectionMechanismDiscoveryRequired].includes('Yes');

export function viabilityRiskMessage(row: ViabilityRecord): string {
    if (row.mandatoryGateFailures > 0) {
        return `${row.mandatoryGateFailures} mandatory gate failure(s) must be resolved before detailed design.`;
    }
    if (row.customSolutionRequired === 'Yes' && row.reverseEngineeringRequired === 'Yes') {
        return 'Custom solution and reverse engineering are both required; hold in viability until schema, fields and collection behaviour are defined.';
    }
    if (needsDiscovery(row)) return 'Discovery work is still required before detailed design can be approved.';
    if (row.supportabilityRating === 'High Risk') {
        return 'Supportability is high risk; confirm owner, runbook, monitoring and lifecycle maintenance model.';
    }
    return 'No mandatory viability blockers currently identified.';
}

export function viabilityKpis(rows: ViabilityRecord[]): Array<{ label: string; value: string; note: string }> {
    const avg = rows.length ? Math.round(rows.reduce((sum, row) => sum + viabilityScore(row), 0) / rows.length) : 0;
    return [
        { label: 'Visible records', value: String(rows.length), note: 'Phase 1 assessments' },
        { label: 'Average viability', value: `${avg}%`, note: '30/40/30 value-readiness-assurance' },
        {
            label: 'Proceedable',
            value: String(rows.filter((row) => row.decision.includes('Proceed') || row.decision.includes('Conditions')).length),
            note: 'Proceed or proceed with conditions',
        },
        {
            label: 'Gate failures',
            value: String(rows.reduce((sum, row) => sum + (Number(row.mandatoryGateFailures) || 0), 0)),
            note: 'Mandatory blockers',
        },
        { label: 'Custom required', value: String(rows.filter((row) => row.customSolutionRequired === 'Yes').length), note: 'Supportability modifier' },
        { label: 'Discovery required', value: String(rows.filter(needsDiscovery).length), note: 'Schema/field/collection gaps' },
    ];
}

/** Upstream's export of the register: these fields, in this order (viabilityScore is computed). */
export const VIABILITY_EXPORT_FIELDS: Array<keyof ViabilityRecord | 'viabilityScore'> = [
    'id', 'platformId', 'platform', 'dataSourceId', 'dataSource', 'onboardingId', 'decision', 'securityValue',
    'technicalReadiness', 'operationalAssurance', 'viabilityScore', 'mandatoryGateFailures', 'customSolutionRequired',
    'customSolutionType', 'supportabilityRating', 'documentationAvailability', 'reverseEngineeringRequired',
    'schemaDiscoveryRequired', 'fieldDiscoveryRequired', 'collectionMechanismDiscoveryRequired', 'sampleEventsAvailable',
    'volumeKnown', 'difficulty', 'complexity', 'timeRating', 'effortRating', 'duration', 'recommendedPatternId', 'owner',
    'nextAction', 'evidence',
];

/** Taxonomy code of a viability record, or of a logging pattern, for "Open in taxonomy" links. */
export function viabilityTaxonomyCode(id: string): string | null {
    const node = taxonomyNodes.find(
        (n) => n.nodeType === 'instance' && n.displayCode === id && n.parentCode === 'CUR::TAX-06.01.02'
    );
    return node ? node.code : null;
}

export function loggingPatternTaxonomyCode(patternId: string): string | null {
    const node = taxonomyNodes.find(
        (n) => n.nodeType === 'instance' && n.displayCode === patternId && n.parentCode === 'CUR::TAX-03.02.01'
    );
    return node ? node.code : null;
}
