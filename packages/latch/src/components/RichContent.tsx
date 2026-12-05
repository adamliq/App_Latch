import React, { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import Link from '@splunk/react-ui/Link';
import { mixins, variables } from '@splunk/themes';

import type { RichNode, RichProps } from '../types/richContent';
import { brandAccentText, mutedText } from '../theme';

/**
 * Renders the static content extracted from the upstream HTML tool (see
 * scripts/extract-content.js) as React elements. Content is never injected
 * as HTML: each node is an element tree that is re-checked here against the
 * same tag/attribute allowlist the extractor enforces.
 *
 * Internal links carry an app route (`to`) and optional `section` (an
 * element id on the target page), rendered as hash-router links such as
 * `#/reference/eccs?section=eccs-dimensions`. External links open in a new
 * context via SUIT's Link.
 */

const ALLOWED_TAGS = new Set([
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'ul', 'ol', 'li', 'dl', 'dt', 'dd',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
    'a', 'strong', 'b', 'em', 'i', 'u', 's', 'small', 'sub', 'sup', 'code', 'pre', 'kbd', 'samp',
    'var', 'mark', 'abbr', 'blockquote', 'q', 'cite', 'figure', 'figcaption', 'details', 'summary',
    'span', 'div', 'section', 'article', 'aside', 'header', 'footer', 'nav', 'time',
]);

const VOID_TAGS = new Set(['br', 'hr', 'col']);

const ALLOWED_PROPS = new Set([
    'id', 'className', 'colSpan', 'rowSpan', 'scope', 'start', 'title', 'open', 'dateTime',
    'aria-label', 'role', 'tabIndex',
]);

// Upstream content uses h3/h4 for sections inside a page whose title is the
// SUIT level-2 Heading, so headings keep their levels for a correct outline.

/** Element id prefix, so extracted ids can't collide with Splunk Web's own DOM. */
export const RICH_ID_PREFIX = 'latch-';

export function richElementId(id: string): string {
    return `${RICH_ID_PREFIX}${id}`;
}

/**
 * Splits an in-app target such as `/roles?capability=x` into the pathname and
 * search the router expects, appending a `section` anchor parameter if given.
 */
export function internalTarget(to: string, section?: string): { pathname: string; search: string } {
    const queryStart = to.indexOf('?');
    const pathname = queryStart === -1 ? to : to.slice(0, queryStart);
    let query = queryStart === -1 ? '' : to.slice(queryStart + 1);
    if (section) query = `${query ? `${query}&` : ''}section=${encodeURIComponent(section)}`;
    return { pathname, search: query ? `?${query}` : '' };
}

export function sectionHref(to: string, section?: string): string {
    const { pathname, search } = internalTarget(to, section);
    return `#${pathname}${search}`;
}

function isProps(value: unknown): value is RichProps {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSafeExternalHref(href: unknown): href is string {
    return typeof href === 'string' && /^(https?:|mailto:)/i.test(href);
}

function isSafeRoute(to: unknown): to is string {
    return typeof to === 'string' && /^\/[A-Za-z0-9/_-]*$/.test(to);
}

function sanitizeProps(props: RichProps): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    Object.entries(props).forEach(([name, value]) => {
        if (!ALLOWED_PROPS.has(name)) return;
        if (name === 'id' && typeof value === 'string') {
            result.id = richElementId(value);
        } else if (name === 'className' && typeof value === 'string') {
            const classes = value.split(/\s+/).filter((token) => /^(rc|spec)-[a-z-]+$/.test(token));
            if (classes.length) result.className = classes.join(' ');
        } else if (name === 'tabIndex') {
            result.tabIndex = 0;
        } else if (name === 'role') {
            if (value === 'region') result.role = 'region';
        } else {
            result[name] = value;
        }
    });
    return result;
}

export interface RichRenderOptions {
    /** When set, table body rows whose text doesn't contain it (case-insensitive) are omitted. */
    rowFilter?: string;
    inTableBody?: boolean;
    /**
     * Components to render in place of named slots: the places where the
     * upstream tool filled an element entirely from script (see
     * scripts/extract-content.js). Unfilled slots render nothing.
     */
    slots?: Record<string, React.ReactNode>;
}

function renderChildren(children: RichNode[], options: RichRenderOptions = {}): React.ReactNode[] {
    return children.map((child, index) => renderRichNode(child, index, options));
}

function splitNode(node: RichNode): { tag: string; props: RichProps; children: RichNode[] } | null {
    if (!Array.isArray(node) || typeof node[0] !== 'string') return null;
    const [tag, maybeProps, ...rest] = node as [string, ...unknown[]];
    const props = isProps(maybeProps) ? maybeProps : {};
    const children = (isProps(maybeProps) ? rest : [maybeProps, ...rest]).filter(
        (child) => child !== undefined
    ) as RichNode[];
    return { tag, props, children };
}

function rowMatches(children: RichNode[], filter: string): boolean {
    return richText(children).toLowerCase().includes(filter.toLowerCase());
}

/** Counts table body rows, and how many match `filter` (for "Showing X of Y" text). */
export function countTableRows(nodes: RichNode[], filter = ''): { total: number; matching: number } {
    let total = 0;
    let matching = 0;
    const walk = (list: RichNode[], inBody: boolean) => {
        list.forEach((node) => {
            const parts = splitNode(node);
            if (!parts) return;
            if (parts.tag === 'tr' && inBody) {
                total += 1;
                if (!filter || rowMatches(parts.children, filter)) matching += 1;
                return;
            }
            walk(parts.children, parts.tag === 'tbody' || (inBody && parts.tag !== 'thead'));
        });
    };
    walk(nodes, false);
    return { total, matching };
}

function isPlainLeftClick(event: React.MouseEvent): boolean {
    return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

interface InternalLinkProps {
    to: string;
    section?: string;
    className?: string;
    children: React.ReactNode;
}

/**
 * A SUIT Link to an in-app route. It keeps a real `href` (so open-in-new-tab
 * and copy-link work) but navigates through the router on a plain click.
 */
export function InternalLink({ to, section, className, children }: InternalLinkProps): React.JSX.Element {
    const navigate = useNavigate();
    return (
        <Link
            className={className}
            to={sectionHref(to, section)}
            onClick={(event: React.MouseEvent) => {
                if (!isPlainLeftClick(event)) return;
                event.preventDefault();
                navigate(internalTarget(to, section));
            }}
        >
            {children}
        </Link>
    );
}

function renderLink(props: RichProps, children: RichNode[], key: React.Key, options: RichRenderOptions): React.ReactNode {
    const content = renderChildren(children, options);
    // A link can itself be a card or pill (e.g. the home page's cards).
    const { className } = sanitizeProps({ className: props.className ?? '' }) as { className?: string };
    if (isSafeRoute(props.to)) {
        const section = typeof props.section === 'string' ? props.section : undefined;
        return (
            <InternalLink key={key} to={props.to} section={section} className={className}>
                {content}
            </InternalLink>
        );
    }
    if (isSafeExternalHref(props.href)) {
        return (
            <Link key={key} to={props.href} openInNewContext className={className}>
                {content}
            </Link>
        );
    }
    return <React.Fragment key={key}>{content}</React.Fragment>;
}

/** Renders one extracted node (exported for components that render node lists piecemeal). */
export function renderRichNode(node: RichNode, key: React.Key, options: RichRenderOptions = {}): React.ReactNode {
    if (typeof node === 'string') return node;
    const parts = splitNode(node);
    if (!parts) return null;
    const { tag, props, children } = parts;

    if (tag === 'a') return renderLink(props, children, key, options);
    if (tag === 'slot') {
        const name = typeof props.name === 'string' ? props.name : '';
        const content = options.slots?.[name];
        return content === undefined ? null : <React.Fragment key={key}>{content}</React.Fragment>;
    }
    if (!ALLOWED_TAGS.has(tag)) {
        return <React.Fragment key={key}>{renderChildren(children, options)}</React.Fragment>;
    }
    if (tag === 'tr' && options.inTableBody && options.rowFilter && !rowMatches(children, options.rowFilter)) {
        return null;
    }

    const isTableSection = tag === 'tbody' || tag === 'thead' || tag === 'tfoot';
    const childOptions = isTableSection ? { ...options, inTableBody: tag === 'tbody' } : options;
    const elementProps: Record<string, unknown> = { key, ...sanitizeProps(props) };
    if (VOID_TAGS.has(tag)) return React.createElement(tag, elementProps);
    return React.createElement(tag, elementProps, ...renderChildren(children, childOptions));
}

/** The nodes with every element whose id is in `ids` removed, at any depth. */
export function withoutElementIds(nodes: RichNode[], ids: string[]): RichNode[] {
    if (!ids.length) return nodes;
    const drop = new Set(ids);
    const strip = (node: RichNode): RichNode | null => {
        if (!Array.isArray(node)) return node;
        const [tag, maybeProps, ...rest] = node;
        const hasProps = typeof maybeProps === 'object' && maybeProps !== null && !Array.isArray(maybeProps);
        if (hasProps && typeof (maybeProps as RichProps).id === 'string' && drop.has((maybeProps as RichProps).id as string)) return null;
        const children = (hasProps ? rest : [maybeProps, ...rest]) as RichNode[];
        const kept = children.map(strip).filter((child): child is RichNode => child !== null);
        return (hasProps ? [tag, maybeProps, ...kept] : [tag, ...kept]) as RichNode;
    };
    return nodes.map(strip).filter((node): node is RichNode => node !== null);
}

/** Plain-text rendering of a node list (for search indexes and accessible names). */
export function richText(nodes: RichNode[]): string {
    return nodes
        .map((node) => {
            if (typeof node === 'string') return node;
            const parts = splitNode(node);
            return parts ? ` ${richText(parts.children)} ` : '';
        })
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
}

export const RichContentRoot = styled.div`
    ${mixins.typography('body')};
    color: ${variables.contentColorDefault};
    overflow-wrap: break-word;

    & :is(p, ul, ol, dl, pre, table, details, figure, blockquote, section, .rc-table-wrap, .rc-grid, .rc-note, .rc-mono, .rc-steps, .rc-legend, .rc-flow, .rc-actions):not(:last-child) {
        margin-block-end: ${variables.spacingMedium};
    }
    h1 { ${mixins.typography('title2')}; margin: ${variables.spacingLarge} 0 ${variables.spacingSmall}; }
    h2 { ${mixins.typography('title3')}; margin: ${variables.spacingLarge} 0 ${variables.spacingSmall}; }
    h3 { ${mixins.typography('title4')}; margin: ${variables.spacingLarge} 0 ${variables.spacingSmall}; }
    h4 { ${mixins.typography('title5')}; margin: ${variables.spacingMedium} 0 ${variables.spacingSmall}; }
    h5, h6 { ${mixins.typography('title6')}; margin: ${variables.spacingMedium} 0 ${variables.spacingXSmall}; }
    > :first-child { margin-top: 0; }

    ul, ol { padding-inline-start: 1.5em; margin-top: 0; }
    li + li { margin-top: ${variables.spacingXSmall}; }
    dt { font-weight: ${variables.fontWeightSemiBold}; }
    dd { margin: 0 0 ${variables.spacingSmall} 1.5em; }
    strong, b { font-weight: ${variables.fontWeightBold}; }
    hr { border: 0; border-top: 1px solid ${variables.borderColor}; }

    code, kbd, samp {
        ${mixins.typography('monoSmallBody')};
        background: ${variables.backgroundColorSection};
        border-radius: ${variables.borderRadius};
        padding: 0 0.25em;
    }
    pre {
        ${mixins.typography('monoSmallBody')};
        background: ${variables.backgroundColorSection};
        border: 1px solid ${variables.borderColorWeak};
        border-radius: ${variables.borderRadius};
        padding: ${variables.spacingSmall} ${variables.spacingMedium};
        overflow-x: auto;
        white-space: pre-wrap;
        margin-top: 0;
    }
    pre code { background: none; padding: 0; }

    blockquote {
        margin: 0;
        padding-inline-start: ${variables.spacingMedium};
        border-inline-start: 3px solid ${variables.borderColorStrong};
        color: ${mutedText};
    }

    details > summary { cursor: pointer; color: ${variables.contentColorLink}; }
    details[open] > summary { margin-bottom: ${variables.spacingXSmall}; }

    table {
        border-collapse: collapse;
        width: 100%;
        ${mixins.typography('smallBody')};
    }
    th, td {
        border: 1px solid ${variables.borderColorWeak};
        padding: ${variables.spacingXSmall} ${variables.spacingSmall};
        text-align: left;
        vertical-align: top;
    }
    th {
        background: ${variables.backgroundColorSection};
        font-weight: ${variables.fontWeightSemiBold};
    }
    tbody tr:nth-child(even) td { background: ${variables.backgroundColorHover}; }
    caption { caption-side: bottom; color: ${mutedText}; padding-top: ${variables.spacingXSmall}; }

    .rc-table-wrap {
        overflow-x: auto;
        max-width: 100%;
        &:focus-visible { outline: 2px solid ${variables.focusColor}; outline-offset: 2px; }
    }

    .rc-section { scroll-margin-top: ${variables.spacingLarge}; }
    .rc-highlight {
        outline: 2px solid ${variables.focusColor};
        outline-offset: 4px;
    }
    .rc-eyebrow {
        ${mixins.typography('smallBody', { weight: 'semiBold' })};
        color: ${mutedText};
        text-transform: uppercase;
        letter-spacing: 0.04em;
    }
    .rc-muted, .rc-meta { color: ${mutedText}; }
    .rc-meta { display: flex; flex-wrap: wrap; gap: ${variables.spacingXSmall}; }

    .rc-note {
        border-inline-start: 3px solid ${variables.contentColorInfo};
        background: ${variables.backgroundColorSection};
        padding: ${variables.spacingSmall} ${variables.spacingMedium};
        border-radius: ${variables.borderRadius};
        > :last-child { margin-bottom: 0; }
    }
    .rc-mono {
        ${mixins.typography('monoBody')};
        background: ${variables.backgroundColorSection};
        padding: ${variables.spacingSmall} ${variables.spacingMedium};
        border-radius: ${variables.borderRadius};
        overflow-x: auto;
        > small {
            display: block;
            ${mixins.typography('smallBody')};
            color: ${mutedText};
            margin-top: ${variables.spacingXSmall};
        }
        > span + span { margin-inline-start: 1.5em; }
    }

    .rc-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        gap: ${variables.spacingMedium};
    }
    .rc-card {
        display: block;
        border: 1px solid ${variables.borderColor};
        border-radius: ${variables.borderRadius};
        padding: ${variables.spacingMedium};
        background: ${variables.backgroundColorPage};
        > :last-child { margin-bottom: 0; }
        > :is(h3, h4):first-child { margin-top: 0; }
        > :is(strong, span, em, b) { display: block; }
        > strong { ${mixins.typography('title6')}; margin-bottom: ${variables.spacingXSmall}; }
        > em { margin-top: ${variables.spacingSmall}; font-style: normal; }
    }
    a.rc-card {
        color: inherit;
        text-decoration: none;
        > em { color: ${variables.contentColorLink}; }
        &:hover {
            color: inherit;
            text-decoration: none;
            border-color: ${variables.borderColorStrong};
            background: ${variables.backgroundColorHover};
        }
        &:hover > em { text-decoration: underline; }
        /* The card's own text ends in "↗"; the link's screen-reader note still says it opens a new window. */
        > span[aria-hidden='true'] { display: none; }
    }
    /* The home page's capability cards: their titles' initials spell LATCH, picked out as on the web page. */
    .rc-feature > strong { ${mixins.typography('title5')}; }
    .rc-feature > strong::first-letter { color: ${brandAccentText}; }
    .rc-pill {
        display: inline-block;
        ${mixins.typography('smallBody')};
        border: 1px solid ${variables.borderColor};
        border-radius: 999px;
        padding: 0 ${variables.spacingSmall};
    }
    /* Onboarding / detection journeys: stages, gates, branches and badges. */
    .rc-flow {
        max-width: 960px;
    }
    .rc-stage,
    .rc-gate {
        border: 1px solid ${variables.borderColor};
        border-radius: ${variables.borderRadius};
        padding: ${variables.spacingSmall} ${variables.spacingMedium};
        background: ${variables.backgroundColorPage};
        > :last-child { margin-bottom: 0; }
        > :is(h4, h5) { margin-top: 0; }
    }
    .rc-stage { border-inline-start: 4px solid ${variables.interactiveColorPrimary}; }
    .rc-gate {
        border-inline-start: 4px solid ${variables.notificationColorCaution};
        background: ${variables.backgroundColorSection};
    }
    .rc-branches {
        display: flex;
        flex-direction: column;
        gap: ${variables.spacingXSmall};
    }
    .rc-branch,
    .rc-feed {
        display: flex;
        gap: ${variables.spacingSmall};
        align-items: baseline;
    }
    .rc-arrow {
        text-align: center;
        color: ${mutedText};
        margin: ${variables.spacingXSmall} 0;
    }
    .rc-legend {
        display: flex;
        flex-wrap: wrap;
        gap: ${variables.spacingSmall} ${variables.spacingLarge};
        > span { display: inline-flex; gap: ${variables.spacingXSmall}; align-items: baseline; }
    }
    .rc-badge {
        display: inline-block;
        flex: none;
        ${mixins.typography('smallBody', { weight: 'semiBold' })};
        border: 1px solid ${variables.borderColor};
        border-radius: ${variables.borderRadius};
        padding: 0 ${variables.spacingXSmall};
        letter-spacing: 0.03em;
    }
    .rc-tone-good { border-color: ${variables.notificationColorPositive}; background: ${variables.notificationColorPositiveWeak}; }
    .rc-tone-warn { border-color: ${variables.notificationColorCaution}; background: ${variables.notificationColorCautionWeak}; }
    .rc-tone-bad { border-color: ${variables.notificationColorNegative}; background: ${variables.notificationColorNegativeWeak}; }
    .rc-tone-info { border-color: ${variables.notificationColorInfo}; background: ${variables.notificationColorInfoWeak}; }
    .rc-tone-gate { border-color: ${variables.notificationColorCaution}; }
    .rc-number {
        ${mixins.typography('title4')};
        color: ${mutedText};
        min-width: 1.5em;
    }
    summary > .rc-number {
        font-size: inherit;
        min-width: 0;
        margin-inline-end: ${variables.spacingSmall};
    }
    .rc-steps {
        display: flex;
        flex-wrap: wrap;
        gap: ${variables.spacingSmall};
        padding: 0;
        list-style: none;
    }
    ol.rc-steps { flex-direction: column; flex-wrap: nowrap; counter-reset: rc-step; }
    ol.rc-steps > .rc-step { flex: 0 0 auto; }
    /* Steps without their own number (e.g. the home page's "Start here") are numbered. */
    ol.rc-steps > li.rc-step:not(:has(.rc-number))::before {
        counter-increment: rc-step;
        content: counter(rc-step);
        ${mixins.typography('title4')};
        color: ${mutedText};
        min-width: 1.5em;
    }
    .rc-step {
        flex: 1 1 180px;
        display: flex;
        gap: ${variables.spacingMedium};
        border: 1px solid ${variables.borderColor};
        border-radius: ${variables.borderRadius};
        padding: ${variables.spacingSmall} ${variables.spacingMedium};
        > :is(strong, span, b):not(.rc-number) { display: block; }
        > div > :first-child { margin-top: 0; }
        > div > :last-child { margin-bottom: 0; }
    }
    li.rc-step + li.rc-step { margin-top: 0; }
    /* The home page's "Start here" path: its steps side by side where there is room. */
    ol.rc-steps.rc-steps-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    }
    /* A step that is a link: its title, then its description. */
    .rc-step > a { display: block; text-decoration: none; }
    .rc-step > a > :is(strong, span) { display: block; }
    .rc-step > a > span { color: ${variables.contentColorDefault}; }
    /* Calculator forms: a grid of labelled controls, and rows of live figures. */
    .rc-form-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: ${variables.spacingMedium} ${variables.spacingLarge};
        margin-block-end: ${variables.spacingMedium};
        > * > :first-child { margin-top: 0; }
    }
    .rc-stats {
        display: flex;
        flex-wrap: wrap;
        gap: ${variables.spacingSmall};
        margin-block-end: ${variables.spacingMedium};
    }
    .rc-stat {
        display: inline-block;
        border: 1px solid ${variables.borderColorWeak};
        border-radius: ${variables.borderRadius};
        padding: ${variables.spacingXSmall} ${variables.spacingSmall};
        background: ${variables.backgroundColorSection};
    }
    div.rc-stat > strong {
        display: block;
        ${mixins.typography('title6')};
    }
    .rc-actions, .rc-subnav {
        display: flex;
        flex-wrap: wrap;
        gap: ${variables.spacingXSmall} ${variables.spacingMedium};
    }
    .rc-subnav { ${mixins.typography('smallBody')}; }

    .spec-stanza { scroll-margin-top: ${variables.spacingLarge}; }
    .spec-type {
        display: inline-block;
        color: ${mutedText};
        margin-inline-end: ${variables.spacingXSmall};
    }
    .spec-first { display: block; }
    .spec-more > summary { ${mixins.typography('smallBody')}; color: ${variables.contentColorLink}; }
    .spec-nested { margin-inline-start: 1.5em; list-style-type: circle; }
    .spec-table td:first-child { white-space: nowrap; }
`;

/**
 * Scrolls to `?section=<id>` (an extracted element id) whenever the route's
 * search string changes, so deep links into long articles land in place.
 */
export function useScrollToSection(ready = true): void {
    const location = useLocation();
    useEffect(() => {
        if (!ready) return;
        const section = new URLSearchParams(location.search).get('section');
        if (!section) return;
        const element = document.getElementById(richElementId(section));
        if (!element) return;
        if (element.tagName === 'DETAILS') (element as HTMLDetailsElement).open = true;
        element.scrollIntoView?.({ block: 'start' });
        if (!element.hasAttribute('tabindex')) element.setAttribute('tabindex', '-1');
        element.focus({ preventScroll: true });
    }, [location.search, location.pathname, ready]);
}

/**
 * A link's `?highlight=<title>` (a search result for a reference card):
 * scrolls to the card or row whose heading reads exactly that and marks it.
 */
export function useHighlight(ready = true): void {
    const location = useLocation();
    useEffect(() => {
        if (!ready) return;
        const wanted = new URLSearchParams(location.search).get('highlight')?.trim().toLowerCase();
        if (!wanted) return;
        const root = document.getElementById('main-content') ?? document.body;
        const heading = Array.from(root.querySelectorAll('h2, h3, h4, h5, h6')).find((h) => h.textContent?.trim().toLowerCase() === wanted);
        if (!heading) return;
        const target = (heading.closest('.rc-card, li, tr') as HTMLElement | null) ?? (heading as HTMLElement);
        root.querySelectorAll('.rc-highlight').forEach((el) => el.classList.remove('rc-highlight'));
        target.classList.add('rc-highlight');
        target.scrollIntoView?.({ block: 'center' });
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
    }, [location.search, ready]);
}

interface RichContentProps {
    nodes: RichNode[];
    className?: string;
    /** Hide table body rows that don't contain this text. */
    rowFilter?: string;
    /** Components rendered in place of named script-populated slots. */
    slots?: Record<string, React.ReactNode>;
}

function RichContent({ nodes, className, rowFilter, slots }: RichContentProps): React.JSX.Element {
    return (
        <RichContentRoot className={className}>
            {renderChildren(nodes, { rowFilter: rowFilter?.trim() || undefined, slots })}
        </RichContentRoot>
    );
}

export default RichContent;
