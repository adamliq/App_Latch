/**
 * The logging pattern advisor: scores every destination-specific logging
 * pattern against ten answers about the source, its supportability, runtime,
 * destination and network boundary. Ported from the upstream tool
 * (scoreLoggingPatterns, confidenceFor, findCompanionPattern,
 * findProcessingOverlay, resultWarning, implementationItems,
 * advisorSecurityZoneItems); src/services/advisorService.test.ts compares the
 * results with the upstream functions on 150 answer sets.
 */
import advisorJson from '../data/generated/advisor.json';
import { flowsForPattern } from './portsMatrixService';

export interface AdvisorPattern {
    id: string;
    base: string;
    name: string;
    category: string;
    mechanism: string;
    tier: string;
    collector: string;
    transport: string;
    processing: string;
    destination: string;
    destinationKey: string;
    app: string;
    runtime: string;
    health: string;
    governance: string;
    summary: string;
    flow: string[];
    nodeCode?: string;
    [field: string]: unknown;
}

export interface AdvisorQuestion {
    id: string;
    label: string;
    help?: string;
    options: Array<{ value: string; label: string }>;
}

interface AdvisorData {
    questions: AdvisorQuestion[];
    catalogue: AdvisorPattern[];
    sourcePatternMap: Record<string, string[]>;
    baseSourceLabels: Record<string, string>;
}

const data = advisorJson as unknown as AdvisorData;

export const advisorQuestions = data.questions;
export const advisorCatalogue = data.catalogue;
export const {baseSourceLabels} = data;

export interface AdvisorAnswers {
    destination: string;
    source: string;
    appSupport: string;
    pushCapability: string;
    runtime: string;
    connectivity: string;
    collector: string;
    agent: string;
    processing: string;
    latency: string;
}

/** Form control id -> answer key (the upstream form's ids). */
export const ANSWER_KEYS: Record<string, keyof AdvisorAnswers> = {
    advisorDestination: 'destination',
    advisorSource: 'source',
    advisorAppSupport: 'appSupport',
    advisorPushCapability: 'pushCapability',
    advisorRuntime: 'runtime',
    advisorConnectivity: 'connectivity',
    advisorCollector: 'collector',
    advisorAgent: 'agent',
    advisorProcessing: 'processing',
    advisorLatency: 'latency',
};

/** The form's initial answers: each question's first option, as in the upstream form. */
export const DEFAULT_ANSWERS = Object.fromEntries(
    advisorQuestions.map((q) => [ANSWER_KEYS[q.id], q.options[0]?.value ?? ''])
) as unknown as AdvisorAnswers;

const destinationLabel = (key: string) => (key === 'cloud' ? 'Splunk Cloud' : 'Splunk on-premises');
const str = (value: unknown) => (typeof value === 'string' ? value : '');

function runtimeMatches(pattern: AdvisorPattern, runtime: string): boolean {
    if (pattern.base !== 'LP-017') return false;
    const text = `${pattern.runtime} ${pattern.id}`.toLowerCase();
    if (runtime === 'azure_function') return text.includes('azure function') || pattern.id.includes('AZF');
    if (runtime === 'aws_lambda') return text.includes('lambda') || pattern.id.includes('LMB');
    if (runtime === 'onprem_script') return text.includes('python') || text.includes('powershell') || pattern.id.includes('OPS');
    return false;
}

const REALTIME_BASES = ['LP-001', 'LP-002', 'LP-003', 'LP-004', 'LP-006', 'LP-010', 'LP-011', 'LP-012', 'LP-013', 'LP-014', 'LP-015', 'LP-016', 'LP-018'];
const SCHEDULED_BASES = ['LP-005', 'LP-006', 'LP-007', 'LP-008', 'LP-011', 'LP-012', 'LP-014', 'LP-017'];

