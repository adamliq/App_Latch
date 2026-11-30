/**
 * The Phase 1 viability calculator's scoring, ported from the upstream tool
 * (buildCalculatorResult() and the functions it calls). The upstream code
 * reads answers from form controls; this port takes them as a plain
 * `answers` map keyed by the same control ids, so the form (rendered from the
 * extracted viability-calculator.json) and the scoring stay in step.
 *
 * src/services/viabilityCalculator.test.ts compares every output against the
 * upstream functions run on the same answers (test/fixtures/upstream-viability.json).
 */
import calculatorForm from '../data/generated/viability-calculator.json';

export type Answers = Record<string, string>;

export interface CalculatorQuestion {
    id: string;
    label: string;
    help?: string;
    typical?: string;
    placeholder?: string;
    options: Array<{ value: string; label: string }>;
}

export interface CalculatorOutput {
    id: string;
    label: string;
    initial: string;
    noteId?: string;
    noteInitial?: string;
}

export interface CalculatorSection {
    title: string;
    meta: string;
    intro: string;
    questions: CalculatorQuestion[];
    outputs: CalculatorOutput[];
    groupIntro?: string;
    subsections?: CalculatorSection[];
}

export interface CalculatorForm {
    details: Array<{ id: string; label: string; defaultValue: string }>;
    pattern: { id: string; label: string; placeholder?: string; help?: string };
    scoreOutputs: CalculatorOutput[];
    sections: CalculatorSection[];
}

export const viabilityForm = calculatorForm as CalculatorForm;

/** Every question in a section, including its nested sub-sections. */
export function sectionQuestions(section: CalculatorSection): CalculatorQuestion[] {
    return [...section.questions, ...(section.subsections || []).flatMap(sectionQuestions)];
}

export const allCalculatorQuestions: CalculatorQuestion[] = viabilityForm.sections.flatMap(sectionQuestions);

export interface SectionProgress {
    title: string;
    answered: number;
    total: number;
}

export interface CalculatorProgress {
    sections: SectionProgress[];
    answered: number;
    total: number;
    complete: boolean;
}

/** Progress through the questions; the result is only shown once every question has an answer. */
export function calculatorProgress(answers: Answers): CalculatorProgress {
    const sections = viabilityForm.sections.map((section) => {
        const questions = sectionQuestions(section);
        return { title: section.title, answered: questions.filter((q) => answers[q.id]).length, total: questions.length };
    });
    const total = sections.reduce((sum, x) => sum + x.total, 0);
    const answered = sections.reduce((sum, x) => sum + x.answered, 0);
    return { sections, total, answered, complete: answered === total };
}

/** Fills every unanswered question with its typical answer (upstream "Fill typical answers"). */
export function withTypicalAnswers(answers: Answers): Answers {
    const next = { ...answers };
    allCalculatorQuestions.forEach((question) => {
        if (!next[question.id] && question.typical !== undefined) next[question.id] = question.typical;
    });
    return next;
}

// ---------------------------------------------------------------------------
// Scoring (ported from upstream).

interface QuestionDef {
    id: string;
    label: string;
    critical?: boolean;
    type?: 'documentation' | 'schemaAccessibility' | 'inverseDiscovery' | 'sampleEvents' | 'volume';
}

const securityValueQuestions: QuestionDef[] = [
    { id: 'calcSecUseCase', label: 'Approved security/business use case', critical: true },
    { id: 'calcSecLogCoverage', label: 'Log coverage for use case', critical: true },
    { id: 'calcSecDetectionValue', label: 'Detection engineering value' },
    { id: 'calcSecComplianceValue', label: 'Compliance/audit requirement' },
    { id: 'calcSecIncidentResponse', label: 'Incident-response value' },
    { id: 'calcSecPlatformCriticality', label: 'Platform/asset criticality' },
    { id: 'calcSecIdentityAssetContext', label: 'Identity/asset context' },
    { id: 'calcSecThreatRelevance', label: 'Threat scenario relevance' },
    { id: 'calcSecUniqueness', label: 'Uniqueness/gap closure' },
    { id: 'calcSecActionability', label: 'SOC actionability' },
    { id: 'calcSecAdminConfigEvents', label: 'Admin/configuration events' },
    { id: 'calcSecAuthAccessEvents', label: 'Authentication/access events' },
    { id: 'calcSecAlertSeverityEvents', label: 'Security alerts/severity' },
    { id: 'calcSecRetentionForensics', label: 'Retention/forensic value' },
    { id: 'calcSecStakeholderPriority', label: 'Stakeholder priority' },
];
const technicalReadinessQuestions: QuestionDef[] = [
    { id: 'calcDocumentation', label: 'Documentation availability & accessibility', type: 'documentation' },
    { id: 'calcSchemaDiscovery', label: 'Data schema availability & accessibility', type: 'schemaAccessibility', critical: true },
    { id: 'calcSampleEvents', label: 'Sample events available', type: 'sampleEvents', critical: true },
    { id: 'calcVolumeKnown', label: 'EPS / volume estimate confidence', type: 'volume' },
    { id: 'calcTechIntegrationPath', label: 'Source integration or export path', critical: true },
    { id: 'calcTechSupportPath', label: 'Splunk / vendor support path' },
    { id: 'calcTechLogLocation', label: 'Log location and access', critical: true },
    { id: 'calcTechEnablement', label: 'Log enablement and licensing' },
    { id: 'calcTechPrerequisites', label: 'Source platform prerequisites' },
    { id: 'calcTechAuthentication', label: 'Authentication and credential model', critical: true },
    { id: 'calcTechNetwork', label: 'Network and firewall path', critical: true },
    { id: 'calcTechEncryption', label: 'Encryption and certificate trust' },
    { id: 'calcTechDataFormat', label: 'Raw event structure / data format' },
    { id: 'calcTechTimeQuality', label: 'Timestamp and timezone quality' },
    { id: 'calcTechParsing', label: 'Parser and sourcetype readiness' },
    { id: 'calcTechFields', label: 'Required fields known' },
    { id: 'calcTechCim', label: 'CIM / detection mapping' },
    { id: 'calcTechCapacity', label: 'Capacity and cost impact' },
    { id: 'calcTechRouting', label: 'Routing and architecture fit', critical: true },
];
const operationalAssuranceQuestions: QuestionDef[] = [
    { id: 'calcOpsBusinessOwner', label: 'Business/platform owner', critical: true },
    { id: 'calcOpsTechnicalOwner', label: 'Technical owner', critical: true },
    { id: 'calcOpsSupportModel', label: 'Support model', critical: true },
    { id: 'calcOpsCustomSupport', label: 'Custom-solution support ownership', critical: true },
    { id: 'calcOpsRunbook', label: 'Runbook/operating procedure' },
    { id: 'calcOpsMonitoring', label: 'Failure monitoring', critical: true },
    { id: 'calcOpsDataQuality', label: 'Data-quality monitoring' },
    { id: 'calcOpsCredentialRotation', label: 'Credential/certificate rotation' },
    { id: 'calcOpsPrivacyCompliance', label: 'Privacy/compliance handling', critical: true },
    { id: 'calcOpsIndexRetention', label: 'Index/retention ownership' },
    { id: 'calcOpsChangeManagement', label: 'Change-management path' },
    { id: 'calcOpsSchemaChange', label: 'Schema/API change notification' },
    { id: 'calcOpsTestingAcceptance', label: 'Testing/acceptance criteria' },
    { id: 'calcOpsEscalation', label: 'Escalation path' },
    { id: 'calcOpsOperationalHandover', label: 'Operational handover', critical: true },
];

const lookup = (table: Record<string, number>, key: string): number => table[key] ?? 0;

function readinessQuestionScore(question: QuestionDef, rawValue: string): number | null {
    if (rawValue === 'na') return null;
    if (question.type === 'documentation') {
        return lookup({ Exceptional: 3, Good: 2.5, Fair: 1.5, Poor: 0.75, Fail: 0, Strong: 3, Moderate: 2, Limited: 1, Unknown: 0 }, rawValue);
    }
    if (question.type === 'schemaAccessibility') {
        return lookup({ Exceptional: 3, Good: 2.5, Fair: 1.5, Poor: 0.75, Fail: 0, No: 3, Partial: 1.5, Yes: 0, Unknown: 0 }, rawValue);
    }
    if (question.type === 'inverseDiscovery') return lookup({ No: 3, Partial: 1.5, Yes: 0 }, rawValue);
    if (question.type === 'sampleEvents') return lookup({ Yes: 3, Partial: 1.5, No: 0 }, rawValue);
    if (question.type === 'volume') return lookup({ Known: 3, Estimate: 2, Unknown: 0 }, rawValue);
    return Number(rawValue);
}

export interface AnsweredItem {
    label: string;
    value: string;
    score: number;
}

export interface QuestionScoreSet {
    percent: number;
    score: number;
    max: number;
    answeredCount: number;
    blockers: AnsweredItem[];
    answered: AnsweredItem[];
}

function calculateQuestionScoreSet(questions: QuestionDef[], answers: Answers): QuestionScoreSet {
    let score = 0;
    let max = 0;
    const answered: AnsweredItem[] = [];
    const blockers: AnsweredItem[] = [];
    questions.forEach((question) => {
        const rawValue = answers[question.id] || '';
        if (!rawValue) return;
        const questionScore = readinessQuestionScore(question, rawValue);
        if (questionScore === null) return;
        score += questionScore;
        max += 3;
        const item = { label: question.label, value: rawValue, score: questionScore };
        answered.push(item);
        if (question.critical && questionScore === 0) blockers.push(item);
    });
    const percent = max ? Math.round((score / max) * 100) : 0;
    return { percent, score: Number(score.toFixed(1)), max, answeredCount: answered.length, blockers, answered };
}

