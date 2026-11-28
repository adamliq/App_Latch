/**
 * Data source assurance: joins each configured input component with its
 * health results, CIM and detection coverage, dependencies, stanzas,
 * collectors, platform, app/TA and onboarding records, all of which are
 * taxonomy instance records. Ported from the upstream tool's
 * assuranceRecordFromComponent(); src/services/assuranceService.test.ts
 * checks the joins and roll-ups against the upstream original.
 */
import { taxonomyNodes } from './taxonomyService';
import type { TaxonomyNode } from '../types/taxonomy';

const instances = (parentCode: string): TaxonomyNode[] =>
    taxonomyNodes.filter((node) => node.nodeType === 'instance' && node.parentCode === parentCode);

export const assuranceComponentNodes = instances('CUR::TAX-03.03.01');
const resultNodes = instances('CUR::TAX-04.10.06');
const cimNodes = instances('CUR::TAX-04.07.07');
const detectionNodes = instances('CUR::TAX-05.05.02');
const dependencyNodes = instances('CUR::TAX-06.02.01');
export const assuranceOnboardingNodes = instances('CUR::TAX-06.01.01');
const stanzaNodes = instances('CUR::TAX-03.04.01');
const collectorNodes = instances('CUR::TAX-03.03.02');
const appNodes = instances('CUR::TAX-03.03.03');
const platformNodes = instances('CUR::TAX-01.01.01');

const APP_ALIAS_MAP: Record<string, string> = {
    Splunk_TA_nix: 'APP-001',
    Splunk_TA_windows: 'APP-002',
    'TA-MS-Cloud': 'APP-003',
    'TA-MS-O365': 'APP-004',
    'TA-AWS': 'APP-005',
    'TA-GCP': 'APP-006',
    'Splunk DB Connect': 'APP-007',
    'Splunk Connect K8s': 'APP-008',
    'TA-CrowdStrike': 'APP-009',
    'TA-ServiceNow': 'APP-010',
    'TA-Zscaler': 'APP-011',
    SC4S: 'APP-015',
};

/** A field of a taxonomy record, or `fallback` when absent. */
export function fieldValue(node: TaxonomyNode | null | undefined, key: string, fallback: string | number = ''): string {
    const value = node?.fields?.[key];
    return value !== undefined && value !== null ? String(value) : String(fallback);
}

export type StatusKind = 'good' | 'warn' | 'bad' | 'neutral';

export function statusKind(value: string): StatusKind {
    const text = String(value || '').toLowerCase();
    if (['pass', 'healthy', 'active', 'assured', 'production', 'current', 'yes', 'onboarded'].includes(text)) return 'good';
    if (
        [
            'warn', 'warning', 'attention', 'degraded', 'testing', 'partial', 'in progress', 'uat', 'design',
            'development', 'onboarding', 'pending', 'platform only',
        ].includes(text)
    ) {
        return 'warn';
    }
    if (['fail', 'failed', 'critical', 'offline', 'expired', 'no', 'gap'].includes(text)) return 'bad';
    return 'neutral';
}

export type HealthRollup = 'FAIL' | 'WARN' | 'PASS' | 'Not tested';

function healthRollup(results: TaxonomyNode[]): HealthRollup {
    const states = results.map((node) => fieldValue(node, 'Result').toUpperCase());
    if (states.includes('FAIL')) return 'FAIL';
    if (states.includes('WARN')) return 'WARN';
    if (states.includes('PASS')) return 'PASS';
    return 'Not tested';
}

const normaliseAppName = (name: string) =>
    name.toLowerCase().replace(/[_-]/g, '').replace(/^splunk/, '').replace(/^ta/, '');

function appFor(component: TaxonomyNode): TaxonomyNode | null {
    const name = fieldValue(component, 'App / TA');
    const mappedId = APP_ALIAS_MAP[name];
    if (mappedId) return appNodes.find((node) => node.displayCode === mappedId) || null;
    const normalised = normaliseAppName(name);
    return (
        appNodes.find((node) => {
            const candidate = normaliseAppName(fieldValue(node, 'App Name'));
            return candidate === normalised || candidate.includes(normalised) || normalised.includes(candidate);
        }) || null
    );
}

export type AssuranceState = 'Assured' | 'Critical' | 'Attention' | 'Not tested' | 'Coverage gap';

export interface AssuranceRecord {
    id: string;
    component: TaxonomyNode;
    results: TaxonomyNode[];
    cim: TaxonomyNode | null;
    detection: TaxonomyNode | null;
    dependencies: TaxonomyNode[];
    stanzas: TaxonomyNode[];
    platform: TaxonomyNode | null;
    app: TaxonomyNode | null;
    collectors: TaxonomyNode[];
    onboarding: TaxonomyNode[];
    health: HealthRollup;
    assurance: AssuranceState;
    cimScore: number | null;
    detectionScore: number | null;
    tickets: string[];
    lastEvent: string;
    sourceType: string;
    inputType: string;
    platformName: string;
    platformId: string;
    owner: string;
    index: string;
    expectedEps: string;
    status: string;
    lastValidated: string;
    stanzaProtocol: string;
    appName: string;
}

