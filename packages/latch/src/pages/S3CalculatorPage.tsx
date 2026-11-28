import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Message from '@splunk/react-ui/Message';
import Modal from '@splunk/react-ui/Modal';
import NumberInput from '@splunk/react-ui/Number';
import P from '@splunk/react-ui/Paragraph';
import Select from '@splunk/react-ui/Select';
import Switch from '@splunk/react-ui/Switch';
import Table from '@splunk/react-ui/Table';
import Text from '@splunk/react-ui/Text';
import { mixins, variables } from '@splunk/themes';

import RichContent, { richElementId, richText } from '../components/RichContent';
import { BarChart, LineChart } from '../components/SimpleCharts';
import { KpiCards, ScoreBar, StatusBadge } from '../components/StatusDisplay';
import StaticContentPage from './StaticContentPage';
import {
    S3C_FIELDS,
    S3C_RETENTION_PRESETS,
    assumptions,
    breakEven,
    capacityCsv,
    capacityFigures,
    computeS3c,
    computeScenarios,
    costSummaryCsv,
    costTrend,
    defaultS3cState,
    formatOutput,
    getPath,
    markdownReport,
    normalizeS3cState,
    projectCosts,
    recommendations,
    s3cInt,
    s3cMoney,
    s3cNum,
    scenarioCsv,
    setPath,
    storageGrowth,
} from '../services/s3Calculator';
import type { S3cField, S3cResults, S3cScenario, S3cState, S3cTone } from '../services/s3Calculator';
import type { RichNode } from '../types/richContent';
import { downloadFile, toCsv } from '../utils/csv';

const STATE_KEY = 'latch.s3calc.state.v1';
const SCENARIOS_KEY = 'latch.s3calc.scenarios.v1';
/** The calculator opens on its inputs and its answer; the rest is a click (or "Go to section") away. */
const OPEN_AT_START = ['s3c-overview', 's3c-volume', 's3c-cost-summary'];

interface SavedScenario {
    id: string;
    name: string;
    state: unknown;
}

/** Browser-local persistence; storage that is full, disabled or corrupt is ignored. */
function readStorage<T>(key: string, fallback: T): T {
    try {
        const raw = window.localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
        return fallback;
    }
}

function writeStorage(key: string, value: unknown): void {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Nothing to do: the calculator still works, it just won't remember.
    }
}

/* ---------- the page content, split into its sections ---------- */

interface CalculatorSection {
    id: string;
    title: string;
    nodes: RichNode[];
}

function parts(node: RichNode): {
    tag: string;
    props: Record<string, unknown>;
    children: RichNode[];
} | null {
    if (!Array.isArray(node)) return null;
    const [tag, maybeProps, ...rest] = node as [string, ...unknown[]];
    const hasProps = typeof maybeProps === 'object' && maybeProps !== null && !Array.isArray(maybeProps);
    return {
        tag,
        props: hasProps ? (maybeProps as Record<string, unknown>) : {},
        children: (hasProps ? rest : [maybeProps, ...rest]).filter((child) => child !== undefined) as RichNode[],
    };
}

/** Each heading one level down: the section title becomes the panel's own heading. */
function demoteHeadings(node: RichNode): RichNode {
    const p = parts(node);
    if (!p) return node;
    const match = /^h([1-5])$/.exec(p.tag);
    const tag = match ? `h${Number(match[1]) + 1}` : p.tag;
    const children = p.children.map(demoteHeadings);
    return (Object.keys(p.props).length ? [tag, p.props, ...children] : [tag, ...children]) as RichNode;
}

/** The page's <section>s: id, the title from its heading block, and the rest of its content. */
export function splitSections(nodes: RichNode[]): CalculatorSection[] {
    return nodes.flatMap((node) => {
        const section = parts(node);
        if (!section || section.tag !== 'section' || typeof section.props.id !== 'string') return [];
        const [heading, ...rest] = section.children;
        const inner = parts(heading)?.children.map(parts)[0];
        const titleNode = inner?.children.find((child) => parts(child)?.tag === 'h3');
        const intro = inner?.children.filter((child) => child !== titleNode) ?? [];
        return [
            {
                id: section.props.id,
                title: titleNode ? richText([titleNode]) : section.props.id,
                nodes: [...intro, ...rest].map(demoteHeadings),
            },
        ];
    });
}

