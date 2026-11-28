/**
 * Effective-configuration explainer: the same .conf file pasted from several
 * directories, resolved the way Splunk's configuration file precedence does
 * it. Ported from the upstream tool (confMergePlace, confMergeResolve,
 * confMergeBtool and helpers); src/services/confMergeService.test.ts compares
 * the results with the upstream functions on the same layers.
 */
import configFilesJson from '../data/generated/config-files.json';

export interface ConfTier {
    scope: string;
    path: string;
    editable: boolean;
    roles: string[];
    why: string | null;
}

export interface ConfFileRecord {
    id: string;
    filename: string;
    category: string;
    purpose?: string;
    description?: string;
    context: string;
    keywords?: string[];
    btool?: string | null;
    related?: string[];
    precedence?: string[];
    tiers: ConfTier[];
}

interface PrecedenceProfile {
    label: string;
    order: string[];
    notes: string[];
}

export interface ConfigFilesData {
    files: ConfFileRecord[];
    roots: Record<string, Record<string, string>>;
    roleLabels: Record<string, string>;
    btoolTemplates: Record<string, string>;
    stepLabels: Record<string, string>;
    precedenceProfiles: Record<string, PrecedenceProfile>;
    contextLabels: Record<string, string>;
    mergeRules: Record<string, string>;
    mergeExample: { file: string; context: string; app: string; user: string; layers: MergeLayer[] };
    fileLabels: Record<string, string>;
}

export const configFiles = configFilesJson as unknown as ConfigFilesData;
export const confFileById = new Map(configFiles.files.map((file) => [file.id, file]));

export type MergeLayerType = 'system-default' | 'system-local' | 'app-default' | 'app-local' | 'user-local' | 'peer-default' | 'peer-local';

export interface MergeLayer {
    type: MergeLayerType;
    app: string;
    user: string;
    exported: boolean;
    text: string;
}

interface LayerTypeInfo {
    label: string;
    app?: boolean;
    user?: boolean;
    path: (file: string, layer: { app: string; user: string }) => string;
}

export const CONF_MERGE_TYPES: Record<MergeLayerType, LayerTypeInfo> = {
    'system-default': { label: 'System default', path: (f) => `etc/system/default/${f}` },
    'system-local': { label: 'System local', path: (f) => `etc/system/local/${f}` },
    'app-default': { label: 'App default', app: true, path: (f, l) => `etc/apps/${l.app || '<app>'}/default/${f}` },
    'app-local': { label: 'App local', app: true, path: (f, l) => `etc/apps/${l.app || '<app>'}/local/${f}` },
    'user-local': { label: 'User local', app: true, user: true, path: (f, l) => `etc/users/${l.user || '<user>'}/${l.app || '<app>'}/local/${f}` },
    'peer-default': { label: 'Indexer peer default', app: true, path: (f, l) => `etc/peer-apps/${l.app || '<app>'}/default/${f}` },
    'peer-local': { label: 'Indexer peer local', app: true, path: (f, l) => `etc/peer-apps/${l.app || '<app>'}/local/${f}` },
};

export interface MergeContext {
    id: string;
    app: string;
    user: string;
}

interface Placement {
    ignored?: string;
    tier?: number;
    app?: string;
    dir?: number;
    sub?: number;
}

/** Where a layer sits in the chosen context: a tier (lower wins), the app and its sort direction, or why it isn't read. */
function confMergePlace(layer: MergeLayer, ctx: MergeContext): Placement {
    const { type } = layer;
    const app = (layer.app || '').trim();
    if (CONF_MERGE_TYPES[type].app && !app) return { ignored: "Enter the app's directory name." };
    if (ctx.id === 'global' || ctx.id === 'global-indexer-cluster-peer') {
        if (type === 'user-local') return { ignored: 'User directories are read only in app/user context.' };
        const peer = ctx.id !== 'global';
        if (!peer && type.startsWith('peer-')) {
            return { ignored: 'Peer-app directories exist only on an indexer cluster peer -- choose that context.' };
        }
        const order = peer
            ? ['peer-local', 'system-local', 'app-local', 'peer-default', 'app-default', 'system-default']
            : ['system-local', 'app-local', 'app-default', 'system-default'];
        return { tier: order.indexOf(type), app, dir: 1 };
    }
    if (ctx.id === 'single-app') {
        if (type !== 'app-local' && type !== 'app-default') {
            return { ignored: "This file lives only in its app's directory, so only that app's local and default are read." };
        }
        if (app !== ctx.app) return { ignored: `Only one app defines this file, and here that's ${ctx.app}.` };
        return { tier: type === 'app-local' ? 0 : 1, app, dir: 1 };
    }
    if (type.startsWith('peer-')) return { ignored: 'Peer-app directories are modelled only in the indexer cluster peer context.' };
    if (type === 'user-local') {
        if (!(layer.user || '').trim()) return { ignored: "Enter the user's directory name." };
        if (app !== ctx.app || layer.user.trim() !== ctx.user) {
            return {
                ignored: `Only the current user's directory for the current app is read (${ctx.user || '<user>'} in ${ctx.app || '<app>'}).`,
            };
        }
        return { tier: 0, app, dir: 1 };
    }
    if (type === 'app-local' || type === 'app-default') {
        const sub = type === 'app-local' ? 0 : 1;
        if (app === ctx.app) return { tier: 1 + sub, app, dir: 1 };
        if (!layer.exported) {
            return {
                ignored: "Not exported: in app/user context another app's settings count only when its metadata exports them (export = system).",
            };
        }
        return { tier: 3, app, dir: -1, sub };
    }
    return { tier: type === 'system-local' ? 4 : 5, app: '', dir: 1 };
}

