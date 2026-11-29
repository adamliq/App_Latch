/**
 * The logging pattern advisor's reports: the implementation checklist for a
 * recommended pattern (with the items ticked off so far) and the "suggested
 * final pattern" export as a Markdown report, a standalone HTML report, a JSON
 * record or a CSV field list. Ported from upstream (checklistItemsForPattern,
 * checklistProgress, checklistMarkdown, checklistCsv, buildAdvisorAssessment,
 * advisorFinalPatternMarkdown, advisorFinalPatternCsv, advisorFinalPatternHtml);
 * advisorReport.test.ts compares the output with upstream's, byte for byte.
 */
import {
    CONFIG_FOOTPRINT_OAI_NOTE,
    LATENCY_REALTIME_CLASS,
    RADAR_AXES,
    advisorQuestions,
    advisorSecurityZoneItems,
    configFootprintScore,
    configFootprintTier,
    implementationComplexityScore,
    implementationComplexityTier,
    implementationItems,
    radarAxisNote,
    radarAxisScores,
    radarHasScores,
} from './advisorService';
import type { AdvisorAnswers, AdvisorPattern, AdvisorRecommendation, LabelledValue } from './advisorService';
import { loggingPatterns } from './loggingPatternService';
import { flowsForPattern } from './portsMatrixService';
import { safeFileName } from '../utils/csv';

type Value = string | number | boolean | null | undefined;

/** A pattern field as upstream reads it (`pattern.field`). */
const field = (pattern: AdvisorPattern, name: string) => pattern[name] as Value;

/** The logging-pattern table row with a pattern's prerequisites (upstream loggingPatternRequirementRecord). */
const requirementRecord = (patternId: string) => loggingPatterns.find((row) => row['Pattern ID'] === patternId);

// ---------------------------------------------------------------------------
// Implementation checklist

export const CHECKLIST_PHASES = ['Design & prerequisites', 'Build', 'Secure', 'Deploy & connect', 'Validate & sign off'];

export interface ChecklistItem {
    key: string;
    text: string;
}

export interface ChecklistGroup {
    name: string;
    items: ChecklistItem[];
}

/** Which items are done, by item key. */
export type ChecklistState = Record<string, boolean>;

export interface ChecklistProgress {
    total: number;
    done: number;
    pct: number;
}

/** Where a pattern's ticks are kept in this browser. */
export const checklistStorageKey = (patternId: string): string => `latch.advisor.checklist.v1.${patternId}`;

/** Saved ticks (true values of an object); anything else in storage counts as none ticked. */
export function restoreChecklist(stored: unknown): ChecklistState {
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
    return Object.fromEntries(Object.entries(stored as Record<string, unknown>).filter(([, done]) => done === true)) as ChecklistState;
}

/** The pattern's implementation steps, by phase; phases with no step are left out. */
export function checklistItemsForPattern(pattern: AdvisorPattern): ChecklistGroup[] {
    const req = requirementRecord(pattern.id);
    const buckets: Record<string, string[]> = Object.fromEntries(CHECKLIST_PHASES.map((name) => [name, []]));
    // An empty value leaves the step out; a missing one (no such field) keeps it, without a value.
    const add = (phase: string, action: string, label: string, value: Value) => {
        if (value !== '') buckets[phase].push(`${action} ${label}${value ? `: ${value}` : ''}`);
    };
    const p = (name: string) => field(pattern, name) || '';

    add('Design & prerequisites', 'Confirm', 'app / add-on position', field(pattern, 'appAvailability') || pattern.app);
    add('Design & prerequisites', 'Capture', 'source platform requirements', req?.['Source platform requirements'] || '');
    add('Design & prerequisites', 'Define', 'polling controls', p('pollingControls'));
    add('Design & prerequisites', 'Confirm', 'technical requirements', p('technicalRequirements'));
    add('Design & prerequisites', 'Confirm', 'source mechanism', p('mechanism'));

    add('Build', 'Implement', 'the execution runtime', [p('runtime'), p('executionModel'), p('implementationLanguage')].filter(Boolean).join(' — '));
    add('Build', 'Implement', 'checkpoint / state handling', p('checkpoint'));
    add('Build', 'Implement', 'processing and routing', p('processing'));
    add('Build', 'Implement', 'file management', p('fileManagement'));
    add('Build', 'Configure', 'forwarder collection', p('forwarderCollection'));
    add('Build', 'Configure', 'the syslog receiver', p('syslogReceiver'));
    add('Build', 'Configure', 'intermediate storage', p('intermediateStorage'));
    // (Upstream's fallback for an empty Build phase passes an empty value, so adds nothing.)

    add('Secure', 'Configure', 'identity and secret handling', p('secretHandling'));
    add('Secure', 'Confirm', 'authentication requirements', req?.['Authentication requirements'] || '');
    add('Secure', 'Apply', 'security-zone controls', p('securityControls'));
    add('Secure', 'Confirm', 'port / firewall requirements', req?.['Port / firewall requirements'] || '');
    add('Secure', 'Confirm', 'required network flows', field(pattern, 'networkRequirements') || field(pattern, 'networkFlows') || '');

    add('Deploy & connect', 'Configure', 'HEC', p('hecConfiguration'));
    add('Deploy & connect', 'Confirm', 'HEC delivery', p('hecDelivery'));
    add('Deploy & connect', 'Confirm', 'payload handling', p('payloadVariations'));
    add('Deploy & connect', 'Confirm', 'event forwarding', p('eventForwardingPort'));
    add('Deploy & connect', 'Confirm', 'deployment management', p('deploymentManagementPort'));
    add('Deploy & connect', 'Confirm', 'forwarder-to-destination transport', p('forwarderToDestinationTransport'));
    add('Deploy & connect', 'Validate', 'destination governance', p('governance'));

    add('Validate & sign off', 'Confirm', 'the health profile', p('health'));
    add('Validate & sign off', 'Confirm', 'runtime-specific health', p('runtimeHealth'));
    add('Validate & sign off', 'Confirm', 'network assurance', p('networkHealth'));
    add('Validate & sign off', 'Confirm', 'failure behaviour', p('failure'));
    add('Validate & sign off', 'Assign', 'operational ownership', p('operationalOwnership'));
    buckets['Validate & sign off'].push('Record the change via TAX-06.03.05 Configuration Change Record before go-live.');

    let index = 0;
    return CHECKLIST_PHASES.filter((name) => buckets[name].length).map((name) => ({
        name,
        items: buckets[name].map((text) => {
            const key = `item-${index}`;
            index += 1;
            return { key, text };
        }),
    }));
}