/** Every slot name in the nodes. */
function slotNames(nodes: RichNode[], found: string[] = []): string[] {
    nodes.forEach((node) => {
        const p = parts(node);
        if (!p) return;
        if (p.tag === 'slot' && typeof p.props.name === 'string') found.push(p.props.name);
        else slotNames(p.children, found);
    });
    return found;
}

/* ---------- styles ---------- */

const Bar = styled.div`
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall} ${variables.spacingMedium};
    align-items: center;
    padding: ${variables.spacingSmall} 0;
    margin-bottom: ${variables.spacingMedium};
    background: ${variables.backgroundColorPage};
    border-bottom: 1px solid ${variables.borderColorWeak};
`;

const Totals = styled.span`
    ${mixins.typography('body')};
    flex: 1 1 auto;
`;

const Panels = styled.div`
    display: flex;
    flex-direction: column;
    gap: ${variables.spacingSmall};

    > div {
        scroll-margin-top: 64px;
    }
`;

const Notes = styled.div`
    display: flex;
    flex-direction: column;
    gap: ${variables.spacingSmall};
    margin-bottom: ${variables.spacingMedium};
`;

const SavedList = styled.ul`
    list-style: none;
    padding: 0;
    margin: 0 0 ${variables.spacingMedium};

    li {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: ${variables.spacingSmall};
        padding: ${variables.spacingXSmall} 0;
        border-bottom: 1px solid ${variables.borderColorWeak};
    }
    li > span {
        flex: 1 1 200px;
    }
`;

const CellInput = styled.div`
    min-width: 110px;
`;

/** A field's label and control, pushed to the bottom of its grid cell so controls line up when labels wrap. */
const FieldCell = styled.div`
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    height: 100%;
`;

const TableScroll = styled.div`
    overflow-x: auto;
    margin-bottom: ${variables.spacingMedium};
`;

const NoWrap = styled.span`
    white-space: nowrap;
`;

/** Short figures ("A$16,442.07", "54.8 TB") stay on one line; prose wraps. */
function Figure({ children }: { children: React.ReactNode }): React.JSX.Element {
    if (typeof children === 'string' && children.length <= 24 && /\d/.test(children)) return <NoWrap>{children}</NoWrap>;
    return <span>{children}</span>;
}

/* ---------- controls ---------- */

interface FieldProps {
    field: S3cField;
    state: S3cState;
    draft: number | undefined;
    hasDraft: boolean;
    onValue: (path: string, value: unknown) => void;
    onDraft: (path: string, value: number | undefined | null) => void;
}

function clampToField(field: S3cField, value: number): number {
    let next = Number.isFinite(value) ? value : 0;
    if (field.min !== undefined && next < field.min) next = field.min;
    if (field.max !== undefined && next > field.max) next = field.max;
    return next;
}

/** One control bound to a state path: a number, text, select or checkbox. */
function Field({ field, state, draft, hasDraft, onValue, onDraft }: FieldProps): React.JSX.Element {
    const value = getPath(state, field.path);
    if (field.kind === 'checkbox') {
        return (
            <FieldCell>
                <Switch appearance="checkbox" selected={Boolean(value)} onClick={() => onValue(field.path, !value)}>
                    {field.label}
                </Switch>
            </FieldCell>
        );
    }
    const control = (() => {
        if (field.kind === 'select') {
            const numeric = typeof getPath(defaultS3cState(), field.path) === 'number';
            return (
                <Select value={String(value)} onChange={(_e, data) => onValue(field.path, numeric ? Number(data.value) : String(data.value))}>
                    {(field.options ?? []).map((option) => (
                        <Select.Option key={option.value} label={option.label} value={option.value} />
                    ))}
                </Select>
            );
        }
        if (field.kind === 'number') {
            return (
                <NumberInput
                    value={hasDraft ? draft : (value as number)}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    onChange={(_e, data) => {
                        // Upstream treats an empty or out-of-range entry as 0 / the nearest bound,
                        // while leaving the box as typed until the user moves on.
                        onDraft(field.path, data.value);
                        onValue(field.path, clampToField(field, data.value ?? 0));
                    }}
                    onBlur={() => onDraft(field.path, null)}
                />
            );
        }
        return <Text value={String(value ?? '')} onChange={(_e, data) => onValue(field.path, data.value)} />;
    })();
    return (
        <FieldCell>
            <ControlGroup label={field.label} labelPosition="top">
                {control}
            </ControlGroup>
        </FieldCell>
    );
}

/* ---------- result displays ---------- */

const TONE_KIND: Record<S3cTone, 'good' | 'warn' | 'bad'> = {
    excellent: 'good',
    good: 'good',
    moderate: 'warn',
    high: 'bad',
    severe: 'bad',
};

