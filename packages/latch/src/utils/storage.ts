import { useCallback, useState } from 'react';

/**
 * Browser-local persistence for the app's editable tools (checklists,
 * trackers, saved scenarios). Everything stays in this browser's
 * localStorage: nothing is sent to Splunk or anywhere else. Storage that is
 * full, disabled or holds something unreadable is ignored, so every tool
 * still works without it; it just won't remember.
 */
export function readStorage<T>(key: string, fallback: T): T {
    try {
        const raw = window.localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
        return fallback;
    }
}

export function writeStorage(key: string, value: unknown): void {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Full or disabled storage: the tool keeps working without saving.
    }
}

export function removeStorage(key: string): void {
    try {
        window.localStorage.removeItem(key);
    } catch {
        // As above.
    }
}

type Update<T> = T | ((current: T) => T);

/**
 * useState that is saved under `key` in this browser and restored from it,
 * re-read when the key changes (e.g. a checklist per pattern).
 */
export function useStoredState<T>(key: string, fallback: T): [T, (next: Update<T>) => void] {
    const [entry, setEntry] = useState(() => ({ key, value: readStorage(key, fallback) }));
    let current = entry;
    if (entry.key !== key) {
        // Adjusting state while rendering (React's pattern for a changed prop).
        current = { key, value: readStorage(key, fallback) };
        setEntry(current);
    }
    const update = useCallback(
        (next: Update<T>) =>
            setEntry((previous) => {
                const value = typeof next === 'function' ? (next as (c: T) => T)(previous.value) : next;
                writeStorage(previous.key, value);
                return { key: previous.key, value };
            }),
        []
    );
    return [current.value, update];
}