export function checklistProgress(groups: ChecklistGroup[], state: ChecklistState): ChecklistProgress {
    const total = groups.reduce((sum, g) => sum + g.items.length, 0);
    const done = groups.reduce((sum, g) => sum + g.items.filter((item) => state[item.key]).length, 0);
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
}

/** The checklist as Markdown task lists; `generated` is the export time as shown to the reader. */
export function checklistMarkdown(pattern: AdvisorPattern, groups: ChecklistGroup[], state: ChecklistState, generated: string): string {
    const progress = checklistProgress(groups, state);
    const lines = [
        `# ${pattern.id} — Implementation Checklist`,
        '',
        `- **Pattern:** ${pattern.id} — ${pattern.name}`,
        `- **Generated:** ${generated}`,
        `- **Progress:** ${progress.done} of ${progress.total} items complete (${progress.pct}%)`,
        '',
    ];
    groups.forEach((group) => {
        lines.push(`## ${group.name}`);
        group.items.forEach((item) => lines.push(`- [${state[item.key] ? 'x' : ' '}] ${item.text}`));
        lines.push('');
    });
    return lines.join('\n');
}

/** Upstream's CSV cell for these reports: always quoted; a list is joined with arrows. */
function quotedCell(value: Value | string[]): string {
    const text = Array.isArray(value) ? value.join(' → ') : String(value ?? '');
    return `"${text.replace(/"/g, '""')}"`;
}

const csvLines = (rows: Array<Array<Value | string[]>>) => `${rows.map((row) => row.map(quotedCell).join(',')).join('\r\n')}\r\n`;

export function checklistCsv(groups: ChecklistGroup[], state: ChecklistState): string {
    const rows: Value[][] = [['Phase', 'Item', 'Done']];
    groups.forEach((group) => group.items.forEach((item) => rows.push([group.name, item.text, state[item.key] ? 'Yes' : 'No'])));
    return csvLines(rows);
}

export const checklistFileStem = (patternId: string): string => `${safeFileName(patternId)}-implementation-checklist`;

// ---------------------------------------------------------------------------
// Suggested final pattern

/** The questions as named in the export, with the form control each answers (upstream advisorQuestionFields). */
export const ADVISOR_QUESTION_FIELDS: Array<[keyof AdvisorAnswers, string, string]> = [
    ['destination', 'Final Splunk destination', 'advisorDestination'],
    ['source', 'Source data exposure', 'advisorSource'],
    ['appSupport', 'App or add-on support', 'advisorAppSupport'],
    ['pushCapability', 'HEC push capability', 'advisorPushCapability'],
    ['runtime', 'Custom REST runtime', 'advisorRuntime'],
    ['connectivity', 'Destination connectivity', 'advisorConnectivity'],
    ['collector', 'Preferred collection tier', 'advisorCollector'],
    ['agent', 'Agent installability', 'advisorAgent'],
    ['processing', 'Pre-index processing', 'advisorProcessing'],
    ['latency', 'Delivery behaviour', 'advisorLatency'],
];

/** Flow schema columns in the export (upstream ADVISOR_FLOW_SCHEMA_COLUMNS). */
const FLOW_SCHEMA_COLUMNS: Array<[string, string]> = [
    ['id', 'Flow ID'],
    ['srcComponent', 'Source'],
    ['dstComponent', 'Destination'],
    ['dstPort', 'Port'],
    ['transport', 'Transport'],
    ['appProtocol', 'App Protocol'],
    ['tlsCapability', 'TLS Capability'],
    ['firewallRule', 'Firewall Rule'],
];

export interface FinalPattern {
    id: string;
    name: string;
    basePattern: string;
    confidence: number;
    category: string;
    summary: string;
    sourceMechanism: string;
    collectionTier: string;
    collectorType: Value;
    transport: string;
    processingAndRouting: string;
    destination: string;
    requiredAppOrTA: string;
    appAvailability: Value;
    sourcePushCapability: Value;
    healthProfile: string;
    destinationGovernance: string;
    portFirewallRequirements: string | null;
    authenticationRequirements: string | null;
    sourcePlatformRequirements: string | null;
    architectureFlow: string[];
    reasons: string[];
    haResilience: Value;
    dataIntegrity: Value;
    latencyTier: Value;
    latencyRealtimeClass: string | null;
    latencyRationale: Value;
    replay: Value;
    provenance: Value;
    changeOverTime: Value;
    transportDeliveryPattern: Value;
    transportDeliveryPatternRationale: Value;
    implementationComplexity: { tier: string; score: number; hopCount: number; flowCount: number; hasCustomCode: boolean };
    configFootprint: {
        tier: string;
        score: number | null;
        configLocation: Value;
        dsManageable: Value;
        fleetScope: Value;
        externalConfigRequired: Value;
        oaiNote: string;
    } | null;
    radarProfile: Array<{ axis: string; score: number | null; note: string }> | null;
    implementationRequirements: LabelledValue[];
    securityZoneControls: LabelledValue[] | null;
    flowSchema: Array<Record<string, string>> | null;
    companionPattern: { id: string; name: string } | null;
    processingOverlay: { id: string; name: string; health: string | null } | null;
    designNote: string | null;
    catalogueRecord: Record<string, unknown>;
}

export interface AdvisorAssessment {
    exportType: string;
    schemaVersion: string;
    generatedAt: string;
    answeredQuestions: Array<{ key: string; question: string; value: string; answer: string }>;
    finalPattern: FinalPattern;
    alternatives: Array<{ id: string; name: string; fitPoints: number }>;
}

/** The label of the option chosen for a question (upstream reads it from the form). */
function answerLabel(controlId: string, value: string): string {
    const question = advisorQuestions.find((q) => q.id === controlId);
    return question?.options.find((o) => o.value === value)?.label.trim() ?? '';
}

