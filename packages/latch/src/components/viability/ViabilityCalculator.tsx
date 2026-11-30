import React, { useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Heading from '@splunk/react-ui/Heading';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import Select from '@splunk/react-ui/Select';
import Table from '@splunk/react-ui/Table';
import Text from '@splunk/react-ui/Text';
import { mixins, variables } from '@splunk/themes';

import { InternalLink } from '../RichContent';
import { StatusBadge } from '../StatusDisplay';
import ViabilityRadar from './ViabilityRadar';
import { loggingPatterns } from '../../services/loggingPatternService';
import {
    CALCULATOR_EXPORT_COLUMNS,
    buildCalculatorResult,
    calculatorConditions,
    calculatorExportValue,
    calculatorOutputTexts,
    calculatorPrimaryIssue,
    calculatorProgress,
    calculatorScoreBand,
    calculatorSummaryNextStep,
    engagementComplexityReferenceRows,
    sectionQuestions,
    viabilityForm,
    withTypicalAnswers,
} from '../../services/viabilityCalculator';
import type {
    Answers,
    CalculatorOutput,
    CalculatorProgress,
    CalculatorQuestion,
    CalculatorSection,
    ViabilityResult,
} from '../../services/viabilityCalculator';
import { loggingPatternTaxonomyCode, viabilityDecisionKind } from '../../services/viabilityService';
import { downloadFile, toCsv } from '../../utils/csv';
import { mutedText } from '../../theme';

const Toolbar = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall};
    align-items: center;
    margin-bottom: ${variables.spacingMedium};
`;

const Hint = styled.span`
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const Layout = styled.div`
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(300px, 400px);
    gap: ${variables.spacingLarge};
    align-items: start;

    @media (max-width: 1100px) {
        grid-template-columns: 1fr;
    }
`;

// Stays in view while the questions scroll; scrolls itself when its
// explanation is expanded (so its end is never out of reach).
const ResultColumn = styled.div`
    position: sticky;
    top: 0;
    max-height: calc(100vh - 160px);
    overflow-y: auto;

    @media (max-width: 1100px) {
        position: static;
        max-height: none;
        overflow: visible;
    }
`;

const Grid = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: ${variables.spacingMedium} ${variables.spacingLarge};
    margin: ${variables.spacingMedium} 0;
`;

const Output = styled.div`
    border: 1px solid ${variables.borderColorWeak};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingSmall};
    background: ${variables.backgroundColorSection};

    > span {
        display: block;
        ${mixins.typography('smallBody')};
        color: ${mutedText};
    }
    > strong {
        display: block;
        margin: ${variables.spacingXSmall} 0;
        ${mixins.typography('title4')};
    }
    > p {
        margin: 0;
        ${mixins.typography('smallBody')};
        color: ${mutedText};
    }
`;

const Card = styled.section`
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};
    margin-bottom: ${variables.spacingMedium};
    background: ${variables.backgroundColorPage};
`;

const Eyebrow = styled.span`
    display: block;
    ${mixins.typography('smallBody', { weight: 'semiBold' })};
    color: ${mutedText};
    text-transform: uppercase;
    letter-spacing: 0.04em;
`;

const SummaryTop = styled.div`
    display: flex;
    justify-content: space-between;
    gap: ${variables.spacingMedium};
    align-items: flex-start;
`;

const BigScore = styled.div`
    text-align: right;
    ${mixins.typography('title2')};

    > span {
        display: block;
        ${mixins.typography('smallBody')};
        color: ${mutedText};
    }
`;

const Track = styled.div`
    height: 8px;
    border-radius: 4px;
    background: ${variables.backgroundColorSection};
    overflow: hidden;
    margin: ${variables.spacingSmall} 0;

    > div {
        height: 100%;
        background: ${variables.interactiveColorPrimary};
    }
`;

const Tiles = styled.dl`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: ${variables.spacingSmall};
    margin: 0;

    > div {
        border: 1px solid ${variables.borderColorWeak};
        border-radius: ${variables.borderRadius};
        padding: ${variables.spacingXSmall} ${variables.spacingSmall};
    }
    dt {
        ${mixins.typography('smallBody')};
        color: ${mutedText};
    }
    dd {
        margin: 0;
        ${mixins.typography('body', { weight: 'semiBold' })};
    }
