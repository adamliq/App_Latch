import { useSearchParams } from 'react-router-dom';

/**
 * A query parameter a link uses to pre-set a page (e.g. `?q=` for its search
 * box). Read when the page mounts; App remounts the page when a link changes
 * it (see LinkedPage in App.tsx).
 */
export function useLinkParam(name: 'q' | 'item' | 'highlight'): string {
    const [searchParams] = useSearchParams();
    return searchParams.get(name) ?? '';
}
