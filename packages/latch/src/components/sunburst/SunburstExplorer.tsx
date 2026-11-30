import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Heading from '@splunk/react-ui/Heading';
import P from '@splunk/react-ui/Paragraph';
import Select from '@splunk/react-ui/Select';
import Text from '@splunk/react-ui/Text';
import { mixins, useSplunkTheme, variables } from '@splunk/themes';

import { InternalLink } from '../RichContent';
import { arcPath, fitLabel, labelPath, layoutSunburst, zoomGeometry } from '../../services/sunburst';
import type { Arc, SbNode } from '../../services/sunburst';
import { categoricalHex, mutedText } from '../../theme';

/** A colour mode: categories (each a palette slot, or the muted grey), a yes/no test, or one value of a field highlighted. */
export interface SunburstMode<T> {
    label: string;
    categories?: Array<{ value: string; label: string; slot: number | 'muted' }>;
    test?: (item: T) => boolean;
    get?: (item: T) => string;
}

export interface SunburstConfig<T> {
    /** Names it in URLs and element ids. */
    id: string;
    title: string;
    build: () => SbNode;
    items: () => T[];
    /** The item an arc stands for (none for the structural rings). */
    item: (n: SbNode) => T | null;
    code: (n: SbNode) => string;
    unit: (count: number) => string;
    otherLabel: string;
    /** The structural rings' legend entry, if they have their own colours. */
    ringKey?: string;
    defaultMode: string;
    modes: Record<string, SunburstMode<T>>;
    sizes?: Record<string, { label: string; value: (n: SbNode) => number; unit: (count: number) => string }>;
    childHeading: (n: SbNode) => string;
    searchText: (n: SbNode) => string;
    tooltip?: (n: SbNode) => string;
    details: (n: SbNode, context: { count: number; unit: string; parent: SbNode | null; focus: (key: string) => void }) => React.ReactNode;
    openLabel: string;
    openTo: (n: SbNode | null) => string;
}

/** Neutral greys: "other", the muted category and the structural rings, light and dark. */
const NEUTRAL = {
    light: { other: '#b3b2ab', muted: '#7d7b74', domain: '#c9c8c1', class: '#dcdbd5', subclass: '#ebeae5', ink: '#191919' },
    dark: { other: '#5d5c58', muted: '#8f8d86', domain: '#4b4a47', class: '#41403d', subclass: '#373634', ink: '#efefef' },
};

const Layout = styled.div`
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(260px, 340px);
    gap: ${variables.spacingLarge};
    align-items: start;

    @media (max-width: 1000px) {
        grid-template-columns: 1fr;
    }
`;

const Controls = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall} ${variables.spacingMedium};
    align-items: flex-end;
    margin-bottom: ${variables.spacingSmall};

    > * {
        min-width: 200px;
    }
`;

const Legend = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingXSmall} ${variables.spacingMedium};
    margin-bottom: ${variables.spacingSmall};
    ${mixins.typography('smallBody')};
`;

const Swatch = styled.span`
    display: inline-block;
    width: 12px;
    height: 12px;
    border-radius: 3px;
    margin-inline-end: 6px;
    vertical-align: -2px;
`;

const Chart = styled.div`
    position: relative;

    svg {
        display: block;
        margin: 0 auto;
        max-width: 100%;
        height: auto;
    }
    path.arc {
        cursor: pointer;
    }
    path.arc:hover {
        opacity: 0.85;
    }
`;

const Tooltip = styled.div`
    position: absolute;
    pointer-events: none;
    max-width: 280px;
    padding: ${variables.spacingXSmall} ${variables.spacingSmall};
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    background: ${variables.backgroundColorPopup};
    box-shadow: ${variables.overlayShadow};
    ${mixins.typography('smallBody')};
    z-index: 2;
`;

const Panel = styled.aside`
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};

    ul.children {
        list-style: none;
        padding: 0;
        margin: 0;
    }
    ul.children li > * {
        display: grid;
        grid-template-columns: auto auto 1fr auto;
        gap: 6px;
        align-items: center;
        width: 100%;
        padding: 4px 6px;
        border: 0;
        border-radius: ${variables.borderRadius};
        background: none;
        color: inherit;
        font: inherit;
        text-align: left;
    }
    ul.children li > button {
        cursor: pointer;
    }
    ul.children li > button:hover {
        background: ${variables.backgroundColorHover};
    }
    ul.children li > div {
        color: ${mutedText};
    }
    code {
        ${mixins.typography('smallBody')};
    }
`;

