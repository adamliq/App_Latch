/**
 * The .conf checker: checks a pasted configuration file's stanza and setting
 * names against the Splunk .conf.spec names (data/generated/conf-spec-index.json).
 * Ported from the upstream tool (confParseText, confDetectFile, confCheck and
 * helpers); src/services/confCheckService.test.ts compares the results with
 * the upstream functions run on the same input.
 */
import specIndexJson from '../data/generated/conf-spec-index.json';
import { capabilityDescription } from './rolesService';

/** A spec setting: a name, or [name, "d" (deprecated) | "r" (removed), replacement]. */
type SpecSetting = string | [string, string?, string?];

interface SpecIndexEntry {
    /** Detail article slug. */
    d: string;
    /** Stanzas: [name (null = settings outside any stanza), settings]. */
    s: Array<[string | null, SpecSetting[]]>;
    /** Names Splunk's shipped default file uses but the spec doesn't document. */
    x?: { stanzas: string[]; keys: Record<string, string[]> };
    /** Extra capability names (authorize.conf). */
    c?: string[];
}

export const confSpecIndex = specIndexJson as unknown as Record<string, SpecIndexEntry>;
export const confSpecFiles = Object.keys(confSpecIndex).sort();

interface SettingInfo {
    name: string;
    status: string;
    repl: string;
    wildcard?: boolean;
    regex?: RegExp;
}

interface SpecStanza {
    name: string | null;
    global: boolean;
    regex: RegExp | null;
    literal: number;
    exact: Map<string, SettingInfo>;
    patterns: SettingInfo[];
}

interface CheckSpec {
    file: string;
    detail: string;
    stanzas: SpecStanza[];
    anyStanza: boolean;
    literalNames: string[];
    stanzaNames: string[];
    capabilities: Set<string> | null;
}

const escapeRegExp = (text: string, extra = '') =>
    text.replace(new RegExp(`[.*+?^\${}()|[\\]\\\\${extra}]`, 'g'), '\\$&');

/**
 * Spec names use <placeholders>, [optional] parts, *, ... and | -- turn one
 * into an anchored pattern. "<any of above>" (outputs.conf) may be empty, and
 * a trailing -<class> is optional (props.conf accepts a bare TRANSFORMS as
 * well as TRANSFORMS-<class>).
 */
function confSpecPattern(name: string): RegExp {
    const classed = name.match(/^([A-Za-z_.]+)-<[^>]+>$/);
    if (classed) return new RegExp(`^${classed[1].replace(/\./g, '\\.')}(?:-.+)?$`);
    let out = '';
    for (let i = 0; i < name.length; i += 1) {
        const ch = name[i];
        let handled = false;
        if (ch === '<') {
            const j = name.indexOf('>', i);
            if (j !== -1) {
                out += /\bany\b/.test(name.slice(i, j)) ? '.*' : '.+?';
                i = j;
                handled = true;
            }
        }
        if (!handled) {
            if (name.startsWith('...', i)) {
                out += '.*';
                i += 2;
            } else if (ch === '[') out += '(?:';
            else if (ch === ']') out += ')?';
            else if (ch === '*') out += '.*';
            else if (ch === '|') out += '|';
            else out += ch.replace(/[.+?^${}()\\/]/g, '\\$&');
        }
    }
    try {
        return new RegExp(`^(?:${out})$`);
    } catch {
        return new RegExp(`^${escapeRegExp(name, '/')}$`);
    }
}

const specCache = new Map<string, CheckSpec>();

