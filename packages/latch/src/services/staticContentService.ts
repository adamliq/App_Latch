import type { StaticPageContent } from '../types/richContent';

/**
 * Loads the extracted static content for one upstream page (see
 * scripts/extract-content.js). Each page's content is its own lazily-loaded
 * chunk, fetched only when that page is opened.
 */
export async function loadStaticPage(pageKey: string): Promise<StaticPageContent> {
    if (!/^[A-Za-z0-9]+$/.test(pageKey)) {
        throw new Error(`Invalid page key "${pageKey}"`);
    }
    const module = await import(`../data/generated/content/pages/${pageKey}.json`);
    return (module.default ?? module) as StaticPageContent;
}
