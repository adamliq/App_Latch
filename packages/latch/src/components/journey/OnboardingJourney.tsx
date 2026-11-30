import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import Heading from '@splunk/react-ui/Heading';
import P from '@splunk/react-ui/Paragraph';
import RadioBar from '@splunk/react-ui/RadioBar';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';
import Switch from '@splunk/react-ui/Switch';
import Text from '@splunk/react-ui/Text';
import { mixins, variables } from '@splunk/themes';

import { InternalLink } from '../RichContent';
import JourneySvg from './JourneySvg';
import JourneyTrackerPanel, { ProgressChip, StateChip, emptyForm } from './JourneyTrackerPanel';
import type { TrackerForm } from './JourneyTrackerPanel';
import {
    LIFECYCLE_LAYER_STEPS,
    ROUTE_KEYS,
    SHOW_ALL,
    TRACKER_STORAGE_KEY,
    checklistKey,
    defaultState,
    isRouteKey,
    itemMatches,
    journeyRoutes,
    newTrackedId,
    phaseOf,
    restoreTracker,
    today,
    trackedAt,
    visibleItems,
} from '../../services/journey';
import type { JourneyItem, JourneyRoute, JourneyShow, RouteKey, TrackedItem } from '../../services/journey';
import { journeyMapDrawing } from '../../services/journeyMap';
import type { MeasureText } from '../../services/journeyMap';
import { lifecycle } from '../../services/lifecycleService';
import { getNode } from '../../services/taxonomyService';
import { mutedText } from '../../theme';
import { useStoredState } from '../../utils/storage';

let measureContext: CanvasRenderingContext2D | null | undefined;
/** Text width in a CSS font, from a canvas (as upstream); an estimate where there's none. */
const measure: MeasureText = (text, font) => {
    try {
        if (measureContext === undefined) measureContext = document.createElement('canvas').getContext('2d');
        if (!measureContext) return text.length * 7;
        measureContext.font = font;
        return measureContext.measureText(text).width;
    } catch {
        return text.length * 7;
    }
};

const Root = styled.section`
    margin: ${variables.spacingMedium} 0 ${variables.spacingXLarge};
`;

const Bar = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall} ${variables.spacingMedium};
    align-items: center;
    margin-bottom: ${variables.spacingSmall};
`;

const Muted = styled.span`
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const Stats = styled.span`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall};
    ${mixins.typography('smallBody')};
`;

const Stepper = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: ${variables.spacingXSmall};
    margin: ${variables.spacingSmall} 0;
`;

/** Phase colours are upstream's light tints, with their own dark text: the same in both themes. */
const Step = styled.button`
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 6px 8px;
    border: 2px solid transparent;
    border-radius: ${variables.borderRadius};
    font: inherit;
    text-align: left;
    cursor: pointer;

    &[aria-current='true'] {
        border-color: currentColor;
    }
    &:focus-visible {
        outline: 2px solid ${variables.focusColor};
        outline-offset: 2px;
    }
    .name {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 700;
    }
    .letter {
        display: inline-grid;
        place-items: center;
        width: 20px;
        height: 20px;
        border-radius: 50%;
        color: #fff;
        font-size: 12px;
    }
    .bar {
        display: flex;
        gap: 2px;
    }
    .bar i {
        flex: 1;
        height: 4px;
        border-radius: 2px;
        opacity: 0.25;
    }
    .bar i.done {
        opacity: 1;
    }
    .meta {
        font-size: 12px;
        color: #334155;
    }
`;

const Toggles = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingXSmall} ${variables.spacingMedium};
    align-items: center;
    margin-bottom: ${variables.spacingSmall};
`;

const Main = styled.div<{ $stacked: boolean }>`
    display: grid;
    grid-template-columns: ${(p) => (p.$stacked ? '1fr' : 'minmax(0, 1fr) 340px')};
    gap: ${variables.spacingMedium};
    align-items: start;
`;

