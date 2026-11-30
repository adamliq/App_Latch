import React from 'react';
import styled from 'styled-components';
import P from '@splunk/react-ui/Paragraph';
import { mixins, variables } from '@splunk/themes';
import { mutedText } from '../theme';

export interface RadarAxis {
    /** Short label drawn on the chart. */
    label: string;
    /** Longer name for the score list (defaults to the label). */
    detail?: string;
    /** 0-100: where the point sits on the axis. */
    position: number;
    /** The score as shown in the list, e.g. "67%" or "4 / 5". */
    valueText: string;
    note?: string;
}

const GRID_LEVELS = [25, 50, 75, 100];
/** Room around the chart for the axis labels. */
const PAD = 48;

const Panel = styled.div`
    display: flex;
    flex-direction: column;
    gap: ${variables.spacingMedium};
`;

const Svg = styled.svg`
    display: block;
    width: 100%;
    height: auto;
    margin: ${variables.spacingMedium} auto 0;
    overflow: visible;

    .grid {
        fill: none;
        stroke: ${variables.borderColor};
    }
    .axis {
        stroke: ${variables.borderColorWeak};
    }
    .shape {
        fill: ${variables.interactiveColorPrimary};
        fill-opacity: 0.2;
        stroke: ${variables.interactiveColorPrimary};
        stroke-width: 2;
    }
    .point {
        fill: ${variables.interactiveColorPrimary};
    }
    text {
        fill: ${variables.contentColorDefault};
        font-size: 11px;
        font-weight: 600;
    }
`;

const Scores = styled.dl`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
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
    dd small {
        display: block;
        font-weight: normal;
        ${mixins.typography('smallBody')};
        color: ${mutedText};
    }
`;

/**
 * A radar (spider) chart drawn as SVG, with every score also listed as text
 * (the chart itself is a summary image for sighted users).
 */
function RadarChart({
    axes,
    ariaLabel,
    note,
    size = 280,
}: {
    axes: RadarAxis[];
    ariaLabel: string;
    note?: string;
    size?: number;
}): React.JSX.Element {
    const center = size / 2;
    const radius = size * 0.33;
    const count = axes.length;
    const point = (position: number, index: number, scale = radius) => {
        const angle = ((-90 + (index * 360) / count) * Math.PI) / 180;
        const r = (scale * Math.max(0, Math.min(124, Number(position) || 0))) / 100;
        return { x: center + r * Math.cos(angle), y: center + r * Math.sin(angle) };
    };
    const pointList = (points: Array<{ x: number; y: number }>) => points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return (
        <Panel>
            <Svg viewBox={`${-PAD} ${-PAD / 2} ${size + 2 * PAD} ${size + PAD}`} style={{ maxWidth: size + 2 * PAD }} role="img" aria-label={ariaLabel}>
                {GRID_LEVELS.map((level) => (
                    <polygon key={level} className="grid" points={pointList(axes.map((_a, i) => point(level, i)))} />
                ))}
                {axes.map((axis, i) => {
                    const end = point(100, i);
                    const label = point(124, i);
                    return (
                        <g key={axis.label}>
                            <line className="axis" x1={center} y1={center} x2={end.x.toFixed(1)} y2={end.y.toFixed(1)} />
                            <text x={label.x.toFixed(1)} y={label.y.toFixed(1)} textAnchor="middle" dominantBaseline="middle">
                                {axis.label}
                            </text>
                        </g>
                    );
                })}
                <polygon className="shape" points={pointList(axes.map((axis, i) => point(Math.min(100, axis.position), i)))} />
                {axes.map((axis, i) => {
                    const p = point(Math.min(100, axis.position), i);
                    return (
                        <circle key={axis.label} className="point" cx={p.x.toFixed(1)} cy={p.y.toFixed(1)} r="4">
                            <title>{`${axis.detail || axis.label}: ${axis.valueText}`}</title>
                        </circle>
                    );
                })}
            </Svg>
            <div>
                {note && <P>{note}</P>}
                <Scores>
                    {axes.map((axis) => (
                        <div key={axis.label}>
                            <dt>{axis.detail || axis.label}</dt>
                            <dd>
                                {axis.valueText}
                                {axis.note && <small>{axis.note}</small>}
                            </dd>
                        </div>
                    ))}
                </Scores>
            </div>
        </Panel>
    );
}

export default RadarChart;