const calcDiscoveryWeight = (value: string): number => {
    if (['Yes', 'Poor', 'Fail', 'Unknown'].includes(value)) return 1;
    if (['Partial', 'Fair'].includes(value)) return 0.5;
    return 0;
};

export function complexityBandFromRating(rating: number): string {
    const numeric = Number(rating) || 0;
    if (numeric <= 2) return 'Low Complexity';
    if (numeric <= 3) return 'Medium Complexity';
    if (numeric <= 4) return 'High Complexity';
    return 'Very High Complexity';
}

export function complexityDescriptionFromRating(rating: number): string {
    const numeric = Number(rating) || 0;
    if (numeric <= 2) return 'Logs are well documented, locations and schemas are known, and integration is strongly supported.';
    if (numeric <= 3) return 'Some documentation or support exists, but validation, parsing, or custom work is required.';
    if (numeric <= 4) return 'Limited documentation, unclear schemas, or weak integration support.';
    return 'Significant discovery, reverse engineering, vendor engagement, or custom development required.';
}

export interface EngagementBand {
    min: number;
    max: number;
    range: string;
    rating: string;
    equivalentImplementationRating: number;
    description: string;
}

export const engagementComplexityReferenceRows: EngagementBand[] = [
    { min: 15, max: 18, range: '15–18', rating: 'Low Complexity', equivalentImplementationRating: 2, description: 'Logs are well documented, locations and schemas are known, and integration is strongly supported.' },
    { min: 10, max: 14, range: '10–14', rating: 'Medium Complexity', equivalentImplementationRating: 3, description: 'Some documentation or support exists, but validation, parsing, or custom work is required.' },
    { min: 5, max: 9, range: '5–9', rating: 'High Complexity', equivalentImplementationRating: 4, description: 'Limited documentation, unclear schemas, or weak integration support.' },
    { min: 0, max: 4, range: '0–4', rating: 'Very High Complexity', equivalentImplementationRating: 5, description: 'Significant discovery, reverse engineering, vendor engagement, or custom development required.' },
];

function engagementComplexityBandFromScore(score: number): EngagementBand {
    const numeric = Math.max(0, Math.min(18, Number(score) || 0));
    return engagementComplexityReferenceRows.find((row) => numeric >= row.min && numeric <= row.max) || engagementComplexityReferenceRows[3];
}

const engagementScoreItem = (label: string, score: number, reason: string) => ({
    label,
    score: Math.max(0, Math.min(3, Number(score) || 0)),
    reason,
});

function engagementTechnicalScore(rawValue: string): number {
    if (rawValue === 'na') return 3;
    const value = Number(rawValue);
    return Number.isFinite(value) ? Math.max(0, Math.min(3, value)) : 0;
}

type DocumentationBand = 'excellent' | 'good' | 'fair' | 'poor' | 'fail';

function documentationAccessibilityBand(documentationAvailability: string): DocumentationBand {
    if (['Exceptional', 'Strong'].includes(documentationAvailability)) return 'excellent';
    if (['Good', 'Moderate'].includes(documentationAvailability)) return 'good';
    if (['Fair', 'Limited'].includes(documentationAvailability)) return 'fair';
    if (['Poor'].includes(documentationAvailability)) return 'poor';
    return 'fail';
}

function engagementDocumentationScore(value: string): number {
    const band = documentationAccessibilityBand(value);
    if (band === 'excellent' || band === 'good') return 3;
    if (band === 'fair') return 2;
    if (band === 'poor') return 1;
    return 0;
}

function engagementSchemaScore(value: string): number {
    if (['Exceptional', 'Good', 'No'].includes(value)) return 3;
    if (['Fair', 'Partial'].includes(value)) return 2;
    if (['Poor'].includes(value)) return 1;
    return 0;
}

function documentationEngineeringDebtScore(documentationAvailability: string): number {
    const band = documentationAccessibilityBand(documentationAvailability);
    if (band === 'excellent' || band === 'good') return 1;
    if (band === 'fair') return 2;
    if (band === 'poor') return 3;
    return 4;
}

function calculateReverseEngineering(customRequired: string, documentationAvailability: string): string {
    const docBand = documentationAccessibilityBand(documentationAvailability);
    if (customRequired === 'Yes' && ['poor', 'fail'].includes(docBand)) return 'Yes';
    if (customRequired === 'Yes' && docBand === 'fair') return 'Partial';
    if (customRequired === 'Unknown' && ['fair', 'poor', 'fail'].includes(docBand)) return 'Unknown';
    return 'No';
}

function calculateSupportabilityRating(
    customRequired: string,
    documentationAvailability: string,
    reverseEngineeringRequired: string,
    discoveryScore: number
): string {
    const docBand = documentationAccessibilityBand(documentationAvailability);
    if (customRequired === 'No') return 'Low Risk';
    if (customRequired === 'Unknown') return 'Unknown';
    if (reverseEngineeringRequired === 'Yes' || ['poor', 'fail'].includes(docBand) || discoveryScore >= 2) return 'High Risk';
    return 'Medium Risk';
}

export interface Driver {
    label: string;
    reason: string;
}

interface EngagementComplexity {
    score: number;
    maxScore: number;
    rawEvidenceScore: number;
    penaltyScore: number;
    rating: string;
    range: string;
    description: string;
    equivalentImplementationRating: number;
    reason: string;
    drivers: Driver[];
}

function calculateEngagementComplexity(answers: Answers): EngagementComplexity {
    const v = (id: string) => answers[id] || '';
    const customRequired = v('calcCustomRequired');
    const documentationAvailability = v('calcDocumentation');
    const reverseEngineeringRequired = calculateReverseEngineering(customRequired, documentationAvailability);
    const evidenceItems = [
        engagementScoreItem('Documentation', engagementDocumentationScore(documentationAvailability), `documentation availability & accessibility is ${documentationAvailability || 'Unknown'}`),
        engagementScoreItem('Data schema', engagementSchemaScore(v('calcSchemaDiscovery')), `data schema availability & accessibility is ${v('calcSchemaDiscovery') || 'Unknown'}`),
        engagementScoreItem('Log location and access', engagementTechnicalScore(v('calcTechLogLocation')), 'derived from the log location/access readiness question'),
        engagementScoreItem('Integration/export path', engagementTechnicalScore(v('calcTechIntegrationPath')), 'derived from the source integration/export path readiness question'),
        engagementScoreItem('Splunk/vendor support path', engagementTechnicalScore(v('calcTechSupportPath')), 'derived from the Splunk/vendor support path readiness question'),
        engagementScoreItem('Parser/sourcetype readiness', engagementTechnicalScore(v('calcTechParsing')), 'derived from the parser/sourcetype readiness question'),
    ];
    const penalties: Array<{ label: string; penalty: number; reason: string }> = [];
    if (customRequired === 'Yes') penalties.push({ label: 'Custom solution required', penalty: 2, reason: 'custom development or routing logic is required' });
    else if (customRequired === 'Unknown') penalties.push({ label: 'Custom solution unknown', penalty: 1, reason: 'custom-solution requirement is not yet known' });
    if (reverseEngineeringRequired === 'Yes') penalties.push({ label: 'Reverse engineering required', penalty: 2, reason: 'reverse engineering is required due to custom work and weak documentation' });
    else if (['Partial', 'Unknown'].includes(reverseEngineeringRequired)) penalties.push({ label: 'Reverse engineering uncertain', penalty: 1, reason: `reverse engineering requirement is ${reverseEngineeringRequired}` });
    const sampleEvents = v('calcSampleEvents');
    if (sampleEvents === 'No') penalties.push({ label: 'No sample events', penalty: 1, reason: 'sample events are not available for validation' });
    else if (sampleEvents === 'Partial') penalties.push({ label: 'Partial sample events', penalty: 0.5, reason: 'only partial sample evidence is available' });
    const rawEvidenceScore = evidenceItems.reduce((sum, item) => sum + item.score, 0);
    const penaltyScore = penalties.reduce((sum, item) => sum + item.penalty, 0);
    const score = Math.max(0, Math.min(18, Math.round(rawEvidenceScore - penaltyScore)));
    const band = engagementComplexityBandFromScore(score);
    const weakEvidence = evidenceItems.filter((item) => item.score <= 1);
    const drivers = [
        ...weakEvidence.map((item) => ({ label: item.label, reason: `${item.reason}; evidence score ${item.score}/3` })),
        ...penalties.map((item) => ({ label: item.label, reason: `${item.reason}; penalty ${item.penalty}` })),
    ];
    return {
        score,
        maxScore: 18,
        rawEvidenceScore,
        penaltyScore,
        rating: band.rating,
        range: band.range,
        description: band.description,
        equivalentImplementationRating: band.equivalentImplementationRating,
        reason: `${band.rating}: ${band.description} Engagement evidence score is ${score}/18 after ${penaltyScore} penalty point(s).`,
        drivers: drivers.length
            ? drivers
            : [{ label: 'Evidence strength', reason: 'documentation, schema, log location, integration path, vendor support and parser readiness are strong enough for low engagement complexity' }],
    };
}

interface ComplexityOption {
    label: string;
    band: string;
    rating: number;
    reason: string;
}

