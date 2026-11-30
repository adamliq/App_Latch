import React, { useEffect, useId, useRef, useState } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import Table from '@splunk/react-ui/Table';
import { mixins, pick, variables } from '@splunk/themes';
import { mutedText } from '../theme';

/**
 * Small single-series SVG charts (no chart library): horizontal bars and a
 * line with a crosshair. Drawn at the width they're shown at, so text stays
 * at its real size; every value is also reachable as text (direct labels,
 * the tooltip, and a data table toggle).
 */

export interface ChartDatum {
    label: string;
    value: number;
    /** The value as text, e.g. "A$1,234.00". */
    display: string;
}

/** One series, so one hue (validated for 3:1 against the light and dark surfaces). */
const seriesColor = pick({
    enterprise: { light: '#257de0', dark: '#338ced' },
    prisma: { light: '#257de0', dark: '#338ced' },
});

const Figure = styled.figure`
    margin: 0 0 ${variables.spacingLarge};

    figcaption {
        ${mixins.typography('body', { weight: 'semiBold' })};
        margin-bottom: ${variables.spacingSmall};
    }
    svg {
        display: block;
        overflow: visible;
    }
    .bar,
    .line,
    .dot {
        fill: ${seriesColor};
    }
    .line {
        fill: none;
        stroke: ${seriesColor};
        stroke-width: 2;
        stroke-linejoin: round;
        stroke-linecap: round;
    }
    .dot {
        stroke: ${variables.backgroundColor};
        stroke-width: 2;
    }
    .grid {
        stroke: ${variables.borderColorWeak};
        stroke-width: 1;
    }
    .crosshair {
        stroke: ${variables.borderColor};
        stroke-width: 1;
    }
    text {
        fill: ${variables.contentColorDefault};
        font-size: 12px;
    }
    .muted {
        fill: ${mutedText};
    }
    .value {
        font-weight: 600;
    }
    .row:hover .bar,
    .row:focus .bar {
        opacity: 0.8;
    }
    .row:focus,
    svg:focus {
        outline: 2px solid ${variables.focusColor};
        outline-offset: 2px;
    }
`;

const Plot = styled.div`
    position: relative;
`;

const Tooltip = styled.div`
    position: absolute;
    top: 0;
    transform: translateX(-50%);
    pointer-events: none;
    background: ${variables.backgroundColorPopup};
    border: 1px solid ${variables.borderColorWeak};
    border-radius: ${variables.borderRadius};
    box-shadow: ${variables.overlayShadow};
    padding: ${variables.spacingXSmall} ${variables.spacingSmall};
    white-space: nowrap;

    strong {
        display: block;
        ${mixins.typography('body', { weight: 'semiBold' })};
    }
    span {
        ${mixins.typography('smallBody')};
        color: ${mutedText};
    }
`;

const DEFAULT_WIDTH = 560;