function latencyFits(base: string, latency: string): boolean {
    if (latency === 'searchtime') return base === 'LP-009';
    return (latency === 'realtime' ? REALTIME_BASES : SCHEDULED_BASES).includes(base);
}

export interface ScoredPattern {
    pattern: AdvisorPattern;
    score: number;
    reasons: string[];
    index: number;
}

/** Every pattern scored for the answers, best first (ties keep catalogue order). */
export function scoreLoggingPatterns(answers: AdvisorAnswers, companionMode = false): ScoredPattern[] {
    const a = answers;
    const targetBases = data.sourcePatternMap[a.source] || [];
    return advisorCatalogue
        .map((pattern, index) => {
            let score = 0;
            const reasons: string[] = [];
            const { base } = pattern;
            const add = (points: number, reason?: string) => {
                score += points;
                if (reason) reasons.push(reason);
            };

            if (pattern.destinationKey === a.destination) add(76, `The pattern terminates at ${destinationLabel(a.destination)}.`);
            else add(-260);

            if (targetBases.includes(base)) add(108, 'Its source mechanism matches how the data is exposed.');

            if (a.source === 'syslog') {
                if (base === 'LP-002') {
                    add(
                        a.collector === 'auto' ? 26 : 10,
                        a.collector === 'auto'
                            ? 'SC4S is the default governed syslog tier when no existing syslog-server file workflow is mandated.'
                            : undefined
                    );
                }
                if (base === 'LP-003' && a.collector === 'hf') add(42, 'The selected Heavy Forwarder tier matches the direct syslog-via-HF pattern.');
                if (base === 'LP-018' && a.collector === 'syslog_forwarder') {
                    add(128, 'The selected tier matches a standard syslog server that writes files for Universal or Heavy Forwarder collection.');
                }
            }

            if (a.source === 'syslog_server_files') {
                if (base === 'LP-018') {
                    add(210, 'The source sends syslog to rsyslog or syslog-ng, which writes controlled files monitored by a Splunk forwarder.');
                } else if (['LP-002', 'LP-003'].includes(base)) add(-85);
            }

            if (a.source === 'app_push' && base === 'LP-004') add(74);
            if (a.source === 'rest_api' && base === 'LP-005') add(86);
            if (a.source === 'rest_poll' && base === 'LP-017') add(116, 'The source must be polled through its REST API and delivered onward to HEC.');

            if (a.source === 'hec_push') {
                if (base === 'LP-016' && a.destination === 'cloud' && a.connectivity === 'direct') {
                    add(240, 'The source can push directly to the Splunk Cloud HEC endpoint without an intermediary.');
                }
                if (base === 'LP-015' && ['blocked', 'mandated_hf', 'prefer_hf'].includes(a.connectivity)) {
                    add(
                        a.connectivity === 'prefer_hf' ? 180 : 245,
                        'A Heavy Forwarder HEC collector provides the governed source-zone to destination-zone handoff.'
                    );
                }
                if (base === 'LP-004' && a.destination === 'onprem' && a.connectivity === 'direct') {
                    add(145, 'A direct on-premises HEC receiver is available without an intermediary requirement.');
                }
            }

            if (a.collector === pattern.collector) add(42, `The selected collection tier matches ${pattern.tier}.`);
            else if (a.collector !== 'auto') add(-18);

            if (!companionMode) {
                if (['blocked', 'mandated_hf'].includes(a.connectivity)) {
                    if (a.source === 'hec_push') {
                        if (base === 'LP-015') add(120);
                        if (base === 'LP-014') add(38);
                    } else if (a.source === 'rest_poll') {
                        if (base === 'LP-017') add(48, 'The script runtime can be placed on an approved network path between the API and HEC endpoint.');
                        if (base === 'LP-014') add(22);
                    } else if (a.source === 'syslog_server_files') {
                        if (base === 'LP-018') {
                            add(
                                a.connectivity === 'mandated_hf' ? 175 : 155,
                                'The local syslog server and forwarder provide the approved controlled path across the network boundary.'
                            );
                        }
                        if (base === 'LP-014') add(18);
                    } else if (base === 'LP-014') {
                        add(
                            a.connectivity === 'mandated_hf' ? 210 : 190,
                            a.connectivity === 'mandated_hf'
                                ? 'Policy mandates an approved Heavy Forwarder intermediary across the security boundary.'
                                : 'A Heavy Forwarder intermediary resolves firewall, routing or security-zone restrictions.'
                        );
                    }
                } else if (a.connectivity === 'prefer_hf') {
                    if (a.source === 'hec_push' && base === 'LP-015') add(92);
                    else if (a.source === 'syslog_server_files' && base === 'LP-018') add(95);
                    else if (base === 'LP-014') add(118);
                } else if (a.connectivity === 'direct') {
                    if (base === 'LP-014') add(-235);
                    if (base === 'LP-015') add(-80);
                }
            } else if (base === 'LP-014') add(-320);

            if (a.appSupport === 'vendor_supported') {
                if (base === 'LP-005') add(150, 'A supported vendor REST add-on or modular input is available, avoiding custom polling code.');
                if (['LP-015', 'LP-016', 'LP-017'].includes(base)) add(-70);
            } else if (a.appSupport === 'cloud_supported') {
                if (base === 'LP-011') add(185, 'The required input is supported for execution as a Splunk Cloud app or add-on.');
                if (['LP-005', 'LP-012', 'LP-017'].includes(base)) add(-30);
            } else if (a.appSupport === 'onprem_only') {
                if (base === 'LP-012') add(190, 'The app or add-on must execute on an on-premises Heavy Forwarder or IDM tier.');
                if (base === 'LP-014') add(28);
                if (base === 'LP-011') add(-90);
            } else if (a.appSupport === 'no_supported') {
                if (['LP-015', 'LP-016', 'LP-017'].includes(base)) add(78);
                if (['LP-011', 'LP-012'].includes(base)) add(-95);
            } else if (a.appSupport === 'none_required') {
                if (['LP-011', 'LP-012', 'LP-005'].includes(base)) add(-48);
            }

            if (a.pushCapability === 'yes') {
                if (['LP-004', 'LP-015', 'LP-016'].includes(base)) add(70);
                if (base === 'LP-017') add(-155);
            } else if (a.pushCapability === 'no') {
                if (base === 'LP-017') add(135, 'The source cannot push to HEC and must be polled through its REST API.');
                if (['LP-004', 'LP-015', 'LP-016'].includes(base)) add(-130);
            }

            if (a.runtime !== 'auto' && a.runtime !== 'not_custom') {
                if (runtimeMatches(pattern, a.runtime)) add(190, `The selected custom execution runtime matches ${pattern.runtime}.`);
                else if (base === 'LP-017') add(-125);
            }
            if (a.runtime === 'not_custom' && base === 'LP-017') add(-230);
            if (a.runtime === 'auto' && base === 'LP-017' && pattern.id.includes('AZF')) add(8);

            if (a.source === 'host_files' && base === 'LP-001') {
                if (a.agent === 'yes') add(28, 'A Universal Forwarder can be installed and managed on the source host.');
                else if (a.agent === 'no') add(-110);
            }
            if (a.source === 'syslog_server_files' && base === 'LP-018') {
                if (a.agent === 'yes') add(48, 'A Splunk forwarder can be installed and managed on the designated syslog server.');
                else if (a.agent === 'no') add(-180);
            }

            if (a.processing === 'required') {
                if (base === 'LP-010' && a.source === 'existing_stream') add(82, 'Filtering, masking, splitting or routing is the primary purpose of the feed.');
                else if (['LP-014', 'LP-015', 'LP-017', 'LP-018'].includes(base)) add(16);
            } else if (a.processing === 'optional' && base === 'LP-010' && a.source === 'existing_stream') add(26);

            if (latencyFits(base, a.latency)) {
                add(
                    a.latency === 'searchtime' ? 64 : 20,
                    `The pattern supports the required ${a.latency === 'searchtime' ? 'search-time' : a.latency} delivery behaviour.`
                );
            } else if (a.latency === 'searchtime') add(-82);
            else add(-10);

            if (a.source === 'cloud_app' && base === 'LP-011') add(42);
            if (a.source === 'onprem_app' && base === 'LP-012') add(42);
            if (a.source === 'stream_capture' && base === 'LP-013') add(36);

            return { pattern, score, reasons, index };
        })
        .sort((x, y) => y.score - x.score || x.index - y.index);
}

