/**
 * Splunk Object Taxonomy (SOT): every kind of object in the Splunk
 * universe, organised domain -> class -> subclass -> object. Ported from the
 * upstream tool's SOT_* data and helpers (sotResolve, sotUsedBy, ...).
 */
import data from '../data/generated/object-taxonomy.json';

export interface SotObject {
    name: string;
    domain: string;
    type: string;
    scope: string;
    config: string;
    def: string;
    notes: string;
    deps: string[];
    feeds: string[];
    sotCode: string;
    instanceId: string;
    objectClass: string;
    product: string;
    lifecycle: string;
    validationMethod: string;
    restEndpoint: string;
    restEndpointCloud?: string;
    referenceDetail?: string | string[];
    relatedTax?: string[];
    parent?: string;
}

export interface SotClass {
    label: string;
    desc: string;
    subclasses: Record<string, string>;
}

export interface SotDomain {
    label: string;
    desc: string;
    classes: Record<string, SotClass>;
}

const raw = data as unknown as { domains: string[]; tree: Record<string, SotDomain>; objects: SotObject[] };

export const sotObjects = raw.objects;
export const sotTree = raw.tree;
export const sotDomainNames = raw.domains;

const byName = new Map(sotObjects.map((o) => [o.name, o]));

export function getSotObject(name: string): SotObject | undefined {
    return byName.get(name);
}

/** Resolves a dependency/feed name to an object, tolerating "(General)" and unique "(…)" variants. */
export function resolveSotObject(name: string): SotObject | undefined {
    const exact = byName.get(name);
    if (exact) return exact;
    const general = name.replace(/\s*\(General\)$/, '');
    if (general !== name && byName.has(general)) return byName.get(general);
    const longer = sotObjects.filter((o) => o.name.startsWith(`${name} (`));
    return longer.length === 1 ? longer[0] : undefined;
}

/** Objects that list `obj` as a dependency. */
export function sotUsedBy(obj: SotObject): SotObject[] {
    return sotObjects.filter((o) => o !== obj && (o.deps || []).some((d) => resolveSotObject(d) === obj));
}

/** Component objects that are "part of" `obj`. */
export function sotComponents(obj: SotObject): SotObject[] {
    return sotObjects.filter((o) => o.parent === obj.name);
}

/** The tree leaf (subclass code) an object is listed under: its parent's, for components. */
export function sotLeafCode(obj: SotObject): string {
    const parent = obj.parent ? byName.get(obj.parent) : undefined;
    return parent ? parent.sotCode : obj.sotCode;
}

export const sotObjectsByLeaf = sotObjects.reduce<Record<string, SotObject[]>>((acc, o) => {
    const leaf = sotLeafCode(o);
    (acc[leaf] = acc[leaf] || []).push(o);
    return acc;
}, {});

export interface SotPath {
    domainCode: string;
    classCode?: string;
    subclassCode?: string;
}

/** Locates a domain/class/subclass code in the tree. */
export function sotPath(code: string): SotPath | undefined {
    if (sotTree[code]) return { domainCode: code };
    let found: SotPath | undefined;
    Object.entries(sotTree).some(([domainCode, domain]) =>
        Object.entries(domain.classes).some(([classCode, cls]) => {
            if (classCode === code) found = { domainCode, classCode };
            else if (code in cls.subclasses) found = { domainCode, classCode, subclassCode: code };
            return found !== undefined;
        })
    );
    return found;
}

export function isKnowledgeObjectType(obj: SotObject): boolean {
    return obj.type === 'Knowledge Object' || obj.type === 'Hybrid (Knowledge + Platform)';
}

const TBC = 'To be confirmed';

/** The object's recorded attributes, and the labels of attributes not yet recorded. */
export function sotAttributes(obj: SotObject): { known: Array<[string, string]>; unknown: string[] } {
    const rows: Array<[string, string | undefined]> = [
        ['SOT code', obj.sotCode],
        ['Instance ID', obj.instanceId],
        ['Object class', obj.objectClass],
        ['Product', obj.product],
        ['Platform', TBC],
        ['Configuration artifact', obj.config],
        ['REST endpoint', obj.restEndpoint],
        ...(obj.restEndpointCloud ? [['REST endpoint (Splunk Cloud / ACS)', obj.restEndpointCloud] as [string, string]] : []),
        ['Scope', obj.scope],
        ['Namespace / App', TBC],
        ['Owner', TBC],
        ['Lifecycle', obj.lifecycle],
        ['Cloud support', TBC],
        ['Enterprise support', TBC],
        ['Created by', TBC],
        ['Mutable', TBC],
        ['Exportable', TBC],
        ['Security relevance', TBC],
        ['Configuration layer', TBC],
        ...(isKnowledgeObjectType(obj)
            ? ([
                ['Description', TBC],
                ['Sharing', TBC],
                ['Read roles', TBC],
                ['Write roles', TBC],
                ['Disabled', TBC],
                ['Updated', TBC],
                ['Fingerprint / hash', TBC],
                ['Environment', TBC],
                ['Deployment status', TBC],
            ] as Array<[string, string]>)
            : []),
        ['Validation method', obj.validationMethod],
        ['Primary key', 'Object name (unique within this taxonomy)'],
    ];
    return {
        known: rows.filter(([, v]) => v && v !== TBC) as Array<[string, string]>,
        unknown: rows.filter(([, v]) => !v || v === TBC).map(([label]) => label),
    };
}

export function referenceSlugs(obj: SotObject): string[] {
    if (!obj.referenceDetail) return [];
    return [...new Set(Array.isArray(obj.referenceDetail) ? obj.referenceDetail : [obj.referenceDetail])];
}

export interface SotLink {
    /** The object that feeds (or is depended on). */
    a: SotObject;
    /** The object that depends on (or is fed by) `a`. */
    b: SotObject;
    /** `b` lists `a` under "Depends on". */
    deps: boolean;
    /** `a` lists `b` under "Feeds". */
    feeds: boolean;
}

/**
 * Every "Depends on"/"Feeds" link between two objects, merged so a link
 * recorded on both objects appears once; a link recorded on only one of
 * them is "one-sided" (deps or feeds false), as upstream marks it.
 */
export const sotLinks: SotLink[] = (() => {
    const links = new Map<string, SotLink>();
    const add = (a: SotObject | undefined, b: SotObject | undefined, side: 'deps' | 'feeds') => {
        if (!a || !b || a === b) return;
        const key = `${a.instanceId}>${b.instanceId}`;
        if (!links.has(key)) links.set(key, { a, b, deps: false, feeds: false });
        (links.get(key) as SotLink)[side] = true;
    };
    sotObjects.forEach((o) => {
        (o.deps || []).forEach((name) => add(resolveSotObject(name), o, 'deps'));
        (o.feeds || []).forEach((name) => add(o, resolveSotObject(name), 'feeds'));
    });
    return [...links.values()];
})();

/** Objects with no link in either direction. */
export function unlinkedSotObjects(): SotObject[] {
    const linked = new Set<SotObject>();
    sotLinks.forEach((link) => {
        linked.add(link.a);
        linked.add(link.b);
    });
    return sotObjects.filter((o) => !linked.has(o));
}
