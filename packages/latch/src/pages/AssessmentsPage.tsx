import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Heading from '@splunk/react-ui/Heading';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import Select from '@splunk/react-ui/Select';
import Text from '@splunk/react-ui/Text';
import TextArea from '@splunk/react-ui/TextArea';
import { mixins, variables } from '@splunk/themes';

import PageHeader from '../components/PageHeader';
import { InternalLink } from '../components/RichContent';
import { KpiCards, StatusBadge } from '../components/StatusDisplay';
import NotFoundPage from './NotFoundPage';
import StaticContentPage from './StaticContentPage';
import {
    CDC_DIMENSIONS,
    calculators,
    computeCdc,
    computeIcd,
    computeInp,
    computeValue,
    formDefaults,
    qualityBand,
} from '../services/assessmentCalculators';
import type { Band, CalculatorField, CalculatorForm, Tone } from '../services/assessmentCalculators';
import { downloadFile, toCsv } from '../utils/csv';

const Layout = styled.div`
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(300px, 420px);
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

const Fields = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: ${variables.spacingMedium} ${variables.spacingLarge};
    margin-bottom: ${variables.spacingMedium};

    > .wide {
        grid-column: 1 / -1;
    }
    textarea {
        font-family: ${variables.monoFontFamily};
    }
`;

const Actions = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall};
    margin-top: ${variables.spacingMedium};
`;

const Bars = styled.div`
    display: flex;
    flex-direction: column;
    gap: ${variables.spacingXSmall};
    margin: ${variables.spacingSmall} 0;
`;

const BarRow = styled.div`
    display: grid;
    grid-template-columns: 110px 1fr 56px;
    gap: ${variables.spacingSmall};
    align-items: center;
    ${mixins.typography('smallBody')};

    > div {
        height: 8px;
        border-radius: 4px;
        background: ${variables.backgroundColorSection};
        overflow: hidden;
    }
    > div > div {
        height: 100%;
        background: ${variables.interactiveColorPrimary};
    }
    > strong {
        text-align: right;
    }
`;

const Example = styled.pre`
    margin: ${variables.spacingXSmall} 0 0;
    padding: ${variables.spacingSmall};
    background: ${variables.backgroundColorSection};
    border-radius: ${variables.borderRadius};
    font-family: ${variables.monoFontFamily};
    ${mixins.typography('smallBody')};
    white-space: pre-wrap;
`;

const Pills = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingXSmall};
    margin-bottom: ${variables.spacingMedium};
`;

const RATING_TONES: Record<string, Tone> = {
    Exceptional: 'good', Good: 'good', Excellent: 'good', Complete: 'good', Strong: 'good', 'Very rich': 'good', Rich: 'good',
    Fair: 'warn', Acceptable: 'warn', Limited: 'warn', Moderate: 'warn', Basic: 'warn',
    Poor: 'bad', Fail: 'bad', 'Very noisy': 'bad', Sparse: 'bad',
};

function Rating({ band }: { band: Band }): React.JSX.Element {
    return (
        <P>
            <StatusBadge value={band[0]} kind={RATING_TONES[band[0]] || 'neutral'} /> {band[1]}
        </P>
    );
}

function Bar({ label, percent, value }: { label: string; percent: number; value: string }): React.JSX.Element {
    return (
        <BarRow>
            <span>{label}</span>
            <div aria-hidden="true">
                <div style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} />
            </div>
            <strong>{value}</strong>
        </BarRow>
    );
}

/** One field from the extracted upstream form, as a SUIT control. */
function FormField({
    id,
    field,
    value,
    onChange,
    wide = false,
}: {
    id: string;
    field: CalculatorField;
    value: string;
    onChange: (value: string) => void;
    wide?: boolean;
}): React.JSX.Element {
    let control: React.ReactNode;
    if (field.kind === 'textarea') {
        control = <TextArea value={value} rowsMin={8} rowsMax={20} spellCheck={false} onChange={(_e, data) => onChange(data.value)} />;
    } else if (field.kind === 'select') {
        control = (
            <Select value={value} onChange={(_e, data) => onChange(String(data.value))}>
                {(field.options || []).map((o) => (
                    <Select.Option key={o.value} label={o.label} value={o.value} />
                ))}
            </Select>
        );
    } else {
        control = <Text value={value} inputMode={field.kind === 'number' ? 'decimal' : undefined} onChange={(_e, data) => onChange(data.value)} />;
    }
    return (
        <div className={wide || field.kind === 'textarea' ? 'wide' : undefined} data-field={id}>
            <ControlGroup label={field.label} labelPosition="top" help={field.help}>
                {control}
            </ControlGroup>
            {field.kind === 'textarea' && field.placeholder && <Example aria-label={`${field.label}: example`}>{field.placeholder}</Example>}
        </div>
    );
}

