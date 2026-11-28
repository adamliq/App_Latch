import articlesIndex from '../data/generated/content/articles-index.json';
import type { ReferenceArticle, ReferenceArticleSummary } from '../types/richContent';

export const referenceArticles = articlesIndex as ReferenceArticleSummary[];

const bySlug = new Map(referenceArticles.map((article) => [article.slug, article]));

export function findReferenceArticle(slug: string): ReferenceArticleSummary | undefined {
    return bySlug.get(slug);
}

const CONF_ARTICLE_OVERRIDES: Record<string, string> = { 'identities.conf': 'db-identities-conf' };

/**
 * The reference article for a .conf (or .cfg) file name, if there is one,
 * e.g. "outputs.conf" -> "outputs-conf", "instance.cfg" -> "instance-cfg-conf".
 */
export function confArticleSlug(fileName: string): string | undefined {
    const slug =
        CONF_ARTICLE_OVERRIDES[fileName] ??
        `${fileName.replace(/\.cfg$/, '-cfg').replace(/\.conf$/, '').replace(/[_.]/g, '-')}-conf`;
    return bySlug.has(slug) ? slug : undefined;
}

/** Category shown in the index: the upstream eyebrow without its "References / " prefix. */
export function articleCategory(article: ReferenceArticleSummary): string {
    return article.eyebrow.replace(/^References\s*\/\s*/i, '').trim() || 'Other';
}

const CATEGORY_ORDER = [
    'Detailed reference',
    'Splunk sourcetype definition',
    'Datetime reference',
    'Identity reference',
    'Splunk event sizing',
    'Splunk SPL reference',
    'Data Collection & Routing',
    'Splunk platform configuration',
];

export function compareCategories(a: string, b: string): number {
    const rank = (name: string) => {
        const index = CATEGORY_ORDER.indexOf(name);
        return index === -1 ? CATEGORY_ORDER.length : index;
    };
    return rank(a) - rank(b) || a.localeCompare(b);
}

export function articleSearchText(article: ReferenceArticleSummary): string {
    return `${article.title} ${article.eyebrow} ${article.summary} ${article.sections.join(' ')}`.toLowerCase();
}

/**
 * Loads one article's content. Each article is its own lazily-loaded chunk
 * (the largest .conf references are several hundred KB), so only the
 * article being viewed is downloaded.
 */
export async function loadReferenceArticle(slug: string): Promise<ReferenceArticle> {
    if (!bySlug.has(slug)) {
        throw new Error(`Unknown reference article "${slug}"`);
    }
    const module = await import(`../data/generated/content/articles/${slug}.json`);
    return (module.default ?? module) as ReferenceArticle;
}