/** The record behind every final-pattern export (upstream buildAdvisorAssessment). */
export function buildAdvisorAssessment(answers: AdvisorAnswers, rec: AdvisorRecommendation, generatedAt: string): AdvisorAssessment {
    const { pattern } = rec.primary;
    const f = (name: string) => field(pattern, name);
    const req = requirementRecord(pattern.id);
    const catalogueRecord = Object.fromEntries(
        Object.entries(pattern).filter(
            ([key, value]) => !['destinationKey', 'collector', 'flow', 'nodeCode'].includes(key) && value !== '' && value !== null && value !== undefined
        )
    );
    const complexity = implementationComplexityScore(pattern);
    const footprint = (() => {
        if (!f('dsManageable')) return null;
        const score = configFootprintScore(pattern);
        const tier = configFootprintTier(score);
        return {
            tier,
            score,
            configLocation: f('configLocation'),
            dsManageable: f('dsManageable'),
            fleetScope: f('fleetScope'),
            externalConfigRequired: f('externalConfigRequired'),
            oaiNote: CONFIG_FOOTPRINT_OAI_NOTE[tier],
        };
    })();
    const scores = radarAxisScores(pattern);
    const zone = advisorSecurityZoneItems(pattern);
    const flows = flowsForPattern(pattern.id);
    const latencyTier = f('latencyTier');
    return {
        exportType: 'splunk-logging-pattern-advisor-final-result',
        schemaVersion: '2.0',
        generatedAt,
        answeredQuestions: ADVISOR_QUESTION_FIELDS.map(([key, question, id]) => ({ key, question, value: answers[key], answer: answerLabel(id, answers[key]) })),
        finalPattern: {
            id: pattern.id,
            name: pattern.name,
            basePattern: pattern.base,
            confidence: rec.confidence,
            category: pattern.category,
            summary: pattern.summary,
            sourceMechanism: pattern.mechanism,
            collectionTier: pattern.tier,
            collectorType: f('collectorType'),
            transport: pattern.transport,
            processingAndRouting: pattern.processing,
            destination: pattern.destination,
            requiredAppOrTA: pattern.app,
            appAvailability: f('appAvailability'),
            sourcePushCapability: f('pushCapability'),
            healthProfile: pattern.health,
            destinationGovernance: pattern.governance,
            portFirewallRequirements: req?.['Port / firewall requirements'] || null,
            authenticationRequirements: req?.['Authentication requirements'] || null,
            sourcePlatformRequirements: req?.['Source platform requirements'] || null,
            architectureFlow: rec.flow,
            reasons: rec.reasons,
            haResilience: f('haResilience') || null,
            dataIntegrity: f('dataIntegrity') || null,
            latencyTier: latencyTier || null,
            latencyRealtimeClass: LATENCY_REALTIME_CLASS[String(latencyTier)] || null,
            latencyRationale: f('latencyRationale') || null,
            replay: f('replay') || null,
            provenance: f('provenance') || null,
            changeOverTime: f('changeOverTime') || null,
            transportDeliveryPattern: f('transportDeliveryPattern') || null,
            transportDeliveryPatternRationale: f('transportDeliveryPatternRationale') || null,
            implementationComplexity: {
                tier: implementationComplexityTier(complexity.score),
                score: complexity.score,
                hopCount: complexity.hopCount,
                flowCount: complexity.flowCount,
                hasCustomCode: complexity.hasCustomCode,
            },
            configFootprint: footprint,
            radarProfile: radarHasScores(pattern) ? RADAR_AXES.map((axis, i) => ({ axis, score: scores[i], note: radarAxisNote(pattern, i) })) : null,
            implementationRequirements: implementationItems(pattern),
            securityZoneControls: zone.length ? zone : null,
            flowSchema: flows.length ? flows.map((flow) => Object.fromEntries(FLOW_SCHEMA_COLUMNS.map(([key, label]) => [label, flow[key] || '']))) : null,
            companionPattern: rec.companion ? { id: rec.companion.id, name: rec.companion.name } : null,
            processingOverlay: rec.overlay ? { id: rec.overlay.id, name: rec.overlay.name, health: rec.overlay.health || null } : null,
            designNote: rec.warning || null,
            catalogueRecord,
        },
        alternatives: rec.alternatives.map((item) => ({ id: item.pattern.id, name: item.pattern.name, fitPoints: Math.max(0, item.score) })),
    };
}

const markdownCell = (value: Value) =>
    String(value ?? '')
        .replace(/\|/g, '\\|')
        .replace(/\r?\n/g, '<br>');

const complexityBreakdown = (r: FinalPattern) =>
    `${r.implementationComplexity.hopCount} architecture hops, ${r.implementationComplexity.flowCount} network flows${r.implementationComplexity.hasCustomCode ? ', custom code to build and deploy' : ''}`;

const NO_RADAR = "this pattern's HA, integrity, replay, provenance and change-stability properties depend on the specific app, not the architecture.";