function useFormState(form: CalculatorForm) {
    const [values, setValues] = useState<Record<string, string>>(() => formDefaults(form));
    const field = (id: string, wide = false) => (
        <FormField id={id} field={form.fields[id]} value={values[id] ?? ''} onChange={(v) => setValues((cur) => ({ ...cur, [id]: v }))} wide={wide} />
    );
    return { values, field, reset: () => setValues(formDefaults(form)) };
}

const csvCells = (rows: unknown[][]) => toCsv(rows[0].map(String), rows.slice(1));

function Intro({ form, index }: { form: CalculatorForm; index: number }): React.JSX.Element | null {
    const intro = form.intros[index];
    if (!intro) return null;
    return (
        <>
            <Heading level={3}>{intro.heading}</Heading>
            <P>{intro.text}</P>
        </>
    );
}

function Notes({ form }: { form: CalculatorForm }): React.JSX.Element | null {
    if (!form.notes.length) return null;
    return (
        <Message type="info">
            {form.notes.map((note) => (
                <P key={note}>{note}</P>
            ))}
        </Message>
    );
}

// ---------------------------------------------------------------------------

function QualityCalculator({ type }: { type: 'timestamp' | 'format' }): React.JSX.Element {
    const def = calculators.quality[type];
    const [scores, setScores] = useState<string[]>(() => def.criteria.map(() => ''));
    const [notes, setNotes] = useState<string[]>(() => def.criteria.map(() => ''));
    const completed = scores.filter((s) => s !== '').length;
    const total = scores.reduce((sum, s) => sum + (s === '' ? 0 : Number(s)), 0);
    const band = qualityBand(total, completed);
    const exportCsv = () => {
        const rows: unknown[][] = [
            ['Assessment', def.title],
            ['Taxonomy Reference', def.taxonomy],
            ['Total Score', `${total}/24`],
            ['Rating', band[0]],
            ['Interpretation', band[1]],
            ['Generated', new Date().toISOString()],
            ['Criterion', 'Score', 'Selected Assessment', 'Notes / Evidence'],
            ...def.criteria.map(([name, levels], i) => [name, scores[i], scores[i] === '' ? '' : levels[Number(scores[i])], notes[i]]),
        ];
        downloadFile(`${type}-quality-assessment.csv`, csvCells(rows));
    };
    return (
        <Layout>
            <Card aria-labelledby="qualityCriteriaTitle">
                <Heading level={3} id="qualityCriteriaTitle">
                    Assessment criteria
                </Heading>
                <P>Select a score from 0 to 4 for each criterion and optionally record supporting evidence.</P>
                {def.criteria.map(([name, levels], i) => (
                    <Fields key={name}>
                        <ControlGroup label={name} labelPosition="top">
                            <Select
                                value={scores[i]}
                                placeholder="Select score…"
                                onChange={(_e, data) => setScores(scores.map((s, j) => (j === i ? String(data.value) : s)))}
                            >
                                {[4, 3, 2, 1, 0].map((score) => (
                                    <Select.Option key={score} label={`${score} — ${levels[score]}`} value={String(score)} />
                                ))}
                            </Select>
                        </ControlGroup>
                        <ControlGroup label={`${name}: notes / evidence`} labelPosition="top">
                            <Text value={notes[i]} onChange={(_e, data) => setNotes(notes.map((n, j) => (j === i ? data.value : n)))} />
                        </ControlGroup>
                    </Fields>
                ))}
            </Card>
            <Card aria-labelledby="qualityResultTitle">
                <Heading level={3} id="qualityResultTitle">
                    Assessment result
                </Heading>
                <P>Calculated using the six-criterion 0–24 quality model.</P>
                <KpiCards items={[{ label: 'Score', value: `${total} / 24`, note: `${completed} of 6 criteria scored` }]} label="Quality score" />
                <Rating band={band} />
                <Bars>
                    {def.criteria.map(([name], i) => (
                        <Bar key={name} label={name} percent={scores[i] === '' ? 0 : (Number(scores[i]) / 4) * 100} value={scores[i] === '' ? 'Not scored' : `${scores[i]}/4`} />
                    ))}
                </Bars>
                <Actions>
                    <Button appearance="secondary" label="Reset" onClick={() => { setScores(def.criteria.map(() => '')); setNotes(def.criteria.map(() => '')); }} />
                    <Button appearance="primary" label="Export CSV" onClick={exportCsv} />
                </Actions>
            </Card>
        </Layout>
    );
}

