/**
 * Element tree format produced by scripts/extract-content.js:
 *   string                         text
 *   [tag, ...children]             element without props
 *   [tag, props, ...children]      element with props (props is the only
 *                                  plain, non-array object allowed there)
 * Links carry `to` (app route) and optional `section`, or `href` (external).
 */
export type RichProps = Record<string, string | number | boolean>;
export type RichElement = [string, ...unknown[]];
export type RichNode = string | RichElement;

export interface RichTocEntry {
    id: string;
    label: string;
}

export interface ReferenceArticle {
    slug: string;
    title: string;
    eyebrow: string;
    summary: RichNode[];
    toc: RichTocEntry[];
    body: RichNode[];
}

export interface ReferenceArticleSummary {
    slug: string;
    title: string;
    eyebrow: string;
    summary: string;
    kind: 'conf' | 'framework';
    sections: string[];
}

export interface StaticPageContent {
    key: string;
    eyebrow: string;
    title: string;
    summary: RichNode[];
    body: RichNode[];
}

export interface PromptLibraryEntry {
    slug: string;
    title: string;
    description: string;
    prompt: string;
}
