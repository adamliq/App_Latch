import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import Search from '@splunk/react-ui/Search';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';

import { MIN_QUERY, matchRange, runSearch } from '../services/globalSearch';
import type { SearchDomain, SearchPage } from '../services/globalSearch';

/** Fills the slot the header gives it. */
const Wrap = styled.div`
    width: 100%;
`;

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const SEARCH_SHORTCUT = isMac ? '⌘K' : 'Ctrl+K';

interface Index {
    pages: SearchPage[];
    domains: SearchDomain[];
}

/** Places `domain` after the domain `afterId` (upstream's order), or at the end. */
function insertDomain(domains: SearchDomain[], domain: SearchDomain, afterId: string): SearchDomain[] {
    const index = domains.findIndex((d) => d.id === afterId);
    return index === -1 ? [...domains, domain] : [...domains.slice(0, index + 1), domain, ...domains.slice(index + 1)];
}

/**
 * Search across all pages (upstream's global search): taxonomy terms,
 * schema fields, API endpoints, roles, questions, patterns, health checks,
 * metrics, ports, catalogue sources, concepts, reference cards, settings,
 * lifecycle, CLI commands, prompts and Splunk objects, plus the pages
 * themselves. A result opens its page with that record selected or
 * searched for. Ctrl/Cmd+K focuses the box from anywhere.
 */
function GlobalSearch(): React.JSX.Element {
    const navigate = useNavigate();
    const labelId = useId();
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [query, setQuery] = useState('');
    const [debounced, setDebounced] = useState('');
    const [index, setIndex] = useState<Index | null>(null);
    const [loading, setLoading] = useState(false);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const loadStarted = useRef(false);

    const load = () => {
        if (loadStarted.current) return;
        loadStarted.current = true;
        setLoading(true);
        import('../services/searchIndex')
            .then(async (module) => {
                const domains = await module.loadSearchDomains();
                setIndex({ pages: module.searchPages, domains });
                setLoading(false);
                // The configuration settings are large: they join the results when ready.
                const config = await module.configSettingDomain();
                setIndex((current) => current && { ...current, domains: insertDomain(current.domains, config, 'standards') });
            })
            .catch(() => {
                loadStarted.current = false;
                setLoading(false);
            });
    };

    useEffect(() => {
        const timer = window.setTimeout(() => setDebounced(query), 100);
        return () => window.clearTimeout(timer);
    }, [query]);

    // Ctrl/Cmd+K focuses search from anywhere in the app.
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                inputRef.current?.focus();
                inputRef.current?.select();
            }
        };
        document.addEventListener('keydown', onKey);
        inputRef.current?.setAttribute('aria-keyshortcuts', 'Control+K Meta+K');
        return () => document.removeEventListener('keydown', onKey);
    }, []);

    const result = useMemo(
        () => (index ? runSearch(debounced, index.pages, index.domains, expanded) : { groups: [], fuzzy: false }),
        [debounced, index, expanded]
    );

    // Each option's value identifies it; selecting one looks up where it leads.
    const targets = new Map<string, { to: string } | { more: string }>();
    const options: React.ReactNode[] = [];
    if (result.fuzzy) {
        options.push(<Search.Heading key="fuzzy">No exact matches — showing close matches</Search.Heading>);
    }
    result.groups.forEach((group) => {
        options.push(<Search.Heading key={`h:${group.id}`}>{group.label}</Search.Heading>);
        group.rows.forEach((row, i) => {
            const value = `${group.id}:${i}`;
            targets.set(value, { to: row.to });
            const description = [row.subtitle, row.snippet].filter(Boolean).join(' — ');
            // An empty list breaks the option's rendering: no match is "undefined".
            const ranges = result.fuzzy ? [] : matchRange(row.title, debounced);
            options.push(
                <Search.Option
                    key={value}
                    value={value}
                    label={row.title}
                    description={description.length > 160 ? `${description.slice(0, 157)}…` : description}
                    matchRanges={ranges.length ? ranges : undefined}
                />
            );
        });
        if (group.more) {
            const value = `more:${group.id}`;
            targets.set(value, { more: group.id });
            options.push(<Search.Option key={value} value={value} label={`Show more ${group.label} results…`} />);
        }
    });

    const trimmed = debounced.trim();
    let noOptionsMessage = 'Type at least two characters to search';
    if (trimmed.length >= MIN_QUERY) noOptionsMessage = `No matches for “${trimmed}”`;

    return (
        <Wrap role="search">
            <ScreenReaderContent id={labelId}>Search across the app</ScreenReaderContent>
            <Search
                labelledBy={labelId}
                inputRef={inputRef}
                value={query}
                placeholder={`Search taxonomy, fields, metrics, roles… (${SEARCH_SHORTCUT})`}
                isLoadingOptions={loading}
                loadingMessage="Loading search…"
                noOptionsMessage={noOptionsMessage}
                onFocus={load}
                onChange={(_event, data) => {
                    const target = targets.get(data.value);
                    if (!target) {
                        setQuery(data.value);
                        setExpanded(new Set());
                        return;
                    }
                    if ('more' in target) {
                        setExpanded((current) => new Set(current).add(target.more));
                        inputRef.current?.focus();
                        return;
                    }
                    navigate(target.to);
                    // Continue on the destination page rather than in the search box.
                    document.getElementById('main-content')?.focus();
                }}
            >
                {options}
            </Search>
        </Wrap>
    );
}

export default GlobalSearch;