function InpCalculator(): React.JSX.Element {
    const form = calculators.inp;
    const { values, field, reset } = useFormState(form);
    const r = computeInp(values.inpEventLines ?? '', values.inpMinimum ?? '');
    const metric = (values.inpMetricName || 'Investigative value').trim();
    const exportCsv = () => {
        const rows: unknown[][] = [
            ['Assessment', 'Investigative Noise Percentage (INP)'],
            ['Taxonomy Reference', 'TAX-07.23'],
            ['Metric', metric],
            ['Minimum Useful Threshold', r.threshold],
            ['Lines Supplied', r.rows.length],
            ['Valid Classified Events', r.valid],
            ['Signal Events', r.signal],
            ['Signal Percentage', r.valid ? r.signalPercent.toFixed(4) : '0'],
            ['Noise Events', r.noise],
            ['Investigative Noise Percentage', r.valid ? r.noisePercent.toFixed(4) : '0'],
            ['Excluded Lines', r.invalid],
            ['Generated', new Date().toISOString()],
            [],
            ['Line', 'Input', 'Numeric Score', 'Classification', 'Included in Denominator'],
            ...r.rows.map((row) => [row.index, row.line.trim(), row.score, row.classification, row.valid ? 'Y' : 'N']),
        ];
        downloadFile('investigative-noise-percentage-assessment.csv', csvCells(rows));
    };
    return (
        <Layout>
            <Card aria-labelledby="inpFormTitle">
                <Intro form={form} index={0} />
                <Fields>
                    {field('inpMetricName')}
                    {field('inpMinimum')}
                    {field('inpEventLines')}
                </Fields>
                <Notes form={form} />
            </Card>
            <Card aria-label="INP result">
                <Intro form={form} index={1} />
                <KpiCards
                    label="INP result"
                    items={[
                        { label: 'Investigative noise', value: `${r.noisePercent.toFixed(1)}%`, note: `${r.noise} event${r.noise === 1 ? '' : 's'}` },
                        { label: 'Investigative signal', value: `${r.signalPercent.toFixed(1)}%`, note: `${r.signal} event${r.signal === 1 ? '' : 's'}` },
                        { label: 'Lines', value: String(r.rows.length), note: `${r.valid} valid, ${r.invalid} excluded` },
                    ]}
                />
                <Rating band={r.band} />
                <P>
                    Threshold {r.threshold} on {metric}.
                </P>
                <Bars>
                    <Bar label="Signal" percent={r.signalPercent} value={`${r.signalPercent.toFixed(1)}%`} />
                    <Bar label="Noise" percent={r.noisePercent} value={`${r.noisePercent.toFixed(1)}%`} />
                </Bars>
                <Actions>
                    <Button appearance="secondary" label="Reset" onClick={reset} />
                    <Button appearance="primary" label="Export CSV" onClick={exportCsv} />
                </Actions>
            </Card>
        </Layout>
    );
}

