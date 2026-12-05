import fixtures from '../test/fixtures/upstream-naming-validator.json';
import { DEFAULT_NAME, namingPatterns, resultText, validateName } from './namingValidator';

const TONE = { empty: '', valid: 'good', invalid: 'bad' };
const byKey = (key: string) => namingPatterns.find((p) => p.key === key)!;

describe('name validator (against the upstream implementation)', () => {
    it('offers the same object types, in order, and opens with the same name', () => {
        expect(namingPatterns.map((p) => p.key)).toEqual(fixtures.keys);
        expect(DEFAULT_NAME).toBe(fixtures.defaultName);
    });

    it('gives the same verdict and message for every case', () => {
        expect(fixtures.cases.length).toBeGreaterThan(200);
        fixtures.cases.forEach(({ key, value, tone, text }) => {
            const result = validateName(byKey(key), value);
            expect(TONE[result.state]).toBe(tone);
            expect(resultText(result)).toBe(text);
        });
    });

    it("judges every pattern's example against every pattern the same way", () => {
        fixtures.keys.forEach((key, row) => {
            const verdicts = fixtures.keys.map((other) => (validateName(byKey(key), byKey(other).example).state === 'valid' ? '1' : '0')).join('');
            expect(verdicts).toBe(fixtures.matrix[row]);
        });
    });
});