const Crumbs = styled.nav`
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: center;
    ${mixins.typography('smallBody')};
`;

const Results = styled.div`
    display: flex;
    flex-direction: column;
    max-width: 480px;
    margin-bottom: ${variables.spacingSmall};
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};

    button {
        display: flex;
        gap: 8px;
        padding: 4px 8px;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    button:hover {
        background: ${variables.backgroundColorHover};
    }
`;

const Muted = styled.span`
    color: ${mutedText};
`;

/** The explorer's view in the URL: `?focus=<key>&color=<mode>&value=<value>&size=<size>`. */
function SunburstExplorer<T>({ config }: { config: SunburstConfig<T> }): React.JSX.Element {
    const theme = useSplunkTheme();
    const neutral = theme.isDark ? NEUTRAL.dark : NEUTRAL.light;
    const [params, setParams] = useSearchParams();
    const tree = useMemo(() => config.build(), [config]);
    const sizeKeys = config.sizes ? Object.keys(config.sizes) : [];
    const sizeBy = sizeKeys.includes(params.get('size') ?? '') ? (params.get('size') as string) : sizeKeys[0];
    const ownSize = useMemo(
        () => (n: SbNode) => (config.sizes && sizeBy ? config.sizes[sizeBy].value(n) : n.value || 0),
        [config, sizeBy]
    );
    const layout = useMemo(() => layoutSunburst(tree, ownSize), [tree, ownSize]);
    /** What the arcs count: the size's unit when there's a choice of size. */
    const unit = (n: number) => (config.sizes && sizeBy ? config.sizes[sizeBy].unit(n) : config.unit(n));
    const focus = layout.byKey.get(params.get('focus') ?? '') ?? layout.root;
    const modeKey = config.modes[params.get('color') ?? ''] ? (params.get('color') as string) : config.defaultMode;
    const mode = config.modes[modeKey];
    const items = useMemo(() => config.items(), [config]);
    const valueOf = (item: T) => (mode.get ? mode.get(item) : '');
    const needsValue = !mode.test && !mode.categories;
    const values = useMemo(() => {
        if (!needsValue) return [];
        const counts = new Map<string, number>();
        items.forEach((i) => counts.set(valueOf(i), (counts.get(valueOf(i)) || 0) + 1));
        return [...counts].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [items, modeKey]);
    let value: string | null = null;
    if (needsValue) value = values.some(([v]) => v === params.get('value')) ? (params.get('value') as string) : values[0]?.[0] ?? null;
    const matches = (item: T) => (mode.test ? mode.test(item) : valueOf(item) === value);

    const update = (changes: Record<string, string | null>) => {
        const next = new URLSearchParams(params);
        Object.entries(changes).forEach(([key, v]) => (v === null || v === '' ? next.delete(key) : next.set(key, v)));
        setParams(next, { replace: true });
    };
    const focusOn = (arc: Arc | undefined | null) => update({ focus: !arc || !arc.parent ? null : arc.node.key });

    const slotColor = (slot: number | 'muted') => (slot === 'muted' ? neutral.muted : categoricalHex(slot, theme.isDark));
    const fill = (n: SbNode): string => {
        const item = config.item(n);
        if (!item) return (neutral as Record<string, string>)[n.kind] || neutral.subclass;
        if (mode.categories) {
            const category = mode.categories.find((c) => c.value === valueOf(item));
            return category ? slotColor(category.slot) : neutral.other;
        }
        return matches(item) ? categoricalHex(0, theme.isDark) : neutral.other;
    };
    /** Labels on a categorical fill are white (dark on yellow); on the greys, the theme's ink. */
    const ink = (n: SbNode): string => {
        const item = config.item(n);
        if (!item) return neutral.ink;
        if (mode.categories) {
            const category = mode.categories.find((c) => c.value === valueOf(item));
            if (!category || category.slot === 'muted') return neutral.ink;
            return category.slot === 3 ? '#0b0b0b' : '#ffffff';
        }
        return matches(item) ? '#ffffff' : neutral.ink;
    };

    // The chart's size follows its container, up to 680px.
    const chartRef = useRef<HTMLDivElement>(null);
    const [size, setSize] = useState(560);
    useEffect(() => {
        const node = chartRef.current;
        if (!node || typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(([entry]) => {
            const width = Math.floor(entry.contentRect.width);
            if (width) setSize(Math.min(width, 680));
        });
        observer.observe(node);
        return () => observer.disconnect();
    }, []);
    const c = size / 2;
    const geometry = zoomGeometry(focus, c - 2);
    const [tip, setTip] = useState<{ arc: Arc; x: number; y: number } | null>(null);
    const [query, setQuery] = useState('');
    const hits = query.trim()
        ? layout.arcs.filter((a) => a.parent && config.searchText(a.node).toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8)
        : [];

    const path: Arc[] = [];
    for (let a: Arc | null = focus; a; a = a.parent) path.unshift(a);
    const count = focus.value;
    const legend = mode.categories
        ? mode.categories.map((cat) => ({ color: slotColor(cat.slot), label: cat.label, n: items.filter((i) => valueOf(i) === cat.value).length }))
        : [
            { color: categoricalHex(0, theme.isDark), label: mode.test ? mode.label : `${mode.label}: ${value || '(none)'}`, n: items.filter(matches).length },
            { color: neutral.other, label: config.otherLabel, n: items.filter((i) => !matches(i)).length },
        ];
    const id = `sb-${config.id}`;

    return (
        <div>
            <Controls>
                <ControlGroup label="Colour by" labelPosition="top">
                    <Select value={modeKey} onChange={(_e, data) => update({ color: data.value === config.defaultMode ? null : String(data.value), value: null })}>
                        {Object.entries(config.modes).map(([key, m]) => (
                            <Select.Option key={key} label={m.label} value={key} />
                        ))}
                    </Select>
                </ControlGroup>
                {needsValue && (
                    <ControlGroup label={mode.label} labelPosition="top">
                        <Select filter value={value ?? ''} onChange={(_e, data) => update({ value: String(data.value) })}>
                            {values.map(([v, n]) => (
                                <Select.Option key={v} label={`${v || '(none)'} (${n})`} value={v} />
                            ))}
                        </Select>
                    </ControlGroup>
                )}
                {config.sizes && (
                    <ControlGroup label="Size by" labelPosition="top">
                        <Select value={sizeBy} onChange={(_e, data) => update({ size: data.value === sizeKeys[0] ? null : String(data.value), focus: null })}>
                            {Object.entries(config.sizes).map(([key, s]) => (
                                <Select.Option key={key} label={s.label} value={key} />
                            ))}
                        </Select>
                    </ControlGroup>
                )}
                <ControlGroup label="Find" labelPosition="top">
                    <Text
                        value={query}
                        canClear
                        placeholder="Code or name"
                        onChange={(_e, data) => setQuery(data.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && hits[0]) {
                                focusOn(hits[0]);
                                setQuery('');
                            } else if (event.key === 'Escape') setQuery('');
                        }}
                    />
                </ControlGroup>
                <ControlGroup label="Zoom" labelPosition="top">
                    <Button appearance="secondary" label="Reset zoom" onClick={() => focusOn(null)} disabled={!focus.parent} />
                </ControlGroup>
            </Controls>
            {query.trim() && (
                <Results aria-label="Matches">
                    {hits.length ? (
                        hits.map((a) => (
                            <button
                                key={a.node.key}
                                type="button"
                                onClick={() => {
                                    focusOn(a);
                                    setQuery('');
                                }}
                            >
                                <code>{config.code(a.node)}</code> {a.node.name}
                            </button>
                        ))
                    ) : (
                        <Muted>Nothing in the taxonomy matches.</Muted>
                    )}
                </Results>
            )}
            <Legend aria-label="Key">
                {legend.map((key) => (
                    <span key={key.label}>
                        <Swatch style={{ background: key.color }} aria-hidden="true" />
                        {key.label} <strong>{key.n}</strong>
                    </span>
                ))}
                {config.ringKey && (
                    <span>
                        <Swatch style={{ background: neutral.domain }} aria-hidden="true" />
                        <Swatch style={{ background: neutral.class }} aria-hidden="true" />
                        <Swatch style={{ background: neutral.subclass }} aria-hidden="true" />
                        {config.ringKey}
                    </span>
                )}
            </Legend>
            <Layout>
                <Chart ref={chartRef} onMouseLeave={() => setTip(null)}>
                    <svg
                        width={size}
                        height={size}
                        viewBox={`0 0 ${size} ${size}`}
                        role="img"
                        aria-label={`${config.title} sunburst${focus.parent ? `, zoomed to ${focus.node.name}` : ''}: ${count} ${unit(count)}. The panel lists the same rings.`}
                    >
                        <defs>
                            {geometry.map((g) => (
                                <path key={g.arc.node.key} id={`${id}-l-${g.arc.node.key}`} d={labelPath(g, c)} />
                            ))}
                        </defs>
                        <rect width={size} height={size} fill="transparent" onClick={() => focusOn(null)} />
                        {geometry.map((g) => (
                            <path
                                key={g.arc.node.key}
                                className="arc"
                                d={arcPath(g, c)}
                                fill={fill(g.arc.node)}
                                stroke={theme.backgroundColorPage as string}
                                strokeWidth={1.5}
                                onClick={() => focusOn(g.arc === focus ? focus.parent : g.arc)}
                                onMouseMove={(event) => {
                                    const box = chartRef.current?.getBoundingClientRect();
                                    if (box) setTip({ arc: g.arc, x: event.clientX - box.left + 12, y: event.clientY - box.top + 12 });
                                }}
                            />
                        ))}
                        {geometry.map((g) => {
                            const label = fitLabel(g.arc.node.name, g);
                            return (
                                label && (
                                    <text key={g.arc.node.key} fontSize="12" fontWeight="600" fill={ink(g.arc.node)} pointerEvents="none" dominantBaseline="middle">
                                        <textPath href={`#${id}-l-${g.arc.node.key}`} startOffset="50%" textAnchor="middle">
                                            {label}
                                        </textPath>
                                    </text>
                                )
                            );
                        })}
                    </svg>
                    {tip && (
                        <Tooltip style={{ left: tip.x, top: tip.y }} role="presentation">
                            <strong>{tip.arc.node.name}</strong>
                            <div>
                                <code>{config.code(tip.arc.node)}</code>
                            </div>
                            {config.tooltip && <div>{config.tooltip(tip.arc.node)}</div>}
                            <div>
                                <strong>{tip.arc.value}</strong> {unit(tip.arc.value)}
                            </div>
                        </Tooltip>
                    )}
                </Chart>
                <Panel aria-labelledby={`${id}-title`}>
                    <Crumbs aria-label="Zoom path">
                        {path.map((a, i) =>
                            i === path.length - 1 ? (
                                <span key={a.node.key} aria-current="location">
                                    {a.parent ? config.code(a.node) : 'All domains'}
                                </span>
                            ) : (
                                <React.Fragment key={a.node.key}>
                                    <Button appearance="subtle" label={a.parent ? config.code(a.node) : 'All domains'} onClick={() => focusOn(a)} />
                                    <span aria-hidden="true">›</span>
                                </React.Fragment>
                            )
                        )}
                    </Crumbs>
                    <Heading level={3} id={`${id}-title`}>
                        {focus.parent ? focus.node.name : config.title}
                    </Heading>
                    {config.details(focus.node, {
                        count,
                        unit: unit(count),
                        parent: focus.parent?.node ?? null,
                        focus: (key) => focusOn(layout.byKey.get(key)),
                    })}
                    <P>
                        {focus.parent && <Button appearance="secondary" label="Zoom out" onClick={() => focusOn(focus.parent)} />}{' '}
                        <InternalLink to={config.openTo(focus.parent ? focus.node : null)}>{config.openLabel} ›</InternalLink>
                    </P>
                    {focus.children.length > 0 && (
                        <>
                            <Heading level={4}>{config.childHeading(focus.node)}</Heading>
                            <ul className="children">
                                {focus.children.map((a) => {
                                    const inner = (
                                        <>
                                            <Swatch style={{ background: fill(a.node) }} aria-hidden="true" />
                                            <code>{config.code(a.node)}</code>
                                            <span>{a.node.name}</span>
                                            <span>{a.value}</span>
                                        </>
                                    );
                                    return (
                                        <li key={a.node.key}>
                                            {a.value ? (
                                                <button type="button" onClick={() => focusOn(a)} aria-label={`${config.code(a.node)} ${a.node.name}: ${a.value} ${unit(a.value)}`}>
                                                    {inner}
                                                </button>
                                            ) : (
                                                <div title="Nothing beneath it to size by">{inner}</div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        </>
                    )}
                </Panel>
            </Layout>
        </div>
    );
}

export default SunburstExplorer;