export function confidenceFor(scored: ScoredPattern[]): number {
    const top = scored[0] ? scored[0].score : 0;
    const next = scored[1] ? scored[1].score : 0;
    const margin = Math.max(0, top - next);
    return Math.max(68, Math.min(98, Math.round(74 + Math.min(20, margin * 0.34) + (top >= 220 ? 4 : 0))));
}

/** For an LP-014 (Heavy Forwarder boundary) result, the source-side pattern paired with it. */
export function findCompanionPattern(answers: AdvisorAnswers, primary: AdvisorPattern): AdvisorPattern | null {
    if (primary.base !== 'LP-014') return null;
    return (
        scoreLoggingPatterns({ ...answers, connectivity: 'direct' }, true).find(
            (item) => item.pattern.base !== 'LP-014' && item.pattern.destinationKey === answers.destination
        )?.pattern || null
    );
}

/** The LP-010 processing overlay, when pre-index processing is wanted. */
export function findProcessingOverlay(answers: AdvisorAnswers, primary: AdvisorPattern): AdvisorPattern | null {
    if (answers.processing === 'none' || primary.base === 'LP-010') return null;
    const overlayId = answers.destination === 'cloud' ? 'LP-010-SC' : 'LP-010-OP';
    return advisorCatalogue.find((pattern) => pattern.id === overlayId) || null;
}