function StorageClassTable({ state, onValue }: { state: S3cState; onValue: (path: string, value: unknown) => void }): React.JSX.Element {
    const columns: Array<{
        key: 'pctOfData' | 'costPerGbMonth' | 'minDurationDays' | 'retrievalPerGb';
        label: string;
        aria: string;
        max?: number;
        step: number;
    }> = [
        {
            key: 'pctOfData',
            label: '% of data stored',
            aria: '% of data stored',
            max: 100,
            step: 1,
        },
        {
            key: 'costPerGbMonth',
            label: 'Cost / GB-month',
            aria: 'cost per GB-month',
            step: 0.0001,
        },
        {
            key: 'minDurationDays',
            label: 'Min duration (days)',
            aria: 'minimum duration in days',
            step: 1,
        },
        {
            key: 'retrievalPerGb',
            label: 'Retrieval cost / GB',
            aria: 'retrieval cost per GB',
            step: 0.001,
        },
    ];
    return (
        <Table stripeRows>
            <Table.Head>
                <Table.HeadCell>Storage class</Table.HeadCell>
                {columns.map((column) => (
                    <Table.HeadCell key={column.key}>{column.label}</Table.HeadCell>
                ))}
            </Table.Head>
            <Table.Body>
                {state.s3Storage.classes.map((cl, i) => (
                    <Table.Row key={cl.id}>
                        <Table.Cell>{cl.name}</Table.Cell>
                        {columns.map((column) => (
                            <Table.Cell key={column.key}>
                                <CellInput>
                                    <NumberInput
                                        aria-label={`${cl.name} ${column.aria}`}
                                        value={cl[column.key]}
                                        min={0}
                                        max={column.max}
                                        step={column.step}
                                        onChange={(_e, data) =>
                                            onValue(
                                                `s3Storage.classes.${i}.${column.key}`,
                                                Math.min(column.max ?? Infinity, Math.max(0, data.value ?? 0))
                                            )
                                        }
                                    />
                                </CellInput>
                            </Table.Cell>
                        ))}
                    </Table.Row>
                ))}
            </Table.Body>
        </Table>
    );
}

function SimpleTable({
    head,
    rows,
    emphasizeLast = false,
}: {
    head: string[];
    rows: React.ReactNode[][];
    emphasizeLast?: boolean;
}): React.JSX.Element {
    return (
        <TableScroll>
            <Table stripeRows>
                <Table.Head>
                    {head.map((label) => (
                        <Table.HeadCell key={label} truncate={false}>
                            {label}
                        </Table.HeadCell>
                    ))}
                </Table.Head>
                <Table.Body>
                    {rows.map((row, i) => (
                    // Rows are positional and never reorder.
                    // eslint-disable-next-line react/no-array-index-key
                        <Table.Row key={i}>
                            {row.map((cell, j) => (
                            // eslint-disable-next-line react/no-array-index-key
                                <Table.Cell key={j}>
                                    {emphasizeLast && i === rows.length - 1 ? (
                                        <strong>
                                            <Figure>{cell}</Figure>
                                        </strong>
                                    ) : (
                                        <Figure>{cell}</Figure>
                                    )}
                                </Table.Cell>
                            ))}
                        </Table.Row>
                    ))}
                </Table.Body>
            </Table>
        </TableScroll>
    );
}

function ScenarioTable({ scenarios, money }: { scenarios: S3cScenario[]; money: (n: number) => string }): React.JSX.Element {
    return (
        <SimpleTable
            head={['Scenario', 'Splunk indexed GB/day', 'Stored TB', 'Search TB/month', 'Monthly cost', 'Annual cost', '3-year cost', '5-year cost']}
            rows={scenarios.map(({ name, results: res, badges }) => [
                <div key="name">
                    <strong>{name}</strong>
                    <div>
                        {badges.map((badge) => (
                            <span key={badge.label} style={{ marginInlineEnd: 4 }}>
                                <StatusBadge value={badge.label} kind={badge.tone === 'good' ? 'good' : 'bad'} />
                            </span>
                        ))}
                    </div>
                </div>,
                `${s3cInt(res.indexedGbDay)} GB/day`,
                `${s3cNum(res.storedTb, 1)} TB`,
                `${s3cNum(res.tbScannedMonth, 1)} TB`,
                money(res.totalMonthly),
                money(res.totalAnnual),
                money(res.totalAnnual * 3),
                money(res.totalAnnual * 5),
            ])}
        />
    );
}