const TRANSPORT_OPTIONS: Record<string, ComplexityOption> = {
    'native-cloud': { label: 'Native SIEM cloud-to-cloud connector / supported cloud integration', band: 'Low', rating: 1, reason: 'Native or SIEM-supported connector normally has the lowest onboarding complexity.' },
    'standard-api': { label: 'Standard vendor API or supported add-on/API input', band: 'Low', rating: 2, reason: 'A documented vendor API or supported add-on is generally low complexity but still needs credentials, limits and field validation.' },
    syslog: { label: 'Standard syslog over UDP/TCP/TLS', band: 'Medium', rating: 3, reason: 'Standard syslog is well understood but needs source configuration, network path, parsing and timestamp validation.' },
    agent: { label: 'Lightweight pre-configured agent such as Splunk Universal Forwarder / Winlogbeat', band: 'Medium', rating: 3, reason: 'Agent-based collection is medium complexity because endpoint deployment, permissions, configuration and lifecycle support must be confirmed.' },
    'custom-rest': { label: 'Custom REST API polling, custom script or webhook', band: 'High', rating: 4, reason: 'Custom REST/script or webhook collection requires custom logic, authentication handling, retries, pagination/checkpointing and monitoring.' },
    'database-polling': { label: 'Database polling / JDBC collection', band: 'High', rating: 4, reason: 'Database polling introduces query design, credentials, scheduling, performance, schema drift and support considerations.' },
    'air-gapped': { label: 'Air-gapped, isolated network or manual staging path', band: 'Very High', rating: 5, reason: 'Air-gapped or isolated collection normally has very high complexity due to transfer controls, intermediary systems and operational handoffs.' },
    unknown: { label: 'Unknown / transport method to be confirmed', band: 'High', rating: 4, reason: 'Unknown transport should be treated as high complexity until a supported collection path is proven.' },
};

const PARSING_OPTIONS: Record<string, ComplexityOption> = {
    'native-parser': { label: 'Natively supported vendor format / SIEM add-on parser exists', band: 'Low', rating: 1, reason: 'A native vendor format with an existing SIEM parser or add-on usually needs only validation and field mapping.' },
    'structured-parser': { label: 'Structured JSON, CEF or LEEF with existing parser', band: 'Low', rating: 2, reason: 'Structured formats with an existing parser are low complexity, but timestamp, field aliases and CIM/use-case mappings still need validation.' },
    'semi-structured-modify': { label: 'Semi-structured logs requiring parser modifications', band: 'Medium', rating: 3, reason: 'Semi-structured data is medium complexity because existing props/transforms or parser rules usually need targeted changes.' },
    'custom-app-modify': { label: 'Custom application logs where an existing parser needs changes', band: 'Medium', rating: 3, reason: 'Custom application logs are medium complexity when an existing parser can be modified to capture missing fields.' },
    'unstructured-regex': { label: 'Unstructured raw text requiring regex from scratch', band: 'High', rating: 4, reason: 'Unstructured raw text is high complexity because field extraction, event breaking and timestamp handling may need custom regex from scratch.' },
    multiline: { label: 'Multi-line logs such as Java stack traces', band: 'Very High', rating: 5, reason: 'Multi-line events are very high parsing complexity because line breaking, event boundaries and field extraction need careful validation.' },
    proprietary: { label: 'Proprietary format requiring complex parsing', band: 'Very High', rating: 5, reason: 'Proprietary formats are very high complexity because schema, field meaning and parser logic often need reverse engineering.' },
    unknown: { label: 'Unknown / data format to be confirmed', band: 'High', rating: 4, reason: 'Unknown data format should be treated as high complexity until sample events and parsing requirements are proven.' },
};

const VOLUME_OPTIONS: Record<string, ComplexityOption> = {
    'low-predictable': { label: 'Low EPS and predictable volume, such as IAM console logins', band: 'Low', rating: 1, reason: 'Low EPS and predictable volume normally has minimal infrastructure impact and can usually use existing collection capacity.' },
    'low-existing-capacity': { label: 'Low to moderate predictable volume with existing SIEM capacity available', band: 'Low', rating: 2, reason: 'Predictable volume with confirmed capacity is low complexity, but volume baselining and retention impact still need validation.' },
    'medium-fluctuating': { label: 'Moderate, fluctuating volume requiring basic load balancing or filtering at the edge', band: 'Medium', rating: 3, reason: 'Moderate or fluctuating EPS is medium complexity because basic load balancing, filtering, throttling or edge controls may be required.' },
    'high-noisy': { label: 'Massive or noisy dataset, such as firewall traffic, DNS query logs or endpoint EDR telemetry', band: 'Very High', rating: 5, reason: 'Massive or noisy datasets are high complexity because they can drive forwarder scale, queue sizing, filtering, storage, retention and cost planning.' },
    'high-architecture': { label: 'Dedicated forwarders, heavy filtering or storage architecture planning required', band: 'Very High', rating: 5, reason: 'Dedicated forwarding, heavy filtering or storage architecture planning indicates high infrastructure complexity even when parsing is simple.' },
    unknown: { label: 'Unknown EPS / volume to be confirmed', band: 'High', rating: 4, reason: 'Unknown EPS or volume should be treated as high complexity until estimates, peaks, retention and filtering requirements are confirmed.' },
};

const ANALYTICS_OPTIONS: Record<string, ComplexityOption> = {
    'compliance-storage': { label: 'Compliance-only storage / no active alerting required', band: 'Low', rating: 1, reason: 'Compliance-only retention has low analytics complexity because no active alerting or correlation content is required.' },
    'ootb-vendor-rules': { label: 'Out-of-the-box vendor detection rules or content pack exists', band: 'Low', rating: 2, reason: 'Vendor or SIEM-supplied detection content is low complexity, although field validation and tuning are still required.' },
    'schema-mapping-existing-rules': { label: 'Map custom fields to Splunk CIM, Elastic ECS or Sentinel ASIM for existing correlation rules', band: 'Medium', rating: 3, reason: 'Schema mapping is medium complexity because parsed fields must be normalised to a standard model before existing correlation rules can use them.' },
    'custom-field-normalisation': { label: 'Custom field normalisation or enrichment required before existing detections work', band: 'Medium', rating: 3, reason: 'Custom field normalisation is medium complexity because lookups, aliases, calculated fields or enrichment may be needed before detection content is reliable.' },
    'new-single-source-detections': { label: 'New single-source detections or alert tuning required', band: 'Medium', rating: 3, reason: 'New single-source analytics are medium complexity because rule logic, thresholds, suppression and validation need to be defined.' },
    'new-multisource-correlation': { label: 'Brand-new multi-source correlation rules required', band: 'High', rating: 4, reason: 'New multi-source correlation is high complexity because event joins, timing windows, identities/assets and test data must be proven across sources.' },
    'behavior-anomaly-analytics': { label: 'Behavior-based anomaly analytics or baselining required', band: 'Very High', rating: 5, reason: 'Behavior or anomaly analytics are very high complexity because baselines, model tuning, false-positive controls and validation periods are required.' },
    'custom-cross-domain': { label: 'Custom cross-domain analytics, such as application logs linked with badge-reader or physical access data', band: 'Very High', rating: 5, reason: 'Custom cross-domain analytics are very high complexity because multiple data domains, entity resolution, business logic and validation evidence must align.' },
    unknown: { label: 'Unknown analytics/use-case mapping to be confirmed', band: 'High', rating: 4, reason: 'Unknown analytics mapping should be treated as high complexity until the use case, target schema and detection content are confirmed.' },
};

function pickOption(options: Record<string, ComplexityOption>, value: string): { value: string; option: ComplexityOption } {
    const key = value || 'unknown';
    return { value: key, option: options[key] || options.unknown };
}

function engineeringBandFromScore(score: number): string {
    const numeric = Number(score) || 0;
    if (numeric <= 1) return 'Low';
    if (numeric <= 2) return 'Medium';
    if (numeric <= 3) return 'High';
    return 'Very High';
}

const engineeringEquivalentImplementationRating = (score: number): number => ({ 1: 1, 2: 3, 3: 4, 4: 5 } as Record<number, number>)[Number(score)] || 5;

function engineeringReadinessScore(rawValue: string): number {
    if (rawValue === 'na') return 1;
    const value = Number(rawValue);
    if (value >= 3) return 1;
    if (value >= 2) return 2;
    if (value >= 1) return 3;
    return 4;
}

interface EngineeringItem {
    label: string;
    score: number;
    reason: string;
}

const engineeringScoreItem = (label: string, score: number, reason: string): EngineeringItem => ({ label, score: Number(score) || 4, reason });

function engineeringDimensionFromItems(items: EngineeringItem[]) {
    const score = Math.max(...items.map((item) => item.score));
    const drivers = items.filter((item) => item.score === score);
    return {
        score,
        band: engineeringBandFromScore(score),
        drivers,
        reason: drivers.map((item) => `${item.label}: ${item.reason}`).join('; '),
    };
}

function calculateCurrentDiscoveryScore(answers: Answers): number {
    const sampleEvents = answers.calcSampleEvents || '';
    const volumeKnown = answers.calcVolumeKnown || '';
    let sampleWeight = 0;
    if (sampleEvents === 'No') sampleWeight = 1;
    else if (sampleEvents === 'Partial') sampleWeight = 0.5;
    let volumeWeight = 0;
    if (volumeKnown === 'Unknown') volumeWeight = 1;
    else if (volumeKnown === 'Estimate') volumeWeight = 0.5;
    return calcDiscoveryWeight(answers.calcSchemaDiscovery || '') + sampleWeight + volumeWeight;
}

const TRANSPORT_ENGINEERING: Record<string, [number, string]> = {
    'native-cloud': [1, 'native SIEM or SaaS connector with little or no customer-managed infrastructure'],
    'standard-api': [1, 'standard vendor API or supported add-on path with no custom pipeline expected'],
    syslog: [2, 'standard syslog requires routing, firewall, receiver and parsing validation'],
    agent: [2, 'standard agent requires deployment, routing and lifecycle management'],
    'custom-rest': [3, 'custom REST, pull script or webhook introduces custom pipeline engineering'],
    'database-polling': [3, 'database/JDBC polling introduces custom query, schedule and state handling'],
    'air-gapped': [4, 'air-gapped or isolated paths require middleware, staging or non-standard transfer design'],
    unknown: [4, 'transport is unknown and should be treated as custom/high until proven'],
};