export function resultWarning(answers: AdvisorAnswers, primary: AdvisorPattern): string {
    const a = answers;
    if (a.source === 'host_files' && a.agent === 'no') {
        return 'No governed direct-file pattern avoids an on-host agent. Confirm whether the platform can emit syslog, expose an API or stage files on an approved collector.';
    }
    if (a.source === 'syslog_server_files' && a.agent === 'no') {
        return 'LP-018 requires a Universal Forwarder or Heavy Forwarder on the designated syslog server. Permit the agent, or select SC4S/direct Heavy Forwarder syslog instead.';
    }
    if (a.source === 'syslog' && a.collector === 'auto' && a.connectivity === 'direct') {
        return 'SC4S remains the default direct syslog tier. Select the syslog-server file-collection option when rsyslog or syslog-ng must persist events before a Splunk forwarder reads them.';
    }
    if (a.source === 'rest_api' && a.appSupport === 'no_supported') {
        return 'A supported add-on was not identified. Reassess the source as ‘No add-on: REST API can be polled’ and select an approved LP-017 execution runtime.';
    }
    if (a.source === 'rest_poll' && a.runtime === 'auto') {
        return 'The advisor selected the default LP-017 runtime. Confirm runtime ownership, network placement, secret storage and durable checkpoint design before implementation.';
    }
    if (a.source === 'rest_poll' && ['blocked', 'mandated_hf'].includes(a.connectivity)) {
        return 'Place the script runtime where it can reach both the source API and the selected HEC endpoint, or document an approved proxy/private path. LP-017 does not remove network-boundary requirements.';
    }
    if (a.source === 'hec_push' && primary.base === 'LP-004' && a.destination === 'onprem') {
        return 'LP-004 is the direct on-premises HEC path. Use LP-015 instead when a Heavy Forwarder HEC intermediary is required by zoning or policy.';
    }
    if (a.latency === 'searchtime' && primary.base !== 'LP-009') {
        return 'Search-time access normally requires a supported federated provider, catalog and query-performance design.';
    }
    if (primary.base === 'LP-011' && a.destination === 'onprem') {
        return 'Validate that the chosen cloud-supported app can deliver to, or be represented appropriately within, the on-premises architecture.';
    }
    return '';
}