/** The map is drawn on a light canvas in both themes (its colours are upstream's diagram palette). */
const Canvas = styled.div`
    overflow-x: auto;
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    background: #fff;
    padding: 8px 0 14px;

    svg {
        display: block;
        width: 100%;
        height: auto;
    }
    .obj-item {
        cursor: pointer;
        outline: none;
    }
    .obj-item .obj-hit {
        fill: transparent;
    }
    .obj-item:hover .obj-hit {
        fill: rgba(15, 23, 42, 0.04);
    }
    .obj-item:focus-visible .obj-hit {
        fill: rgba(112, 48, 160, 0.08);
        stroke: #7030a0;
        stroke-width: 2;
    }
    .obj-dim {
        opacity: 0.28;
    }
    .obj-state-seg,
    .obj-state-side {
        cursor: pointer;
    }
`;

const Inspector = styled.aside<{ $stacked: boolean }>`
    position: ${(p) => (p.$stacked ? 'static' : 'sticky')};
    top: ${variables.spacingMedium};
    max-height: ${(p) => (p.$stacked ? 'none' : 'calc(100vh - 140px)')};
    overflow-y: auto;
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};

    h4 {
        margin-top: ${variables.spacingXSmall};
    }
`;

const Chips = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: ${variables.spacingSmall};
`;

const Chip = styled.span`
    display: inline-block;
    padding: 1px 8px;
    border-radius: 999px;
    border: 1px solid ${variables.borderColor};
    ${mixins.typography('smallBody', { weight: 'semiBold' })};
`;

const Kind = styled.span`
    display: block;
    ${mixins.typography('smallBody', { weight: 'semiBold' })};
    color: ${mutedText};
    text-transform: uppercase;
    letter-spacing: 0.04em;
`;

const Section = styled.h5`
    margin: ${variables.spacingMedium} 0 ${variables.spacingXSmall};
    ${mixins.typography('smallBody', { weight: 'semiBold' })};
    color: ${mutedText};
    text-transform: uppercase;
    letter-spacing: 0.04em;
`;

const Outcome = styled.div`
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 2px ${variables.spacingSmall};
    padding: ${variables.spacingXSmall} 0;
    border-bottom: 1px solid ${variables.borderColorWeak};

    > :nth-child(n + 3) {
        grid-column: 2;
    }
    small {
        display: block;
        color: ${mutedText};
    }
`;

const Badge = styled.span`
    align-self: start;
    padding: 0 6px;
    border-radius: ${variables.borderRadius};
    border: 1px solid ${variables.borderColor};
    ${mixins.typography('smallBody', { weight: 'bold' })};

    &[data-tone='proceed'] {
        border-color: ${variables.statusColorNormal};
    }
    &[data-tone='hold'] {
        border-color: ${variables.statusColorMedium};
    }
    &[data-tone='stop'] {
        border-color: ${variables.statusColorCritical};
    }
`;

const Pager = styled.div`
    display: flex;
    justify-content: space-between;
    gap: ${variables.spacingSmall};
    margin-top: ${variables.spacingMedium};
`;

const StageBox = styled.div`
    border: 1px solid ${variables.borderColorWeak};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingSmall};