const PARSING_ENGINEERING: Record<string, [number, string]> = {
    'native-parser': [1, 'built-in vendor parser or add-on parser exists and fields should auto-extract'],
    'structured-parser': [1, 'structured JSON, CEF or LEEF has an existing parser path'],
    'semi-structured-modify': [2, 'pre-built parser likely needs custom regex or field-extension work'],
    'custom-app-modify': [2, 'custom application logs require existing parser modification'],
    'unstructured-regex': [3, 'unstructured raw text requires custom parsing from scratch'],
    multiline: [4, 'multi-line logs require complex event breaking and parsing'],
    proprietary: [4, 'proprietary format requires custom parser design or reverse engineering'],
    unknown: [4, 'data format is unknown and should be treated as custom/high until sample events are proven'],
};

function calculateEngineeringComplexity(answers: Answers) {
    const v = (id: string) => answers[id] || '';
    const [transportScore, transportReason] = TRANSPORT_ENGINEERING[v('calcTransportIngestionMethod') || 'unknown'] || TRANSPORT_ENGINEERING.unknown;
    const ingestionItems = [
        engineeringScoreItem('Transport method', transportScore, transportReason),
        engineeringScoreItem('Integration/export path', engineeringReadinessScore(v('calcTechIntegrationPath')), 'derived from the integration/export path readiness question'),
        engineeringScoreItem('Network/firewall path', engineeringReadinessScore(v('calcTechNetwork')), 'derived from the network/firewall readiness question'),
        engineeringScoreItem('Routing/architecture fit', engineeringReadinessScore(v('calcTechRouting')), 'derived from the routing/architecture readiness question'),
    ];
    const [parsingScore, parsingReason] = PARSING_ENGINEERING[v('calcDataFormattingParsing') || 'unknown'] || PARSING_ENGINEERING.unknown;
    const parsingItems = [
        engineeringScoreItem('Data format/parser', parsingScore, parsingReason),
        engineeringScoreItem('Parsing/sourcetype readiness', engineeringReadinessScore(v('calcTechParsing')), 'derived from the parsing/sourcetype readiness question'),
        engineeringScoreItem('Data format readiness', engineeringReadinessScore(v('calcTechDataFormat')), 'derived from the data-format readiness question'),
        engineeringScoreItem('Required fields', engineeringReadinessScore(v('calcTechFields')), 'derived from the required-fields readiness question'),
        engineeringScoreItem('CIM/detection mapping', engineeringReadinessScore(v('calcTechCim')), 'derived from the CIM/detection mapping readiness question'),
    ];
    const customRequired = v('calcCustomRequired');
    const documentationAvailability = v('calcDocumentation');
    const reverseEngineeringRequired = calculateReverseEngineering(customRequired, documentationAvailability);
    const supportabilityRating = calculateSupportabilityRating(
        customRequired,
        documentationAvailability,
        reverseEngineeringRequired,
        calculateCurrentDiscoveryScore(answers)
    );
    const customScore = customRequired === 'No' ? 1 : 3;
    const documentationScore = documentationEngineeringDebtScore(documentationAvailability);
    let reverseEngineeringScore = 4;
    if (reverseEngineeringRequired === 'No') reverseEngineeringScore = 1;
    else if (reverseEngineeringRequired === 'Partial' || reverseEngineeringRequired === 'Unknown') reverseEngineeringScore = 3;
    const supportabilityScore = ({ 'Low Risk': 1, 'Medium Risk': 2, Unknown: 3 } as Record<string, number>)[supportabilityRating] ?? 4;
    let customReason = 'custom code or custom collection increases ownership and maintenance debt';
    if (customRequired === 'No') customReason = 'no custom solution means low technical-debt exposure';
    else if (customRequired === 'Unknown') customReason = 'custom-solution need is not yet confirmed';
    const maintenanceItems = [
        engineeringScoreItem('Custom solution', customScore, customReason),
        engineeringScoreItem('Supportability', supportabilityScore, `current supportability result is ${supportabilityRating}`),
        engineeringScoreItem('Documentation', documentationScore, `documentation availability & accessibility is ${documentationAvailability || 'Unknown'}`),
        engineeringScoreItem('Reverse engineering', reverseEngineeringScore, `reverse engineering requirement is ${reverseEngineeringRequired}`),
        engineeringScoreItem('Custom support ownership', engineeringReadinessScore(v('calcOpsCustomSupport')), 'derived from the custom-solution support ownership question'),
        engineeringScoreItem('Runbook', engineeringReadinessScore(v('calcOpsRunbook')), 'derived from the runbook/operating procedure question'),
        engineeringScoreItem('Failure monitoring', engineeringReadinessScore(v('calcOpsMonitoring')), 'derived from the failure-monitoring question'),
        engineeringScoreItem('Credential/certificate rotation', engineeringReadinessScore(v('calcOpsCredentialRotation')), 'derived from the credential/certificate rotation question'),
        engineeringScoreItem('Schema/API change visibility', engineeringReadinessScore(v('calcOpsSchemaChange')), 'derived from the schema/API change notification question'),
    ];

    const ingestion = engineeringDimensionFromItems(ingestionItems);
    const parsing = engineeringDimensionFromItems(parsingItems);
    const maintenance = engineeringDimensionFromItems(maintenanceItems);
    const rating = Math.max(ingestion.score, parsing.score, maintenance.score);
    const band = engineeringBandFromScore(rating);
    const equivalentImplementationRating = engineeringEquivalentImplementationRating(rating);
    const topDrivers = [
        { label: 'Ingestion architecture', score: ingestion.score },
        { label: 'Parsing & normalisation', score: parsing.score },
        { label: 'Maintenance & technical debt', score: maintenance.score },
    ].filter((item) => item.score === rating);
    return {
        rating,
        band,
        equivalentImplementationRating,
        ingestionArchitectureScore: ingestion.score,
        ingestionArchitectureBand: ingestion.band,
        ingestionArchitectureReason: ingestion.reason,
        parsingNormalisationScore: parsing.score,
        parsingNormalisationBand: parsing.band,
        parsingNormalisationReason: parsing.reason,
        maintenanceTechnicalDebtScore: maintenance.score,
        maintenanceTechnicalDebtBand: maintenance.band,
        maintenanceTechnicalDebtReason: maintenance.reason,
        reason: `Engineering complexity uses the highest score across ingestion architecture (${ingestion.score}/4), parsing & normalisation (${parsing.score}/4) and maintenance & technical debt (${maintenance.score}/4). Highest driver(s): ${topDrivers.map((item) => item.label).join(', ')}. Equivalent implementation-complexity rating: ${equivalentImplementationRating}.`,
    };
}

function calculatedEffortRating(index: number): string {
    if (index <= 1.7) return 'Low';
    if (index <= 2.7) return 'Medium';
    if (index <= 3.7) return 'High';
    return 'Very High';
}

const DURATIONS: Record<number, string> = { 1: 'Under 1 week', 2: '1–2 weeks', 3: '2–4 weeks', 4: '4–8 weeks', 5: '8+ weeks' };
const calculatedDuration = (timeRating: number): string => DURATIONS[Number(timeRating)] || 'To be confirmed';

const DIFFICULTY_BANDS: Record<number, string> = { 1: 'Low', 2: 'Minor', 3: 'Moderate', 4: 'High', 5: 'Very high' };
const difficultyBandFromRating = (rating: number): string => DIFFICULTY_BANDS[Number(rating)] || 'To be confirmed';

export interface RatedDriver {
    label: string;
    rating: number;
    reason: string;
}

const ratedItem = (label: string, rating: number, reason: string): RatedDriver => ({ label, rating: Number(rating) || 3, reason });

interface TimeInputs {
    difficulty: number;
    complexity: number;
    engineeringEquivalentRating: number;
    gateFailures: number;
    customRequired: string;
    reverseEngineeringRequired: string;
    supportabilityRating: string;
    logVolumeEpsComplexityRating: number;
}