export function advisorFinalPatternMarkdown(assessment: AdvisorAssessment): string {
    const r = assessment.finalPattern;
    const latency = r.latencyTier
        ? `${r.latencyTier}${r.latencyRealtimeClass ? ` (${r.latencyRealtimeClass})` : ''}${r.latencyRationale ? ` -- ${r.latencyRationale}` : ''}`
        : 'Not specified';
    const footprint = r.configFootprint
        ? `${r.configFootprint.tier} -- config lives in ${r.configFootprint.configLocation}; Deployment Server manageable: ${r.configFootprint.dsManageable}; fleet scope: ${r.configFootprint.fleetScope}; external configuration required: ${r.configFootprint.externalConfigRequired}. ${r.configFootprint.oaiNote}`
        : 'Not specified';
    const lines = [
        '# Splunk Logging Pattern Advisor — Final Result',
        '',
        `- **Generated:** ${assessment.generatedAt}`,
        `- **Suggested final pattern:** ${r.id} — ${r.name}`,
        `- **Recommendation confidence:** ${r.confidence}%`,
        '',
        '## Answered questions',
        '',
        '| Question | Answer | Stored value |',
        '|---|---|---|',
        ...assessment.answeredQuestions.map((item) => `| ${markdownCell(item.question)} | ${markdownCell(item.answer)} | \`${markdownCell(item.value)}\` |`),
        '',
        '## Suggested final pattern',
        '',
        `- **Pattern ID:** ${r.id}`,
        `- **Pattern name:** ${r.name}`,
        `- **Base pattern:** ${r.basePattern}`,
        `- **Category:** ${r.category}`,
        `- **Source mechanism:** ${r.sourceMechanism}`,
        `- **Collection / execution tier:** ${r.collectionTier}`,
        `- **Collector type:** ${r.collectorType || 'Not specified'}`,
        `- **Transport:** ${r.transport}`,
        `- **Processing / routing:** ${r.processingAndRouting}`,
        `- **Destination:** ${r.destination}`,
        `- **Required app / TA:** ${r.requiredAppOrTA}`,
        `- **App availability:** ${r.appAvailability || 'Not specified'}`,
        `- **Source push capability:** ${r.sourcePushCapability || 'Not specified'}`,
        `- **Health profile:** ${r.healthProfile}`,
        `- **Destination governance:** ${r.destinationGovernance}`,
        `- **Expected latency tier:** ${latency}`,
        `- **Implementation complexity:** ${r.implementationComplexity.tier} (score ${r.implementationComplexity.score}: ${complexityBreakdown(r)})`,
        `- **Configuration footprint:** ${footprint}`,
        `- **Port / firewall requirements:** ${r.portFirewallRequirements || 'Not applicable'}`,
        `- **Authentication requirements:** ${r.authenticationRequirements || 'Not applicable'}`,
        `- **Source platform requirements:** ${r.sourcePlatformRequirements || 'Not applicable'}`,
        '',
        '### Summary',
        '',
        r.summary,
        '',
        '### Architecture flow',
        '',
        r.architectureFlow.join(' → '),
        '',
        '### Why this pattern fits',
        '',
        ...r.reasons.map((reason) => `- ${reason}`),
    ];
    if (r.radarProfile) {
        lines.push('', '### 8-axis pattern profile', '', '| Axis | Score | Notes |', '|---|---|---|');
        r.radarProfile.forEach((item) => lines.push(`| ${markdownCell(item.axis)} | ${item.score} / 5 | ${markdownCell(item.note)} |`));
    } else {
        lines.push('', '### 8-axis pattern profile', '', `Not available -- ${NO_RADAR}`);
    }
    if (r.implementationRequirements.length) {
        lines.push('', '### Implementation and assurance requirements', '');
        r.implementationRequirements.forEach((item) => lines.push(`- **${item.label}:** ${item.value}`));
    }
    if (r.securityZoneControls) {
        lines.push('', '### Security-zone controls', '');
        r.securityZoneControls.forEach((item) => lines.push(`- **${item.label}:** ${item.value}`));
    }
    if (r.flowSchema) {
        const columns = Object.keys(r.flowSchema[0]);
        lines.push('', '### Network flow schema', '', `| ${columns.join(' | ')} |`, `|${columns.map(() => '---').join('|')}|`);
        r.flowSchema.forEach((row) => lines.push(`| ${columns.map((col) => markdownCell(row[col])).join(' | ')} |`));
    }
    if (r.transportDeliveryPattern || r.haResilience || r.dataIntegrity || r.replay || r.provenance || r.changeOverTime) {
        lines.push('', '### Delivery guarantees & operational risk', '');
        if (r.transportDeliveryPattern) {
            lines.push(`- **Transport delivery pattern:** ${r.transportDeliveryPattern}${r.transportDeliveryPatternRationale ? ` -- ${r.transportDeliveryPatternRationale}` : ''}`);
        }
        if (r.haResilience) lines.push(`- **HA / redundancy topology:** ${r.haResilience}`);
        if (r.dataIntegrity) lines.push(`- **Data integrity:** ${r.dataIntegrity}`);
        if (r.replay) lines.push(`- **Replay:** ${r.replay}`);
        if (r.provenance) lines.push(`- **Provenance:** ${r.provenance}`);
        if (r.changeOverTime) lines.push(`- **Change over time:** ${r.changeOverTime}`);
    }
    if (r.companionPattern) lines.push('', `- **Paired source pattern:** ${r.companionPattern.id} — ${r.companionPattern.name}`);
    if (r.processingOverlay) {
        const health = r.processingOverlay.health ? ` (apply the ${r.processingOverlay.health} profile in addition to the primary pattern's checks)` : '';
        lines.push(`- **Processing overlay:** ${r.processingOverlay.id} — ${r.processingOverlay.name}${health}`);
    }
    if (r.designNote) lines.push('', `> **Design note:** ${r.designNote}`);
    lines.push('', '## Closest alternatives', '');
    assessment.alternatives.forEach((item) => lines.push(`- ${item.id} — ${item.name} (${item.fitPoints} fit points)`));
    lines.push('');
    return lines.join('\n');
}