function BreakEvenOutput({ state, results }: { state: S3cState; results: S3cResults }): React.JSX.Element {
    const be = breakEven(state, results);
    const money = (n: number) => s3cMoney(n, state.meta);
    return (
        <div>
            <P>
                Keeping this volume fully indexed in Splunk costs an estimated <strong>{money(be.splunkFullMonthly)}/month</strong> (
                {s3cNum(be.splunkCostPerGbMonth, 3)}/GB × {s3cNum(results.compressedGbDay, 1)} GB/day).
            </P>
            <P>
                S3 fixed costs (storage + PUT + KMS + Glue) are an estimated <strong>{money(be.s3FixedMonthly)}/month</strong>, leaving roughly{' '}
                <strong>{money(Math.max(0, be.budgetForSearch))}/month</strong> of &ldquo;budget&rdquo; before Federated Search costs would exceed the
                Splunk-indexed alternative.
            </P>
            <P>
                At an estimated per-search cost of <strong>{money(be.perSearchCost)}</strong>, the break-even point is approximately{' '}
                <strong>
                    {Number.isFinite(be.breakEvenSearchesDay)
                        ? `${s3cInt(be.breakEvenSearchesDay)} searches/day (${s3cInt(be.breakEvenSearchesMonth)}/month)`
                        : 'not reachable at $0 per-search cost'}
                </strong>
                . Beyond that search frequency, this planning model suggests Splunk indexing may become the more economical option for this dataset.
            </P>
            <Message type="info">
                <P>
                    This is a planning model built entirely from the assumptions entered above -- not contractual pricing guidance. Validate per-GB
                    Splunk cost, per-search cost components and actual usage patterns before using this to justify an architecture decision.
                </P>
            </Message>
        </div>
    );
}

/* ---------- the page ---------- */

/**
 * The S3 & Federated Search cost and size calculator: the upstream page's
 * own content, with its controls, live figures, tables and charts rendered
 * in place (slots named by scripts/extract-content.js), one collapsible panel
 * per section. Inputs and saved scenarios persist in this browser.
 */