function calculateTimeFromAnsweredQuestions(details: TimeInputs) {
    const items: RatedDriver[] = [];
    const difficulty = Number(details.difficulty) || 3;
    const complexity = Number(details.complexity) || 3;
    const engineeringEquivalent = Number(details.engineeringEquivalentRating) || 3;
    const blockerCount = Number(details.gateFailures) || 0;

    items.push(ratedItem('Calculated difficulty', difficulty, `difficulty is ${difficulty}/5 from answered viability questions.`));
    items.push(ratedItem('Calculated complexity', complexity, `combined implementation complexity is ${complexity}/5.`));
    items.push(ratedItem('Engineering complexity', engineeringEquivalent, `engineering complexity maps to implementation rating ${engineeringEquivalent}/5.`));

    if (blockerCount >= 3) items.push(ratedItem('Gate blockers', 5, `${blockerCount} calculated gate blocker(s) usually require discovery or remediation before delivery.`));
    else if (blockerCount > 0) items.push(ratedItem('Gate blockers', 4, `${blockerCount} calculated gate blocker(s) add pre-build investigation time.`));
    else items.push(ratedItem('Gate blockers', 1, 'no calculated gate blockers are present.'));

    if (details.customRequired === 'Yes' && details.reverseEngineeringRequired === 'Yes') {
        items.push(ratedItem('Custom solution and reverse engineering', 5, 'custom build plus reverse engineering usually extends delivery beyond a standard onboarding cycle.'));
    } else if (details.customRequired === 'Yes') {
        items.push(ratedItem('Custom solution', 4, 'custom build, testing and operational handover increase delivery time.'));
    } else if (details.customRequired === 'Unknown') {
        items.push(ratedItem('Custom solution unknown', 3, 'unknown custom-solution requirement adds estimation uncertainty.'));
    } else {
        items.push(ratedItem('Custom solution', 1, 'no custom solution is expected.'));
    }

    if (details.supportabilityRating === 'High Risk') items.push(ratedItem('Supportability', 4, 'high supportability risk usually needs ownership, runbook and monitoring work before onboarding.'));
    else if (details.supportabilityRating === 'Unknown') items.push(ratedItem('Supportability', 3, 'unknown supportability adds planning time.'));
    else if (details.supportabilityRating === 'Medium Risk') items.push(ratedItem('Supportability', 2, 'medium supportability risk adds minor coordination time.'));
    else items.push(ratedItem('Supportability', 1, 'supportability is low risk.'));

    const volumeRating = Number(details.logVolumeEpsComplexityRating) || 0;
    if (volumeRating >= 5) {
        items.push(ratedItem('Log volume / EPS', 5, 'massive or noisy datasets usually require filtering, forwarder and storage design.'));
    } else if (volumeRating >= 4) {
        items.push(ratedItem('Log volume / EPS', 4, 'unknown or high-volume data adds sizing and validation time.'));
    }

    const topRating = Math.max(...items.map((item) => item.rating));
    const topDrivers = items.filter((item) => item.rating === topRating);
    return {
        rating: topRating,
        band: difficultyBandFromRating(topRating),
        duration: calculatedDuration(topRating),
        reason: `Time-to-implement is calculated from answered questions and complexity results. Highest driver(s): ${topDrivers.map((item) => item.label).join(', ')}.`,
        drivers: topDrivers,
    };
}

function difficultyScoreFromPercent(label: string, percent: number): RatedDriver {
    const value = Number(percent) || 0;
    if (value >= 85) return ratedItem(label, 1, `${value}% indicates strong readiness with minimal delivery friction.`);
    if (value >= 70) return ratedItem(label, 2, `${value}% indicates minor unresolved actions.`);
    if (value >= 50) return ratedItem(label, 3, `${value}% indicates moderate delivery effort and validation work.`);
    if (value >= 30) return ratedItem(label, 4, `${value}% indicates major readiness gaps.`);
    return ratedItem(label, 5, `${value}% indicates severe readiness gaps that materially increase onboarding difficulty.`);
}

interface DifficultyInputs {
    securityValue: number;
    technicalReadiness: number;
    operationalAssurance: number;
    securityBlockers: number;
    technicalBlockers: number;
    operationalBlockers: number;
    customRequired: string;
    reverseEngineeringRequired: string;
    discoveryScore: number;
    supportabilityRating: string;
    sampleEvents: string;
    volumeKnown: string;
}

function calculateDifficultyFromAnsweredQuestions(details: DifficultyInputs) {
    const items: RatedDriver[] = [];
    items.push(difficultyScoreFromPercent('Technical readiness', details.technicalReadiness));
    items.push(difficultyScoreFromPercent('Operational assurance', details.operationalAssurance));
    if (details.securityValue < 40) {
        items.push(ratedItem('Security value justification', 3, 'low security value makes prioritisation and acceptance harder even if the technical path exists.'));
    }
    const blockerCount = (details.securityBlockers || 0) + (details.technicalBlockers || 0) + (details.operationalBlockers || 0);
    if (blockerCount >= 3) items.push(ratedItem('Critical blockers', 5, `${blockerCount} critical blocker(s) were calculated from answered questions.`));
    else if (blockerCount > 0) items.push(ratedItem('Critical blockers', 4, `${blockerCount} critical blocker(s) were calculated from answered questions.`));
    const { discoveryScore } = details;
    if (discoveryScore >= 2.5) items.push(ratedItem('Discovery gaps', 5, `discovery score ${discoveryScore}/3 means major schema, sample event or volume unknowns remain.`));
    else if (discoveryScore >= 1.75) items.push(ratedItem('Discovery gaps', 4, `discovery score ${discoveryScore}/3 means several important discovery tasks remain.`));
    else if (discoveryScore >= 1) items.push(ratedItem('Discovery gaps', 3, `discovery score ${discoveryScore}/3 means moderate discovery work remains.`));
    else if (discoveryScore > 0) items.push(ratedItem('Discovery gaps', 2, `discovery score ${discoveryScore}/3 means minor discovery work remains.`));
    else items.push(ratedItem('Discovery gaps', 1, 'schema, sample event and volume evidence are sufficiently known.'));
    if (details.customRequired === 'Yes' && details.reverseEngineeringRequired === 'Yes') items.push(ratedItem('Custom solution and reverse engineering', 5, 'custom solution and reverse engineering are both required.'));
    else if (details.customRequired === 'Yes' && ['Partial', 'Unknown'].includes(details.reverseEngineeringRequired)) items.push(ratedItem('Custom solution and reverse engineering', 4, `custom solution is required and reverse engineering is ${details.reverseEngineeringRequired}.`));
    else if (details.customRequired === 'Yes') items.push(ratedItem('Custom solution', 3, 'custom collection or parsing increases delivery coordination and validation effort.'));
    else if (details.customRequired === 'Unknown') items.push(ratedItem('Custom solution', 3, 'custom-solution requirement is still unknown.'));
    else items.push(ratedItem('Custom solution', 1, 'no custom solution is expected.'));
    if (details.supportabilityRating === 'High Risk') items.push(ratedItem('Supportability', 4, 'supportability is high risk.'));
    else if (details.supportabilityRating === 'Unknown') items.push(ratedItem('Supportability', 3, 'supportability is unknown.'));
    else if (details.supportabilityRating === 'Medium Risk') items.push(ratedItem('Supportability', 2, 'supportability is medium risk.'));
    else items.push(ratedItem('Supportability', 1, 'supportability is low risk.'));
    if (details.sampleEvents === 'No') items.push(ratedItem('Sample events', 4, 'no sample events are available for parser, timestamp or field validation.'));
    else if (details.sampleEvents === 'Partial') items.push(ratedItem('Sample events', 2, 'only partial sample events are available.'));
    else items.push(ratedItem('Sample events', 1, 'sample events are available.'));
    if (details.volumeKnown === 'Unknown') items.push(ratedItem('Volume / EPS', 4, 'volume and EPS are unknown, increasing sizing and cost uncertainty.'));
    else if (details.volumeKnown === 'Estimate') items.push(ratedItem('Volume / EPS', 2, 'volume and EPS are estimated but not yet measured.'));
    else items.push(ratedItem('Volume / EPS', 1, 'volume and EPS are known.'));
    const rating = Math.max(...items.map((item) => item.rating));
    const band = difficultyBandFromRating(rating);
    const drivers = items.filter((item) => item.rating === rating);
    return {
        rating,
        band,
        drivers,
        reason: `Calculated difficulty uses the highest rating from readiness, blockers, discovery, supportability, sample evidence and volume/EPS. Highest driver(s): ${drivers.map((item) => item.label).join(', ')}.`,
    };
}

export interface GateFailureItem extends AnsweredItem {
    area: string;
}

export interface ViabilityResult {
    assessmentId: string;
    platform: string;
    dataSource: string;
    owner: string;
    recommendedPatternId: string;
    customType: string;
    transportIngestionMethod: string;
    transportIngestionMethodValue: string;
    transportIngestionComplexityBand: string;
    transportIngestionComplexityRating: number;
    transportIngestionComplexityReason: string;
    dataFormattingParsingMethod: string;
    dataFormattingParsingMethodValue: string;
    dataFormattingParsingComplexityBand: string;
    dataFormattingParsingComplexityRating: number;
    dataFormattingParsingComplexityReason: string;
    logVolumeEpsProfile: string;
    logVolumeEpsProfileValue: string;
    logVolumeEpsComplexityBand: string;
    logVolumeEpsComplexityRating: number;
    logVolumeEpsComplexityReason: string;
    analyticsUseCaseMappingProfile: string;
    analyticsUseCaseMappingProfileValue: string;
    analyticsUseCaseMappingComplexityBand: string;
    analyticsUseCaseMappingComplexityRating: number;
    analyticsUseCaseMappingComplexityReason: string;
    engineeringComplexityBand: string;
    engineeringComplexityRating: number;
    engineeringComplexityEquivalentRating: number;
    engineeringIngestionArchitectureScore: number;
    engineeringIngestionArchitectureBand: string;
    engineeringIngestionArchitectureReason: string;
    engineeringParsingNormalisationScore: number;
    engineeringParsingNormalisationBand: string;
    engineeringParsingNormalisationReason: string;
    engineeringMaintenanceTechnicalDebtScore: number;
    engineeringMaintenanceTechnicalDebtBand: string;
    engineeringMaintenanceTechnicalDebtReason: string;
    engineeringComplexityReason: string;
    engagementComplexityScore: number;
    engagementComplexityMaxScore: number;
    engagementComplexityRawEvidenceScore: number;
    engagementComplexityPenaltyScore: number;
    engagementComplexityRating: string;
    engagementComplexityRange: string;
    engagementComplexityDescription: string;
    engagementComplexityEquivalentRating: number;
    engagementComplexityReason: string;
    engagementComplexityDrivers: Driver[];
    combinedComplexityBand: string;
    combinedComplexityRating: number;
    combinedComplexityReason: string;
    securityValue: number;
    securityValueAnswered: number;
    securityValueMax: number;
    securityValueRawScore: number;
    securityValueBlockers: AnsweredItem[];
    technicalReadiness: number;
    technicalReadinessAnswered: number;
    technicalReadinessMax: number;
    technicalReadinessRawScore: number;
    technicalReadinessBlockers: AnsweredItem[];
    operationalAssurance: number;
    operationalAssuranceAnswered: number;
    operationalAssuranceMax: number;
    operationalAssuranceRawScore: number;
    operationalAssuranceBlockers: AnsweredItem[];
    gateFailures: number;
    gateFailureItems: GateFailureItem[];
    customRequired: string;
    documentationAvailability: string;
    schemaDiscovery: string;
    sampleEvents: string;
    volumeKnown: string;
    difficulty: number;
    difficultyBand: string;
    difficultyReason: string;
    difficultyDrivers: RatedDriver[];
    complexity: number;
    timeRating: number;
    timeRatingBand: string;
    timeRatingReason: string;
    timeRatingDrivers: RatedDriver[];
    baseScore: number;
    effortIndex: number;
    effortRating: string;
    duration: string;
    reverseEngineeringRequired: string;
    discoveryScore: number;
    discoveryYesCount: number;
    supportabilityRating: string;
    decision: string;
    nextAction: string;
}

