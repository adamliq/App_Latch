import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import DefinitionList from '@splunk/react-ui/DefinitionList';
import Heading from '@splunk/react-ui/Heading';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import Select from '@splunk/react-ui/Select';
import Table from '@splunk/react-ui/Table';
import { mixins, variables } from '@splunk/themes';

import CopyButton from '../components/CopyButton';
import { renderDefinitionRows } from '../components/DefinitionRows';
import RadarChart from '../components/RadarChart';
import { InternalLink } from '../components/RichContent';
import { StatusBadge } from '../components/StatusDisplay';
import StaticContentPage from './StaticContentPage';
import {
    ANSWER_KEYS,
    CONFIG_FOOTPRINT_OAI_NOTE,
    DEFAULT_ANSWERS,
    LATENCY_REALTIME_CLASS,
    RADAR_AXES,
    advisorCatalogue,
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
    recommend,
} from '../services/advisorService';
import type { AdvisorAnswers, AdvisorPattern, AdvisorRecommendation } from '../services/advisorService';
import { loggingPatterns } from '../services/loggingPatternService';
import { flowsForPattern } from '../services/portsMatrixService';
import { mutedText } from '../theme';

const Layout = styled.div`
    display: grid;
    grid-template-columns: minmax(280px, 380px) minmax(0, 1fr);
    gap: ${variables.spacingLarge};
    align-items: start;

    @media (max-width: 1100px) {
        grid-template-columns: 1fr;
    }
`;

const Card = styled.section`
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};
    margin-bottom: ${variables.spacingMedium};
`;

const Questions = styled.div`
    display: flex;
    flex-direction: column;
    gap: ${variables.spacingSmall};
`;

const Actions = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall};
    margin-top: ${variables.spacingMedium};
`;

const Kicker = styled.span`
    display: block;
    ${mixins.typography('smallBody', { weight: 'semiBold' })};
    color: ${mutedText};
    text-transform: uppercase;
    letter-spacing: 0.04em;
`;

const TitleRow = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall};
    align-items: baseline;
`;

const Track = styled.div`
    height: 8px;
    border-radius: 4px;
    background: ${variables.backgroundColorSection};
    overflow: hidden;
    margin: ${variables.spacingXSmall} 0 ${variables.spacingMedium};

    > div {
        height: 100%;
        background: ${variables.interactiveColorPrimary};
    }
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

const Columns = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: ${variables.spacingLarge};
`;

const Muted = styled.span`
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const SectionLabel = styled.span`
    display: block;
    margin: ${variables.spacingSmall} 0 ${variables.spacingXSmall};
    ${mixins.typography('smallBody', { weight: 'semiBold' })};
    color: ${mutedText};
    text-transform: uppercase;
    letter-spacing: 0.04em;
