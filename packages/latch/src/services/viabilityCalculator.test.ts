import fixtures from '../test/fixtures/upstream-viability.json';
import {
    allCalculatorQuestions,
    buildCalculatorResult,
    calculatorConditions,
    calculatorOutputTexts,
    calculatorPrimaryIssue,
    calculatorProgress,
    calculatorRadarBand,
    calculatorRadarEngineeringScore,
    calculatorRadarRiskScore,
    calculatorScoreBand,
    calculatorSummaryNextStep,
    viabilityForm,
    withTypicalAnswers,
} from './viabilityCalculator';

const outputs = [
    ...viabilityForm.scoreOutputs,
    ...viabilityForm.sections.flatMap((section) => (section.subsections || []).flatMap((sub) => sub.outputs)),
];

describe('viabilityCalculator (against the upstream tool)', () => {
    it.each(fixtures.map((c) => [c.name, c] as const))('scores the "%s" answers exactly as upstream', (_name, c) => {
        const result = buildCalculatorResult(c.answers);
        expect(result).toEqual(c.result);
        expect(calculatorConditions(result)).toEqual(c.conditions);
        expect(calculatorPrimaryIssue(result)).toBe(c.primaryIssue);
        expect(calculatorSummaryNextStep(result)).toBe(c.summaryNextStep);
        expect([result.securityValue, result.technicalReadiness, result.operationalAssurance].map(calculatorScoreBand)).toEqual(
            c.scoreBands
        );
        expect(calculatorRadarRiskScore(result.supportabilityRating)).toBe(c.radar.supportability);
        expect(calculatorRadarEngineeringScore(result.engineeringComplexityRating)).toBe(c.radar.engineering);
        expect([0, 25, 40, 59, 60, 79, 80, 100].map(calculatorRadarBand)).toEqual(c.radar.bands);

        const texts = calculatorOutputTexts(result);
        const actual: Record<string, string> = {};
        outputs.forEach((output) => {
            actual[output.id] = texts[output.id].value;
            if (output.noteId) actual[output.noteId] = texts[output.id].note;
        });
        expect(actual).toEqual(c.outputs);
    });

    it('covers every decision outcome in the fixtures', () => {
        expect(new Set(fixtures.map((c) => c.result.decision))).toEqual(
            new Set(['Viable – Proceed', 'Viable with Conditions', 'Further Investigation Required', 'Not Justified', 'Not Currently Viable'])
        );
    });

    it('tracks progress and fills typical answers', () => {
        expect(calculatorProgress({}).complete).toBe(false);
        expect(calculatorProgress({}).total).toBe(allCalculatorQuestions.length);
        const typical = withTypicalAnswers({ calcSecUseCase: '0' });
        expect(typical.calcSecUseCase).toBe('0');
        expect(calculatorProgress(typical).complete).toBe(true);
    });
});