`;

const List = styled.div`
    display: flex;
    flex-direction: column;
    gap: 4px;

    button {
        display: flex;
        justify-content: space-between;
        gap: ${variables.spacingSmall};
        padding: 6px 10px;
        border: 1px solid ${variables.borderColorWeak};
        border-radius: ${variables.borderRadius};
        background: ${variables.backgroundColor};
        color: ${variables.contentColorDefault};
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    button[aria-current='true'] {
        border-color: ${variables.interactiveColorPrimary};
        font-weight: 700;
    }
    .phase {
        padding: 6px 10px;
        border-radius: ${variables.borderRadius};
        font-weight: 700;
    }
`;

const LAYERS: Array<{ key: keyof JourneyShow; label: string; route?: RouteKey }> = [
    { key: 'loops', label: 'Loop-backs' },
    { key: 'stops', label: 'Stop points' },
    { key: 'branch', label: 'Post-go-live branch', route: 'onboarding' },
    { key: 'links', label: 'Links to the log source journey', route: 'detection' },
    { key: 'feeds', label: 'Feeds in' },
    { key: 'states', label: 'Lifecycle states' },
    { key: 'tracked', label: 'Tracked items' },
];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A TAX code chip: a link to the term in the Onboard taxonomy where there is one. */
function TaxChip({ part }: { part: string }): React.JSX.Element {
    const match = part.match(/^(?:TAX-)?(\d{2}(?:\.\d{2})*)/);
    const code = match ? `TAX-${match[1]}` : '';
    const node = code ? getNode(code) : undefined;
    return node ? (
        <InternalLink to={`/taxonomy?code=${encodeURIComponent(code)}`}>
            <Chip as="span" title={node.term}>
                {part}
            </Chip>
        </InternalLink>
    ) : (
        <Chip>{part}</Chip>
    );
}

function TagChips({ tags, states = [] }: { tags: string[]; states?: string[] }): React.JSX.Element | null {
    const parts = tags.flatMap((t) => t.split('/').map((x) => x.trim()).filter(Boolean));
    if (!parts.length && !states.length) return null;
    return (
        <Chips>
            {parts.map((part) => (
                <TaxChip key={part} part={part} />
            ))}
            {states.map((s) => (
                <StateChip key={s}>{s}</StateChip>
            ))}
        </Chips>
    );
}

interface InspectorProps {
    route: JourneyRoute;
    item: JourneyItem;
    items: JourneyItem[];
    tracker: TrackedItem[];
    showTracked: boolean;
    checkFor: string;
    onSelect: (id: string, route?: RouteKey) => void;
    onCheckFor: (id: string) => void;
    onTick: (owner: TrackedItem, gate: string, key: string, checked: boolean) => void;
    onAdvance: (t: TrackedItem) => void;
    onEdit: (t: TrackedItem) => void;
}

/** The selected stage or gate in full (upstream renderOnboardingJourneyInspector). */
function JourneyInspector({ route, item, items, tracker, showTracked, checkFor, onSelect, onCheckFor, onTick, onAdvance, onEdit }: InspectorProps): React.JSX.Element {
    const name = (id: string) => route.byId.get(id)?.name || id;
    const gates = route.items.filter((i) => i.type === 'gate');
    const stages = route.items.filter((i) => i.type === 'stage');
    const mainStages = stages.filter((i) => !i.branch);
    const phase = phaseOf(route, item);
    const index = items.indexOf(item);
    const prev = items[index - 1];
    const next = items[index + 1];
    const { onboarding, detection } = journeyRoutes;

    const linksOut = (item.links || [])
        .filter((l) => onboarding.byId.has(l.to))
        .map((l) => (
            <Outcome key={`out-${l.to}-${l.title}`}>
                <Badge>{l.dir === 'out' ? 'STARTS' : 'NEEDS'}</Badge>
                <span>
                    {l.title}
                    <small>{l.text}</small>
                </span>
                <Button appearance="subtle" label={`Show ${onboarding.byId.get(l.to)?.name} on the log source journey ›`} onClick={() => onSelect(l.to, 'onboarding')} />
            </Outcome>
        ));
    const linksIn =
        route.key === 'onboarding'
            ? detection.links
                .filter((l) => l.to === item.id)
                .map((l) => (
                    <Outcome key={`in-${l.from}-${l.title}`}>
                        <Badge>DETECTION</Badge>
                        <span>
                            {l.title}
                            <small>{l.text}</small>
                        </span>
                        <Button appearance="subtle" label={`Show ${detection.byId.get(l.from)?.name} in the detection lifecycle ›`} onClick={() => onSelect(l.from, 'detection')} />
                    </Outcome>
                ))
            : [];
    const layers = route.key === 'onboarding' ? lifecycle.layers.filter((l) => (LIFECYCLE_LAYER_STEPS[l.id] || []).includes(item.id)) : [];
    const linkSection = (
        <>
            {(linksOut.length > 0 || linksIn.length > 0) && (
                <>
                    <Section>{route.key === 'detection' ? 'On the log source journey' : 'In the detection lifecycle'}</Section>
                    {linksOut}
                    {linksIn}
                </>
            )}
            {layers.length > 0 && (
                <>
                    <Section>In the log assessment lifecycle</Section>
                    {layers.map((l) => (
                        <Outcome key={l.id}>
                            <Badge style={{ borderColor: l.color }}>STAGE {l.num}</Badge>
                            <span>
                                {l.title}
                                <small>{l.text}</small>
                            </span>
                            <InternalLink to={`/log-assessment-lifecycle?item=${encodeURIComponent(`layer:${l.id}`)}`}>Show in the Log assessment lifecycle ›</InternalLink>
                        </Outcome>
                    ))}
                </>
            )}
        </>
    );
    const stageBody = (stage: JourneyItem) => (
        <>
            <TagChips tags={stage.tags} states={stage.states} />
            {(stage.paragraphs || []).map((p) => (
                <P key={p}>{p}</P>
            ))}
            {(stage.feeds || []).length > 0 && (
                <>
                    <Section>Feeds in</Section>
                    <ul>
                        {(stage.feeds || []).map((f) => (
                            <li key={f.title}>
                                <strong>{f.title}</strong> {f.text}
                            </li>
                        ))}
                    </ul>
                </>
            )}
            <Chips>
                {(stage.actions || []).map((a) => (
                    <InternalLink key={a.detail + a.label} to={`/reference/${a.detail}`}>
                        {a.label} ›
                    </InternalLink>
                ))}
                <Button
                    appearance="subtle"
                    label="Open full stage detail ↓"
                    onClick={() => document.getElementById(stage.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                />
            </Chips>
        </>
    );

    // Tracked items at a gate, or at the stage it decides, can tick its checklist.
    const checklist = (gate: JourneyItem) => {
        if (!gate.checklist?.length) return null;
        const owners = tracker.filter((t) => t.route === route.key && (t.step === gate.id || t.step === gate.after));
        const who = owners.find((t) => t.id === checkFor) || owners[0];
        const ticked = new Set(who?.checks?.[gate.id] || []);
        return gate.checklist.map((c, n) => (
            <div key={c.tier}>
                <Section>{c.tier === 'enhanced' ? 'Enhanced tier (optional)' : 'Go / no-go checklist'}</Section>
                {n === 0 &&
                    (who ? (
                        <P>
                            {owners.length > 1 ? (
                                <label htmlFor="journeyCheckFor">
                                    Ticking for{' '}
                                    <select id="journeyCheckFor" value={who.id} onChange={(event) => onCheckFor(event.target.value)}>
                                        {owners.map((t) => (
                                            <option key={t.id} value={t.id}>
                                                {t.name}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            ) : (
                                <span>
                                    Ticking for <strong>{who.name}</strong>
                                </span>
                            )}
                            <ProgressChip item={who} />
                        </P>
                    ) : (
                        showTracked && <Muted as="p">Track a log source at this gate, or the stage before it, to tick its checklist.</Muted>
                    ))}
                {who ? (
                    c.items.map((text, i) => {
                        const key = `${checklistKey(c.tier)}${i}`;
                        return (
                            <Switch
                                key={key}
                                appearance="checkbox"
                                value={key}
                                selected={ticked.has(key)}
                                onClick={() => onTick(who, gate.id, key, !ticked.has(key))}
                            >
                                {text}
                            </Switch>
                        );
                    })
                ) : (
                    <ul>
                        {c.items.map((text) => (
                            <li key={text}>{text}</li>
                        ))}
                    </ul>
                )}
            </div>
        ));
    };

    let body: React.ReactNode;
    if (item.type === 'gate') {
        const judged = route.byId.get(item.after as string) as JourneyItem;
        const nextStage = route.items.slice(route.items.indexOf(item) + 1).find((i) => i.type === 'stage' && !i.branch);
        body = (
            <>
                <Kind>◆ Decision gate</Kind>
                <Heading level={4}>{item.name}</Heading>
                <TagChips tags={item.tags} />
                <P>
                    Decides the outcome of <strong>{judged.name}</strong>. Every outcome is drawn on the map.
                </P>
                {(item.outcomes || []).map((o) => {
                    let where = '';
                    let link = '';
                    if (o.to) {
                        const back = mainStages.findIndex((s) => s.id === item.after) - mainStages.findIndex((s) => s.id === o.to) + 1;
                        if (o.to === item.after) where = `Loops back to redo ${name(o.to)}`;
                        else where = o.tone === 'proceed' ? `Back to ${name(o.to)}` : `Loops back to ${name(o.to)} -- ${back} stages to redo`;
                        link = o.to;
                    } else if (o.tone === 'stop') where = 'Ends the journey here';
                    else if (nextStage && o.tone === 'proceed') {
                        where = `Continues to ${nextStage.name}`;
                        link = nextStage.id;
                    } else if (nextStage) where = `Then continues to ${nextStage.name}`;
                    if (o.states.length) where += ` · state: ${o.states.join(' → ')}`;
                    return (
                        <Outcome key={o.badge + o.text}>
                            <Badge data-tone={o.tone}>{o.badge}</Badge>
                            <span>
                                {o.text}
                                <small>{where}</small>
                            </span>
                            {link && <Button appearance="subtle" label={`Show ${name(link)} ›`} onClick={() => onSelect(link)} />}
                        </Outcome>
                    );
                })}
                {checklist(item)}
                {linkSection}
                <Section>Assessed in the stage before</Section>
                <StageBox>
                    <Heading level={5}>{judged.title}</Heading>
                    {stageBody(judged)}
                </StageBox>
            </>
        );
    } else {
        const gate = route.byId.get(`gate-${item.id}`);
        body = (
            <>
                <Kind>● Stage</Kind>
                <Heading level={4}>{item.title}</Heading>
                {stageBody(item)}
                {linkSection}
                {gate && (
                    <>
                        <Section>Decided at</Section>
                        <Button appearance="subtle" label={`◆ ${gate.name} ›`} onClick={() => onSelect(gate.id)} />
                    </>
                )}
            </>
        );
    }

    const here = trackedAt(tracker, route.key, item.id);
    const after = route.items[route.items.indexOf(item) + 1];
    return (
        <>
            <Chips>
                <Chip style={{ background: phase.color, color: phase.tab, borderColor: phase.color }}>{phase.label}</Chip>
                <Chip>{item.type === 'gate' ? `Gate ${gates.indexOf(item) + 1} of ${gates.length}` : `Stage ${stages.indexOf(item) + 1} of ${stages.length}`}</Chip>
                {item.branch && <Chip>Post-go-live branch</Chip>}
            </Chips>
            {body}
            {here.length > 0 && (
                <>
                    <Section>Tracked here ({here.length})</Section>
                    {here.map((t) => (
                        <Outcome key={t.id}>
                            <StateChip>{t.state}</StateChip>
                            <span>
                                {t.name}
                                <ProgressChip item={t} />
                                <small>{[t.notes, t.updated && `updated ${t.updated}`].filter(Boolean).join(' · ')}</small>
                            </span>
                            <span>
                                {after && <Button appearance="subtle" label={`Advance to ${after.name} ›`} onClick={() => onAdvance(t)} />}
                                <Button appearance="subtle" label="Edit" aria-label={`Edit ${t.name}`} onClick={() => onEdit(t)} />
                            </span>
                        </Outcome>
                    ))}
                </>
            )}
            <Pager>
                <Button appearance="secondary" label={`‹ ${prev?.name || ''}`} disabled={!prev} onClick={() => prev && onSelect(prev.id)} />
                <Button appearance="secondary" label={`${next?.name || ''} ›`} disabled={!next} onClick={() => next && onSelect(next.id)} />
            </Pager>
        </>
    );
}

/**
 * The onboarding flow's journey map (upstream's onboarding journey): the log
 * source onboarding journey or the detection lifecycle as a route of stages
 * and decision gates, with a selection inspector, a search, switchable
 * layers, and a tracker of log sources and detections along the way. The
 * route and step are kept in the URL (`?route=detection&step=<id>`).
 */
function OnboardingJourney(): React.JSX.Element {
    const [params, setParams] = useSearchParams();
    const routeParam = params.get('route');
    const routeKey: RouteKey = isRouteKey(routeParam) ? routeParam : 'onboarding';
    const route = journeyRoutes[routeKey];
    const remembered = useRef<Record<RouteKey, string>>({ onboarding: journeyRoutes.onboarding.items[0].id, detection: journeyRoutes.detection.items[0].id });
    const stepParam = params.get('step');
    const selected = stepParam && route.byId.has(stepParam) ? stepParam : remembered.current[routeKey];
    remembered.current[routeKey] = selected;

    const [show, setShow] = useState<JourneyShow>(SHOW_ALL);
    const [query, setQuery] = useState('');
    const [status, setStatus] = useState('');
    const [trackerOpen, setTrackerOpen] = useState(false);
    const [editing, setEditing] = useState('');
    const [form, setForm] = useState<TrackerForm>(() => emptyForm());
    const [checkFor, setCheckFor] = useState('');
    const [stored, setStored] = useStoredState<unknown>(TRACKER_STORAGE_KEY, []);
    const tracker = useMemo(() => restoreTracker(stored), [stored]);
    const nameRef = useRef<HTMLInputElement>(null);
    const rootRef = useRef<HTMLElement>(null);
    const svgRef = useRef<SVGSVGElement>(null);
    const pendingFocus = useRef('');
    const [width, setWidth] = useState(0);

    useEffect(() => {
        const node = rootRef.current;
        if (!node || typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
        observer.observe(node);
        return () => observer.disconnect();
    }, []);

    const items = visibleItems(route, show);
    const item = route.byId.get(selected) as JourneyItem;
    const drawing = useMemo(
        () => journeyMapDrawing({ route: routeKey, show, query, selected, tracker, measure }),
        [routeKey, show, query, selected, tracker]
    );
    const narrow = width > 0 && width < 760;
    // Beside the map the inspector takes 340px; where the map would shrink below 0.885 of its size, stack them.
    const stacked = narrow || (width > 0 && width - 356 < 0.885 * drawing.width);

    // Focus follows the selection onto the map, so the arrow keys keep working.
    useEffect(() => {
        if (!pendingFocus.current) return;
        const node = svgRef.current?.querySelector<SVGGElement>(`[data-item="${pendingFocus.current}"]`);
        pendingFocus.current = '';
        node?.focus({ preventScroll: true });
        node?.scrollIntoView?.({ block: 'nearest' });
    });

    const select = (id: string, nextRoute: RouteKey = routeKey, focus = false) => {
        if (!journeyRoutes[nextRoute].byId.has(id)) return;
        remembered.current[nextRoute] = id;
        const next = new URLSearchParams(params);
        if (nextRoute === 'onboarding') next.delete('route');
        else next.set('route', nextRoute);
        if (id === journeyRoutes[nextRoute].items[0].id) next.delete('step');
        else next.set('step', id);
        setParams(next, { replace: true });
        if (focus && !narrow) pendingFocus.current = id;
    };
    const switchRoute = (next: RouteKey) => {
        if (next === routeKey) return;
        setQuery('');
        select(remembered.current[next], next);
    };
    const saveTracker = (next: TrackedItem[], message: string) => {
        setStored(next);
        setStatus(message);
    };
    const edit = (t: TrackedItem) => {
        setEditing(t.id);
        setTrackerOpen(true);
        setForm({ name: t.name, route: t.route, step: t.step, state: t.state, notes: t.notes || '' });
        window.setTimeout(() => nameRef.current?.focus(), 0);
    };
    const advance = (t: TrackedItem) => {
        const list = journeyRoutes[t.route].items;
        const next = list[list.findIndex((i) => i.id === t.step) + 1];
        if (!next) return;
        saveTracker(
            tracker.map((x) => (x.id === t.id ? { ...x, step: next.id, state: defaultState(t.route, next.id), updated: today() } : x)),
            `Moved ${t.name} to ${next.name}.`
        );
    };
    const tick = (owner: TrackedItem, gate: string, key: string, checked: boolean) => {
        const keys = new Set(owner.checks[gate] || []);
        if (checked) keys.add(key);
        else keys.delete(key);
        const checks = { ...owner.checks };
        if (keys.size) checks[gate] = [...keys];
        else delete checks[gate];
        const updated = { ...owner, checks, updated: today() };
        setCheckFor(owner.id);
        const total = journeyRoutes[owner.route].byId.get(gate)?.checklist?.find((c) => c.tier !== 'enhanced')?.items.length ?? 0;
        const done = (checks[gate] || []).filter((k) => k.startsWith('s')).length;
        saveTracker(
            tracker.map((t) => (t.id === owner.id ? updated : t)),
            `${owner.name}: ${done} of ${total} checks done at ${journeyRoutes[owner.route].byId.get(gate)?.name}.`
        );
    };

    const matches = query ? items.filter((i) => itemMatches(i, query)).length : null;
    const stats: Array<[number, string]> = [
        [route.items.filter((i) => i.type === 'stage').length, 'stages'],
        [route.items.filter((i) => i.type === 'gate').length, 'gates'],
        [route.items.filter((i) => i.type === 'gate' && (i.outcomes || []).some((o) => o.tone === 'stop')).length, 'stop points'],
        [route.loops.length, 'loop-backs'],
    ];
    if (route.links.length) stats.push([route.links.length, 'links to onboarding']);
    const reached = items.indexOf(item);
    const currentPhase = item.phase;

    return (
        <Root ref={rootRef} aria-labelledby="journeyTitle">
            <Heading level={3} id="journeyTitle">
                Journey map
            </Heading>
            <Bar>
                <RadioBar value={routeKey} onChange={(_e, data) => switchRoute(data.value === 'detection' ? 'detection' : 'onboarding')} aria-label="Route">
                    {ROUTE_KEYS.map((key) => (
                        <RadioBar.Option key={key} value={key} label={journeyRoutes[key].label} />
                    ))}
                </RadioBar>
                <Stats>
                    {stats.map(([count, label]) => (
                        <span key={label}>
                            <strong>{count}</strong> {label}
                        </span>
                    ))}
                </Stats>
                <Button
                    appearance="secondary"
                    label={`Tracker (${tracker.length})`}
                    aria-expanded={trackerOpen}
                    aria-controls="journeyTracker"
                    onClick={() => setTrackerOpen(!trackerOpen)}
                />
                <Muted role="status">{status}</Muted>
            </Bar>
            {trackerOpen && (
                <div id="journeyTracker">
                    <JourneyTrackerPanel
                        tracker={tracker}
                        form={form}
                        editing={editing}
                        nameRef={nameRef}
                        onForm={setForm}
                        onEditing={setEditing}
                        onChange={saveTracker}
                        onSay={setStatus}
                        onShow={(t) => select(t.step, t.route, true)}
                        onEdit={edit}
                        newId={newTrackedId}
                        today={today}
                    />
                </div>
            )}
            <Bar>
                <Text
                    value={query}
                    placeholder="Find a stage, gate or TAX code"
                    aria-label="Find a stage, gate or TAX code"
                    canClear
                    onChange={(_e, data) => setQuery(data.value)}
                    onKeyDown={(event) => {
                        if (event.key !== 'Enter') return;
                        const hit = items.find((i) => itemMatches(i, query.trim()));
                        if (hit) {
                            event.preventDefault();
                            select(hit.id);
                        }
                    }}
                    style={{ minWidth: 280 }}
                />
                <Muted aria-live="polite">{matches === null ? '' : `${matches} match${matches === 1 ? '' : 'es'}`}</Muted>
            </Bar>
            <Stepper role="group" aria-label="Phases">
                {route.phases.map((p) => {
                    const inPhase = items.filter((i) => i.phase === p.letter);
                    return (
                        <Step
                            key={p.letter}
                            type="button"
                            aria-current={p.letter === currentPhase}
                            style={{ background: p.color, color: p.tab }}
                            onClick={() => inPhase[0] && select(inPhase[0].id)}
                        >
                            <span className="name">
                                <span className="letter" style={{ background: p.tab }}>
                                    {p.letter}
                                </span>
                                {p.short}
                            </span>
                            <span className="bar" aria-hidden="true">
                                {inPhase.map((i) => (
                                    <i key={i.id} className={items.indexOf(i) <= reached ? 'done' : ''} style={{ background: p.tab }} />
                                ))}
                            </span>
                            <span className="meta">
                                {plural(inPhase.filter((i) => i.type === 'stage').length, 'stage')} · {plural(inPhase.filter((i) => i.type === 'gate').length, 'gate')}
                            </span>
                        </Step>
                    );
                })}
            </Stepper>
            <Toggles role="group" aria-label="Show on the map">
                <Muted>Show:</Muted>
                {LAYERS.filter((l) => !l.route || l.route === routeKey).map((l) => (
                    <Switch
                        key={l.key}
                        appearance="checkbox"
                        selected={show[l.key]}
                        onClick={() => {
                            const next = { ...show, [l.key]: !show[l.key] };
                            setShow(next);
                            if (l.key === 'branch' && !next.branch && item.branch) select('ob-sustainment');
                        }}
                    >
                        {l.label}
                    </Switch>
                ))}
                <Muted>Select a stage or gate for its detail · step with ↑ ↓</Muted>
            </Toggles>
            <Main $stacked={stacked}>
                {narrow ? (
                    <List aria-label={`${route.label} route`}>
                        {route.phases.map((p) => {
                            const inPhase = items.filter((i) => i.phase === p.letter && itemMatches(i, query));
                            if (!inPhase.length) return null;
                            if (p.letter !== currentPhase && !query) {
                                return (
                                    <button key={p.letter} type="button" style={{ background: p.color, color: p.tab }} onClick={() => select(inPhase[0].id)}>
                                        <span>
                                            {p.letter} · {p.short}
                                        </span>
                                        <span>{plural(inPhase.filter((i) => i.type === 'stage').length, 'stage')} ›</span>
                                    </button>
                                );
                            }
                            return (
                                <React.Fragment key={p.letter}>
                                    <div className="phase" style={{ background: p.color, color: p.tab }}>
                                        {p.label}
                                    </div>
                                    {inPhase.map((i) => {
                                        const count = show.tracked ? trackedAt(tracker, routeKey, i.id).length : 0;
                                        return (
                                            <button key={i.id} type="button" aria-current={i.id === selected} onClick={() => select(i.id)}>
                                                <span>
                                                    {i.type === 'gate' ? '◆ ' : '● '}
                                                    {i.name}
                                                </span>
                                                {count > 0 && (
                                                    <span>
                                                        {count}
                                                        <ScreenReaderContent> tracked</ScreenReaderContent>
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </React.Fragment>
                            );
                        })}
                    </List>
                ) : (
                    <Canvas>
                        <JourneySvg
                            svgRef={svgRef}
                            drawing={drawing}
                            onSelect={(id, focus) => select(id, routeKey, focus)}
                            onRouteLink={(id) => select(id, 'onboarding', true)}
                            onStep={(delta) => {
                                const next = items[items.findIndex((i) => i.id === selected) + delta];
                                if (next) select(next.id, routeKey, true);
                            }}
                        />
                    </Canvas>
                )}
                <Inspector $stacked={stacked} aria-label="Selected stage or gate" aria-live="polite">
                    <JourneyInspector
                        route={route}
                        item={item}
                        items={items}
                        tracker={tracker}
                        showTracked={show.tracked}
                        checkFor={checkFor}
                        onSelect={(id, nextRoute) => select(id, nextRoute ?? routeKey, true)}
                        onCheckFor={setCheckFor}
                        onTick={tick}
                        onAdvance={advance}
                        onEdit={edit}
                    />
                </Inspector>
            </Main>
        </Root>
    );
}

export default OnboardingJourney;