export interface LabelledValue {
    label: string;
    value: string;
}

/** Implementation and assurance requirements shown for a recommended pattern. */
export function implementationItems(pattern: AdvisorPattern): LabelledValue[] {
    const rows: LabelledValue[] = [];
    const p = (field: string) => str(pattern[field]);
    const add = (label: string, value: string) => {
        if (value) rows.push({ label, value });
    };
    if (pattern.id === 'LP-001-SC') {
        add('Technical requirements', p('technicalRequirements'));
        add('Event forwarding', p('eventForwardingPort'));
        add('Deployment management', p('deploymentManagementPort'));
        add('Required network flows', p('networkRequirements') || p('networkFlows'));
    }
    if (['LP-015', 'LP-016'].includes(pattern.base)) {
        add('HEC configuration', p('hecConfiguration'));
        add('Payload variations', p('payloadVariations'));
        add('Network requirements', p('networkRequirements') || p('networkFlows'));
        add('Security controls', p('securityControls'));
        add('Failure behaviour', p('failure'));
    }
    if (pattern.base === 'LP-017') {
        add('Execution runtime', [p('runtime'), p('executionModel')].filter(Boolean).join(' — '));
        add('Implementation language', p('implementationLanguage'));
        add('Polling and retry controls', p('pollingControls'));
        add('Checkpoint / state', p('checkpoint'));
        add('Identity and secret handling', p('secretHandling'));
        add('Data transformation', p('processing'));
        add('HEC delivery', p('hecDelivery'));
        add('Network requirements', p('networkRequirements'));
        add('Security controls', p('securityControls'));
        add('Runtime-specific health', p('runtimeHealth'));
        add('Operational ownership', p('operationalOwnership'));
        add('Failure behaviour', p('failure'));
    }
    if (pattern.base === 'LP-012') {
        add('Required network flows', p('networkRequirements') || p('networkFlows'));
        add('Failure behaviour', p('failure'));
    }
    if (pattern.base === 'LP-013') {
        add('Security controls', p('securityControls'));
        add('Failure behaviour', p('failure'));
    }
    if (pattern.base === 'LP-018') {
        add('Syslog receiver', p('syslogReceiver'));
        add('Source-to-syslog transport', p('sourceToSyslogTransport'));
        add('Intermediate storage', p('intermediateStorage'));
        add('Forwarder collection', p('forwarderCollection'));
        add('Forwarder-to-destination transport', p('forwarderToDestinationTransport'));
        add('File management', p('fileManagement'));
        add('Processing and routing', p('processing'));
        add('Required network flows', p('networkRequirements') || p('networkFlows'));
        add('Security-zone use case', p('securityControls'));
        add('Health profile', p('health'));
        add('Failure behaviour', p('failure'));
    }
    return rows;
}

/** LP-014's security-zone requirements (its own card). */
export function advisorSecurityZoneItems(pattern: AdvisorPattern): LabelledValue[] {
    if (pattern.base !== 'LP-014') return [];
    const items: LabelledValue[] = [];
    const p = (field: string) => str(pattern[field]);
    if (p('securityControls')) items.push({ label: 'Security controls', value: p('securityControls') });
    if (p('networkHealth')) items.push({ label: 'Network assurance', value: p('networkHealth') });
    if (p('failure')) items.push({ label: 'Failure behaviour', value: p('failure') });
    const requiredFlows = p('networkRequirements') || p('networkFlows');
    if (requiredFlows) items.push({ label: 'Required network flows', value: requiredFlows });
    return items;
}

