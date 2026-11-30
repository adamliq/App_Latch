import fixtures from '../test/fixtures/upstream-assurance.json';
import { assuranceKpis, assuranceRecords, statusKind } from './assuranceService';

describe('assuranceService (against the upstream tool)', () => {
    it('derives the same records, joins and roll-ups as upstream', () => {
        const code = (node: { code: string } | null) => (node ? node.code : null);
        const actual = assuranceRecords.map((r) => ({
            id: r.id,
            component: code(r.component),
            results: r.results.map(code),
            cim: code(r.cim),
            detection: code(r.detection),
            dependencies: r.dependencies.map(code),
            stanzas: r.stanzas.map(code),
            platform: code(r.platform),
            app: code(r.app),
            collectors: r.collectors.map(code),
            onboarding: r.onboarding.map(code),
            health: r.health,
            assurance: r.assurance,
            cimScore: r.cimScore,
            detectionScore: r.detectionScore,
            tickets: r.tickets,
            lastEvent: r.lastEvent,
        }));
        expect(actual).toEqual(fixtures);
    });

    it('summarises the portfolio as KPIs', () => {
        const kpis = assuranceKpis();
        expect(kpis.map((k) => k.label)).toEqual([
            'Operational sources',
            'Health failures',
            'Health coverage',
            'Average CIM',
            'Average detection',
            'Open evidence',
        ]);
        expect(kpis[0].value).toBe(String(fixtures.length));
    });

    it('classifies status values', () => {
        expect(statusKind('PASS')).toBe('good');
        expect(statusKind('Attention')).toBe('warn');
        expect(statusKind('Critical')).toBe('bad');
        expect(statusKind('Something else')).toBe('neutral');
    });
});
