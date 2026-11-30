import fixtures from '../test/fixtures/upstream-conf-check.json';
import { confCheck, confDetectFile, confParseText } from './confCheckService';

describe('confCheckService (against the upstream tool)', () => {
    it.each(fixtures.map((c) => [c.name, c] as const))('checks "%s" exactly as upstream', (_name, c) => {
        const entries = confParseText(c.text);
        expect(entries).toEqual(c.entries);
        const detected = confDetectFile(entries);
        expect(detected).toBe(c.detected);
        const file = ('file' in c && c.file) || detected;
        expect(file ? confCheck(file, entries) : null).toEqual(c.findings);
    });
});
