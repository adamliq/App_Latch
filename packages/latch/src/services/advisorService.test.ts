import fixtures from '../test/fixtures/upstream-advisor.json';
import metrics from '../test/fixtures/upstream-advisor-metrics.json';
import {
    advisorSecurityZoneItems,
    configFootprintScore,
    configFootprintTier,
    confidenceFor,
    findAdvisorPattern,
    findCompanionPattern,
    findProcessingOverlay,
    implementationComplexityScore,
    implementationComplexityTier,
    implementationItems,
    radarAxisNote,
    radarAxisScores,
    radarHasScores,
    resultWarning,
    scoreLoggingPatterns,
} from './advisorService';
import type { AdvisorAnswers, AdvisorPattern } from './advisorService';
import { flowsForPattern } from './portsMatrixService';

describe('advisorService (against the upstream tool)', () => {
    it.each(fixtures.map((c, i) => [i, c] as const))('scores answer set %i exactly as upstream', (_i, c) => {
        const answers = c.answers as AdvisorAnswers;
        const scored = scoreLoggingPatterns(answers);
        expect(scored.map((item) => [item.pattern.id, item.score])).toEqual(c.ranking);
        expect(scored.slice(0, 4).map((item) => item.reasons)).toEqual(c.topReasons);
        expect(confidenceFor(scored)).toBe(c.confidence);
        const primary = scored[0].pattern;
        expect(findCompanionPattern(answers, primary)?.id ?? null).toBe(c.companion);
        expect(findProcessingOverlay(answers, primary)?.id ?? null).toBe(c.overlay);
        expect(resultWarning(answers, primary)).toBe(c.warning);
        expect(implementationItems(primary)).toEqual(c.implementation);
        expect(advisorSecurityZoneItems(primary)).toEqual(c.securityZone);
    });
});

describe('advisor pattern metrics (against the upstream tool)', () => {
    it.each(metrics.map((m) => [m.id, m] as const))('computes %s exactly as upstream', (_id, m) => {
        const pattern = findAdvisorPattern(m.id) as AdvisorPattern;
        const complexity = implementationComplexityScore(pattern);
        expect(complexity).toEqual(m.complexity);
        expect(implementationComplexityTier(complexity.score)).toBe(m.complexityTier);
        expect(configFootprintScore(pattern)).toBe(m.footprint);
        expect(configFootprintTier(configFootprintScore(pattern))).toBe(m.footprintTier);
        expect(radarAxisScores(pattern)).toEqual(m.radar);
        expect([0, 1, 2, 3, 4, 5, 6, 7].map((i) => radarAxisNote(pattern, i))).toEqual(m.radarNotes);
        expect(radarHasScores(pattern)).toBe(m.radarComplete);
        expect(flowsForPattern(m.id).map((f) => f.id)).toEqual(m.flows);
    });
});
