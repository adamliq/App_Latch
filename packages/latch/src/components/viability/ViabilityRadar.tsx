import React from 'react';
import styled from 'styled-components';
import P from '@splunk/react-ui/Paragraph';
import { mixins, variables } from '@splunk/themes';

import {
    calculatorRadarBand,
    calculatorRadarEngineeringScore,
    calculatorRadarRiskScore,
} from '../../services/viabilityCalculator';
import type { ViabilityResult } from '../../services/viabilityCalculator';

const SIZE = 280;
const CENTER = 140;
const RADIUS = 92;
const GRID_LEVELS = [25, 50, 75, 100];

const Panel = styled.div`
    display: flex;
    flex-direction: column;
    gap: ${variables.spacingMedium};
`;

const Svg = styled.svg`
    display: block;
    width: 100%;
    max-width: 260px;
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
        ${mixins.typography('smallBody', { color: 'muted' })};
    }
    dd {
        margin: 0;
        ${mixins.typography('body', { weight: 'semiBold' })};
    }
    dd small {
        display: block;
        ${mixins.typography('smallBody', { color: 'muted' })};
    }
`;

function point(score: number, index: number, count: number, radius = RADIUS) {
    const angle = ((-90 + (index * 360) / count) * Math.PI) / 180;
    const scaled = (radius * Math.max(0, Math.min(100, Number(score) || 0))) / 100;
    return { x: CENTER + scaled * Math.cos(angle), y: CENTER + scaled * Math.sin(angle) };
}

const pointList = (points: Array<{ x: number; y: number }>) => points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

/**
 * The calculated viability radar: five axes where a larger area means a more
 * viable source. Supportability risk and engineering complexity are inverted
 * so that higher always means easier. The scores are also listed as text.
 */
function ViabilityRadar({ result }: { result: ViabilityResult }): React.JSX.Element {
    const axes = [
        { label: 'Security', detail: 'Security Value', score: result.securityValue, note: 'Security value' },
        { label: 'Technical', detail: 'Technical Readiness', score: result.technicalReadiness, note: 'Technical readiness' },
        { label: 'Operational', detail: 'Operational Assurance', score: result.operationalAssurance, note: 'Operational assurance' },
        {
            label: 'Supportability',
            detail: 'Supportability',
            score: calculatorRadarRiskScore(result.supportabilityRating),
            note: result.supportabilityRating,
        },
        {
            label: 'Engineering',
            detail: 'Engineering Simplicity',
            score: calculatorRadarEngineeringScore(result.engineeringComplexityRating),
            note: `${result.engineeringComplexityBand} complexity`,
        },
    ];
    const count = axes.length;
    return (
        <Panel>
            <Svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label="Calculated viability radar diagram">
                {GRID_LEVELS.map((level) => (
                    <polygon key={level} className="grid" points={pointList(axes.map((_axis, i) => point(level, i, count)))} />
                ))}
                {axes.map((axis, i) => {
                    const end = point(100, i, count);
                    const label = point(124, i, count);
                    return (
                        <g key={axis.label}>
                            <line className="axis" x1={CENTER} y1={CENTER} x2={end.x.toFixed(1)} y2={end.y.toFixed(1)} />
                            <text x={label.x.toFixed(1)} y={label.y.toFixed(1)} textAnchor="middle" dominantBaseline="middle">
                                {axis.label}
                            </text>
                        </g>
                    );
                })}
                <polygon className="shape" points={pointList(axes.map((axis, i) => point(axis.score, i, count)))} />
                {axes.map((axis, i) => {
                    const p = point(axis.score, i, count);
                    return (
                        <circle key={axis.label} className="point" cx={p.x.toFixed(1)} cy={p.y.toFixed(1)} r="4">
                            <title>{`${axis.detail}: ${axis.score}%`}</title>
                        </circle>
                    );
                })}
            </Svg>
            <div>
                <P>
                    Larger area means stronger viability. Supportability risk and engineering complexity are inverted so
                    higher means easier to support and lower engineering complexity.
                </P>
                <Scores>
                    {axes.map((axis) => (
                        <div key={axis.label}>
                            <dt>{axis.detail}</dt>
                            <dd>
                                {axis.score}%<small>{`${calculatorRadarBand(axis.score)} · ${axis.note}`}</small>
                            </dd>
                        </div>
                    ))}
                </Scores>
            </div>
        </Panel>
    );
}

export default ViabilityRadar;