`;

const s = (value: unknown) => (typeof value === 'string' ? value : '');

function patternTaxonomyLink(pattern: AdvisorPattern, label: string): React.ReactNode {
    return pattern.nodeCode ? <InternalLink to={`/taxonomy?code=${encodeURIComponent(pattern.nodeCode)}`}>{label}</InternalLink> : label;
}

/** Latency, implementation complexity and configuration footprint, as upstream's tiles. */
function patternMetricRows(pattern: AdvisorPattern): Array<[string, React.ReactNode]> {
    const rows: Array<[string, React.ReactNode]> = [];
    const latency = s(pattern.latencyTier);
    if (latency) {
        rows.push([
            'Expected latency tier',
            <span key="latency">
                <StatusBadge value={latency} kind="neutral" /> {LATENCY_REALTIME_CLASS[latency] || ''}
                {s(pattern.latencyRationale) ? ` ${s(pattern.latencyRationale)}` : ''}
            </span>,
        ]);
    }
    const complexity = implementationComplexityScore(pattern);
    rows.push([
        'Implementation complexity',
        <span key="complexity">
            <StatusBadge value={implementationComplexityTier(complexity.score)} kind="neutral" /> {complexity.hopCount} architecture hop
            {complexity.hopCount === 1 ? '' : 's'}, {complexity.flowCount} network flow{complexity.flowCount === 1 ? '' : 's'}
            {complexity.hasCustomCode ? ', custom code to build and deploy' : ''}
        </span>,
    ]);
    if (s(pattern.dsManageable)) {
        const tier = configFootprintTier(configFootprintScore(pattern));
        rows.push([
            'Configuration footprint',
            <span key="footprint">
                <StatusBadge value={tier} kind="neutral" /> Config lives in: {s(pattern.configLocation)}. Deployment Server manageable:{' '}
                {s(pattern.dsManageable)}. Fleet scope: {s(pattern.fleetScope)}. External configuration required:{' '}
                {s(pattern.externalConfigRequired)}. {CONFIG_FOOTPRINT_OAI_NOTE[tier]}
            </span>,
        ]);
    }
    return rows;
}

function PatternRadar({ pattern }: { pattern: AdvisorPattern }): React.JSX.Element {
    if (!radarHasScores(pattern)) {
        return (
            <P>
                {pattern.base === 'LP-011'
                    ? "This pattern's HA, integrity, replay, provenance and change-stability properties are inherited entirely from whichever app or add-on implements it, so there is no single fixed shape to draw: verify each axis against the specific app."
                    : 'Radar scores are not available for this pattern.'}
            </P>
        );
    }
    const scores = radarAxisScores(pattern) as number[];
    return (
        <RadarChart
            size={340}
            ariaLabel={`${pattern.id} 8-axis pattern profile`}
            note="Timeliness, Simplicity and Config ease are computed from this pattern's latency tier, implementation complexity and configuration footprint; HA/Resilience, Data integrity, Replay, Provenance and Change stability are scored from its documented delivery guarantees. Larger is better on every axis."
            axes={RADAR_AXES.map((label, i) => ({
                label,
                position: scores[i] * 20,
                valueText: `${scores[i]} / 5`,
                note: radarAxisNote(pattern, i),
            }))}
        />
    );
}

function DeliveryGuarantees({ pattern }: { pattern: AdvisorPattern }): React.JSX.Element | null {
    const sections = [
        ['HA / redundancy topology', s(pattern.haResilience)],
        ['Data integrity', s(pattern.dataIntegrity)],
        ['Replay', s(pattern.replay)],
        ['Provenance', s(pattern.provenance)],
        ['Change over time', s(pattern.changeOverTime)],
    ].filter(([, value]) => value) as Array<[string, string]>;
    const tdp = s(pattern.transportDeliveryPattern);
    if (!sections.length && !tdp) return null;
    return (
        <DefinitionList layout="auto" termWidth="200px">
            {renderDefinitionRows([
                ...(tdp
                    ? [
                        [
                            'Transport delivery pattern',
                            <span key="tdp">
                                <StatusBadge value={tdp} kind="neutral" /> {s(pattern.transportDeliveryPatternRationale)}
                            </span>,
                        ] as [string, React.ReactNode],
                    ]
                    : []),
                ...sections,
            ])}
        </DefinitionList>
    );
}

function summaryText(rec: AdvisorRecommendation): string {
    const p = rec.primary.pattern;
    const lines = [
        `${p.id} — ${p.name}`,
        `Category: ${p.category}`,
        `Source mechanism: ${p.mechanism}`,
        `Collection / execution tier: ${p.tier}`,
        `Transport: ${p.transport}`,
        `Destination: ${p.destination}`,
        `Required app / TA: ${p.app}`,
        `Health profile: ${p.health}`,
    ];
    if (s(p.runtime)) lines.push(`Execution runtime: ${s(p.runtime)}`);
    if (rec.companion) lines.push(`Paired source method: ${rec.companion.id} — ${rec.companion.name}`);
    if (rec.overlay) lines.push(`Processing overlay: ${rec.overlay.id} — ${rec.overlay.name}`);
    const network = s(p.networkFlows) || s(p.networkRequirements);
    if (network) lines.push(`Network requirements: ${network}`);
    const items = implementationItems(p);
    if (items.length) lines.push('Implementation requirements:', ...items.map((item) => `- ${item.label}: ${item.value}`));
    return lines.join('\n');
}

function Recommendation({ rec }: { rec: AdvisorRecommendation }): React.JSX.Element {
    const p = rec.primary.pattern;
    const requirement = loggingPatterns.find((row) => row['Pattern ID'] === p.id);
    const prerequisites = requirement
        ? ([
            ['Port / firewall requirements', requirement['Port / firewall requirements']],
            ['Authentication requirements', requirement['Authentication requirements']],
            ['Source platform requirements', requirement['Source platform requirements']],
        ].filter(([, value]) => value) as Array<[string, string]>)
        : [];
    const items = implementationItems(p);
    const zone = advisorSecurityZoneItems(p);
    const flows = flowsForPattern(p.id);
    return (
        <Card aria-labelledby="advisorResultTitle">
            <Kicker>Recommended destination-specific pattern</Kicker>
            <TitleRow>
                <Heading level={3} id="advisorResultTitle">
                    {p.name}
                </Heading>
                <StatusBadge value={p.id} kind="neutral" />
            </TitleRow>
            <Muted>Recommendation confidence {rec.confidence}%</Muted>
            <Track role="progressbar" aria-label="Recommendation confidence" aria-valuemin={0} aria-valuemax={100} aria-valuenow={rec.confidence}>
                <div style={{ width: `${rec.confidence}%` }} />
            </Track>
            <P>{p.summary}</P>
            <Flow aria-label="Recommended architecture flow">
                {rec.flow.map((step, i) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <li key={i}>{step}</li>
                ))}
            </Flow>
            <Heading level={4}>Why this pattern fits</Heading>
            <ul>
                {rec.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                ))}
            </ul>
            {rec.warning && (
                <Message type="warning">
                    <P>
                        <strong>Design note:</strong> {rec.warning}
                    </P>
                </Message>
            )}
            <CollapsiblePanel title="Architecture & operations detail" description="category, tier, transport, governance & delivery guarantees" defaultOpen={false} headingLevel={4}>
                <DefinitionList layout="auto" termWidth="200px">
                    {renderDefinitionRows([
                        ['Pattern category', p.category],
                        ['Collection / execution tier', p.tier],
                        ['Source mechanism', p.mechanism],
                        ['Transport', p.transport],
                        ['Final destination', p.destination],
                        ['Required app / TA', p.app],
                        ['Default health profile', p.health],
                        ['Destination governance', p.governance],
                        ...patternMetricRows(p),
                    ])}
                </DefinitionList>
                {rec.companion && (
                    <>
                        <SectionLabel>Paired source method</SectionLabel>
                        <Heading level={5}>
                            {rec.companion.id} · {rec.companion.name}
                        </Heading>
                        <ul>
                            <li>Use the source-specific input method on, or immediately before, the approved Heavy Forwarder intermediary.</li>
                            <li>The Heavy Forwarder remains the governed cross-zone delivery pattern and final routing point.</li>
                            {s(p.networkFlows) && (
                                <li>
                                    <strong>Required flows:</strong> {s(p.networkFlows)}
                                </li>
                            )}
                        </ul>
                    </>
                )}
                {zone.length > 0 && (
                    <>
                        <SectionLabel>Security-zone controls</SectionLabel>
                        <Heading level={5}>Heavy Forwarder boundary requirements</Heading>
                        <ul>
                            {zone.map((item) => (
                                <li key={item.label}>
                                    {item.label === 'Security controls' ? (
                                        item.value
                                    ) : (
                                        <>
                                            <strong>{item.label}:</strong> {item.value}
                                        </>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </>
                )}
                {rec.overlay && (
                    <>
                        <SectionLabel>{rec.overlay.id} overlay</SectionLabel>
                        <Heading level={5}>Add {rec.overlay.name}</Heading>
                        <ul>
                            <li>Use the processing tier for governed filtering, masking, sourcetype splitting or multi-destination routing.</li>
                            <li>Place it at the supported point in the selected destination architecture.</li>
                            <li>Apply the {rec.overlay.health} profile in addition to the primary-pattern checks.</li>
                        </ul>
                    </>
                )}
                <SectionLabel>Delivery guarantees &amp; operational risk</SectionLabel>
                <DeliveryGuarantees pattern={p} />
            </CollapsiblePanel>
            <CollapsiblePanel title="Implementation" description="prerequisites, requirements & flow schema" defaultOpen={false} headingLevel={4}>
                {prerequisites.length > 0 && (
                    <>
                        <SectionLabel>Technical prerequisites</SectionLabel>
                        <DefinitionList layout="auto" termWidth="200px">
                            {renderDefinitionRows(prerequisites)}
                        </DefinitionList>
                    </>
                )}
                {items.length > 0 && (
                    <>
                        <SectionLabel>Implementation and assurance requirements</SectionLabel>
                        <DefinitionList layout="auto" termWidth="200px">
                            {renderDefinitionRows(items.map((item) => [item.label, item.value] as [string, string]))}
                        </DefinitionList>
                    </>
                )}
                {flows.length > 0 && (
                    <>
                        <SectionLabel>Flow schema rows for {p.id}</SectionLabel>
                        <Table stripeRows>
                            <Table.Head>
                                <Table.HeadCell>Flow ID</Table.HeadCell>
                                <Table.HeadCell>Source</Table.HeadCell>
                                <Table.HeadCell>Destination</Table.HeadCell>
                                <Table.HeadCell>Port</Table.HeadCell>
                                <Table.HeadCell>Protocol</Table.HeadCell>
                                <Table.HeadCell>Firewall rule</Table.HeadCell>
                            </Table.Head>
                            <Table.Body>
                                {flows.map((f) => (
                                    <Table.Row key={f.id}>
                                        <Table.Cell>{f.id}</Table.Cell>
                                        <Table.Cell>{f.srcComponent}</Table.Cell>
                                        <Table.Cell>{f.dstComponent}</Table.Cell>
                                        <Table.Cell>
                                            {f.transport}/{f.dstPort}
                                        </Table.Cell>
                                        <Table.Cell>{f.appProtocol}</Table.Cell>
                                        <Table.Cell>{f.firewallRule}</Table.Cell>
                                    </Table.Row>
                                ))}
                            </Table.Body>
                        </Table>
                        <P>
                            <InternalLink to={`/ports-matrix?view=flows&pattern=${encodeURIComponent(p.id)}`}>
                                View {flows.length === 1 ? 'this row' : 'these rows'} in the flow schema table →
                            </InternalLink>
                        </P>
                    </>
                )}
            </CollapsiblePanel>
            <CollapsiblePanel title="Comparison radar" description="8-axis pattern profile" defaultOpen={false} headingLevel={4}>
                <PatternRadar pattern={p} />
            </CollapsiblePanel>
            <Heading level={4}>Closest alternatives</Heading>
            <ul>
                {rec.alternatives.map((item) => (
                    <li key={item.pattern.id}>
                        <strong>
                            {item.pattern.id} · {item.pattern.name}
                        </strong>{' '}
                        <Muted>{Math.max(0, item.score)} fit points</Muted>
                    </li>
                ))}
            </ul>
            <Actions>
                {patternTaxonomyLink(p, `View ${p.id} in the taxonomy`)}
                <CopyButton text={summaryText(rec)} label="Copy recommendation" />
            </Actions>
        </Card>
    );
}

function CompareColumn({ pattern }: { pattern: AdvisorPattern }): React.JSX.Element {
    return (
        <Card aria-labelledby={`compare-${pattern.id}`}>
            <StatusBadge value={pattern.id} kind="neutral" />
            <Heading level={4} id={`compare-${pattern.id}`}>
                {pattern.name}
            </Heading>
            <P>{pattern.summary}</P>
            <DefinitionList layout="stacked">{renderDefinitionRows(patternMetricRows(pattern))}</DefinitionList>
            <PatternRadar pattern={pattern} />
            <SectionLabel>Delivery guarantees &amp; operational risk</SectionLabel>
            <DeliveryGuarantees pattern={pattern} />
        </Card>
    );
}

const patternOptions = [...advisorCatalogue].sort((a, b) => a.id.localeCompare(b.id));

/**
 * Logging pattern advisor: ten questions about the source, supportability,
 * runtime, destination and network boundary produce a governed,
 * destination-specific logging pattern with its architecture flow, controls
 * and closest alternatives; and any two or three patterns can be compared.
 */
function PatternAdvisorPage(): React.JSX.Element {
    const [answers, setAnswers] = useState<AdvisorAnswers>(DEFAULT_ANSWERS);
    const [result, setResult] = useState<AdvisorRecommendation | null>(null);
    const [compareIds, setCompareIds] = useState<string[]>(['', '', '']);
    const [compared, setCompared] = useState<string[]>([]);
    const resultRef = useRef<HTMLDivElement>(null);

    // Bring a new recommendation into view (below the form on narrow screens) and focus it.
    useEffect(() => {
        if (!result) return;
        resultRef.current?.scrollIntoView?.({ block: 'start' });
        resultRef.current?.focus();
    }, [result]);

    return (
        <StaticContentPage pageKey="refLoggingPatternAdvisor" title="Logging pattern advisor" bodyFilter={() => false}>
            <Layout>
                <Card aria-labelledby="advisorQuestionsTitle">
                    <Heading level={3} id="advisorQuestionsTitle">
                        Collection questions
                    </Heading>
                    <P>
                        Choose the closest answer. The advisor evaluates all {advisorCatalogue.length} active variants, including
                        direct HEC, Heavy Forwarder HEC, scripted REST API polling and syslog-server file collection through a
                        Splunk forwarder.
                    </P>
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            setResult(recommend(answers));
                        }}
                    >
                        <Questions>
                            {advisorQuestions.map((q, i) => {
                                const key = ANSWER_KEYS[q.id];
                                return (
                                    <ControlGroup key={q.id} label={`${i + 1}. ${q.label}`} labelPosition="top" help={q.help}>
                                        <Select value={answers[key]} onChange={(_e, data) => setAnswers({ ...answers, [key]: String(data.value) })}>
                                            {q.options.map((o) => (
                                                <Select.Option key={o.value} label={o.label} value={o.value} />
                                            ))}
                                        </Select>
                                    </ControlGroup>
                                );
                            })}
                        </Questions>
                        <Actions>
                            <Button type="submit" appearance="primary" label="Suggest pattern" />
                            <Button
                                appearance="secondary"
                                label="Reset"
                                onClick={() => {
                                    setAnswers(DEFAULT_ANSWERS);
                                    setResult(null);
                                }}
                            />
                        </Actions>
                    </form>
                </Card>
                <div ref={resultRef} tabIndex={-1}>
                    {result ? (
                        <Recommendation rec={result} />
                    ) : (
                        <Card>
                            <strong>Ready to assess</strong>
                            <P>
                                Complete the questions and select <em>Suggest pattern</em>.
                            </P>
                        </Card>
                    )}
                </div>
            </Layout>
            <Card aria-labelledby="compareTitle">
                <Heading level={3} id="compareTitle">
                    Compare patterns
                </Heading>
                <P>
                    Pick two or three governed patterns to see implementation complexity, configuration footprint, delivery
                    guarantees and the 8-axis radar side by side.
                </P>
                <Actions>
                    {compareIds.map((id, i) => (
                        // eslint-disable-next-line react/no-array-index-key
                        <ControlGroup key={i} label={`Pattern ${i + 1}`} labelPosition="top">
                            <Select
                                value={id}
                                filter
                                onChange={(_e, data) => setCompareIds(compareIds.map((x, j) => (j === i ? String(data.value) : x)))}
                            >
                                <Select.Option label="(none)" value="" />
                                {patternOptions.map((p) => (
                                    <Select.Option key={p.id} label={`${p.id} · ${p.name}`} value={p.id} />
                                ))}
                            </Select>
                        </ControlGroup>
                    ))}
                </Actions>
                <Actions>
                    <Button appearance="primary" label="Compare" onClick={() => setCompared([...new Set(compareIds.filter(Boolean))])} />
                </Actions>
                {compared.length < 2 ? (
                    <P>
                        Select at least two patterns, then select <em>Compare</em>.
                    </P>
                ) : (
                    <Columns>
                        {compared
                            .map((id) => advisorCatalogue.find((p) => p.id === id))
                            .filter((p): p is AdvisorPattern => Boolean(p))
                            .map((p) => (
                                <CompareColumn key={p.id} pattern={p} />
                            ))}
                    </Columns>
                )}
            </Card>
        </StaticContentPage>
    );
}

export default PatternAdvisorPage;