export interface AdvisorRecommendation {
    primary: ScoredPattern;
    confidence: number;
    companion: AdvisorPattern | null;
    overlay: AdvisorPattern | null;
    warning: string;
    reasons: string[];
    alternatives: ScoredPattern[];
    flow: string[];
}

/** The recommendation shown for a set of answers (upstream renderAdvisorResult's model). */
export function recommend(answers: AdvisorAnswers): AdvisorRecommendation {
    const scored = scoreLoggingPatterns(answers);
    const primary = scored[0];
    const companion = findCompanionPattern(answers, primary.pattern);
    const reasons = primary.reasons.length
        ? [...new Set(primary.reasons)].slice(0, 6)
        : ['This is the closest governed match across source interface, destination, runtime, collection tier and network constraints.'];
    return {
        primary,
        confidence: confidenceFor(scored),
        companion,
        overlay: findProcessingOverlay(answers, primary.pattern),
        warning: resultWarning(answers, primary.pattern),
        reasons,
        alternatives: scored.filter((item) => item.pattern.id !== primary.pattern.id).slice(0, 3),
        flow:
            primary.pattern.base === 'LP-014' && companion
                ? [baseSourceLabels[companion.base] || 'Source platform', 'Approved Heavy Forwarder intermediary', primary.pattern.destination]
                : primary.pattern.flow,
    };
}

// ---------------------------------------------------------------------------
// Per-pattern metrics (upstream implementationComplexityScore, configFootprintScore,
// radarAxisScores and friends).

export interface ComplexityScore {
    score: number;
    hopCount: number;
    flowCount: number;
    hasCustomCode: boolean;
}

/** Architecture hops + network flows + 3 for custom code to build and deploy. */
export function implementationComplexityScore(pattern: AdvisorPattern): ComplexityScore {
    const hopCount = (pattern.flow || []).length;
    const flowCount = flowsForPattern(pattern.id).length;
    const hasCustomCode = Boolean(str(pattern.runtime) || str(pattern.implementationLanguage));
    return { score: hopCount + flowCount + (hasCustomCode ? 3 : 0), hopCount, flowCount, hasCustomCode };
}

export function implementationComplexityTier(score: number): string {
    if (score <= 4) return 'Low';
    if (score <= 6) return 'Moderate';
    if (score <= 8) return 'High';
    return 'Very high';
}

const FOOTPRINT_DS_POINTS: Record<string, number> = { Yes: 0, No: 2 };
const FOOTPRINT_FLEET_POINTS: Record<string, number> = { 'Single instance': 0, 'Small cluster': 1, 'Fleet-wide': 2, 'Per-device': 3 };
const FOOTPRINT_EXTERNAL_POINTS: Record<string, number> = { No: 0, Yes: 2 };

/** Configuration footprint: Deployment Server manageability, fleet scope and external configuration. */
export function configFootprintScore(pattern: AdvisorPattern): number | null {
    const ds = str(pattern.dsManageable);
    if (!ds || ds === 'Varies') return null;
    return (FOOTPRINT_DS_POINTS[ds] ?? 0) + (FOOTPRINT_FLEET_POINTS[str(pattern.fleetScope)] ?? 0) + (FOOTPRINT_EXTERNAL_POINTS[str(pattern.externalConfigRequired)] ?? 0);
}

export function configFootprintTier(score: number | null): string {
    if (score === null) return 'Varies';
    if (score <= 1) return 'Low';
    if (score <= 3) return 'Moderate';
    if (score <= 5) return 'High';
    return 'Very high';
}