function CdcCalculator(): React.JSX.Element {
    const form = calculators.cdc;
    const { values, field, reset } = useFormState(form);
    const r = computeCdc(values.cdcEventLines ?? '', values.cdcMinimumDimensions ?? '');
    const total = r.rows.length;
    const exportCsv = () => {
        const rows: unknown[][] = [
            ['Assessment', 'Context Dimension Coverage (CDC)'],
            ['Taxonomy Reference', 'TAX-07.22'],
            ['Total Dimensions', 7],
            ['Minimum Dimensions', r.minimum],
            ['Events Analysed', total],
            ['Average Dimensions', r.average.toFixed(4)],
            ['Average CDC Percentage', r.percent.toFixed(4)],
            ['Useful Events', r.useful],
            ['Useful Percentage', (total ? (r.useful / total) * 100 : 0).toFixed(4)],
            ['Noise Events', r.noise],
            ['Noise Percentage', (total ? (r.noise / total) * 100 : 0).toFixed(4)],
            ['Generated', new Date().toISOString()],
            [],
            ['Event Line', 'Input', 'Dimensions Covered', 'CDC Percentage', 'Classification', 'When', 'Who', 'Where', 'What', 'Outcome', 'Impact', 'Correlation'],
            ...r.rows.map((row) => [
                row.event,
                row.source,
                row.count,
                row.cdc.toFixed(4),
                row.useful ? 'Useful' : 'Noise',
                ...row.dimensions.map((d) => {
                    if (d === null) return '';
                    return d ? 'Y' : 'N';
                }),
            ]),
        ];
        downloadFile('context-dimension-coverage-assessment.csv', csvCells(rows));
    };
    return (
        <Layout>
            <Card>
                <Intro form={form} index={0} />
                <Fields>{field('cdcMinimumDimensions')}</Fields>
                <P>The seven dimensions:</P>
                <Pills>
                    {form.dimensions.map((d) => (
                        <StatusBadge key={d.description} value={d.name || d.description} kind="neutral" />
                    ))}
                </Pills>
                <Fields>{field('cdcEventLines')}</Fields>
                <Notes form={form} />
            </Card>
            <Card aria-label="CDC result">
                <Intro form={form} index={1} />
                <KpiCards
                    label="CDC result"
                    items={[
                        { label: 'Average CDC', value: `${r.percent.toFixed(1)}%`, note: `${r.average.toFixed(2)} of 7 dimensions` },
                        { label: 'Useful events', value: `${(total ? (r.useful / total) * 100 : 0).toFixed(1)}%`, note: `${r.useful} event${r.useful === 1 ? '' : 's'} at ≥ ${r.minimum} dimensions` },
                        { label: 'Noise', value: `${(total ? (r.noise / total) * 100 : 0).toFixed(1)}%`, note: `${r.noise} event${r.noise === 1 ? '' : 's'} below ${r.minimum} dimensions` },
                        { label: 'Events', value: String(total), note: `${r.full} with all seven dimensions` },
                    ]}
                />
                <Rating band={r.band} />
                {r.dimensionCoverage ? (
                    <>
                        <strong>Per-dimension coverage ({r.dimensionCoverage.events} classifiable events)</strong>
                        <Bars>
                            {CDC_DIMENSIONS.map((d, i) => {
                                const pct = (r.dimensionCoverage as { percents: number[] }).percents[i];
                                return <Bar key={d} label={d[0].toUpperCase() + d.slice(1)} percent={pct} value={`${pct.toFixed(1)}%`} />;
                            })}
                        </Bars>
                    </>
                ) : (
                    total > 0 && <P>Per-dimension coverage requires named dimensions or seven binary values; numeric counts support aggregate CDC only.</P>
                )}
                <Actions>
                    <Button appearance="secondary" label="Reset" onClick={reset} />
                    <Button appearance="primary" label="Export CSV" onClick={exportCsv} />
                </Actions>
            </Card>
        </Layout>
    );
}