function confCheckSpec(file: string): CheckSpec {
    const cached = specCache.get(file);
    if (cached) return cached;
    const entry = confSpecIndex[file];
    const stanzas: SpecStanza[] = entry.s.map(([name, settings]) => {
        const exact = new Map<string, SettingInfo>();
        const patterns: SettingInfo[] = [];
        settings.forEach((item) => {
            const [settingName, status = '', repl = ''] = Array.isArray(item) ? item : [item];
            const info: SettingInfo = { name: settingName, status, repl };
            if (/[<*]/.test(settingName)) {
                info.wildcard = /^<[^>]+>$/.test(settingName);
                info.regex = confSpecPattern(settingName);
                patterns.push(info);
            } else if (!exact.has(settingName)) exact.set(settingName, info);
        });
        return {
            name,
            global: name === null || name === 'default',
            regex: name === null ? null : confSpecPattern(name),
            literal: name ? name.replace(/<[^>]*>/g, '').length : 0,
            exact,
            patterns,
        };
    });
    // No named stanzas in the spec (indexes.conf, workflow_actions.conf): any stanza name is valid.
    const anyStanza = !stanzas.some((st) => st.name && !st.global);
    // Stanzas and settings Splunk's own shipped default file uses but the spec doesn't document.
    const extra = entry.x || { stanzas: [], keys: {} };
    new Set([...extra.stanzas, ...Object.keys(extra.keys)]).forEach((name) => {
        const exact = new Map((extra.keys[name] || []).map((key) => [key, { name: key, status: '', repl: '' }]));
        if (name === '') {
            stanzas.push({ name: null, global: true, regex: null, literal: 0, exact, patterns: [] });
            return;
        }
        const literal = new RegExp(`^${escapeRegExp(name)}$`);
        stanzas.push({ name, global: name === 'default', regex: literal, literal: name.length, exact, patterns: [] });
    });
    const spec: CheckSpec = {
        file,
        detail: entry.d,
        stanzas,
        anyStanza,
        literalNames: [...new Set(stanzas.flatMap((st) => [...st.exact.keys()]))],
        stanzaNames: stanzas.filter((st) => st.name && !/[<*[|]/.test(st.name)).map((st) => st.name as string),
        // Capability grants: the spec's [capability::*] stanzas plus every capability on the Roles page.
        capabilities:
            file === 'authorize.conf'
                ? new Set([
                    ...stanzas
                        .filter((st) => st.name && st.name.startsWith('capability::'))
                        .map((st) => (st.name as string).slice(12)),
                    ...(entry.c || []),
                    ...capabilityDescription.keys(),
                ])
                : null,
    };
    specCache.set(file, spec);
    return spec;
}

/** A setting's spec entry in one stanza: exact name, then a pattern, then a bare <placeholder>. */
function confFindInStanza(st: SpecStanza, key: string, allowWildcard = true): SettingInfo | null {
    const exact = st.exact.get(key);
    if (exact) return exact;
    return (
        st.patterns.find((p) => !p.wildcard && p.regex?.test(key)) ||
        (allowWildcard ? st.patterns.find((p) => p.wildcard) : null) ||
        null
    );
}

interface StanzaMatch {
    global: boolean;
    any?: boolean;
    matches: SpecStanza[];
}

/** Every spec stanza a stanza name matches. */
function confMatchStanzas(spec: CheckSpec, name: string | null): StanzaMatch {
    if (name === null || name === 'default') return { global: true, matches: [] };
    let matches = spec.stanzas.filter((st) => st.regex && !st.global && st.regex.test(name));
    if (spec.anyStanza) return { global: false, any: true, matches };
    // A type-level stanza such as inputs.conf's [tcp] takes the settings of the spec
    // stanzas that share its type prefix ([tcp://...]).
    if (!matches.length) {
        const type = (n: string) => n.split(/:\/\/|:/)[0];
        matches = spec.stanzas.filter((st) => st.name && !st.global && type(st.name) === type(name));
    }
    return { global: false, matches };
}

/** Accepted on any stanza although most specs don't list it. */
const CONF_GENERIC_SETTINGS = new Set(['disabled']);

/** Optimal string alignment distance (Levenshtein plus adjacent transpositions). */
export function confEditDistance(a: string, b: string): number {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j += 1) d[0][j] = j;
    for (let i = 1; i <= a.length; i += 1) {
        for (let j = 1; j <= b.length; j += 1) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
    }
    return d[a.length][b.length];
}

