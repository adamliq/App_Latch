/**
 * Search over every setting row of the configuration-file articles (built at
 * extraction time as content/config-settings.json, ~1.4 MB, so it is only
 * loaded when someone searches or checks a file).
 */

export interface ConfigSettingEntry {
    /** Article slug, e.g. "inputs-conf". */
    slug: string;
    /** Article title, e.g. "Data Inputs Configuration". */
    file: string;
    /** Section id within the article (for ?section= links). */
    section: string;
    sectionTitle: string;
    /** The setting cell's text, e.g. "sourcetype = <string>". */
    setting: string;
    desc: string;
}

interface CompactIndex {
    sections: Array<[string, string, string, string]>;
    rows: Array<[number, string, string]>;
}

let loading: Promise<ConfigSettingEntry[]> | null = null;

export function loadConfigSettingIndex(): Promise<ConfigSettingEntry[]> {
    if (!loading) {
        loading = import(/* webpackChunkName: "config-settings" */ '../data/generated/content/config-settings.json').then(
            (module) => {
                const data = ((module as { default?: unknown }).default ?? module) as CompactIndex;
                return data.rows.map(([sectionIndex, setting, desc]) => {
                    const [slug, file, section, sectionTitle] = data.sections[sectionIndex];
                    return { slug, file, section, sectionTitle, setting, desc };
                });
            }
        );
        // Allow a retry if the chunk failed to load.
        loading.catch(() => {
            loading = null;
        });
    }
    return loading;
}

export const SETTING_RESULT_LIMIT = 80;

/** Settings whose name or description contains the query (upstream renderConfigSettingSearch). */
export function searchConfigSettings(index: ConfigSettingEntry[], query: string): ConfigSettingEntry[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return index
        .filter((entry) => entry.setting.toLowerCase().includes(q) || entry.desc.toLowerCase().includes(q))
        .slice(0, SETTING_RESULT_LIMIT);
}

/** The row documenting setting `name` in an article (upstream confJumpToSetting's match). */
export function findSettingEntry(index: ConfigSettingEntry[], slug: string, name: string): ConfigSettingEntry | undefined {
    const re = new RegExp(`(^|[\\s\\]/])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[\\s/])`);
    return index.find((entry) => entry.slug === slug && re.test(entry.setting));
}