type DecisionInputs = Omit<ViabilityResult, 'decision' | 'nextAction'> & { decision?: string };

export function calculateViabilityDecision(result: DecisionInputs): string {
    if (result.securityValue < 30) return 'Not Justified';
    if (result.technicalReadiness < 30) return 'Not Currently Viable';
    if (result.operationalAssurance < 30) return 'Not Currently Viable';
    if (result.securityValueBlockers.length) return 'Not Justified';
    if (result.technicalReadinessBlockers.length) return 'Further Investigation Required';
    if (result.operationalAssuranceBlockers.length) return 'Further Investigation Required';
    if (result.securityValue < 40 && result.baseScore < 60) return 'Not Justified';
    if (result.customRequired === 'Yes' && result.reverseEngineeringRequired === 'Yes') return 'Further Investigation Required';
    if (result.discoveryYesCount > 0 || result.sampleEvents === 'No' || result.volumeKnown === 'Unknown') return 'Further Investigation Required';
    if (result.baseScore >= 85 && result.supportabilityRating !== 'High Risk' && result.effortIndex <= 3.7) return 'Viable – Proceed';
    if (result.baseScore >= 70) return 'Viable with Conditions';
    if (result.baseScore >= 50) return 'Further Investigation Required';
    return 'Not Currently Viable';
}

const labels = (items: AnsweredItem[]) => items.map((item) => item.label).join(', ');

function calculateNextAction(result: DecisionInputs): string {
    if (result.securityValue < 30) return 'Do not proceed to technical design yet. Confirm the security, compliance, detection, incident-response or business value for this source.';
    if (result.technicalReadiness < 30) return 'Do not proceed to design yet. Resolve the core technical readiness gaps and confirm that a collection path, authentication, network path and sample events exist.';
    if (result.operationalAssurance < 30) return 'Do not proceed to design yet. Confirm ownership, support model, monitoring, privacy handling, handover and operational acceptance responsibilities.';
    if (result.securityValueBlockers.length) return `Resolve critical security value blocker(s): ${labels(result.securityValueBlockers)}.`;
    if (result.technicalReadinessBlockers.length) return `Resolve critical technical readiness blocker(s): ${labels(result.technicalReadinessBlockers)}.`;
    if (result.operationalAssuranceBlockers.length) return `Resolve critical operational assurance blocker(s): ${labels(result.operationalAssuranceBlockers)}.`;
    if (result.decision === 'Not Justified') return 'Validate the security, compliance, detection or incident-response use case before investing in technical onboarding.';
    if (result.customRequired === 'Yes' && result.reverseEngineeringRequired === 'Yes') return 'Hold in viability. Complete reverse engineering of schema, fields, pagination, collection behaviour, error handling and support ownership before design approval.';
    if (result.discoveryYesCount > 0 || result.sampleEvents === 'No' || result.volumeKnown === 'Unknown') return 'Complete discovery and definition of schema, fields, sample events, expected volume and collection mechanism before detailed design.';
    if (result.supportabilityRating === 'High Risk') return 'Define the support model, runbook, monitoring, credential rotation, retry/checkpointing and maintenance owner before proceeding.';
    if (result.engineeringComplexityRating >= 3) return 'Proceed only with conditions. Confirm the engineering design across ingestion architecture, parser ownership, normalisation approach, monitoring, change handling, runbook and long-term maintenance ownership.';
    if (result.transportIngestionComplexityRating >= 4) return 'Proceed only with conditions. Confirm the high-complexity transport and ingestion design, including custom code or intermediary ownership, authentication, retry/checkpointing, network path, monitoring and support model.';
    if (result.dataFormattingParsingComplexityRating >= 4) return 'Proceed only with conditions. Confirm the high-complexity parsing design, including sample events, event breaking, timestamp handling, field extraction, CIM/use-case mapping and parser ownership.';
    if (result.logVolumeEpsComplexityRating >= 4) return 'Proceed only with conditions. Confirm expected EPS, peak volume, noisy event controls, filtering strategy, forwarder capacity, queue sizing, storage impact and retention/cost acceptance.';
    if (result.analyticsUseCaseMappingComplexityRating >= 4) return 'Proceed only with conditions. Confirm analytics scope, required schema mapping, detection content, correlation logic, entity joins, tuning approach and validation evidence.';
    if (result.decision === 'Viable – Proceed') return 'Proceed to detailed technical design and create or update the onboarding record with the selected logging pattern.';
    if (result.decision === 'Viable with Conditions') return 'Proceed with conditions. Track remaining documentation, supportability, implementation effort and validation actions in the onboarding record.';
    return 'Further consultation required to confirm business value, technical path, support model and delivery effort.';
}