/** The element's content width, tracked as it resizes. */
function useWidth(ref: React.RefObject<HTMLElement | null>): number {
    const [width, setWidth] = useState(DEFAULT_WIDTH);
    useEffect(() => {
        const element = ref.current;
        if (!element || typeof ResizeObserver === 'undefined') return undefined;
        const measure = () => {
            const next = Math.round(element.clientWidth);
            if (next > 200) setWidth((current) => (Math.abs(current - next) > 8 ? Math.min(next, 900) : current));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, [ref]);
    return width;
}

function DataTable({ data, valueLabel, labelHeading }: { data: ChartDatum[]; valueLabel: string; labelHeading: string }): React.JSX.Element {
    return (
        <Table stripeRows>
            <Table.Head>
                <Table.HeadCell>{labelHeading}</Table.HeadCell>
                <Table.HeadCell>{valueLabel}</Table.HeadCell>
            </Table.Head>
            <Table.Body>
                {data.map((d) => (
                    <Table.Row key={d.label}>
                        <Table.Cell>{d.label}</Table.Cell>
                        <Table.Cell>{d.display}</Table.Cell>
                    </Table.Row>
                ))}
            </Table.Body>
        </Table>
    );
}

interface ChartFrameProps {
    title: string;
    data: ChartDatum[];
    valueLabel: string;
    labelHeading?: string;
    showTitle?: boolean;
    children: (width: number) => React.ReactNode;
}

/** Title, the chart drawn at its container's width, and a data-table toggle. */
function ChartFrame({ title, data, valueLabel, labelHeading = 'Item', showTitle = true, children }: ChartFrameProps): React.JSX.Element {
    const ref = useRef<HTMLDivElement>(null);
    const width = useWidth(ref);
    const [showTable, setShowTable] = useState(false);
    return (
        <Figure aria-label={showTitle ? undefined : title}>
            {showTitle && <figcaption>{title}</figcaption>}
            <Plot ref={ref}>{children(width)}</Plot>
            <Button
                appearance="subtle"
                label={showTable ? 'Hide data table' : 'Show data table'}
                aria-expanded={showTable}
                onClick={() => setShowTable((shown) => !shown)}
            />
            {showTable && <DataTable data={data} valueLabel={valueLabel} labelHeading={labelHeading} />}
        </Figure>
    );
}

const ROW = 40;
const BAR = 12;

/** A path for a bar from the baseline (square) to its data end (4px rounded). */
function barPath(x: number, y: number, length: number, thickness: number): string {
    const r = Math.min(4, length / 2, thickness / 2);
    if (length <= 0) return '';
    return [
        `M${x} ${y}`,
        `H${x + length - r}`,
        `Q${x + length} ${y} ${x + length} ${y + r}`,
        `V${y + thickness - r}`,
        `Q${x + length} ${y + thickness} ${x + length - r} ${y + thickness}`,
        `H${x}`,
        'Z',
    ].join(' ');
}

export interface ChartProps {
    title: string;
    data: ChartDatum[];
    /** Heading of the value column in the data table. */
    valueLabel: string;
    /** Heading of the label column in the data table. */
    labelHeading?: string;
    /** False when the page already heads the chart: the title is then its accessible name only. */
    showTitle?: boolean;
}

/** Horizontal bars: name and value above each bar, the bar growing from the left. */
export function BarChart({ title, data, valueLabel, labelHeading, showTitle }: ChartProps): React.JSX.Element {
    const max = Math.max(...data.map((d) => d.value), 0);
    return (
        <ChartFrame title={title} data={data} valueLabel={valueLabel} labelHeading={labelHeading} showTitle={showTitle}>
            {(width) => (
                <svg width={width} height={data.length * ROW} viewBox={`0 0 ${width} ${data.length * ROW}`} role="list" aria-label={title}>
                    {data.map((d, i) => {
                        const y = i * ROW;
                        const length = max > 0 ? Math.max(d.value > 0 ? 2 : 0, (d.value / max) * width) : 0;
                        return (
                            // Each bar is a list item with its name and value as its accessible name.
                            <g key={d.label} className="row" role="listitem" tabIndex={0} aria-label={`${d.label}: ${d.display}`}>
                                <title>{`${d.label}: ${d.display}`}</title>
                                <rect x={0} y={y} width={width} height={ROW} fill="transparent" />
                                <text x={0} y={y + 13}>
                                    {d.label}
                                </text>
                                <text x={width} y={y + 13} textAnchor="end" className="value">
                                    {d.display}
                                </text>
                                <path className="bar" d={barPath(0, y + 20, length, BAR)} />
                            </g>
                        );
                    })}
                </svg>
            )}
        </ChartFrame>
    );
}

/** Round tick steps (1, 2, 2.5 or 5 times a power of ten) from 0 to at least `max`. */
export function niceTicks(max: number, count = 4): number[] {
    if (!(max > 0)) return [0];
    const raw = max / count;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw;
    const ticks = [];
    for (let t = 0; t < max + step * 0.999; t += step) ticks.push(Number(t.toPrecision(12)));
    return ticks;
}

const compact = (n: number) =>
    n.toLocaleString(undefined, {
        notation: 'compact',
        maximumFractionDigits: 1,
    });

/** A single line over ordered points, with a crosshair tooltip (pointer or arrow keys). */
export function LineChart({ title, data, valueLabel, labelHeading, showTitle }: ChartProps): React.JSX.Element {
    const [active, setActive] = useState<number | null>(null);
    const titleId = useId();
    const height = 220;
    const pad = { top: 16, right: 16, bottom: 28, left: 48 };
    return (
        <ChartFrame title={title} data={data} valueLabel={valueLabel} labelHeading={labelHeading} showTitle={showTitle}>
            {(width) => {
                const ticks = niceTicks(Math.max(...data.map((d) => d.value), 0));
                const top = ticks[ticks.length - 1] || 1;
                const plotWidth = width - pad.left - pad.right;
                const plotHeight = height - pad.top - pad.bottom;
                const stepX = plotWidth / Math.max(1, data.length - 1);
                const x = (i: number) => pad.left + i * stepX;
                const y = (v: number) => pad.top + plotHeight - (Math.max(0, v) / top) * plotHeight;
                const every = Math.max(1, Math.ceil(32 / stepX));
                const path = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(d.value).toFixed(1)}`).join(' ');
                const last = data.length - 1;
                const nearest = (clientX: number, rect: DOMRect) =>
                    Math.max(0, Math.min(last, Math.round((((clientX - rect.left) / rect.width) * width - pad.left) / stepX)));
                const shown = active ?? null;
                return (
                    <>
                        <svg
                            width={width}
                            height={height}
                            viewBox={`0 0 ${width} ${height}`}
                            role="img"
                            aria-labelledby={titleId}
                            tabIndex={0}
                            onPointerMove={(event) => setActive(nearest(event.clientX, event.currentTarget.getBoundingClientRect()))}
                            onPointerLeave={() => setActive(null)}
                            onFocus={() => setActive((current) => current ?? last)}
                            onBlur={() => setActive(null)}
                            onKeyDown={(event) => {
                                if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                                    event.preventDefault();
                                    const delta = event.key === 'ArrowLeft' ? -1 : 1;
                                    setActive((current) => Math.max(0, Math.min(last, (current ?? last) + delta)));
                                }
                            }}
                        >
                            <title id={titleId}>{`${title}. ${data.map((d) => `${d.label}: ${d.display}`).join('; ')}`}</title>
                            {ticks.map((t) => (
                                <g key={t}>
                                    <line className="grid" x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} />
                                    <text className="muted" x={pad.left - 8} y={y(t) + 4} textAnchor="end">
                                        {compact(t)}
                                    </text>
                                </g>
                            ))}
                            {data.map((d, i) =>
                                i % every === 0 ? (
                                    <text key={d.label} className="muted" x={x(i)} y={height - 8} textAnchor="middle">
                                        {d.label}
                                    </text>
                                ) : null
                            )}
                            {shown !== null && <line className="crosshair" x1={x(shown)} x2={x(shown)} y1={pad.top} y2={pad.top + plotHeight} />}
                            <path className="line" d={path} />
                            <circle className="dot" cx={x(last)} cy={y(data[last].value)} r={4} />
                            {shown !== null && shown !== last && <circle className="dot" cx={x(shown)} cy={y(data[shown].value)} r={4} />}
                            <text className="value" x={x(last)} y={y(data[last].value) - 10} textAnchor="end">
                                {data[last].display}
                            </text>
                        </svg>
                        {shown !== null && (
                            <Tooltip style={{ left: Math.max(60, Math.min(width - 60, x(shown))) }} aria-hidden="true">
                                <strong>{data[shown].display}</strong>
                                <span>{data[shown].label}</span>
                            </Tooltip>
                        )}
                    </>
                );
            }}
        </ChartFrame>
    );
}
