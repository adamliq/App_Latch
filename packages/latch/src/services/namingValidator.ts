/**
 * The naming convention's name validator: checks a proposed name against
 * one of the governed patterns. Ported from upstream (namingPatterns and
 * validateNamingValue); the patterns themselves are upstream's own
 * expressions (scripts/extract-data.js), and namingValidator.test.ts runs the
 * same names through upstream's function.
 */
import patternsJson from '../data/generated/naming-patterns.json';

export interface NamingPattern {
    key: string;
    /** The object type, e.g. "Platform ID". */
    label: string;
    example: string;
    regex: RegExp;
    /** What a valid name looks like. */
    help: string;
}

export const namingPatterns: NamingPattern[] = patternsJson.map(({ key, label, example, pattern, flags, help }) => ({
    key,
    label,
    example,
    regex: new RegExp(pattern, flags),
    help,
}));

/** The name the validator opens with (upstream's own default). */
export const DEFAULT_NAME = 'PLT-001';

export interface NamingResult {
    /** No name yet, a name that matches, or one that doesn't. */
    state: 'empty' | 'valid' | 'invalid';
    /** The verdict that opens the message ("Valid." / "Not valid."), if there is one. */
    lead: string;
    /** The rest of the message, up to the example. */
    text: string;
    /** The pattern's example, where the message ends with one. */
    example: string;
}

/** Upstream's three messages: a hint when empty, a confirmation, or what a valid name needs. */
export function validateName(pattern: NamingPattern, raw: string): NamingResult {
    const value = raw.trim();
    if (!value) return { state: 'empty', lead: '', text: `Example: ${pattern.example}. ${pattern.help}`, example: '' };
    if (pattern.regex.test(value)) {
        return { state: 'valid', lead: 'Valid.', text: `${value} matches the ${pattern.label} convention.`, example: '' };
    }
    return { state: 'invalid', lead: 'Not valid.', text: `${pattern.help} Example:`, example: pattern.example };
}

/** The message as one line of text, as upstream's result reads. */
export const resultText = ({ lead, text, example }: NamingResult): string => [lead, text, example].filter(Boolean).join(' ');