export function advisorFinalPatternCsv(assessment: AdvisorAssessment): string {
    const r = assessment.finalPattern;
    const rows: Array<Array<Value | string[]>> = [['Section', 'Field', 'Value']];
    const add = (section: string, name: string, value: Value | string[]) => rows.push([section, name, value]);
    const footprint = r.configFootprint;
    add('Metadata', 'Generated', assessment.generatedAt);
    add('Metadata', 'Export type', assessment.exportType);
    assessment.answeredQuestions.forEach((item) => add('Answered question', item.question, `${item.answer} [${item.value}]`));
    (
        [
            ['Pattern ID', r.id],
            ['Pattern name', r.name],
            ['Base pattern', r.basePattern],
            ['Confidence', `${r.confidence}%`],
            ['Category', r.category],
            ['Summary', r.summary],
            ['Source mechanism', r.sourceMechanism],
            ['Collection / execution tier', r.collectionTier],
            ['Collector type', r.collectorType],
            ['Transport', r.transport],
            ['Processing / routing', r.processingAndRouting],
            ['Destination', r.destination],
            ['Required app / TA', r.requiredAppOrTA],
            ['App availability', r.appAvailability],
            ['Source push capability', r.sourcePushCapability],
            ['Health profile', r.healthProfile],
            ['Destination governance', r.destinationGovernance],
            ['Expected latency tier', r.latencyTier],
            ['Real-time classification', r.latencyRealtimeClass],
            ['Latency tier rationale', r.latencyRationale],
            ['Implementation complexity', r.implementationComplexity.tier],
            ['Implementation complexity score', r.implementationComplexity.score],
            ['Implementation complexity breakdown', complexityBreakdown(r)],
            ['Configuration footprint', footprint ? footprint.tier : ''],
            ['Configuration footprint: config location', footprint ? footprint.configLocation : ''],
            ['Configuration footprint: Deployment Server manageable', footprint ? footprint.dsManageable : ''],
            ['Configuration footprint: fleet scope', footprint ? footprint.fleetScope : ''],
            ['Configuration footprint: external configuration required', footprint ? footprint.externalConfigRequired : ''],
            ['Configuration footprint: OAI Supportability note', footprint ? footprint.oaiNote : ''],
            ['Port / firewall requirements', r.portFirewallRequirements],
            ['Authentication requirements', r.authenticationRequirements],
            ['Source platform requirements', r.sourcePlatformRequirements],
            ['Architecture flow', r.architectureFlow],
        ] as Array<[string, Value | string[]]>
    ).forEach(([name, value]) => add('Suggested final pattern', name, value));
    r.reasons.forEach((reason, index) => add('Rationale', `Reason ${index + 1}`, reason));
    if (r.radarProfile) {
        r.radarProfile.forEach((item) => add('8-axis pattern profile', item.axis, `${item.score} / 5 -- ${item.note}`));
    } else {
        add('8-axis pattern profile', 'Not available', `This ${NO_RADAR.slice('this '.length)}`);
    }
    r.implementationRequirements.forEach((item) => add('Implementation requirement', item.label, item.value));
    r.securityZoneControls?.forEach((item) => add('Security-zone controls', item.label, item.value));
    r.flowSchema?.forEach((row, index) => Object.entries(row).forEach(([col, value]) => add('Network flow schema', `Flow ${index + 1}: ${col}`, value)));
    const risk = 'Delivery guarantees & operational risk';
    if (r.transportDeliveryPattern) add(risk, 'Transport delivery pattern', r.transportDeliveryPattern);
    if (r.transportDeliveryPatternRationale) add(risk, 'Transport delivery pattern rationale', r.transportDeliveryPatternRationale);
    if (r.haResilience) add(risk, 'HA / redundancy topology', r.haResilience);
    if (r.dataIntegrity) add(risk, 'Data integrity', r.dataIntegrity);
    if (r.replay) add(risk, 'Replay', r.replay);
    if (r.provenance) add(risk, 'Provenance', r.provenance);
    if (r.changeOverTime) add(risk, 'Change over time', r.changeOverTime);
    if (r.companionPattern) add('Related pattern', 'Paired source pattern', `${r.companionPattern.id} — ${r.companionPattern.name}`);
    if (r.processingOverlay) add('Related pattern', 'Processing overlay', `${r.processingOverlay.id} — ${r.processingOverlay.name}`);
    if (r.processingOverlay?.health) add('Related pattern', 'Processing overlay: additional health profile', r.processingOverlay.health);
    if (r.designNote) add('Design', 'Design note', r.designNote);
    assessment.alternatives.forEach((item, index) => add('Alternative', `Alternative ${index + 1}`, `${item.id} — ${item.name} (${item.fitPoints} fit points)`));
    return csvLines(rows);
}

// ---------------------------------------------------------------------------
// Standalone HTML report

const escapeHtml = (value: Value) =>
    String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');

/** Badge keys for the report's tier colours (upstream LOGGING_PATTERN_*_KEYS). */
const LATENCY_KEYS: Record<string, string> = {
    Immediate: 'immediate',
    Critical: 'critical',
    High: 'high',
    Standard: 'standard',
    Delayed: 'delayed',
    'Batch/Historical': 'batch',
    Varies: 'varies',
};
const COMPLEXITY_KEYS: Record<string, string> = { Low: 'low', Moderate: 'moderate', High: 'high', 'Very high': 'very-high' };
const FOOTPRINT_KEYS: Record<string, string> = { Low: 'low', Moderate: 'moderate', High: 'high', 'Very high': 'very-high', Varies: 'varies' };
const DELIVERY_PATTERN_KEYS: Record<string, string> = {
    'Event-Driven Delivery': 'event-driven',
    'Managed Retrieval or Polling': 'polling',
    'Local Buffering and Store-and-Forward': 'buffering',
    'Direct Point-to-Point Integration': 'point-to-point',
    Varies: 'varies',
    'Not directly applicable': 'na',
};

/** A point on a radar axis (upstream calculatorRadarPoint): 0-100 along axis `index` of `count`. */
function radarPoint(score: number, index: number, count: number, radius: number, center: number) {
    const angle = ((-90 + (index * 360) / count) * Math.PI) / 180;
    const scaledRadius = (radius * Math.max(0, Math.min(100, Number(score) || 0))) / 100;
    return { x: center + scaledRadius * Math.cos(angle), y: center + scaledRadius * Math.sin(angle) };
}