export const CONFIG_FOOTPRINT_OAI_NOTE: Record<string, string> = {
    Low: 'This footprint supports a strong OAI Supportability score once onboarded.',
    Moderate:
        'This footprint is compatible with a solid OAI Supportability score, provided the Splunk-side configuration is actually pushed through the Deployment Server rather than hand-edited.',
    High: "This footprint typically caps OAI Supportability at a middling score, since at least one layer of configuration sits outside Splunk's Deployment Server model.",
    'Very high':
        'This footprint commonly predicts a low OAI Supportability score at onboarding unless the external configuration surfaces are formally tracked and version-controlled.',
    Varies: 'OAI Supportability impact depends entirely on the specific app -- verify per app.',
};

/** The Ingestion Latency reference's real-time classification for each latency tier. */
export const LATENCY_REALTIME_CLASS: Record<string, string> = {
    Immediate: 'Sub-second / effectively real-time',
    Critical: 'Near real-time',
    High: 'Near real-time',
    Standard: 'Operational real-time',
    Delayed: 'Delayed',
    'Batch/Historical': 'Batch / non-real-time',
    Varies: 'Depends on the underlying transport',
};

export const RADAR_AXES = ['Timeliness', 'Simplicity', 'Config ease', 'HA/Resilience', 'Data integrity', 'Replay', 'Provenance', 'Change stability'];

const LATENCY_RADAR_SCORE: Record<string, number> = { Immediate: 5, Critical: 4, High: 4, Standard: 3, Delayed: 2, 'Batch/Historical': 1 };

const inverted = (score: number, low: number, high: number) => {
    const normalized = ((score - low) / (high - low)) * 4;
    return Math.round(5 - Math.min(4, Math.max(0, normalized)));
};

/** 1-5 scores on the eight radar axes (null where a pattern has no fixed value). */
export function radarAxisScores(pattern: AdvisorPattern): Array<number | null> {
    const footprint = configFootprintScore(pattern);
    const authored = (field: string) => (typeof pattern[field] === 'number' ? (pattern[field] as number) : (pattern[field] as number | null | undefined) ?? null);
    return [
        LATENCY_RADAR_SCORE[str(pattern.latencyTier)] ?? null,
        inverted(implementationComplexityScore(pattern).score, 4, 11),
        footprint === null ? null : inverted(footprint, 1, 7),
        authored('radarHaScore'),
        authored('radarDataIntegrityScore'),
        authored('radarReplayScore'),
        authored('radarProvenanceScore'),
        authored('radarChangeStabilityScore'),
    ];
}

export function radarAxisNote(pattern: AdvisorPattern, axisIndex: number): string {
    const p = (field: string) => str(pattern[field]);
    switch (axisIndex) {
        case 0:
            return p('latencyTier')
                ? `${p('latencyTier')} latency tier${p('latencyRationale') ? ` -- ${p('latencyRationale')}` : ''}`
                : 'Latency depends on the underlying transport.';
        case 1: {
            const { hopCount, flowCount, hasCustomCode } = implementationComplexityScore(pattern);
            return `${hopCount} architecture hop${hopCount === 1 ? '' : 's'}, ${flowCount} network flow${flowCount === 1 ? '' : 's'}${hasCustomCode ? ', custom code to build and deploy' : ''}.`;
        }
        case 2:
            return p('dsManageable')
                ? `Config lives in ${p('configLocation')}; Deployment Server manageable: ${p('dsManageable')}; fleet scope: ${p('fleetScope')}.`
                : 'Configuration footprint depends on the specific app.';
        case 3:
            return p('haResilience') || 'Not documented.';
        case 4:
            return p('dataIntegrity') || 'Not documented.';
        case 5:
            return p('replay') || 'Not documented.';
        case 6:
            return p('provenance') || 'Not documented.';
        case 7:
            return p('changeOverTime') || 'Not documented.';
        default:
            return '';
    }
}

export const radarHasScores = (pattern: AdvisorPattern): boolean =>
    radarAxisScores(pattern).every((value) => value !== null && value !== undefined);

export const findAdvisorPattern = (id: string): AdvisorPattern | undefined => advisorCatalogue.find((p) => p.id === id);