export interface ParsedSetting {
    value: string;
    line: number;
}

export interface ParsedLayer {
    stanzas: Map<string, Map<string, ParsedSetting>>;
    dups: Array<{ stanza: string; key: string; first: number; line: number }>;
}

/**
 * Stanzas and settings of one layer. Settings above the first stanza belong
 * to [default]; a setting repeated in a stanza keeps its last value, as Splunk does.
 */
export function confMergeParse(text: string): ParsedLayer {
    const stanzas = new Map<string, Map<string, ParsedSetting>>();
    const dups: ParsedLayer['dups'] = [];
    let current = 'default';
    let pending: ParsedSetting | null = null;
    const stanza = (name: string) => {
        if (!stanzas.has(name)) stanzas.set(name, new Map());
        return stanzas.get(name) as Map<string, ParsedSetting>;
    };
    text.split(/\r?\n/).forEach((raw, i) => {
        const line = raw.trim();
        if (pending) {
            const more = /\\$/.test(line);
            pending.value += `\n${more ? line.slice(0, -1) : line}`;
            if (!more) pending = null;
            return;
        }
        if (!line || line[0] === '#' || line[0] === ';') return;
        const header = line.match(/^\[(.*)\]$/);
        if (header) {
            current = header[1].trim() || 'default';
            stanza(current);
            return;
        }
        const kv = raw.match(/^\s*([^=]+?)\s*=(.*)$/);
        if (!kv) return;
        const key = kv[1].trim();
        let value = kv[2].trim();
        const more = /\\$/.test(value);
        if (more) value = value.slice(0, -1);
        const settings = stanza(current);
        const existing = settings.get(key);
        if (existing) dups.push({ stanza: current, key, first: existing.line, line: i + 1 });
        settings.delete(key);
        const entry = { value, line: i + 1 };
        settings.set(key, entry);
        if (more) pending = entry;
    });
    return { stanzas, dups };
}

export interface PlacedLayer extends Placement {
    index: number;
    layer: MergeLayer;
    name: string;
    path: string;
    parsed: ParsedLayer;
    rank?: number;
}

export interface MergedSetting {
    key: string;
    value: string;
    line: number;
    layer: PlacedLayer;
    overridden: Array<ParsedSetting & { layer: PlacedLayer; why: string }>;
}

export interface MergedStanza {
    name: string;
    settings: MergedSetting[];
    layers: PlacedLayer[];
    inherits: MergedSetting[];
}

export interface MergeResult {
    placed: PlacedLayer[];
    active: PlacedLayer[];
    stanzas: MergedStanza[];
    dups: Array<ParsedLayer['dups'][number] & { layer: PlacedLayer }>;
}

function confMergeCompare(a: PlacedLayer, b: PlacedLayer): number {
    if (a.tier !== b.tier) return (a.tier as number) - (b.tier as number);
    if (a.app !== b.app) return ((a.app as string) < (b.app as string) ? -1 : 1) * (a.dir as number);
    return (a.sub || 0) - (b.sub || 0);
}

function confMergeWhy(win: PlacedLayer, lose: PlacedLayer, ctxId: string): string {
    if (win.tier === lose.tier && win.app !== lose.app) {
        return ctxId === 'app-user'
            ? `other apps are read in reverse ASCII order of directory name, so ${win.app} comes before ${lose.app}`
            : `apps at the same level are read in ASCII order of directory name, so ${win.app} comes before ${lose.app}`;
    }
    if (win.tier === lose.tier) return "an app's local directory beats its default directory";
    if (
        ctxId !== 'app-user' &&
        win.layer.type.endsWith('-local') &&
        lose.layer.type === win.layer.type.replace('-local', '-default') &&
        win.app !== lose.app
    ) {
        return "every app's local directory comes before every app's default directory";
    }
    if (ctxId === 'app-user' && (win.tier as number) <= 2 && lose.tier === 3) return "the current app's directories beat every other app's";
    return `${win.name} comes before ${lose.name}`;
}