/** The 8-axis radar as SVG markup for the report (upstream radarSvgMarkup). */
function radarSvgMarkup(axes: string[], scores: Array<number | null>, patternId: string): string {
    const count = axes.length;
    const size = 340;
    const center = 170;
    const radius = 118;
    const xy = (point: { x: number; y: number }) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`;
    const gridHtml = [20, 40, 60, 80, 100]
        .map((level) => `<polygon class="calc-radar-grid" points="${axes.map((_, index) => xy(radarPoint(level, index, count, radius, center))).join(' ')}"></polygon>`)
        .join('');
    const axisHtml = axes
        .map((label, index) => {
            const end = radarPoint(100, index, count, radius, center);
            const labelPoint = radarPoint(124, index, count, radius, center);
            return `<line class="calc-radar-axis" x1="${center}" y1="${center}" x2="${end.x.toFixed(1)}" y2="${end.y.toFixed(1)}"></line><text class="calc-radar-label" x="${labelPoint.x.toFixed(1)}" y="${labelPoint.y.toFixed(1)}" text-anchor="middle" dominant-baseline="middle">${escapeHtml(label)}</text>`;
        })
        .join('');
    const shapePoints = scores.map((score, index) => xy(radarPoint(Number(score) * 20, index, count, radius, center))).join(' ');
    const pointHtml = scores
        .map((score, index) => {
            const point = radarPoint(Number(score) * 20, index, count, radius, center);
            return `<circle class="calc-radar-point" cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="4"><title>${escapeHtml(axes[index])}: ${score} / 5</title></circle>`;
        })
        .join('');
    return `<svg class="calc-radar-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="${escapeHtml(patternId)} 8-axis radar diagram">
        ${gridHtml}
        ${axisHtml}
        <polygon class="calc-radar-shape" points="${shapePoints}"></polygon>
        ${pointHtml}
      </svg>`;
}

/** The report's stylesheet, as upstream's (light colours, for printing and sharing). */
const REPORT_CSS = [
    'body{margin:0;background:#f8fafc;color:#0f172a;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-size:14px;line-height:1.55}',
    'main{width:calc(100% - 64px);margin:32px auto}',
    '.hero{padding:28px;border-radius:18px;background:linear-gradient(135deg,#1b4332,#2f855a 58%,#2f75b5);color:#fff}',
    '.hero p{margin:8px 0 0;opacity:.9;font-size:14px}',
    '.id{display:inline-block;padding:5px 9px;border-radius:8px;background:rgba(255,255,255,.16);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;font-weight:800}',
    '.card{margin-top:18px;padding:22px;border:1px solid #e2e8f0;border-radius:14px;background:#fff;box-shadow:0 8px 24px rgba(15,23,42,.06)}',
    'h1{margin:8px 0 0;font-size:26px}',
    'h2{margin:26px 0 10px;font-size:18px}',
    'h3{margin:18px 0 8px;font-size:15px}',
    '.zone-block-head h2{margin:0;font-size:17px}',
    '.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px}',
    '.item,.req{padding:12px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc}',
    '.item span{display:block;color:#64748b;font-size:11px;font-weight:800;letter-spacing:.03em;text-transform:uppercase}',
    '.item strong{display:block;margin-top:4px;font-size:13.5px}',
    '.requirements{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:9px}',
    '.flow{display:flex;gap:8px;align-items:center;overflow:auto;flex-wrap:wrap;margin-top:19px}',
    '.step{min-width:130px;padding:11px;border:1px solid #bbf7d0;border-radius:10px;background:#f0fdf4;color:#166534;text-align:center;font-weight:800;font-size:13px}',
    '.arrow{color:#64748b;font-weight:900}',
    'table{width:100%;border-collapse:collapse;font-size:12.5px;line-height:1.55}',
    'th,td{padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top}',
    'th{background:#f8fafc;color:#0f172a;font-size:11px;font-weight:800;letter-spacing:.03em;text-transform:uppercase}',
    'tbody tr:last-child td{border-bottom:0}',
    'td code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;color:#475569;background:#f1f5f9;padding:2px 5px;border-radius:5px}',
    '.req strong{font-size:13.5px}',
    '.req p{margin:5px 0 0;font-size:13px}',
    '.note{padding:13px;border:1px solid #fde68a;border-radius:10px;background:#fffbeb;color:#92400e;font-size:13px}',
    '.meta{color:#64748b;font-size:12px}',
    'ul{font-size:13.5px}',
    '.calc-radar-panel{display:grid;grid-template-columns:minmax(220px,300px) minmax(0,1fr);gap:16px;align-items:center;margin-top:8px;padding:12px;border:1px solid #e2e8f0;border-radius:13px;background:#f8fafc}',
    '.radar-svg-wrap{display:flex;justify-content:center}',
    '.calc-radar-svg{width:100%;max-width:300px;height:auto;display:block}',
    '.calc-radar-shape{fill:rgba(37,99,235,.18);stroke:#2563eb;stroke-width:2.5}',
    '.calc-radar-grid{fill:none;stroke:#cbd5e1;stroke-width:1}',
    '.calc-radar-axis{stroke:#e2e8f0;stroke-width:1}',
    '.calc-radar-point{fill:#1d4ed8;stroke:#fff;stroke-width:2}',
    '.calc-radar-label{fill:#334155;font-size:9px;font-weight:800}',
    '.advisor-latency-badge,.advisor-tdp-badge,.advisor-complexity-badge,.advisor-footprint-badge{display:inline-block;margin-right:7px;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:.01em;white-space:nowrap;vertical-align:middle;border:1px solid transparent}',
    '.advisor-latency-class{display:inline-block;margin-right:5px;color:#64748b;font-size:11.5px;font-weight:700;font-style:italic;vertical-align:middle}',
    '.advisor-latency-badge[data-tier="immediate"]{background:#d1fae5;color:#065f46;border-color:#6ee7b7}',
    '.advisor-latency-badge[data-tier="critical"],.advisor-tdp-badge[data-tdp="event-driven"],.advisor-complexity-badge[data-tier="low"],.advisor-footprint-badge[data-tier="low"]{background:#dcfce7;color:#15803d;border-color:#86efac}',
    '.advisor-latency-badge[data-tier="high"],.advisor-tdp-badge[data-tdp="polling"],.advisor-complexity-badge[data-tier="moderate"],.advisor-footprint-badge[data-tier="moderate"]{background:#dbeafe;color:#1d4ed8;border-color:#93c5fd}',
    '.advisor-latency-badge[data-tier="standard"],.advisor-tdp-badge[data-tdp="buffering"],.advisor-complexity-badge[data-tier="high"],.advisor-footprint-badge[data-tier="high"]{background:#fef3c7;color:#b45309;border-color:#fcd34d}',
    '.advisor-latency-badge[data-tier="delayed"],.advisor-tdp-badge[data-tdp="point-to-point"]{background:#ffedd5;color:#c2410c;border-color:#fdba74}',
    '.advisor-latency-badge[data-tier="batch"],.advisor-tdp-badge[data-tdp="na"]{background:#f1f5f9;color:#475569;border-color:#cbd5e1}',
    '.advisor-latency-badge[data-tier="varies"],.advisor-tdp-badge[data-tdp="varies"],.advisor-footprint-badge[data-tier="varies"]{background:#f8fafc;color:#64748b;border-color:#cbd5e1;border-style:dashed}',
    '.advisor-complexity-badge[data-tier="very-high"],.advisor-footprint-badge[data-tier="very-high"]{background:#fee2e2;color:#b91c1c;border-color:#fca5a5}',
    '.zone-block{margin-top:22px;padding:18px 20px 20px;border-radius:14px;border:1px solid}',
    '.zone-block .requirements{margin-top:2px}',
    '.zone-block .req{background:#fff}',
    '.zone-block-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:9px;margin-bottom:2px}',
    '.zone-block-meta{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;opacity:.7}',
    '.zone-violet{background:#faf5ff;border-color:#c4b5fd}',
    '.zone-violet h2,.zone-violet h3{color:#6d28d9}',
    '.zone-blue{background:#eff6ff;border-color:#bfdbfe}',
    '.zone-blue h2,.zone-blue h3{color:#1d4ed8}',
    '@media(max-width:700px){.grid{grid-template-columns:1fr}',
    '.requirements{grid-template-columns:1fr}',
    '.flow{flex-direction:column;align-items:stretch}',
    '.step{min-width:0}',
    '.arrow{transform:rotate(90deg);text-align:center}',
    '.calc-radar-panel{grid-template-columns:1fr}',
    '}',
].join('');

/** The final pattern as a self-contained HTML page (no scripts, no external resources). */
export function advisorFinalPatternHtml(assessment: AdvisorAssessment): string {
    const r = assessment.finalPattern;
    const questionRows = assessment.answeredQuestions
        .map((item) => `<tr><td>${escapeHtml(item.question)}</td><td>${escapeHtml(item.answer)}</td><td><code>${escapeHtml(item.value)}</code></td></tr>`)
        .join('');
    const latencyBadge = r.latencyTier
        ? `<span class="advisor-latency-badge" data-tier="${escapeHtml(LATENCY_KEYS[String(r.latencyTier)] || '')}">${escapeHtml(r.latencyTier)}</span>`
        : '';
    const complexityBadge = `<span class="advisor-complexity-badge" data-tier="${escapeHtml(COMPLEXITY_KEYS[r.implementationComplexity.tier] || '')}">${escapeHtml(r.implementationComplexity.tier)}</span>`;
    const footprintBadge = r.configFootprint
        ? `<span class="advisor-footprint-badge" data-tier="${escapeHtml(FOOTPRINT_KEYS[r.configFootprint.tier] || '')}">${escapeHtml(r.configFootprint.tier)}</span>`
        : '';
    const latencyValue = r.latencyTier
        ? `${latencyBadge}${r.latencyRealtimeClass ? ` <span class="advisor-latency-class">(${escapeHtml(r.latencyRealtimeClass)})</span>` : ''}${r.latencyRationale ? ` ${escapeHtml(r.latencyRationale)}` : ''}`
        : '';
    const footprintValue = r.configFootprint
        ? `${footprintBadge} config lives in ${escapeHtml(r.configFootprint.configLocation)}; Deployment Server manageable: ${escapeHtml(r.configFootprint.dsManageable)}; fleet scope: ${escapeHtml(r.configFootprint.fleetScope)}; external configuration required: ${escapeHtml(r.configFootprint.externalConfigRequired)}. ${escapeHtml(r.configFootprint.oaiNote)}`
        : '';
    const infoRows = (
        [
            ['Pattern ID', escapeHtml(r.id)],
            ['Pattern name', escapeHtml(r.name)],
            ['Base pattern', escapeHtml(r.basePattern)],
            ['Confidence', `${r.confidence}%`],
            ['Category', escapeHtml(r.category)],
            ['Source mechanism', escapeHtml(r.sourceMechanism)],
            ['Collection / execution tier', escapeHtml(r.collectionTier)],
            ['Collector type', escapeHtml(r.collectorType)],
            ['Transport', escapeHtml(r.transport)],
            ['Processing / routing', escapeHtml(r.processingAndRouting)],
            ['Destination', escapeHtml(r.destination)],
            ['Required app / TA', escapeHtml(r.requiredAppOrTA)],
            ['App availability', escapeHtml(r.appAvailability)],
            ['Source push capability', escapeHtml(r.sourcePushCapability)],
            ['Health profile', escapeHtml(r.healthProfile)],
            ['Destination governance', escapeHtml(r.destinationGovernance)],
            ['Expected latency tier', latencyValue],
            ['Implementation complexity', `${complexityBadge} (${complexityBreakdown(r)})`],
            ['Configuration footprint', footprintValue],
            ['Port / firewall requirements', escapeHtml(r.portFirewallRequirements)],
            ['Authentication requirements', escapeHtml(r.authenticationRequirements)],
            ['Source platform requirements', escapeHtml(r.sourcePlatformRequirements)],
        ] as Array<[string, string]>
    )
        .filter(([, value]) => value)
        .map(([label, value]) => `<div class="item"><span>${escapeHtml(label)}</span><strong>${value}</strong></div>`)
        .join('');
    const requirementCards = (items: LabelledValue[]) =>
        `<div class="requirements">${items.map((item) => `<div class="req"><strong>${escapeHtml(item.label)}</strong><p>${escapeHtml(item.value)}</p></div>`).join('')}</div>`;
    const requirements = r.implementationRequirements.length
        ? `<h3>Implementation and assurance requirements</h3>${requirementCards(r.implementationRequirements)}`
        : '';
    const flowSchema = (() => {
        if (!r.flowSchema) return '';
        const columns = Object.keys(r.flowSchema[0]);
        const head = columns.map((col) => `<th>${escapeHtml(col)}</th>`).join('');
        const body = r.flowSchema.map((row) => `<tr>${columns.map((col) => `<td>${escapeHtml(row[col])}</td>`).join('')}</tr>`).join('');
        return `<h3>Network flow schema</h3><div style="overflow:auto"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
    })();
    const implementationZone =
        requirements || flowSchema
            ? `<div class="zone-block zone-blue"><div class="zone-block-head"><h2>Implementation</h2><span class="zone-block-meta">prerequisites &amp; network flow schema</span></div>${requirements}${flowSchema}</div>`
            : '';
    const securityZone = r.securityZoneControls ? `<h3>Security-zone controls</h3>${requirementCards(r.securityZoneControls)}` : '';
    const deliveryKey = r.transportDeliveryPattern ? DELIVERY_PATTERN_KEYS[String(r.transportDeliveryPattern)] || '' : '';
    const resilienceItems = [
        r.transportDeliveryPattern
            ? [
                'Transport delivery pattern',
                `<span class="advisor-tdp-badge" data-tdp="${escapeHtml(deliveryKey)}">${escapeHtml(r.transportDeliveryPattern)}</span>${r.transportDeliveryPatternRationale ? ` ${escapeHtml(r.transportDeliveryPatternRationale)}` : ''}`,
            ]
            : null,
        r.haResilience ? ['HA / redundancy topology', escapeHtml(r.haResilience)] : null,
        r.dataIntegrity ? ['Data integrity', escapeHtml(r.dataIntegrity)] : null,
        r.replay ? ['Replay', escapeHtml(r.replay)] : null,
        r.provenance ? ['Provenance', escapeHtml(r.provenance)] : null,
        r.changeOverTime ? ['Change over time', escapeHtml(r.changeOverTime)] : null,
    ].filter((item): item is string[] => Boolean(item));
    const resilience = resilienceItems.length
        ? `<h3>Delivery guarantees &amp; operational risk</h3><div class="requirements">${resilienceItems.map(([label, value]) => `<div class="req"><strong>${escapeHtml(label)}</strong><p>${value}</p></div>`).join('')}</div>`
        : '';
    const overlayHealth = r.processingOverlay?.health
        ? ` (apply the ${escapeHtml(r.processingOverlay.health)} profile in addition to the primary pattern's checks)`
        : '';
    const related = [
        r.companionPattern ? `<li><strong>Paired source pattern:</strong> ${escapeHtml(r.companionPattern.id)} — ${escapeHtml(r.companionPattern.name)}</li>` : '',
        r.processingOverlay ? `<li><strong>Processing overlay:</strong> ${escapeHtml(r.processingOverlay.id)} — ${escapeHtml(r.processingOverlay.name)}${overlayHealth}</li>` : '',
    ]
        .filter(Boolean)
        .join('');
    const relatedSection = related ? `<h3>Related governed patterns</h3><ul>${related}</ul>` : '';
    const architectureZone =
        securityZone || resilience || relatedSection
            ? `<div class="zone-block zone-violet"><div class="zone-block-head"><h2>Architecture &amp; operations detail</h2><span class="zone-block-meta">security zone, delivery guarantees &amp; related patterns</span></div>${securityZone}${resilience}${relatedSection}</div>`
            : '';
    const radarSection = r.radarProfile
        ? `<h2>8-axis pattern profile</h2><div class="calc-radar-panel"><div class="radar-svg-wrap">${radarSvgMarkup(
            r.radarProfile.map((item) => item.axis),
            r.radarProfile.map((item) => item.score),
            r.id
        )}</div><div style="overflow:auto"><table><thead><tr><th>Axis</th><th>Score</th><th>Notes</th></tr></thead><tbody>${r.radarProfile
            .map((item) => `<tr><td>${escapeHtml(item.axis)}</td><td>${item.score} / 5</td><td>${escapeHtml(item.note)}</td></tr>`)
            .join('')}</tbody></table></div></div>`
        : `<h2>8-axis pattern profile</h2><p>Not available -- ${NO_RADAR}</p>`;
    const flowSteps = r.architectureFlow.map((step, index) => `${index ? '<span class="arrow">→</span>' : ''}<span class="step">${escapeHtml(step)}</span>`).join('');
    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(r.id)} — ${escapeHtml(r.name)}</title>