function IcdCalculator(): React.JSX.Element {
    const form = calculators.icd;
    const { values, field, reset } = useFormState(form);
    const r = computeIcd(values.icdEventLines ?? '', values.icdCatalogueSize ?? '', values.icdMinimumTypes ?? '');
    const maxBucket = Math.max(1, ...r.distribution.map((b) => b.events));
    const exportCsv = () => {
        const rows: unknown[][] = [
            ['Assessment', 'Investigative Context Density (ICD)'],
            ['Taxonomy Reference', 'TAX-07.11'],
            ['Catalogue Size', r.catalogueSize],
            ['Minimum Useful Types', r.minimum],
            ['Events Analysed', r.rows.length],
            ['Average Context Types', r.averageTypes.toFixed(4)],
            ['Average ICD Percentage', r.averagePercent.toFixed(4)],
            ['Signal Events', r.signal],
            ['Signal Percentage', r.rows.length ? r.signalPercent.toFixed(4) : '0'],
            ['Noise Events', r.noise],
            ['Noise Percentage', r.rows.length ? r.noisePercent.toFixed(4) : '0'],
            ['Generated', new Date().toISOString()],
            [],
            ['Event Line', 'Input', 'Distinct Context Types', 'ICD Percentage', 'Classification'],
            ...r.rows.map((row) => [row.event, row.source, row.contextTypes, row.icd.toFixed(4), row.useful ? 'Signal' : 'Noise']),
        ];
        downloadFile('investigative-context-density-assessment.csv', csvCells(rows));
    };
    return (
        <Layout>
            <Card>
                <Intro form={form} index={0} />
                <Fields>
                    {field('icdCatalogueSize')}
                    {field('icdMinimumTypes')}
                    {field('icdEventLines')}
                </Fields>
                <Notes form={form} />
            </Card>
            <Card aria-label="ICD result">
                <Intro form={form} index={1} />
                <KpiCards
                    label="ICD result"
                    items={[
                        { label: 'Average ICD', value: `${r.averagePercent.toFixed(1)}%`, note: `${r.averageTypes.toFixed(2)} types, out of ${r.catalogueSize}` },
                        { label: 'Signal', value: `${r.signalPercent.toFixed(1)}%`, note: `${r.signal} event${r.signal === 1 ? '' : 's'} at ≥ ${r.minimum} types` },
                        { label: 'Noise', value: `${r.noisePercent.toFixed(1)}%`, note: `${r.noise} event${r.noise === 1 ? '' : 's'} below ${r.minimum} types` },
                        { label: 'Events', value: String(r.rows.length), note: `${r.full} with the full catalogue` },
                    ]}
                />
                <Rating band={r.band} />
                {r.distribution.length > 0 && (
                    <>
                        <strong>Distribution by context-type count</strong>
                        <Bars>
                            {r.distribution.map((b) => (
                                <Bar key={b.count} label={`${b.count} type${b.count === 1 ? '' : 's'}`} percent={(b.events / maxBucket) * 100} value={String(b.events)} />
                            ))}
                        </Bars>
                    </>
                )}
                <Actions>
                    <Button appearance="secondary" label="Reset" onClick={reset} />
                    <Button appearance="primary" label="Export CSV" onClick={exportCsv} />
                </Actions>
            </Card>
        </Layout>
    );
}

const VALUE_FIELDS = [
    'valueSource', 'valueSample', 'valueGb', 'valueParse', 'valueTimestamp', 'valueSchema', 'valueReconstructible', 'valuePivotDensity',
    'valueBreadth', 'valueAction', 'valueOutcome', 'valueEntitiesSample', 'valueEntitiesEnv', 'valueDetection', 'valueEvidence',
    'reviewDays', 'reviewInvestigations', 'reviewDetections', 'reviewAlerts', 'reviewTP',
];