function confNearest(name: string, candidates: Iterable<string>): string | null {
    const lower = name.toLowerCase();
    let best: string | null = null;
    let bestDistance = Infinity;
    [...candidates].forEach((candidate) => {
        if (Math.abs(candidate.length - name.length) > 2) return;
        const distance = confEditDistance(lower, candidate.toLowerCase());
        if (distance < bestDistance) {
            bestDistance = distance;
            best = candidate;
        }
    });
    return bestDistance <= (name.length >= 8 ? 2 : 1) ? best : null;
}

export type ConfEntry =
    | { type: 'stanza'; line: number; stanza: string }
    | { type: 'setting'; line: number; stanza: string | null; key: string }
    | { type: 'other'; line: number; stanza: string | null; text: string };

/** Stanza headers, settings and unrecognised lines of a .conf file (comments and continuations skipped). */
export function confParseText(text: string): ConfEntry[] {
    const entries: ConfEntry[] = [];
    let stanza: string | null = null;
    let continuing = false;
    text.split(/\r?\n/).forEach((raw, i) => {
        const line = raw.trim();
        const n = i + 1;
        if (continuing) {
            continuing = /\\$/.test(line);
            return;
        }
        if (!line || line.startsWith('#') || line.startsWith(';')) return;
        const header = line.match(/^\[(.*)\]$/);
        if (header) {
            stanza = header[1].trim();
            entries.push({ type: 'stanza', line: n, stanza });
            return;
        }
        const kv = raw.match(/^\s*([^=]+?)\s*=(.*)$/);
        if (kv) {
            entries.push({ type: 'setting', line: n, stanza, key: kv[1].trim() });
            continuing = /\\$/.test(kv[2].trimEnd());
            return;
        }
        entries.push({ type: 'other', line: n, stanza, text: line });
    });
    return entries;
}

/** The file whose spec knows the most of the pasted setting and stanza names ("" if none). */
export function confDetectFile(entries: ConfEntry[]): string {
    const keys = entries.flatMap((e) => (e.type === 'setting' ? [e.key] : []));
    const names = entries.flatMap((e) => (e.type === 'stanza' && e.stanza !== 'default' ? [e.stanza] : []));
    let best: { file: string; score: number } | null = null;
    Object.keys(confSpecIndex).forEach((file) => {
        const spec = confCheckSpec(file);
        const known = keys.filter((k) => spec.stanzas.some((st) => confFindInStanza(st, k, false))).length;
        const stanzaHits = names.filter((n) =>
            spec.stanzas.some((st) => st.regex && !st.global && st.literal > 0 && st.regex.test(n))
        ).length;
        const score = known + stanzaHits * 0.5;
        if (!best || score > best.score) best = { file, score };
    });
    const found = best as { file: string; score: number } | null;
    return found && found.score > 0 ? found.file : '';
}

export interface ConfFinding {
    line: number;
    stanza: string | null;
    setting: string;
    severity: 'error' | 'warn';
    kind: string;
    message: string;
    suggestions: string[];
}