<style>
${REPORT_CSS}
</style></head><body><main>
<section class="hero"><span class="id">${escapeHtml(r.id)}</span><h1>${escapeHtml(r.name)}</h1><p>Suggested final logging pattern · ${r.confidence}% confidence</p></section>
<section class="card"><p>${escapeHtml(r.summary)}</p><div class="grid">${infoRows}</div>
<h2>Architecture flow</h2><div class="flow">${flowSteps}</div>
<h2>Why this pattern fits</h2><ul>${r.reasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join('')}</ul>
${radarSection}
${architectureZone}
${implementationZone}
${r.designNote ? `<h2>Design note</h2><div class="note">${escapeHtml(r.designNote)}</div>` : ''}
<h2>Answered questions</h2><div style="overflow:auto"><table><thead><tr><th>Question</th><th>Answer</th><th>Stored value</th></tr></thead><tbody>${questionRows}</tbody></table></div>
<h2>Closest alternatives</h2><ul>${assessment.alternatives.map((item) => `<li>${escapeHtml(item.id)} — ${escapeHtml(item.name)} (${item.fitPoints} fit points)</li>`).join('')}</ul>
<p class="meta">Generated ${escapeHtml(assessment.generatedAt)} · Splunk Logging Pattern Advisor</p>
</section></main></body></html>`;
}

export type FinalExportFormat = 'markdown' | 'html' | 'json' | 'csv';

export const FINAL_EXPORT_FORMATS: Array<{ value: FinalExportFormat; label: string }> = [
    { value: 'markdown', label: 'Markdown report' },
    { value: 'html', label: 'Standalone HTML report' },
    { value: 'json', label: 'JSON record' },
    { value: 'csv', label: 'CSV field list' },
];

/** File name, MIME type and content for a final-pattern export (upstream exportAdvisorFinalPattern). */
export function finalPatternExport(assessment: AdvisorAssessment, format: FinalExportFormat): { fileName: string; mimeType: string; content: string } {
    const stem = `splunk-logging-pattern-final-${safeFileName(assessment.finalPattern.id)}-${assessment.generatedAt.slice(0, 10)}`;
    if (format === 'json') return { fileName: `${stem}.json`, mimeType: 'application/json;charset=utf-8', content: `${JSON.stringify(assessment, null, 2)}\n` };
    if (format === 'csv') return { fileName: `${stem}.csv`, mimeType: 'text/csv;charset=utf-8', content: advisorFinalPatternCsv(assessment) };
    if (format === 'html') return { fileName: `${stem}.html`, mimeType: 'text/html;charset=utf-8', content: advisorFinalPatternHtml(assessment) };
    return { fileName: `${stem}.md`, mimeType: 'text/markdown;charset=utf-8', content: advisorFinalPatternMarkdown(assessment) };
}
