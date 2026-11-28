import React from 'react';

import RadarChart from '../RadarChart';
import {
    calculatorRadarBand,
    calculatorRadarEngineeringScore,
    calculatorRadarRiskScore,
} from '../../services/viabilityCalculator';
import type { ViabilityResult } from '../../services/viabilityCalculator';

/**
 * The calculated viability radar: five axes where a larger area means a more
 * viable source. Supportability risk and engineering complexity are inverted
 * so that higher always means easier.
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
    return (
        <RadarChart
            ariaLabel="Calculated viability radar diagram"
            note="Larger area means stronger viability. Supportability risk and engineering complexity are inverted so higher means easier to support and lower engineering complexity."
            axes={axes.map((axis) => ({
                label: axis.label,
                detail: axis.detail,
                position: axis.score,
                valueText: `${axis.score}%`,
                note: `${calculatorRadarBand(axis.score)} · ${axis.note}`,
            }))}
        />
    );
}

export default ViabilityRadar;