/** Findings for the parsed entries of a file checked as `file`. */
export function confCheck(file: string, entries: ConfEntry[]): ConfFinding[] {
    const spec = confCheckSpec(file);
    const globals = spec.stanzas.filter((st) => st.global);
    const findings: ConfFinding[] = [];
    const firstSeen = new Map<string, number>();
    const matchCache = new Map<string | null, StanzaMatch>();
    const match = (name: string | null) => {
        if (!matchCache.has(name)) matchCache.set(name, confMatchStanzas(spec, name));
        return matchCache.get(name) as StanzaMatch;
    };
    const where = (st: SpecStanza) => (st.name === null ? 'outside any stanza' : `[${st.name}]`);
    const add = (e: ConfEntry, severity: 'error' | 'warn', kind: string, message: string, suggestions: string[] = []) =>
        findings.push({ line: e.line, stanza: e.stanza, setting: e.type === 'setting' ? e.key : '', severity, kind, message, suggestions });
    entries.forEach((e) => {
        if (e.type === 'other') {
            add(e, 'warn', 'Not a setting', 'Not a stanza header, a setting (name = value) or a comment.');
            return;
        }
        if (e.type === 'stanza') {
            const m = match(e.stanza);
            if (!m.global && !m.any && !m.matches.length) {
                const near = confNearest(e.stanza, spec.stanzaNames);
                add(
                    e,
                    'warn',
                    'Unknown stanza',
                    `[${e.stanza}] doesn't match any stanza in the ${file} spec -- a typo, or a stanza from an add-on.${near ? ` Did you mean [${near}]?` : ''}`
                );
            }
            return;
        }
        const dupKey = `${e.stanza}\u0000${e.key}`;
        const first = firstSeen.get(dupKey);
        if (first !== undefined) add(e, 'warn', 'Duplicate', `${e.key} is already set in this stanza on line ${first}; only one value takes effect.`);
        else firstSeen.set(dupKey, e.line);
        if (CONF_GENERIC_SETTINGS.has(e.key)) return;
        const m = match(e.stanza);
        const scope = m.global ? spec.stanzas : [...m.matches, ...globals];
        let hit = scope.map((st) => confFindInStanza(st, e.key, false)).find(Boolean) || null;
        if (!hit) hit = (m.global ? globals : scope).map((st) => confFindInStanza(st, e.key, true)).find(Boolean) || null;
        if (!m.global && !m.any && !m.matches.length && !hit) {
            hit = spec.stanzas.map((st) => confFindInStanza(st, e.key, false)).find(Boolean) || null;
        }
        // authorize.conf: other keys in a role stanza, or in [default], are capability grants.
        if (spec.capabilities && (m.global || /^role_/.test(e.stanza || '')) && (!hit || hit.wildcard)) {
            if (spec.capabilities.has(e.key)) return;
            const near = confNearest(e.key, [...spec.capabilities, ...spec.literalNames]);
            add(
                e,
                'error',
                'Unknown capability',
                `${e.key} isn't a role setting, or a capability in the 10.4.2 spec or on the Roles page, so this grant does nothing.${near ? ` Did you mean ${near}?` : ''}`,
                near ? [near] : []
            );
            return;
        }
        if (hit) {
            if (hit.status && hit.wildcard) {
                const removed = hit.status === 'r';
                add(
                    e,
                    removed ? 'error' : 'warn',
                    removed ? 'Removed' : 'Deprecated',
                    `Entries in [${e.stanza}] are ${removed ? 'no longer supported' : 'deprecated'}${hit.repl ? `; use [${hit.repl}] instead` : ''}.`
                );
            } else if (hit.status === 'r') {
                add(
                    e,
                    'error',
                    'Removed',
                    `The spec says ${e.key} is removed or no longer supported${hit.repl ? `; use ${hit.repl} instead` : ''}.`,
                    [e.key, ...(hit.repl ? [hit.repl] : [])]
                );
            } else if (hit.status === 'd') {
                add(e, 'warn', 'Deprecated', `The spec marks ${e.key} deprecated${hit.repl ? `; use ${hit.repl} instead` : ''}.`, [
                    e.key,
                    ...(hit.repl ? [hit.repl] : []),
                ]);
            }
            return;
        }
        const elsewhere = spec.stanzas.filter((st) => !st.global && confFindInStanza(st, e.key, false));
        if (elsewhere.length) {
            const list = elsewhere.slice(0, 3).map(where).join(', ') + (elsewhere.length > 3 ? ` and ${elsewhere.length - 3} more` : '');
            add(e, 'error', 'Wrong stanza', `${e.key} isn't valid in [${e.stanza}]. The spec defines it in ${list}.`, [e.key]);
            return;
        }
        const sameName = spec.literalNames.find((n) => n.toLowerCase() === e.key.toLowerCase());
        if (sameName) {
            add(e, 'error', 'Wrong case', `Setting names are case-sensitive: the spec's name is ${sameName}.`, [sameName]);
            return;
        }
        const near = confNearest(e.key, spec.literalNames);
        add(
            e,
            'error',
            'Unknown setting',
            `${e.key} isn't in the ${file} spec -- a typo, or a setting from an add-on or another Splunk version.${near ? ` Did you mean ${near}?` : ''}`,
            near ? [near] : []
        );
    });
    return findings;
}

/** The detail article slug documenting a .conf file. */
export const confArticleForFile = (file: string): string => confSpecIndex[file]?.d ?? '';
