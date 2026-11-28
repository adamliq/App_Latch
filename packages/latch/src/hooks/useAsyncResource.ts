import { useEffect, useState } from 'react';

export type AsyncResource<T> =
    | { status: 'loading' }
    | { status: 'ready'; value: T }
    | { status: 'error' };

/**
 * Loads a value with `load(key)` whenever `key` changes, ignoring results
 * from a superseded key (so fast navigation can't show stale content).
 */
export function useAsyncResource<T>(key: string, load: (key: string) => Promise<T>): AsyncResource<T> {
    const [state, setState] = useState<{ key: string; resource: AsyncResource<T> }>({
        key,
        resource: { status: 'loading' },
    });

    useEffect(() => {
        let cancelled = false;
        setState({ key, resource: { status: 'loading' } });
        load(key).then(
            (value) => {
                if (!cancelled) setState({ key, resource: { status: 'ready', value } });
            },
            () => {
                if (!cancelled) setState({ key, resource: { status: 'error' } });
            }
        );
        return () => {
            cancelled = true;
        };
    }, [key, load]);

    return state.key === key ? state.resource : { status: 'loading' };
}