/** The full calculator result for a set of answers (upstream buildCalculatorResult). */
export function buildCalculatorResult(answers: Answers): ViabilityResult {
    const v = (id: string) => answers[id] || '';
    const securityValueDetails = calculateQuestionScoreSet(securityValueQuestions, answers);
    const securityValue = securityValueDetails.percent;
    const technicalReadinessDetails = calculateQuestionScoreSet(technicalReadinessQuestions, answers);
    const technicalReadiness = technicalReadinessDetails.percent;
    const operationalAssuranceDetails = calculateQuestionScoreSet(operationalAssuranceQuestions, answers);
    const operationalAssurance = operationalAssuranceDetails.percent;
    const gateFailureItems: GateFailureItem[] = [
        ...securityValueDetails.blockers.map((item) => ({ ...item, area: 'Security Value' })),
        ...technicalReadinessDetails.blockers.map((item) => ({ ...item, area: 'Technical Readiness' })),
        ...operationalAssuranceDetails.blockers.map((item) => ({ ...item, area: 'Operational Assurance' })),
    ];
    const gateFailures = gateFailureItems.length;
    const customRequired = v('calcCustomRequired');
    const documentationAvailability = v('calcDocumentation');
    const schemaDiscovery = v('calcSchemaDiscovery');
    const sampleEvents = v('calcSampleEvents');
    const volumeKnown = v('calcVolumeKnown');
    const transport = pickOption(TRANSPORT_OPTIONS, v('calcTransportIngestionMethod'));
    const parsing = pickOption(PARSING_OPTIONS, v('calcDataFormattingParsing'));
    const logVolume = pickOption(VOLUME_OPTIONS, v('calcLogVolumeEpsProfile'));
    const analytics = pickOption(ANALYTICS_OPTIONS, v('calcAnalyticsUseCaseMapping'));
    const engineering = calculateEngineeringComplexity(answers);
    const engagement = calculateEngagementComplexity(answers);
    const complexity = Math.max(
        transport.option.rating,
        parsing.option.rating,
        logVolume.option.rating,
        analytics.option.rating,
        engagement.equivalentImplementationRating,
        engineering.equivalentImplementationRating
    );
    const complexityBand = complexityBandFromRating(complexity);
    const complexityDescription = complexityDescriptionFromRating(complexity);
    const complexityReason = `Combined complexity uses the highest rating across transport/ingestion (${transport.option.rating}), data formatting/parsing (${parsing.option.rating}), log volume/EPS (${logVolume.option.rating}), analytics/use-case mapping (${analytics.option.rating}), engagement complexity (${engagement.score}/18 ${engagement.rating}, equivalent ${engagement.equivalentImplementationRating}) and engineering complexity (${engineering.rating}/4, equivalent ${engineering.equivalentImplementationRating}). ${complexityBand}: ${complexityDescription}`;
    const baseScore = Math.round(securityValue * 0.3 + technicalReadiness * 0.4 + operationalAssurance * 0.3);
    const reverseEngineeringRequired = calculateReverseEngineering(customRequired, documentationAvailability);
    const discoveryScore = calculateCurrentDiscoveryScore(answers);
    const discoveryYesCount = calcDiscoveryWeight(schemaDiscovery) >= 1 ? 1 : 0;
    const supportabilityRating = calculateSupportabilityRating(customRequired, documentationAvailability, reverseEngineeringRequired, discoveryScore);
    const difficultyDetails = calculateDifficultyFromAnsweredQuestions({
        securityValue,
        technicalReadiness,
        operationalAssurance,
        securityBlockers: securityValueDetails.blockers.length,
        technicalBlockers: technicalReadinessDetails.blockers.length,
        operationalBlockers: operationalAssuranceDetails.blockers.length,
        customRequired,
        reverseEngineeringRequired,
        discoveryScore,
        supportabilityRating,
        sampleEvents,
        volumeKnown,
    });
    const difficulty = difficultyDetails.rating;
    const timeDetails = calculateTimeFromAnsweredQuestions({
        difficulty,
        complexity,
        engineeringEquivalentRating: engineering.equivalentImplementationRating,
        gateFailures,
        customRequired,
        reverseEngineeringRequired,
        supportabilityRating,
        logVolumeEpsComplexityRating: logVolume.option.rating,
    });
    const timeRating = timeDetails.rating;
    const effortIndex = Number(((difficulty + complexity + timeRating) / 3).toFixed(1));
    const partial: DecisionInputs = {
        assessmentId: 'VIA-CALC',
        platform: v('calcPlatform') || 'New platform / source',
        dataSource: v('calcDataSource') || 'Proposed log source',
        owner: v('calcOwner') || 'To be confirmed',
        recommendedPatternId: v('calcPattern'),
        customType: v('calcCustomType'),
        transportIngestionMethod: transport.option.label,
        transportIngestionMethodValue: transport.value,
        transportIngestionComplexityBand: transport.option.band,
        transportIngestionComplexityRating: transport.option.rating,
        transportIngestionComplexityReason: transport.option.reason,
        dataFormattingParsingMethod: parsing.option.label,
        dataFormattingParsingMethodValue: parsing.value,
        dataFormattingParsingComplexityBand: parsing.option.band,
        dataFormattingParsingComplexityRating: parsing.option.rating,
        dataFormattingParsingComplexityReason: parsing.option.reason,
        logVolumeEpsProfile: logVolume.option.label,
        logVolumeEpsProfileValue: logVolume.value,
        logVolumeEpsComplexityBand: logVolume.option.band,
        logVolumeEpsComplexityRating: logVolume.option.rating,
        logVolumeEpsComplexityReason: logVolume.option.reason,
        analyticsUseCaseMappingProfile: analytics.option.label,
        analyticsUseCaseMappingProfileValue: analytics.value,
        analyticsUseCaseMappingComplexityBand: analytics.option.band,
        analyticsUseCaseMappingComplexityRating: analytics.option.rating,
        analyticsUseCaseMappingComplexityReason: analytics.option.reason,
        engineeringComplexityBand: engineering.band,
        engineeringComplexityRating: engineering.rating,
        engineeringComplexityEquivalentRating: engineering.equivalentImplementationRating,
        engineeringIngestionArchitectureScore: engineering.ingestionArchitectureScore,
        engineeringIngestionArchitectureBand: engineering.ingestionArchitectureBand,
        engineeringIngestionArchitectureReason: engineering.ingestionArchitectureReason,
        engineeringParsingNormalisationScore: engineering.parsingNormalisationScore,
        engineeringParsingNormalisationBand: engineering.parsingNormalisationBand,
        engineeringParsingNormalisationReason: engineering.parsingNormalisationReason,
        engineeringMaintenanceTechnicalDebtScore: engineering.maintenanceTechnicalDebtScore,
        engineeringMaintenanceTechnicalDebtBand: engineering.maintenanceTechnicalDebtBand,
        engineeringMaintenanceTechnicalDebtReason: engineering.maintenanceTechnicalDebtReason,
        engineeringComplexityReason: engineering.reason,
        engagementComplexityScore: engagement.score,
        engagementComplexityMaxScore: engagement.maxScore,
        engagementComplexityRawEvidenceScore: engagement.rawEvidenceScore,
        engagementComplexityPenaltyScore: engagement.penaltyScore,
        engagementComplexityRating: engagement.rating,
        engagementComplexityRange: engagement.range,
        engagementComplexityDescription: engagement.description,
        engagementComplexityEquivalentRating: engagement.equivalentImplementationRating,
        engagementComplexityReason: engagement.reason,
        engagementComplexityDrivers: engagement.drivers,
        combinedComplexityBand: complexityBand,
        combinedComplexityRating: complexity,
        combinedComplexityReason: complexityReason,
        securityValue,
        securityValueAnswered: securityValueDetails.answeredCount,
        securityValueMax: securityValueDetails.max,
        securityValueRawScore: securityValueDetails.score,
        securityValueBlockers: securityValueDetails.blockers,
        technicalReadiness,
        technicalReadinessAnswered: technicalReadinessDetails.answeredCount,
        technicalReadinessMax: technicalReadinessDetails.max,
        technicalReadinessRawScore: technicalReadinessDetails.score,
        technicalReadinessBlockers: technicalReadinessDetails.blockers,
        operationalAssurance,
        operationalAssuranceAnswered: operationalAssuranceDetails.answeredCount,
        operationalAssuranceMax: operationalAssuranceDetails.max,
        operationalAssuranceRawScore: operationalAssuranceDetails.score,
        operationalAssuranceBlockers: operationalAssuranceDetails.blockers,
        gateFailures,
        gateFailureItems,
        customRequired,
        documentationAvailability,
        schemaDiscovery,
        sampleEvents,
        volumeKnown,
        difficulty,
        difficultyBand: difficultyDetails.band,
        difficultyReason: difficultyDetails.reason,
        difficultyDrivers: difficultyDetails.drivers,
        complexity,
        timeRating,
        timeRatingBand: timeDetails.band,
        timeRatingReason: timeDetails.reason,
        timeRatingDrivers: timeDetails.drivers,
        baseScore,
        effortIndex,
        effortRating: calculatedEffortRating(effortIndex),
        duration: timeDetails.duration,
        reverseEngineeringRequired,
        discoveryScore,
        discoveryYesCount,
        supportabilityRating,
    };
    partial.decision = calculateViabilityDecision(partial);
    const nextAction = calculateNextAction(partial);
    return { ...partial, decision: partial.decision, nextAction };
}

// ---------------------------------------------------------------------------
// Presentation helpers (also ported from upstream).

const schemaAccessibilityNeedsAttention = (value: string) => !['No', 'Exceptional', 'Good'].includes(value);

/** The decision conditions listed under the result. */
export function calculatorConditions(result: ViabilityResult): string[] {
    const conditions: string[] = [];
    if (result.gateFailures > 0) conditions.push(`${result.gateFailures} calculated gate blocker(s) from answered questions`);
    if (result.securityValueBlockers.length) conditions.push(`Critical security value blockers: ${labels(result.securityValueBlockers)}`);
    if (result.technicalReadinessBlockers.length) conditions.push(`Critical technical readiness blockers: ${labels(result.technicalReadinessBlockers)}`);
    if (result.operationalAssuranceBlockers.length) conditions.push(`Critical operational assurance blockers: ${labels(result.operationalAssuranceBlockers)}`);
    if (result.customRequired === 'Yes') conditions.push(`Custom solution: ${result.customType}`);
    if (result.transportIngestionComplexityRating >= 4) conditions.push(`High transport/ingestion complexity: ${result.transportIngestionMethod}`);
    if (result.dataFormattingParsingComplexityRating >= 4) conditions.push(`High data formatting/parsing complexity: ${result.dataFormattingParsingMethod}`);
    if (result.logVolumeEpsComplexityRating >= 4) conditions.push(`High log volume/EPS complexity: ${result.logVolumeEpsProfile}`);
    if (result.analyticsUseCaseMappingComplexityRating >= 4) conditions.push(`High analytics/use-case mapping complexity: ${result.analyticsUseCaseMappingProfile}`);
    if (result.engineeringComplexityRating >= 3) {
        conditions.push(
            `High engineering complexity: ingestion ${result.engineeringIngestionArchitectureScore}/4, parsing ${result.engineeringParsingNormalisationScore}/4, maintenance debt ${result.engineeringMaintenanceTechnicalDebtScore}/4`
        );
    }
    if (result.reverseEngineeringRequired !== 'No') conditions.push(`Reverse engineering requirement: ${result.reverseEngineeringRequired}`);
    if (schemaAccessibilityNeedsAttention(result.schemaDiscovery)) conditions.push(`Data schema availability & accessibility: ${result.schemaDiscovery}`);
    if (result.sampleEvents !== 'Yes') conditions.push(`Sample events available: ${result.sampleEvents}`);
    if (result.volumeKnown !== 'Known') conditions.push(`Volume known: ${result.volumeKnown}`);
    if (!conditions.length) conditions.push('No mandatory viability blockers currently identified');
    return conditions;
}

export function calculatorScoreBand(value: number): string {
    const numeric = Number(value) || 0;
    if (numeric >= 80) return 'Strong';
    if (numeric >= 60) return 'Moderate';
    if (numeric >= 40) return 'Needs work';
    return 'Low';
}

export function calculatorPrimaryIssue(result: ViabilityResult): string {
    const issues: string[] = [];
    if (result.securityValueBlockers.length) issues.push('security value blocker');
    if (result.technicalReadinessBlockers.length) issues.push('technical readiness blocker');
    if (result.operationalAssuranceBlockers.length) issues.push('operational assurance blocker');
    if (result.supportabilityRating === 'High Risk') issues.push('supportability risk');
    if (result.engineeringComplexityRating >= 4) issues.push('very high engineering complexity');
    else if (result.engineeringComplexityRating >= 3) issues.push('high engineering complexity');
    if (result.combinedComplexityRating >= 4) issues.push('high implementation complexity');
    if (result.reverseEngineeringRequired !== 'No') issues.push('reverse-engineering requirement');
    if (result.technicalReadiness < 60) issues.push('technical readiness below target');
    if (result.operationalAssurance < 60) issues.push('operational assurance below target');
    if (result.securityValue < 60) issues.push('security value below target');
    if (!issues.length) return 'No major blockers currently identified';
    return [...new Set(issues)].slice(0, 3).join(', ');
}