function S3CalculatorPage(): React.JSX.Element {
    const [state, setState] = useState<S3cState>(() => normalizeS3cState(readStorage(STATE_KEY, {})));
    const [drafts, setDrafts] = useState<Record<string, number | undefined>>({});
    const [saved, setSaved] = useState<SavedScenario[]>(() => readStorage<SavedScenario[]>(SCENARIOS_KEY, []));
    const [notes, setNotes] = useState<Record<string, string>>({});
    const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(OPEN_AT_START.map((id) => [id, true])));
    const [dialog, setDialog] = useState<{ kind: 'reset' } | { kind: 'rename' | 'delete'; id: string; name: string } | null>(null);
    const [importError, setImportError] = useState('');
    const [searchParams] = useSearchParams();
    const fileRef = useRef<HTMLInputElement>(null);
    const dialogTrigger = useRef<HTMLElement | null>(null);
    const openDialog = (event: React.MouseEvent<HTMLElement>, next: NonNullable<typeof dialog>) => {
        dialogTrigger.current = event.currentTarget;
        setDialog(next);
    };
    const sectionsRef = useRef<CalculatorSection[]>([]);

    const results = useMemo(() => computeS3c(state), [state]);
    const scenarios = useMemo(() => computeScenarios(state), [state]);
    const money = (n: number) => s3cMoney(n, state.meta);

    useEffect(() => writeStorage(STATE_KEY, state), [state]);
    useEffect(() => writeStorage(SCENARIOS_KEY, saved), [saved]);

    // A link to ?section=<id> (e.g. "Pricing Configuration") opens that section.
    const sectionParam = searchParams.get('section');
    useEffect(() => {
        if (sectionParam) setOpen((current) => ({ ...current, [sectionParam]: true }));
    }, [sectionParam]);

    const onValue = (path: string, value: unknown) => setState((current) => setPath(current, path, value));
    const onDraft = (path: string, value: number | undefined | null) =>
        setDrafts((current) => {
            const next = { ...current };
            if (value === null) delete next[path];
            else next[path] = value;
            return next;
        });

    const goTo = (id: string) => {
        setOpen((current) => ({ ...current, [id]: true }));
        window.setTimeout(() => document.getElementById(richElementId(id))?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 0);
    };
    const setAll = (value: boolean) => setOpen(Object.fromEntries(sectionsRef.current.map((section) => [section.id, value])));

    const importFile = (file: File) => {
        const reader = new FileReader();
        reader.onload = () => {
            try {
                setState(normalizeS3cState(JSON.parse(String(reader.result))));
                setDrafts({});
                setImportError('');
            } catch {
                setImportError('Could not parse that file as a valid S3 Calculator JSON export.');
            }
        };
        reader.readAsText(file);
    };

    const printReport = () => {
        // The printed report covers every section, collapsed or not.
        const before = open;
        setAll(true);
        window.setTimeout(() => {
            window.print();
            setOpen(before);
        }, 100);
    };

    const slots: Record<string, React.ReactNode> = {};
    S3C_FIELDS.forEach((field, index) => {
        slots[`s3c-field-${index}`] = (
            <Field field={field} state={state} draft={drafts[field.path]} hasDraft={field.path in drafts} onValue={onValue} onDraft={onDraft} />
        );
    });
    const resultValues = results as unknown as Record<string, unknown>;
    /** Live figures, tone badges and pricing notes, by the slot names the content uses. */
    const dynamicSlot = (name: string): React.ReactNode => {
        const [kind, key, extra] = name.split(':');
        if (kind === 's3c-out') return <span>{formatOutput(resultValues[key], extra, state.meta)}</span>;
        if (kind === 's3c-badge') return <StatusBadge value={String(resultValues[key])} kind={TONE_KIND[resultValues[extra] as S3cTone]} />;
        if (kind === 's3c-note') {
            const label = name.slice('s3c-note:'.length);
            let placeholder = '';
            if (label.endsWith('last verified')) placeholder = 'YYYY-MM-DD';
            else if (label === 'S3 PUT source or notes') placeholder = 'e.g. AWS Pricing Calculator, 2026-08';
            return (
                <CellInput>
                    <Text
                        aria-label={label}
                        value={notes[label] ?? ''}
                        placeholder={placeholder}
                        onChange={(_e, data) => setNotes((current) => ({ ...current, [label]: data.value }))}
                    />
                </CellInput>
            );
        }
        return undefined;
    };

    Object.assign(slots, {
        s3cRetentionPreset: (
            <ControlGroup label="Presets" labelPosition="top">
                <Select value="" placeholder="Choose a preset" onChange={(_e, data) => data.value && onValue('retention.days', Number(data.value))}>
                    {S3C_RETENTION_PRESETS.map((preset) => (
                        <Select.Option key={preset.value} label={preset.label} value={String(preset.value)} />
                    ))}
                </Select>
            </ControlGroup>
        ),
        s3cStorageClassBody: <StorageClassTable state={state} onValue={onValue} />,
        s3cLifecycleTable:
            state.lifecycle.enabled && results.lifecycleTiers ? (
                <SimpleTable
                    head={['Tier', 'Storage class', 'Days covered', 'Avg GB in tier', 'Monthly cost']}
                    rows={results.lifecycleTiers.map((tier, i) => [
                        `Tier ${i + 1}`,
                        tier.name,
                        s3cInt(tier.days),
                        s3cNum(tier.gb, 1),
                        money(tier.monthly),
                    ])}
                />
            ) : (
                <P>Lifecycle modelling is off. Enable it above to see a per-tier breakdown.</P>
            ),
        s3cGuardrailOutput: (
            <div>
                <SimpleTable
                    head={['Scenario', 'GB scanned/search', 'Searches/day', 'Total scanned/day']}
                    rows={[
                        [
                            'Poor -- unconstrained search',
                            `${s3cNum(results.unoptimisedScanGbSearch, 1)} GB`,
                            s3cInt(state.federatedSearch.searchesPerDay),
                            `${s3cNum(results.poorScanTotalGb, 1)} GB`,
                        ],
                        [
                            'Constrained -- time/dataset/tenant-bounded',
                            `${s3cNum(state.partitioning.constrainedGbPerSearch, 1)} GB`,
                            s3cInt(state.federatedSearch.searchesPerDay),
                            `${s3cNum(results.constrainedScanTotalGb, 1)} GB`,
                        ],
                    ]}
                />
                <P>
                    Constraining searches by earliest/latest time, dataset, source, sourcetype, tenant, environment and date partitions reduces
                    scanned data by an estimated <strong>{s3cNum(results.guardrailReductionFactor, 0)}×</strong> in this configuration.
                </P>
            </div>
        ),
        s3cCostTableBody: (
            <SimpleTable
                head={['Category', 'Monthly', 'Annual', '% of total']}
                emphasizeLast
                rows={[
                    ...results.categories.map((c) => [c.label, money(c.monthly), money(c.annual), `${s3cNum(c.pct, 1)}%`]),
                    ['TOTAL', money(results.totalMonthly), money(results.totalAnnual), '100%'],
                ]}
            />
        ),
        s3cCostDrivers: results.costDrivers.length ? (
            <SimpleTable
                head={['Rank', 'Category', 'Monthly', 'Annual', 'Share']}
                rows={results.costDrivers.map((c, i) => [
                    String(i + 1),
                    c.label,
                    `${money(c.monthly)}/mo`,
                    `${money(c.annual)}/yr`,
                    <ScoreBar key="share" value={c.pct} />,
                ])}
            />
        ) : (
            <P>No cost drivers yet -- enter pricing in the Pricing Configuration section.</P>
        ),
        s3cCapacityCards: (
            <KpiCards
                label="Capacity dashboard"
                items={capacityFigures(state, results).map(({ label, display }) => ({
                    label,
                    value: display,
                }))}
            />
        ),
        s3cChartCostBreakdown: results.categories.some((c) => c.monthly > 0) ? (
            <BarChart
                showTitle={false}
                title="Monthly cost by category"
                valueLabel="Monthly cost"
                labelHeading="Category"
                data={results.categories
                    .filter((c) => c.monthly > 0)
                    .map((c) => ({
                        label: c.label,
                        value: c.monthly,
                        display: money(c.monthly),
                    }))}
            />
        ) : (
            <P>Enter pricing to see the cost breakdown chart.</P>
        ),
        s3cChartCostTrend: (
            <LineChart showTitle={false} title="Monthly cost trend, months 1-12" valueLabel="Monthly cost" labelHeading="Month" data={costTrend(state, results)} />
        ),
        s3cChartStorageGrowth: (
            <LineChart showTitle={false} title="Stored TB over time" valueLabel="Stored" labelHeading="Month" data={storageGrowth(state, results)} />
        ),
        s3cChartRawVsCompressed: (
            <BarChart
                showTitle={false}
                title="Raw vs compressed, TB/year"
                valueLabel="TB/year"
                labelHeading="Data"
                data={[
                    {
                        label: 'Raw',
                        value: results.rawTbYear,
                        display: `${s3cNum(results.rawTbYear, 1)} TB`,
                    },
                    {
                        label: 'Compressed',
                        value: results.compressedTbYear,
                        display: `${s3cNum(results.compressedTbYear, 1)} TB`,
                    },
                ]}
            />
        ),
        s3cChartScanEfficiency: (
            <BarChart
                showTitle={false}
                title="Data available vs scanned vs returned"
                valueLabel="TB"
                labelHeading="Data"
                data={[
                    {
                        label: 'Available',
                        value: results.storedTb,
                        display: `${s3cNum(results.storedTb, 1)} TB`,
                    },
                    {
                        label: 'Scanned/mo',
                        value: results.tbScannedMonth,
                        display: `${s3cNum(results.tbScannedMonth, 2)} TB`,
                    },
                    {
                        label: 'Returned/mo',
                        value: results.tbReturnedMonth,
                        display: `${s3cNum(results.tbReturnedMonth, 3)} TB`,
                    },
                ]}
            />
        ),
        s3cChartArchitecture: (
            <BarChart
                showTitle={false}
                title="Monthly cost by architecture scenario"
                valueLabel="Monthly cost"
                labelHeading="Scenario"
                data={scenarios.map((sc) => ({
                    label: sc.name,
                    value: sc.results.totalMonthly,
                    display: money(sc.results.totalMonthly),
                }))}
            />
        ),
        s3cScenarioBody: <ScenarioTable scenarios={scenarios} money={money} />,
        s3cProjectionBody: (
            <SimpleTable
                head={['Milestone', 'Annual cost at that year', 'Cumulative TCO']}
                rows={projectCosts(state, results).map((row) => [`Year ${row.year}`, money(row.annual), money(row.cumulative)])}
            />
        ),
        s3cBreakEvenOutput: <BreakEvenOutput state={state} results={results} />,
        s3cRecommendations: (
            <Notes>
                {recommendations(state, results).map((text) => (
                    <Message key={text} type={text.startsWith('No automatic flags') ? 'info' : 'warning'}>
                        <P>{text}</P>
                    </Message>
                ))}
            </Notes>
        ),
        s3cAssumptionsBody: (
            <SimpleTable head={['Parameter', 'Value', 'Unit', 'Source', 'Entered/Calculated', 'Confidence']} rows={assumptions(state)} />
        ),
        s3cExportJson: (
            <Button
                label="Export full assessment (JSON)"
                onClick={() => downloadFile('s3-calculator-config.json', JSON.stringify(state, null, 2), 'application/json')}
            />
        ),
        s3cExportCostCsv: (
            <Button
                label="Export cost summary (CSV)"
                onClick={() =>
                    downloadFile('s3-calculator-cost-summary.csv', toCsv(['Category', 'Monthly', 'Annual', 'Percent'], costSummaryCsv(results)))
                }
            />
        ),
        s3cExportCapacityCsv: (
            <Button
                label="Export capacity summary (CSV)"
                onClick={() => downloadFile('s3-calculator-capacity-summary.csv', toCsv(['Metric', 'Value'], capacityCsv(state, results)))}
            />
        ),
        s3cExportScenarioCsv: (
            <Button
                label="Export scenario comparison (CSV)"
                onClick={() =>
                    downloadFile(
                        's3-calculator-scenario-comparison.csv',
                        toCsv(
                            [
                                'Scenario',
                                'Indexed GB/day',
                                'Stored TB',
                                'Scanned TB/month',
                                'Monthly cost',
                                'Annual cost',
                                '3-year cost',
                                '5-year cost',
                            ],
                            scenarioCsv(scenarios)
                        )
                    )
                }
            />
        ),
        s3cExportMarkdown: (
            <Button
                label="Export Markdown report"
                onClick={() => downloadFile('s3-calculator-report.md', markdownReport(state, results), 'text/markdown;charset=utf-8')}
            />
        ),
        s3cPrintReport: <Button label="Printable report" onClick={printReport} />,
        s3cImportFile: (
            <div>
                <ControlGroup
                    label="Import a previously exported JSON configuration"
                    labelPosition="top"
                    error={Boolean(importError)}
                    help={importError || undefined}
                >
                    <Button label="Choose a JSON file" style={{ flexGrow: 0 }} onClick={() => fileRef.current?.click()} />
                </ControlGroup>
                <input
                    ref={fileRef}
                    type="file"
                    accept="application/json,.json"
                    hidden
                    aria-label="JSON configuration file"
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) importFile(file);
                        // Let the same file be chosen again.
                        if (fileRef.current) fileRef.current.value = '';
                    }}
                />
            </div>
        ),
        s3cSaveScenario: (
            <Button
                label="Save current inputs as a named scenario"
                onClick={() =>
                    setSaved((list) => [
                        ...list,
                        {
                            id: `sc_${Date.now()}`,
                            name: state.meta.scenarioName || 'Untitled scenario',
                            state,
                        },
                    ])
                }
            />
        ),
        s3cResetDefaults: <Button label="Reset to defaults (example scenario)" onClick={(event) => openDialog(event, { kind: 'reset' })} />,
        s3cSavedScenarioList: saved.length ? (
            <SavedList aria-label="Saved scenarios">
                {saved.map((sc) => (
                    <li key={sc.id}>
                        <span>{sc.name}</span>
                        <Button
                            appearance="secondary"
                            label="Load"
                            aria-label={`Load ${sc.name}`}
                            onClick={() => {
                                setState(normalizeS3cState(sc.state));
                                setDrafts({});
                            }}
                        />
                        <Button
                            appearance="secondary"
                            label="Duplicate"
                            aria-label={`Duplicate ${sc.name}`}
                            onClick={() =>
                                setSaved((list) => [
                                    ...list,
                                    {
                                        id: `sc_${Date.now()}`,
                                        name: `${sc.name} (copy)`,
                                        state: sc.state,
                                    },
                                ])
                            }
                        />
                        <Button
                            appearance="secondary"
                            label="Rename"
                            aria-label={`Rename ${sc.name}`}
                            onClick={(event) => openDialog(event, { kind: 'rename', id: sc.id, name: sc.name })}
                        />
                        <Button
                            appearance="secondary"
                            label="Delete"
                            aria-label={`Delete ${sc.name}`}
                            onClick={(event) => openDialog(event, { kind: 'delete', id: sc.id, name: sc.name })}
                        />
                    </li>
                ))}
            </SavedList>
        ) : (
            <P>No saved scenarios yet.</P>
        ),
    });

    const renderSections = (nodes: RichNode[]) => {
        const sections = splitSections(nodes);
        sectionsRef.current = sections;
        slotNames(nodes).forEach((name) => {
            if (!(name in slots)) {
                const content = dynamicSlot(name);
                if (content !== undefined) slots[name] = content;
            }
        });
        return (
            <div>
                <Bar>
                    <Select
                        value=""
                        placeholder="Go to section…"
                        aria-label="Go to a section of the calculator"
                        onChange={(_e, data) => data.value && goTo(String(data.value))}
                    >
                        {sections.map((section) => (
                            <Select.Option key={section.id} label={section.title} value={section.id} />
                        ))}
                    </Select>
                    <Totals role="status" aria-live="polite">
                        Monthly <strong>{money(results.totalMonthly)}</strong> · Annual <strong>{money(results.totalAnnual)}</strong>
                    </Totals>
                    <Button appearance="subtle" label="Expand all" onClick={() => setAll(true)} />
                    <Button appearance="subtle" label="Collapse all" onClick={() => setAll(false)} />
                </Bar>
                <Panels>
                    {sections.map((section) => (
                        <div key={section.id} id={richElementId(section.id)}>
                            <CollapsiblePanel
                                title={section.title}
                                headingLevel={3}
                                panelId={section.id}
                                open={Boolean(open[section.id])}
                                onChange={(_e, data) =>
                                    setOpen((current) => ({
                                        ...current,
                                        [section.id]: data.action === 'open',
                                    }))
                                }
                            >
                                <RichContent nodes={section.nodes} slots={slots} />
                            </CollapsiblePanel>
                        </div>
                    ))}
                </Panels>
            </div>
        );
    };

    const closeDialog = () => setDialog(null);
    return (
        <>
            <StaticContentPage pageKey="s3calc" renderBody={(_body, nodes) => renderSections(nodes)} />
            {dialog?.kind === 'reset' && (
                <Modal open onRequestClose={closeDialog} returnFocus={dialogTrigger} style={{ width: 480 }}>
                    <Modal.Header title="Reset to defaults?" />
                    <Modal.Body>
                        <P>Reset the calculator to its default example scenario? This clears unsaved changes.</P>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button appearance="secondary" label="Cancel" onClick={closeDialog} />
                        <Button
                            appearance="primary"
                            label="Reset"
                            onClick={() => {
                                setState(defaultS3cState());
                                setDrafts({});
                                closeDialog();
                            }}
                        />
                    </Modal.Footer>
                </Modal>
            )}
            {dialog?.kind === 'delete' && (
                <Modal open onRequestClose={closeDialog} returnFocus={dialogTrigger} style={{ width: 480 }}>
                    <Modal.Header title="Delete saved scenario?" />
                    <Modal.Body>
                        <P>Delete the saved scenario &ldquo;{dialog.name}&rdquo;?</P>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button appearance="secondary" label="Cancel" onClick={closeDialog} />
                        <Button
                            appearance="destructive"
                            label="Delete"
                            onClick={() => {
                                setSaved((list) => list.filter((sc) => sc.id !== dialog.id));
                                closeDialog();
                            }}
                        />
                    </Modal.Footer>
                </Modal>
            )}
            {dialog?.kind === 'rename' && (
                <RenameDialog
                    name={dialog.name}
                    returnFocus={dialogTrigger}
                    onCancel={closeDialog}
                    onSave={(name) => {
                        setSaved((list) => list.map((sc) => (sc.id === dialog.id ? { ...sc, name } : sc)));
                        closeDialog();
                    }}
                />
            )}
        </>
    );
}

interface RenameDialogProps {
    name: string;
    returnFocus: React.RefObject<HTMLElement | null>;
    onCancel: () => void;
    onSave: (name: string) => void;
}

function RenameDialog({ name, returnFocus, onCancel, onSave }: RenameDialogProps): React.JSX.Element {
    const [value, setValue] = useState(name);
    return (
        <Modal open onRequestClose={onCancel} returnFocus={returnFocus} style={{ width: 480 }}>
            <Modal.Header title="Rename scenario" />
            <Modal.Body>
                <ControlGroup label="Scenario name" labelPosition="top">
                    <Text value={value} onChange={(_e, data) => setValue(data.value)} />
                </ControlGroup>
            </Modal.Body>
            <Modal.Footer>
                <Button appearance="secondary" label="Cancel" onClick={onCancel} />
                <Button appearance="primary" label="Save" disabled={!value.trim()} onClick={() => onSave(value.trim())} />
            </Modal.Footer>
        </Modal>
    );
}

export default S3CalculatorPage;