/** Resolves the layers of `file` in context `ctx` into effective settings, with the reason each override lost. */
export function confMergeResolve(file: string, ctx: MergeContext, layers: MergeLayer[]): MergeResult {
    const initial: PlacedLayer[] = layers.map((layer, index) => {
        const type = CONF_MERGE_TYPES[layer.type];
        const app = (layer.app || '').trim() || '<app>';
        let suffix = '';
        if (layer.type === 'user-local') suffix = ` (${(layer.user || '').trim() || '<user>'}, ${app})`;
        else if (type.app) suffix = ` (${app})`;
        return {
            ...confMergePlace(layer, ctx),
            index,
            layer,
            name: type.label + suffix,
            path: type.path(file, { app: (layer.app || '').trim(), user: (layer.user || '').trim() }),
            parsed: confMergeParse(layer.text || ''),
        };
    });
    // The same directory twice: there's only one file there, so only the first counts.
    const deduplicated = initial.reduce<PlacedLayer[]>((acc, p) => {
        const same = p.ignored ? undefined : acc.find((q) => !q.ignored && q.path === p.path);
        return [...acc, same ? { ...p, ignored: `Same location as layer ${same.index + 1} -- a directory holds one ${file}.` } : p];
    }, []);
    // Read order: rank 1 is read first and wins.
    const order = deduplicated.filter((p) => !p.ignored).sort(confMergeCompare);
    const rankOf = new Map(order.map((p, i) => [p.index, i + 1]));
    const placed = deduplicated.map((p) => (rankOf.has(p.index) ? { ...p, rank: rankOf.get(p.index) } : p));
    const read = placed.filter((p) => !p.ignored);
    const active = order.map((p) => placed[p.index]);
    const names: string[] = [];
    read.forEach((p) =>
        p.parsed.stanzas.forEach((_, name) => {
            if (!names.includes(name)) names.push(name);
        })
    );
    names.sort((a, b) => Number(b === 'default') - Number(a === 'default'));
    const merged: MergedStanza[] = names.map((name) => {
        const keys: string[] = [];
        read.forEach((p) =>
            p.parsed.stanzas.get(name)?.forEach((_, key) => {
                if (!keys.includes(key)) keys.push(key);
            })
        );
        const settings = keys.map((key) => {
            const [winner, ...rest] = active
                .filter((p) => p.parsed.stanzas.get(name)?.has(key))
                .map((p) => ({ layer: p, ...(p.parsed.stanzas.get(name)?.get(key) as ParsedSetting) }));
            return {
                key,
                value: winner.value,
                line: winner.line,
                layer: winner.layer,
                overridden: rest.map((o) => ({ ...o, why: confMergeWhy(winner.layer, o.layer, ctx.id) })),
            };
        });
        return { name, settings, layers: active.filter((p) => p.parsed.stanzas.has(name)), inherits: [] };
    });
    // Settings in [default] apply to every other stanza that doesn't set them itself.
    const defaults = merged.find((s) => s.name === 'default');
    const stanzas = merged.map((s) => ({
        ...s,
        inherits: defaults && s !== defaults ? defaults.settings.filter((d) => !s.settings.some((x) => x.key === d.key)) : [],
    }));
    const dups = read.flatMap((p) => p.parsed.dups.map((d) => ({ ...d, layer: p })));
    return { placed, active, stanzas, dups };
}

/** The merged file as `splunk btool <file> list --debug` prints it. */
export function confMergeBtool(result: MergeResult): string {
    const width = Math.max(0, ...result.active.map((p) => p.path.length));
    const byName = (a: string, b: string) => {
        if (a < b) return -1;
        return a > b ? 1 : 0;
    };
    const lines: string[] = [];
    [...result.stanzas]
        .sort((a, b) => byName(a.name, b.name))
        .forEach((s) => {
            lines.push(`${(s.layers[0]?.path || '').padEnd(width)} [${s.name}]`);
            [...s.settings, ...s.inherits]
                .sort((a, b) => byName(a.key, b.key))
                .forEach((x) => lines.push(`${x.layer.path.padEnd(width)} ${x.key} = ${x.value}`));
        });
    return lines.join('\n');
}

export function ordinalSuffix(n: number): string {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** Files the explainer offers: those with a precedence profile, by file name. */
export const mergeableFiles = configFiles.files
    .filter((file) => file.precedence && file.precedence.length)
    .sort((a, b) => a.filename.localeCompare(b.filename));

/** The contexts offered for a file (upstream confMergeContexts). */
export function mergeContextsFor(fileId: string): string[] {
    const record = confFileById.get(fileId);
    const ids = (record?.precedence || []).filter((id) => id !== 'mixed-props');
    return ids.length ? ids : ['global', 'global-indexer-cluster-peer', 'app-user', 'single-app'];
}

/** The effective context, defaulting a single-app file's app to the first app named in the layers. */
export function mergeContext(id: string, app: string, user: string, layers: MergeLayer[]): MergeContext {
    const ctx = { id, app: app.trim(), user: user.trim() };
    if (ctx.id === 'single-app' && !ctx.app) {
        ctx.app = (layers.find((l) => CONF_MERGE_TYPES[l.type].app && (l.app || '').trim())?.app || '').trim();
    }
    return ctx;
}

export const emptyMergeLayers = (): MergeLayer[] => [
    { type: 'system-default', app: '', user: '', exported: false, text: '' },
    { type: 'system-local', app: '', user: '', exported: false, text: '' },
];
