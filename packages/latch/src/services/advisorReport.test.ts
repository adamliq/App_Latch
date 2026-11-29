import { createHash } from 'crypto';

import fixtures from '../test/fixtures/upstream-advisor-reports.json';
import {
    ADVISOR_QUESTION_FIELDS,
    advisorFinalPatternCsv,
    advisorFinalPatternHtml,
    advisorFinalPatternMarkdown,
    buildAdvisorAssessment,
    checklistCsv,
    checklistItemsForPattern,
    checklistMarkdown,
    checklistProgress,
    finalPatternExport,
    restoreChecklist,
} from './advisorReport';
import type { AdvisorAssessment, ChecklistState } from './advisorReport';
import { findAdvisorPattern, recommend } from './advisorService';
import type { AdvisorAnswers } from './advisorService';

interface Scenario {
    answers: AdvisorAnswers;
    digest: string;
    assessment?: AdvisorAssessment;
    markdown?: string;
    csv?: string;
    html?: string;
}

/** JSON with object keys sorted (as the fixture generator digests it). */
function canonicalJson(value: unknown): string {
    if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
    if (value && typeof value === 'object') {
        const record = value as Record<string, unknown>;
        return `{${Object.keys(record)
            .filter((key) => record[key] !== undefined)
            .sort()
            .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
            .join(',')}}`;
    }
    return JSON.stringify(value);
}

const digest = (value: unknown) => createHash('sha256').update(canonicalJson(value)).digest('hex');
const scenarios = fixtures.scenarios as unknown as Scenario[];
const assess = (answers: AdvisorAnswers) => buildAdvisorAssessment(answers, recommend(answers), fixtures.generatedAt);

describe('implementation checklist (against the upstream implementation)', () => {
    it('lists the same steps, by phase, for every pattern', () => {
        fixtures.checklists.forEach((expected) => {
            const pattern = findAdvisorPattern(expected.id);
            expect(pattern).toBeDefined();
            expect(checklistItemsForPattern(pattern!)).toEqual(expected.groups);
        });
    });

    it('formats the checklist as Markdown and CSV', () => {
        const formatted = fixtures.checklists.filter((c) => 'markdown' in c);
        expect(formatted.length).toBeGreaterThan(0);
        formatted.forEach((expected) => {
            const pattern = findAdvisorPattern(expected.id)!;
            const state = expected.state as ChecklistState;
            expect(checklistProgress(expected.groups, state)).toEqual(expected.progress);
            expect(checklistMarkdown(pattern, expected.groups, state, fixtures.generatedLocal)).toBe(expected.markdown);
            expect(checklistCsv(expected.groups, state)).toBe(expected.csv);
        });
    });

    it('restores saved ticks, ignoring anything else in storage', () => {
        expect(restoreChecklist({ a: true, b: false, c: 'yes', d: 1 })).toEqual({ a: true });
        [null, undefined, 'x', 3, [true]].forEach((stored) => expect(restoreChecklist(stored)).toEqual({}));
    });
});

describe('suggested final pattern report (against the upstream implementation)', () => {
    it('names the questions as upstream does', () => {
        expect(ADVISOR_QUESTION_FIELDS).toEqual(fixtures.questionFields);
    });

    it('builds the same record for every distinct outcome', () => {
        expect(scenarios.length).toBeGreaterThan(50);
        scenarios.forEach((scenario) => {
            const assessment = assess(scenario.answers);
            if (scenario.assessment) expect(assessment).toEqual(scenario.assessment);
            // A mismatch here means a field differs from upstream's: compare with a full scenario above.
            expect(`${assessment.finalPattern.id}: ${digest(assessment)}`).toBe(`${assessment.finalPattern.id}: ${scenario.digest}`);
        });
    });

    it('formats Markdown, CSV and standalone HTML byte for byte', () => {
        const formatted = scenarios.filter((s) => s.html);
        expect(formatted.length).toBeGreaterThanOrEqual(3);
        formatted.forEach((scenario) => {
            const assessment = scenario.assessment!;
            expect(advisorFinalPatternMarkdown(assessment)).toBe(scenario.markdown);
            expect(advisorFinalPatternCsv(assessment)).toBe(scenario.csv);
            expect(advisorFinalPatternHtml(assessment)).toBe(scenario.html);
        });
    });

    it('names each export file by pattern and date', () => {
        const assessment = scenarios.find((s) => s.assessment)!.assessment!;
        const stem = `splunk-logging-pattern-final-${assessment.finalPattern.id.toLowerCase()}-2026-03-04`;
        expect(finalPatternExport(assessment, 'markdown').fileName).toBe(`${stem}.md`);
        expect(finalPatternExport(assessment, 'html')).toMatchObject({ fileName: `${stem}.html`, mimeType: 'text/html;charset=utf-8' });
        expect(finalPatternExport(assessment, 'csv').fileName).toBe(`${stem}.csv`);
        const json = finalPatternExport(assessment, 'json');
        expect(json.fileName).toBe(`${stem}.json`);
        expect(JSON.parse(json.content)).toEqual(assessment);
    });

    it('escapes record text in the HTML report', () => {
        const assessment = JSON.parse(JSON.stringify(scenarios.find((s) => s.assessment)!.assessment!)) as AdvisorAssessment;
        assessment.finalPattern.summary = '<img src=x onerror=alert(1)> & "quotes"';
        const html = advisorFinalPatternHtml(assessment);
        expect(html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;quotes&quot;');
        expect(html).not.toContain('<img');
        expect(html).not.toMatch(/<script/i);
    });
});