export function calculatorSummaryNextStep(result: ViabilityResult): string {
    if (result.securityValueBlockers.length) return 'Confirm the security use case, SOC actionability and stakeholder priority.';
    if (result.technicalReadinessBlockers.length) return 'Complete technical discovery for collection path, authentication, routing and sample events.';
    if (result.operationalAssuranceBlockers.length) return 'Confirm operational ownership, support model, monitoring and escalation before onboarding approval.';
    if (result.supportabilityRating === 'High Risk') return 'Confirm who will own and support the custom solution, documentation and break/fix process.';
    if (result.engineeringComplexityRating >= 3) return 'Complete engineering design for ingestion, parsing and maintenance debt before approval.';
    if (result.combinedComplexityRating >= 4) return 'Complete implementation sizing for transport, parsing, volume/EPS and analytics complexity.';
    // Upstream compares against "Viable - Proceed" (hyphen) although decisions use an en dash, so
    // this branch never matches and the next action is shown instead; kept for parity.
    if (result.decision === 'Viable - Proceed') return 'Proceed to detailed design and capture evidence in the onboarding record.';
    return result.nextAction;
}

export function calculatorRadarRiskScore(value: string): number {
    if (value === 'Low Risk') return 100;
    if (value === 'Medium Risk') return 60;
    if (value === 'High Risk') return 25;
    return 40;
}

export function calculatorRadarEngineeringScore(rating: number): number {
    const numeric = Number(rating) || 0;
    if (numeric <= 1) return 100;
    if (numeric === 2) return 70;
    if (numeric === 3) return 45;
    if (numeric >= 4) return 20;
    return 40;
}

export function calculatorRadarBand(score: number): string {
    const numeric = Number(score) || 0;
    if (numeric >= 80) return 'Strong';
    if (numeric >= 60) return 'Moderate';
    if (numeric >= 40) return 'Needs work';
    return 'Constrained';
}

export interface OutputText {
    value: string;
    note: string;
}

/** The text of each calculated output in the form (upstream updateCalculatorOutputs), keyed by output id. */
export function calculatorOutputTexts(result: ViabilityResult): Record<string, OutputText> {
    const r = result;
    const driverText = (drivers: RatedDriver[]) => drivers.map((item) => `${item.label}: ${item.reason}`).join('; ');
    return {
        calcSecurityValueOut: {
            value: `${r.securityValue}% calculated`,
            note: `${r.securityValueAnswered} security value question(s) counted; ${r.securityValueBlockers.length} critical blocker(s). N/A answers are excluded.`,
        },
        calcTechnicalReadinessOut: {
            value: `${r.technicalReadiness}% calculated`,
            note: `${r.technicalReadinessAnswered} technical readiness question(s) counted; ${r.technicalReadinessBlockers.length} critical blocker(s). N/A answers are excluded.`,
        },
        calcOperationalAssuranceOut: {
            value: `${r.operationalAssurance}% calculated`,
            note: `${r.operationalAssuranceAnswered} operational assurance question(s) counted; ${r.operationalAssuranceBlockers.length} critical blocker(s). N/A answers are excluded.`,
        },
        calcTransportComplexityOut: { value: `${r.transportIngestionComplexityRating} - ${r.transportIngestionComplexityBand}`, note: r.transportIngestionComplexityReason },
        calcParsingComplexityOut: { value: `${r.dataFormattingParsingComplexityRating} - ${r.dataFormattingParsingComplexityBand}`, note: r.dataFormattingParsingComplexityReason },
        calcLogVolumeEpsComplexityOut: { value: `${r.logVolumeEpsComplexityRating} - ${r.logVolumeEpsComplexityBand}`, note: r.logVolumeEpsComplexityReason },
        calcAnalyticsComplexityOut: {
            value: `${r.analyticsUseCaseMappingComplexityRating} - ${r.analyticsUseCaseMappingComplexityBand}`,
            note: r.analyticsUseCaseMappingComplexityReason,
        },
        calcEngineeringIngestionOut: {
            value: `${r.engineeringIngestionArchitectureScore}/4 - ${r.engineeringIngestionArchitectureBand}`,
            note: r.engineeringIngestionArchitectureReason,
        },
        calcEngineeringParsingOut: {
            value: `${r.engineeringParsingNormalisationScore}/4 - ${r.engineeringParsingNormalisationBand}`,
            note: r.engineeringParsingNormalisationReason,
        },
        calcEngineeringMaintenanceOut: {
            value: `${r.engineeringMaintenanceTechnicalDebtScore}/4 - ${r.engineeringMaintenanceTechnicalDebtBand}`,
            note: r.engineeringMaintenanceTechnicalDebtReason,
        },
        calcEngineeringComplexityOut: { value: `${r.engineeringComplexityRating}/4 - ${r.engineeringComplexityBand}`, note: r.engineeringComplexityReason },
        calcDifficultyOut: { value: `${r.difficulty} - ${r.difficultyBand}`, note: `${r.difficultyReason} ${driverText(r.difficultyDrivers)}` },
        calcEngagementComplexityOut: { value: `${r.engagementComplexityScore}/18 - ${r.engagementComplexityRating}`, note: r.engagementComplexityReason },
        calcComplexityOut: {
            value: `${r.combinedComplexityRating} - ${complexityBandFromRating(r.combinedComplexityRating)}`,
            note: `Implementation complexity uses the highest rating across transport/ingestion (${r.transportIngestionComplexityRating}), data formatting/parsing (${r.dataFormattingParsingComplexityRating}), log volume/EPS (${r.logVolumeEpsComplexityRating}), analytics/use-case mapping (${r.analyticsUseCaseMappingComplexityRating}), engagement complexity (${r.engagementComplexityScore}/18 ${r.engagementComplexityRating}, equivalent ${r.engagementComplexityEquivalentRating}) and engineering complexity (${r.engineeringComplexityRating}/4, equivalent ${r.engineeringComplexityEquivalentRating}). ${complexityDescriptionFromRating(r.combinedComplexityRating)}`,
        },
    };
}

/** Upstream's CSV export of a calculator result: these columns, in this order. */
export const CALCULATOR_EXPORT_COLUMNS: Array<keyof ViabilityResult> = [
    'assessmentId', 'platform', 'dataSource', 'owner', 'decision', 'baseScore', 'securityValue', 'securityValueAnswered',
    'securityValueRawScore', 'securityValueBlockers', 'technicalReadiness', 'technicalReadinessAnswered',
    'technicalReadinessRawScore', 'technicalReadinessBlockers', 'operationalAssurance', 'operationalAssuranceAnswered',
    'operationalAssuranceRawScore', 'operationalAssuranceBlockers', 'gateFailures', 'gateFailureItems', 'customRequired',
    'customType', 'transportIngestionMethod', 'transportIngestionComplexityBand', 'transportIngestionComplexityRating',
    'transportIngestionComplexityReason', 'dataFormattingParsingMethod', 'dataFormattingParsingComplexityBand',
    'dataFormattingParsingComplexityRating', 'dataFormattingParsingComplexityReason', 'logVolumeEpsProfile',
    'logVolumeEpsComplexityBand', 'logVolumeEpsComplexityRating', 'logVolumeEpsComplexityReason',
    'analyticsUseCaseMappingProfile', 'analyticsUseCaseMappingComplexityBand', 'analyticsUseCaseMappingComplexityRating',
    'analyticsUseCaseMappingComplexityReason', 'engineeringComplexityBand', 'engineeringComplexityRating',
    'engineeringComplexityEquivalentRating', 'engineeringIngestionArchitectureScore', 'engineeringIngestionArchitectureBand',
    'engineeringIngestionArchitectureReason', 'engineeringParsingNormalisationScore', 'engineeringParsingNormalisationBand',
    'engineeringParsingNormalisationReason', 'engineeringMaintenanceTechnicalDebtScore',
    'engineeringMaintenanceTechnicalDebtBand', 'engineeringMaintenanceTechnicalDebtReason', 'engineeringComplexityReason',
    'engagementComplexityScore', 'engagementComplexityMaxScore', 'engagementComplexityRawEvidenceScore',
    'engagementComplexityPenaltyScore', 'engagementComplexityRating', 'engagementComplexityRange',
    'engagementComplexityDescription', 'engagementComplexityEquivalentRating', 'engagementComplexityReason',
    'engagementComplexityDrivers', 'combinedComplexityBand', 'combinedComplexityRating', 'combinedComplexityReason',
    'supportabilityRating', 'documentationAvailability', 'reverseEngineeringRequired', 'schemaDiscovery', 'sampleEvents',
    'volumeKnown', 'difficulty', 'difficultyBand', 'difficultyReason', 'difficultyDrivers', 'complexity', 'timeRating',
    'timeRatingBand', 'timeRatingReason', 'timeRatingDrivers', 'effortRating', 'duration', 'recommendedPatternId', 'nextAction',
];

/** One exported cell value, flattening the list-valued columns the way upstream does. */
export function calculatorExportValue(result: ViabilityResult, column: keyof ViabilityResult): string {
    const reasons = (items: Array<{ label: string; reason: string }>) => items.map((item) => `${item.label}: ${item.reason}`).join('; ');
    switch (column) {
        case 'securityValueBlockers':
        case 'technicalReadinessBlockers':
        case 'operationalAssuranceBlockers':
            return result[column].map((item) => item.label).join('; ');
        case 'gateFailureItems':
            return result.gateFailureItems.map((item) => `${item.area}: ${item.label}`).join('; ');
        case 'difficultyDrivers':
        case 'timeRatingDrivers':
        case 'engagementComplexityDrivers':
            return reasons(result[column]);
        default:
            return String(result[column] ?? '');
    }
}