function ValueCalculator(): React.JSX.Element {
    const form = calculators.value;
    const { values, field, reset } = useFormState(form);
    const r = computeValue(values);
    const totalText = r.total === null ? '—' : r.total.toFixed(1);
    const densityText = r.density === null ? '—' : `${r.density.toFixed(2)} / GB/day`;
    const exportCsv = () => {
        const rows: unknown[][] = [
            ['Field', 'Value'],
            ...VALUE_FIELDS.map((id) => [id, values[id] ?? '']),
            ['gate', r.gate ? 'PASS' : 'FAIL'],
            ['value_score', totalText],
            ['cyber_value_density', densityText],
            ['verdict', r.verdict],
            ['confirmed_use_per_90d', r.reviewUse.toFixed(2)],
            ['review_action', r.reviewAction],
        ];
        downloadFile('log-source-cyber-value-assessment.csv', csvCells(rows));
    };
    return (
        <Layout>
            <Card>
                <Intro form={form} index={0} />
                <Fields>
                    {field('valueSource', true)}
                    {field('valueSample')}
                    {field('valueGb')}
                </Fields>
                <Heading level={4}>Gates</Heading>
                <Fields>
                    {field('valueParse')}
                    {field('valueTimestamp')}
                    {field('valueSchema')}
                </Fields>
                <Heading level={4}>Value measurements</Heading>
                <Fields>
                    {['valueReconstructible', 'valuePivotDensity', 'valueBreadth', 'valueAction', 'valueOutcome', 'valueEntitiesSample', 'valueEntitiesEnv'].map((id) => (
                        <React.Fragment key={id}>{field(id)}</React.Fragment>
                    ))}
                    {field('valueDetection', true)}
                    {field('valueEvidence', true)}
                </Fields>
            </Card>
            <Card aria-label="Cyber value result">
                <Intro form={form} index={1} />
                <KpiCards
                    label="Cyber value result"
                    items={[
                        { label: 'Gates', value: r.gate ? 'PASS' : 'FAIL', note: 'Parse rate ≥ 95%, timestamp and stable schema' },
                        { label: 'Value score', value: totalText, note: 'Out of 40' },
                        { label: 'Cyber value density', value: densityText, note: 'Value score per GB/day' },
                    ]}
                />
                <P>
                    <StatusBadge value={r.verdict} kind={r.verdictTone} />
                </P>
                <Bars>
                    {r.scores.map((s) => (
                        <Bar key={s.label} label={`${s.label} ${s.weight}`} percent={(s.score / 5) * 100} value={`${s.score}/5`} />
                    ))}
                </Bars>
                <Heading level={4}>90-day review</Heading>
                <Fields>
                    {['reviewDays', 'reviewInvestigations', 'reviewDetections', 'reviewAlerts', 'reviewTP'].map((id) => (
                        <React.Fragment key={id}>{field(id)}</React.Fragment>
                    ))}
                </Fields>
                <P>
                    Confirmed use per 90 days: <strong>{r.reviewUse.toFixed(2)}</strong>
                </P>
                <P>
                    <StatusBadge value={r.reviewAction} kind={r.reviewTone} />
                </P>
                <Actions>
                    <Button appearance="secondary" label="Reset" onClick={reset} />
                    <Button appearance="primary" label="Export CSV" onClick={exportCsv} />
                </Actions>
            </Card>
        </Layout>
    );
}

interface CalculatorPageSpec {
    title: string;
    subtitle: string;
    render: () => React.ReactNode;
}

const CALCULATORS: Record<string, CalculatorPageSpec> = {
    'timestamp-quality': {
        title: calculators.quality.timestamp.title,
        subtitle: `${calculators.quality.timestamp.subtitle} Taxonomy reference: ${calculators.quality.timestamp.taxonomy}.`,
        render: () => <QualityCalculator type="timestamp" />,
    },
    'log-format-quality': {
        title: calculators.quality.format.title,
        subtitle: `${calculators.quality.format.subtitle} Taxonomy reference: ${calculators.quality.format.taxonomy}.`,
        render: () => <QualityCalculator type="format" />,
    },
    inp: { title: calculators.inp.title, subtitle: calculators.inp.subtitle, render: () => <InpCalculator /> },
    cdc: { title: calculators.cdc.title, subtitle: calculators.cdc.subtitle, render: () => <CdcCalculator /> },
    icd: { title: calculators.icd.title, subtitle: calculators.icd.subtitle, render: () => <IcdCalculator /> },
    'cyber-value': { title: calculators.value.title || 'Log Source Cyber Value', subtitle: calculators.value.subtitle, render: () => <ValueCalculator /> },
};

/**
 * The Assessment hub, and at /assessments/<id> each Assessment Centre
 * calculator: timestamp and log-format quality, INP, CDC, ICD and log source
 * cyber value.
 */
function AssessmentsPage(): React.JSX.Element {
    const { id } = useParams();
    if (!id) return <StaticContentPage pageKey="assessments" title="Assessment hub" />;
    const spec = CALCULATORS[id];
    if (!spec) return <NotFoundPage />;
    return (
        <div>
            <P>
                <InternalLink to="/assessments">← Assessment hub</InternalLink>
            </P>
            <PageHeader eyebrow="Assessment Centre" title={spec.title} summary={spec.subtitle} />
            {spec.render()}
        </div>
    );
}

export default AssessmentsPage;