`;

const Lines = styled.ul`
    margin: 0 0 ${variables.spacingMedium};
    padding-left: ${variables.spacingLarge};

    li {
        margin-bottom: ${variables.spacingXSmall};
    }
`;

const Remaining = styled.ul`
    list-style: none;
    padding: 0;
    margin: ${variables.spacingSmall} 0 0;

    li {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: ${variables.spacingSmall};
        padding: ${variables.spacingXSmall} 0;
        border-top: 1px solid ${variables.borderColorWeak};
    }
`;

const ActiveRow = styled.span`
    font-weight: 700;
`;

const patternIds = [...new Set(loggingPatterns.map((row) => row['Pattern ID']).filter(Boolean))].sort((a, b) => a.localeCompare(b));

const initialAnswers = (): Answers =>
    Object.fromEntries(viabilityForm.details.map((detail) => [detail.id, detail.defaultValue]));

function QuestionField({
    question,
    value,
    onChange,
}: {
    question: CalculatorQuestion;
    value: string;
    onChange: (value: string) => void;
}): React.JSX.Element {
    return (
        <div data-question-id={question.id}>
            <ControlGroup label={question.label} labelPosition="top" help={question.help}>
                <Select value={value} placeholder={question.placeholder || 'Not answered'} onChange={(_e, data) => onChange(String(data.value))}>
                    {question.options.map((option) => (
                        <Select.Option key={option.value} label={option.label} value={option.value} />
                    ))}
                </Select>
            </ControlGroup>
        </div>
    );
}

function OutputField({ output, value, note }: { output: CalculatorOutput; value: string; note?: string }): React.JSX.Element {
    return (
        <Output>
            <span>{output.label}</span>
            <strong>{value}</strong>
            {note && <p>{note}</p>}
        </Output>
    );
}

function EngagementReference({ activeRating }: { activeRating?: string }): React.JSX.Element {
    return (
        <Table stripeRows>
            <Table.Caption>Engagement complexity rating guide</Table.Caption>
            <Table.Head>
                <Table.HeadCell>Score range</Table.HeadCell>
                <Table.HeadCell>Rating</Table.HeadCell>
                <Table.HeadCell>Engagement complexity</Table.HeadCell>
            </Table.Head>
            <Table.Body>
                {engagementComplexityReferenceRows.map((row) => {
                    const active = row.rating === activeRating;
                    const cell = (text: string) => (active ? <ActiveRow>{text}</ActiveRow> : text);
                    return (
                        <Table.Row key={row.range} aria-current={active ? 'true' : undefined}>
                            <Table.Cell>{cell(row.range)}</Table.Cell>
                            <Table.Cell>
                                {cell(row.rating)}
                                {active && ' (this assessment)'}
                            </Table.Cell>
                            <Table.Cell>{cell(row.description)}</Table.Cell>
                        </Table.Row>
                    );
                })}
            </Table.Body>
        </Table>
    );
}

function PendingResult({
    progress,
    onGoToSection,
}: {
    progress: CalculatorProgress;
    onGoToSection: (index: number) => void;
}): React.JSX.Element {
    const pct = progress.total ? Math.round((progress.answered / progress.total) * 100) : 0;
    return (
        <Card aria-labelledby="viabilityPendingTitle">
            <Eyebrow>Calculated viability</Eyebrow>
            <Heading level={4} id="viabilityPendingTitle">
                Not calculated yet
            </Heading>
            <P>
                Answer every question to calculate the viability score. Choose N/A where it is offered and does not
                apply, or use <strong>Fill typical answers</strong> for a quick estimate.
            </P>
            <Track
                role="progressbar"
                aria-label="Questions answered"
                aria-valuemin={0}
                aria-valuemax={progress.total}
                aria-valuenow={progress.answered}
            >
                <div style={{ width: `${pct}%` }} />
            </Track>
            <P>
                <strong>
                    {progress.answered} of {progress.total}
                </strong>{' '}
                questions answered
            </P>
            <Remaining>
                {progress.sections.map((section, index) => (
                    <li key={section.title}>
                        <span>{section.title}</span>
                        {section.answered === section.total ? (
                            <StatusBadge value="Complete" kind="good" />
                        ) : (
                            <Button
                                appearance="secondary"
                                label={`${section.total - section.answered} left ›`}
                                aria-label={`${section.title}: ${section.total - section.answered} left`}
                                onClick={() => onGoToSection(index)}
                            />
                        )}
                    </li>
                ))}
            </Remaining>
        </Card>
    );
}

function ResultView({ result }: { result: ViabilityResult }): React.JSX.Element {
    const conditions = calculatorConditions(result);
    const patternCode = result.recommendedPatternId ? loggingPatternTaxonomyCode(result.recommendedPatternId) : null;
    const drivers = (items: Array<{ label: string; reason: string }>) => items.map((item) => `${item.label}: ${item.reason}`).join('; ');
    const tiles: Array<[string, string]> = [
        ['Security value', `${result.securityValue}% · ${calculatorScoreBand(result.securityValue)}`],
        ['Technical readiness', `${result.technicalReadiness}% · ${calculatorScoreBand(result.technicalReadiness)}`],
        ['Operational assurance', `${result.operationalAssurance}% · ${calculatorScoreBand(result.operationalAssurance)}`],
        ['Supportability', result.supportabilityRating],
        ['Engineering complexity', `${result.engineeringComplexityRating}/4 · ${result.engineeringComplexityBand}`],
        ['Effort / duration', `${result.effortRating} · ${result.duration}`],
    ];
    return (
        <div>
            <Card aria-labelledby="viabilityDecisionTitle">
                <SummaryTop>
                    <div>
                        <Eyebrow>Calculated viability</Eyebrow>
                        <Heading level={4} id="viabilityDecisionTitle">
                            {result.decision}
                        </Heading>
                        <StatusBadge value={result.decision} kind={viabilityDecisionKind(result.decision)} />
                    </div>
                    <BigScore>
                        {result.baseScore}%<span>Score</span>
                    </BigScore>
                </SummaryTop>
                <Track aria-hidden="true">
                    <div style={{ width: `${result.baseScore}%` }} />
                </Track>
                <Tiles>
                    <div>
                        <dt>Primary issue</dt>
                        <dd>{calculatorPrimaryIssue(result)}</dd>
                    </div>
                    <div>
                        <dt>Next step</dt>
                        <dd>{calculatorSummaryNextStep(result)}</dd>
                    </div>
                </Tiles>
            </Card>
            <Card aria-labelledby="viabilityBreakdownTitle">
                <Heading level={4} id="viabilityBreakdownTitle">
                    Score breakdown
                </Heading>
                <Tiles>
                    {tiles.map(([label, value]) => (
                        <div key={label}>
                            <dt>{label}</dt>
                            <dd>{value}</dd>
                        </div>
                    ))}
                </Tiles>
            </Card>
            <CollapsiblePanel title="Why was this result calculated?" defaultOpen={false} headingLevel={4}>
                <Heading level={5}>Calculated viability radar</Heading>
                <ViabilityRadar result={result} />
                <Heading level={5}>Weighted score inputs</Heading>
                <Lines>
                    <li>
                        <strong>Security value:</strong> {result.securityValue}% from {result.securityValueAnswered} counted
                        question(s), raw {result.securityValueRawScore}/{result.securityValueMax}
                    </li>
                    <li>
                        <strong>Technical readiness:</strong> {result.technicalReadiness}% from {result.technicalReadinessAnswered}{' '}
                        counted question(s), raw {result.technicalReadinessRawScore}/{result.technicalReadinessMax}
                    </li>
                    <li>
                        <strong>Operational assurance:</strong> {result.operationalAssurance}% from{' '}
                        {result.operationalAssuranceAnswered} counted question(s), raw {result.operationalAssuranceRawScore}/
                        {result.operationalAssuranceMax}
                    </li>
                    <li>
                        <strong>Weighting:</strong> Security Value 30% + Technical Readiness 40% + Operational Assurance 30%
                    </li>
                </Lines>
                <Heading level={5}>Complexity and supportability</Heading>
                <Lines>
                    <li>
                        <strong>Custom solution:</strong> {result.customRequired} — {result.customType}
                    </li>
                    <li>
                        <strong>Documentation availability &amp; accessibility:</strong> {result.documentationAvailability}
                    </li>
                    <li>
                        <strong>Supportability:</strong> {result.supportabilityRating} · reverse engineering{' '}
                        {result.reverseEngineeringRequired} · discovery score {result.discoveryScore} / 3
                    </li>
                    <li>
                        <strong>Transport &amp; ingestion method:</strong> {result.transportIngestionMethod} · complexity{' '}
                        {result.transportIngestionComplexityRating} - {result.transportIngestionComplexityBand}
                    </li>
                    <li>
                        <strong>Data formatting &amp; parsing:</strong> {result.dataFormattingParsingMethod} · complexity{' '}
                        {result.dataFormattingParsingComplexityRating} - {result.dataFormattingParsingComplexityBand}
                    </li>
                    <li>
                        <strong>Log volume &amp; EPS:</strong> {result.logVolumeEpsProfile} · complexity{' '}
                        {result.logVolumeEpsComplexityRating} - {result.logVolumeEpsComplexityBand}
                    </li>
                    <li>
                        <strong>Analytics / use case mapping:</strong> {result.analyticsUseCaseMappingProfile} · complexity{' '}
                        {result.analyticsUseCaseMappingComplexityRating} - {result.analyticsUseCaseMappingComplexityBand}
                    </li>
                    <li>
                        <strong>Engineering complexity:</strong> {result.engineeringComplexityRating}/4 -{' '}
                        {result.engineeringComplexityBand} · ingestion {result.engineeringIngestionArchitectureScore}/4, parsing{' '}
                        {result.engineeringParsingNormalisationScore}/4, maintenance debt{' '}
                        {result.engineeringMaintenanceTechnicalDebtScore}/4
                    </li>
                    <li>
                        <strong>Engagement complexity:</strong> {result.engagementComplexityScore}/18 -{' '}
                        {result.engagementComplexityRating} · equivalent implementation rating{' '}
                        {result.engagementComplexityEquivalentRating}. {result.engagementComplexityDescription}
                    </li>
                    <li>
                        <strong>Engagement complexity driver(s):</strong> {drivers(result.engagementComplexityDrivers)}
                    </li>
                </Lines>
                <EngagementReference activeRating={result.engagementComplexityRating} />
                <Lines>
                    <li>
                        <strong>Combined implementation complexity:</strong> {result.combinedComplexityRating} -{' '}
                        {result.combinedComplexityBand} · {result.combinedComplexityReason}
                    </li>
                    <li>
                        <strong>Calculated difficulty / complexity / time:</strong> {result.difficulty} - {result.difficultyBand} /{' '}
                        {result.complexity} / {result.timeRating} - {result.timeRatingBand} · effort index {result.effortIndex}
                    </li>
                    <li>
                        <strong>Calculated time basis:</strong> {result.timeRatingReason}
                    </li>
                    <li>
                        <strong>Calculated time driver(s):</strong> {drivers(result.timeRatingDrivers)}
                    </li>
                    <li>
                        <strong>Calculated difficulty driver(s):</strong> {drivers(result.difficultyDrivers)}
                    </li>
                    <li>
                        <strong>Recommended pattern:</strong>{' '}
                        {result.recommendedPatternId && patternCode ? (
                            <InternalLink to={`/taxonomy?code=${encodeURIComponent(patternCode)}`}>{result.recommendedPatternId}</InternalLink>
                        ) : (
                            result.recommendedPatternId || 'Not selected'
                        )}
                    </li>
                </Lines>
                <Heading level={5}>Decision conditions</Heading>
                <Lines>
                    {conditions.map((condition) => (
                        <li key={condition}>{condition}</li>
                    ))}
                </Lines>
                <Heading level={5}>Required next action</Heading>
                <Message type="warning">
                    <P>{result.nextAction}</P>
                </Message>
            </CollapsiblePanel>
        </div>
    );
}

/**
 * The interactive Phase 1 viability calculator. The questions come from the
 * upstream form (data/generated/viability-calculator.json) and the scoring
 * from services/viabilityCalculator.ts; the result is only calculated once
 * every question has an answer, so an untouched form can't pass for an assessment.
 */
function ViabilityCalculator(): React.JSX.Element {
    const [answers, setAnswers] = useState<Answers>(initialAnswers);
    // As upstream, only the first section starts open.
    const [openSections, setOpenSections] = useState<Set<string>>(() => new Set([viabilityForm.sections[0].title]));
    const [pendingFocus, setPendingFocus] = useState<string | null>(null);
    const [exportMessage, setExportMessage] = useState('');
    const formRef = useRef<HTMLDivElement>(null);
    const resultRef = useRef<HTMLDivElement>(null);

    const progress = useMemo(() => calculatorProgress(answers), [answers]);
    const result = useMemo(() => (progress.complete ? buildCalculatorResult(answers) : null), [answers, progress.complete]);
    const outputTexts = useMemo(() => (result ? calculatorOutputTexts(result) : null), [result]);

    // Focus a question once its section has been opened and rendered.
    useEffect(() => {
        if (!pendingFocus) return;
        const wrapper = formRef.current?.querySelector(`[data-question-id="${pendingFocus}"]`);
        const control = wrapper?.querySelector<HTMLElement>('button, input');
        if (control) {
            control.scrollIntoView?.({ block: 'center' });
            control.focus();
        }
        setPendingFocus(null);
    }, [pendingFocus, openSections]);

    const setAnswer = (id: string, value: string) => {
        setAnswers((current) => ({ ...current, [id]: value }));
        setExportMessage('');
    };

    const openSectionsFor = (section: CalculatorSection): string[] => [section.title, ...(section.subsections || []).flatMap(openSectionsFor)];

    const goToSection = (index: number) => {
        const section = viabilityForm.sections[index];
        if (!section) return;
        const questions = sectionQuestions(section);
        const target = questions.find((q) => !answers[q.id]) || questions[0];
        setOpenSections((current) => new Set([...current, ...openSectionsFor(section)]));
        setPendingFocus(target.id);
    };

    const exportAssessment = () => {
        if (!result) {
            setExportMessage('Answer every question before exporting; the first unanswered question has been selected.');
            goToSection(progress.sections.findIndex((section) => section.answered < section.total));
            return;
        }
        const csv = toCsv(
            CALCULATOR_EXPORT_COLUMNS,
            [CALCULATOR_EXPORT_COLUMNS.map((column) => calculatorExportValue(result, column))]
        );
        downloadFile('Splunk-Onboarding-Viability-Calculator-Result.csv', csv);
        setExportMessage('Exported this assessment as CSV.');
    };

    const togglePanel = (title: string, action: 'open' | 'close') =>
        setOpenSections((current) => {
            const next = new Set(current);
            if (action === 'open') next.add(title);
            else next.delete(title);
            return next;
        });

    const outputValue = (output: CalculatorOutput, index?: number): [string, string | undefined] => {
        if (outputTexts?.[output.id]) return [outputTexts[output.id].value, outputTexts[output.id].note];
        if (index !== undefined) {
            const section = progress.sections[index];
            if (section) {
                return [
                    `${section.answered} of ${section.total} answered`,
                    section.answered === section.total
                        ? 'Section complete. The score appears when every section is complete.'
                        : `Answer the ${section.title.toLowerCase()} below. Choose N/A where it is offered and does not apply.`,
                ];
            }
        }
        return [output.initial, output.noteInitial];
    };

    const renderSection = (section: CalculatorSection, topIndex?: number): React.ReactNode => {
        const questions = sectionQuestions(section);
        const answered = questions.filter((q) => answers[q.id]).length;
        const meta = questions.length ? `${answered} of ${questions.length} answered` : section.meta;
        const next = topIndex !== undefined ? viabilityForm.sections[topIndex + 1] : undefined;
        return (
            <CollapsiblePanel
                key={section.title}
                title={section.title}
                description={meta}
                headingLevel={topIndex !== undefined ? 4 : 5}
                open={openSections.has(section.title)}
                onChange={(_event, { action }) => togglePanel(section.title, action)}
            >
                <P>{section.intro}</P>
                {(section.questions.length > 0 || section.outputs.length > 0) && (
                    <Grid>
                        {section.questions.map((question) => (
                            <QuestionField
                                key={question.id}
                                question={question}
                                value={answers[question.id] || ''}
                                onChange={(value) => setAnswer(question.id, value)}
                            />
                        ))}
                        {section.outputs.map((output) => {
                            const [value, note] = outputValue(output);
                            return <OutputField key={output.id} output={output} value={value} note={note} />;
                        })}
                    </Grid>
                )}
                {section.title === 'Combined implementation complexity' && (
                    <EngagementReference activeRating={result?.engagementComplexityRating} />
                )}
                {section.subsections && (
                    <>
                        <P>{section.groupIntro}</P>
                        {section.subsections.map((sub) => renderSection(sub))}
                    </>
                )}
                {topIndex !== undefined && (
                    <Button
                        appearance="secondary"
                        label={next ? `Next: ${next.title} ›` : 'Review result ›'}
                        onClick={() => {
                            if (next) {
                                goToSection(topIndex + 1);
                            } else {
                                resultRef.current?.scrollIntoView?.({ block: 'start' });
                                resultRef.current?.focus();
                            }
                        }}
                    />
                )}
            </CollapsiblePanel>
        );
    };

    return (
        <div>
            <Toolbar>
                <Button
                    label="Fill typical answers"
                    appearance="secondary"
                    title="Fills every unanswered question with a typical mid-range answer, for a quick estimate"
                    onClick={() => setAnswers((current) => withTypicalAnswers(current))}
                />
                <Button
                    label="Clear answers"
                    appearance="secondary"
                    onClick={() => {
                        setAnswers(initialAnswers());
                        setExportMessage('');
                    }}
                />
                <Button
                    label="Export this assessment (CSV)"
                    appearance="primary"
                    aria-disabled={!progress.complete}
                    aria-describedby={progress.complete ? undefined : 'viabilityExportHintText'}
                    onClick={exportAssessment}
                />
                {!progress.complete && <Hint id="viabilityExportHintText">Available when every question has an answer.</Hint>}
                <Hint role="status">{exportMessage}</Hint>
            </Toolbar>
            <Layout>
                <div ref={formRef}>
                    <Grid>
                        {viabilityForm.details.map((detail) => (
                            <ControlGroup key={detail.id} label={detail.label} labelPosition="top">
                                <Text value={answers[detail.id] ?? ''} onChange={(_e, data) => setAnswer(detail.id, data.value)} />
                            </ControlGroup>
                        ))}
                        <div data-question-id={viabilityForm.pattern.id}>
                            <ControlGroup label={viabilityForm.pattern.label} labelPosition="top" help={viabilityForm.pattern.help}>
                                <Select
                                    value={answers[viabilityForm.pattern.id] || ''}
                                    onChange={(_e, data) => setAnswer(viabilityForm.pattern.id, String(data.value))}
                                    filter
                                >
                                    <Select.Option label={viabilityForm.pattern.placeholder || 'Not selected'} value="" />
                                    {patternIds.map((id) => (
                                        <Select.Option key={id} label={id} value={id} />
                                    ))}
                                </Select>
                            </ControlGroup>
                        </div>
                    </Grid>
                    <Grid>
                        {viabilityForm.scoreOutputs.map((output, index) => {
                            const [value, note] = outputValue(output, index);
                            return <OutputField key={output.id} output={output} value={value} note={note} />;
                        })}
                    </Grid>
                    {viabilityForm.sections.map((section, index) => renderSection(section, index))}
                </div>
                <ResultColumn ref={resultRef} tabIndex={0} role="region" aria-label="Calculated viability">
                    {result ? <ResultView result={result} /> : <PendingResult progress={progress} onGoToSection={goToSection} />}
                </ResultColumn>
            </Layout>
        </div>
    );
}

export default ViabilityCalculator;