function recordFromComponent(component: TaxonomyNode): AssuranceRecord {
    const id = fieldValue(component, 'Component ID', component.displayCode);
    const results = resultNodes.filter((node) => fieldValue(node, 'Component ID') === id);
    const cim = cimNodes.find((node) => fieldValue(node, 'Source ID') === id) || null;
    const detection = detectionNodes.find((node) => fieldValue(node, 'Source ID') === id) || null;
    const dependencies = dependencyNodes.filter((node) => fieldValue(node, 'Component ID') === id);
    const stanzas = stanzaNodes.filter((node) => fieldValue(node, 'Component ID') === id);
    const platformId = fieldValue(component, 'Platform ID');
    const platform = platformNodes.find((node) => fieldValue(node, 'Platform ID') === platformId) || null;
    const app = appFor(component);
    const collectors = [
        ...new Map(
            stanzas
                .map((stanza) => collectorNodes.find((node) => fieldValue(node, 'Hostname') === fieldValue(stanza, 'Host')))
                .filter((node): node is TaxonomyNode => Boolean(node))
                .map((node) => [node.displayCode, node] as const)
        ).values(),
    ];
    const sourceType = fieldValue(component, 'Source Type').toLowerCase();
    const index = fieldValue(component, 'Index').toLowerCase();
    const inputType = fieldValue(component, 'Input Type').toLowerCase();
    const onboarding = assuranceOnboardingNodes.filter(
        (node) =>
            fieldValue(node, 'Sourcetype').toLowerCase() === sourceType ||
            (sourceType && fieldValue(node, 'Data Source Name').toLowerCase().includes(sourceType)) ||
            (index &&
                fieldValue(node, 'Index').toLowerCase() === index &&
                fieldValue(node, 'Input Type').toLowerCase() === inputType)
    );
    const health = healthRollup(results);
    const cimScore = cim ? Number(fieldValue(cim, 'Overall Score')) : null;
    const detectionScore = detection ? Number(fieldValue(detection, 'Coverage Score')) : null;
    let assurance: AssuranceState = 'Assured';
    if (health === 'FAIL') assurance = 'Critical';
    else if (health === 'WARN' || fieldValue(component, 'Status').toLowerCase() === 'warning') assurance = 'Attention';
    else if (health === 'Not tested') assurance = 'Not tested';
    else if (cimScore === null || detectionScore === null || cimScore < 50 || detectionScore < 25) assurance = 'Coverage gap';
    const tickets = [...new Set(results.map((node) => fieldValue(node, 'Ticket')).filter(Boolean))];
    const lastEvents = stanzas
        .map((node) => fieldValue(node, 'Last Event'))
        .filter(Boolean)
        .sort()
        .reverse();
    return {
        id,
        component,
        results,
        cim,
        detection,
        dependencies,
        stanzas,
        platform,
        app,
        collectors,
        onboarding,
        health,
        assurance,
        cimScore,
        detectionScore,
        tickets,
        lastEvent: lastEvents[0] || '',
        sourceType: fieldValue(component, 'Source Type'),
        inputType: fieldValue(component, 'Input Type'),
        platformName: fieldValue(component, 'Platform Name'),
        platformId,
        owner: fieldValue(component, 'Owner'),
        index: fieldValue(component, 'Index'),
        expectedEps: fieldValue(component, 'Expected EPS'),
        status: fieldValue(component, 'Status'),
        lastValidated: fieldValue(component, 'Last Validated'),
        stanzaProtocol: fieldValue(component, 'Stanza / Protocol'),
        appName: fieldValue(component, 'App / TA'),
    };
}

export const assuranceRecords: AssuranceRecord[] = assuranceComponentNodes.map(recordFromComponent);

function average(values: Array<number | null>): number {
    const numeric = values.filter((value): value is number => Number.isFinite(value));
    return numeric.length ? numeric.reduce((sum, value) => sum + value, 0) / numeric.length : 0;
}

export interface AssuranceKpi {
    label: string;
    value: string;
    note: string;
}

export function assuranceKpis(records: AssuranceRecord[] = assuranceRecords): AssuranceKpi[] {
    const fail = records.filter((r) => r.health === 'FAIL').length;
    const warn = records.filter((r) => r.health === 'WARN').length;
    const tested = records.filter((r) => r.health !== 'Not tested').length;
    const openTickets = new Set(records.flatMap((r) => r.tickets)).size;
    const activeOnboarding = assuranceOnboardingNodes.filter((node) => fieldValue(node, 'Stage') !== 'Production').length;
    return [
        { label: 'Operational sources', value: String(records.length), note: `${tested} with executed results` },
        { label: 'Health failures', value: String(fail), note: `${warn} additional warnings` },
        {
            label: 'Health coverage',
            value: `${Math.round((tested / Math.max(1, records.length)) * 100)}%`,
            note: `${tested} of ${records.length} tested`,
        },
        {
            label: 'Average CIM',
            value: `${average(records.map((r) => r.cimScore)).toFixed(1)}%`,
            note: `${records.filter((r) => r.cim).length} assessed sources`,
        },
        {
            label: 'Average detection',
            value: `${average(records.map((r) => r.detectionScore)).toFixed(1)}%`,
            note: `${records.filter((r) => r.detection).length} assessed sources`,
        },
        { label: 'Open evidence', value: String(openTickets), note: `${activeOnboarding} active onboarding records` },
    ];
}

/** Coverage dimensions of a CIM or detection assessment record (excluding identity/score fields). */
export function coverageDimensions(node: TaxonomyNode | null, excluded: string[]): Array<[string, string]> {
    if (!node?.fields) return [];
    return Object.entries(node.fields)
        .filter(([key]) => !excluded.includes(key))
        .map(([key, value]) => [key, String(value ?? '')]);
}
