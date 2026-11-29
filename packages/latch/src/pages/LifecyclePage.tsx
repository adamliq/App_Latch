import React, { useState } from 'react';
import styled, { css } from 'styled-components';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Heading from '@splunk/react-ui/Heading';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import Table from '@splunk/react-ui/Table';
import Text from '@splunk/react-ui/Text';
import { mixins, variables } from '@splunk/themes';

import { InternalLink } from '../components/RichContent';
import StaticContentPage from './StaticContentPage';
import { domainName, lifecycle, lifecycleLights, lifecycleMatches } from '../services/lifecycleService';
import type { LifecycleSelection } from '../services/lifecycleService';
import { findReferenceArticle } from '../services/referenceArticleService';
import { mutedText } from '../theme';
import { useLinkParam } from '../routing/useLinkParam';

const Toolbar = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall} ${variables.spacingMedium};
    align-items: flex-end;
    margin-bottom: ${variables.spacingMedium};

    > div:first-child {
        min-width: 300px;
    }
`;

const Layout = styled.div`
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(280px, 380px);
    gap: ${variables.spacingLarge};
    align-items: start;

    @media (max-width: 1100px) {
        grid-template-columns: 1fr;
    }
`;

const Aside = styled.aside`
    position: sticky;
    top: 0;
    max-height: calc(100vh - 160px);
    overflow-y: auto;
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};

    @media (max-width: 1100px) {
        position: static;
        max-height: none;
    }
`;

const Card = styled.section`
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};
    margin-bottom: ${variables.spacingMedium};
`;

type Tone = 'normal' | 'lit' | 'dim' | 'selected';

const toneStyles = css<{ $tone: Tone; $color: string }>`
    border: 1px solid ${variables.borderColor};
    border-left: 6px solid ${(p) => p.$color};
    border-radius: ${variables.borderRadius};
    background: ${variables.backgroundColorPage};
    color: ${variables.contentColorDefault};
    text-align: left;
    cursor: pointer;
    font: inherit;
    opacity: ${(p) => (p.$tone === 'dim' ? 0.4 : 1)};
    ${(p) =>
        (p.$tone === 'lit' || p.$tone === 'selected') &&
        css`
            background: ${variables.backgroundColorSection};
            box-shadow: 0 0 0 ${p.$tone === 'selected' ? '2px' : '1px'} ${p.$color};
        `}

    &:focus-visible {
        outline: 2px solid ${variables.focusColor};
        outline-offset: 2px;
    }
`;

const LayerButton = styled.button<{ $tone: Tone; $color: string; $width: number }>`
    ${toneStyles};
    display: block;
    width: ${(p) => p.$width}%;
    margin: 0 auto ${variables.spacingSmall};
    padding: ${variables.spacingSmall} ${variables.spacingMedium};

    @media (max-width: 760px) {
        width: 100%;
    }

    strong {
        display: block;
    }
    span {
        ${mixins.typography('smallBody')};
        color: ${mutedText};
    }
`;

const DomainGrid = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: ${variables.spacingSmall};
`;

const DomainButton = styled.button<{ $tone: Tone; $color: string }>`
    ${toneStyles};
    padding: ${variables.spacingSmall};

    small {
        display: block;
        ${mixins.typography('smallBody')};
        color: ${mutedText};
    }
`;

const Outputs = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: ${variables.spacingSmall};
`;

const OutputCard = styled.div<{ $tone: Tone; $color: string }>`
    ${toneStyles};
    cursor: default;
    padding: ${variables.spacingSmall};

    ul {
        list-style: none;
        margin: ${variables.spacingXSmall} 0 0;
        padding: 0;
    }
`;

const ItemButton = styled.button<{ $tone: Tone; $color: string }>`
    ${toneStyles};
    border-left-width: 3px;
    width: 100%;
    margin-top: ${variables.spacingXSmall};
    padding: 2px ${variables.spacingSmall};
`;

const Chips = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingXSmall};
    margin-bottom: ${variables.spacingSmall};

    > span {
        border: 1px solid ${variables.borderColor};
        border-radius: ${variables.borderRadius};
        padding: 0 ${variables.spacingXSmall};
    }
`;

const Kicker = styled.span`
    display: block;
    ${mixins.typography('smallBody', { weight: 'semiBold' })};
    color: ${mutedText};
    text-transform: uppercase;
    letter-spacing: 0.04em;
`;

const Section = styled.span`
    display: block;
    margin-top: ${variables.spacingSmall};
    ${mixins.typography('body', { weight: 'semiBold' })};
`;

const Steps = styled.ol`
    margin: 0;
    padding-left: ${variables.spacingLarge};

    li {
        margin-bottom: ${variables.spacingXSmall};
    }
`;

const articleTitle = (slug: string) => findReferenceArticle(slug)?.title || slug;

/** A term that has its own reference article becomes a link to it. */
function Term({ text }: { text: string }): React.JSX.Element {
    const slug = lifecycle.refs[text];
    return <span>{slug ? <InternalLink to={`/reference/${slug}`}>{text}</InternalLink> : text}</span>;
}

function References({ slugs, sections = {} }: { slugs: Array<string | undefined>; sections?: Record<string, string> }): React.JSX.Element | null {
    const unique = [...new Set(slugs.filter((s): s is string => Boolean(s) && Boolean(findReferenceArticle(s as string))))];
    if (!unique.length) return null;
    return (
        <>
            <Section>Related references</Section>
            <Chips>
                {unique.map((slug) => (
                    <span key={slug}>
                        <InternalLink to={`/reference/${slug}`} section={sections[slug]}>
                            {articleTitle(slug)}
                            {sections[slug] ? ` · ${lifecycle.sectionTitles[sections[slug]] || ''}` : ''}
                        </InternalLink>
                    </span>
                ))}
            </Chips>
        </>
    );
}

function Detail({
    sel,
    step,
    onSelect,
}: {
    sel: LifecycleSelection;
    step: number;
    onSelect: (next: LifecycleSelection) => void;
}): React.JSX.Element {
    const pick = (label: string, next: LifecycleSelection) => (
        <Button key={label} appearance="secondary" label={label} onClick={() => onSelect(next)} />
    );
    if (step >= 0) {
        return (
            <div>
                <Kicker>
                    How it works · step {step + 1} of {lifecycle.steps.length}
                </Kicker>
                <Heading level={3}>{lifecycle.steps[step].text}</Heading>
                <P>Highlighted on the lifecycle layers, assessment domains and output areas.</P>
            </div>
        );
    }
    if (sel.kind === 'layer') {
        const l = lifecycle.layers.find((x) => x.id === sel.id);
        if (!l) return <P>Select a layer.</P>;
        const lens = lifecycle.lenses[l.lens];
        const rows = lifecycle.rows.filter((r) => r.layer === l.id);
        return (
            <div>
                <Kicker>
                    {lens.icon} {lens.name} · Stage {l.num}
                </Kicker>
                <Heading level={3}>{l.title}</Heading>
                <P>{l.text}</P>
                <Section>Stages &amp; activities</Section>
                <Chips>
                    {l.stages.map((t) => (
                        <Term key={t} text={t} />
                    ))}
                </Chips>
                <Section>Key outputs</Section>
                <Chips>
                    {l.outputs.map((t) => (
                        <Term key={t} text={t} />
                    ))}
                </Chips>
                <Section>Key terms</Section>
                <Chips>
                    {rows.flatMap((r) => r.terms).map((t) => (
                        <Term key={t} text={t} />
                    ))}
                </Chips>
                {l.id === 'L3' && (
                    <>
                        <Section>Assessment domains</Section>
                        <Chips>{lifecycle.domains.map((d) => pick(domainName(d), { kind: 'domain', id: d.n }))}</Chips>
                    </>
                )}
                <References
                    slugs={[
                        ...(lifecycle.layerRefs[l.id] || []),
                        ...rows.flatMap((r) => r.terms).map((t) => lifecycle.refs[t]),
                        ...lifecycle.outputs.filter((o) => o.layer === l.id).flatMap((o) => o.items.map(([t]) => lifecycle.refs[t])),
                    ]}
                />
                <Section>On the onboarding journey</Section>
                <Chips>
                    {(lifecycle.layerJourney[l.id] || []).map((id) => (
                        <span key={id}>
                            <InternalLink to={`/onboarding-flow?step=${encodeURIComponent(id)}`}>
                                {lifecycle.journeyNames[id] || id} ›
                            </InternalLink>
                        </span>
                    ))}
                </Chips>
            </div>
        );
    }
    if (sel.kind === 'domain') {
        const d = lifecycle.domains.find((x) => x.n === sel.id);
        if (!d) return <P>Select a domain.</P>;
        const feeds = lifecycle.outputs.flatMap((o) =>
            o.items.flatMap(([t, from], k) => (from.includes(d.n) ? [pick(`${o.title} · ${t}`, { kind: 'item', id: `${o.id}:${k}` })] : []))
        );
        const section = lifecycle.domainSections[String(d.n)];
        return (
            <div>
                <Kicker>
                    Assessment domain {d.unnumbered ? '(unnumbered in the source diagram)' : d.n} · Stage 3
                </Kicker>
                <Heading level={3}>{d.name}</Heading>
                <Section>What it checks</Section>
                <Chips>
                    {d.checks.map((t) => (
                        <Term key={t} text={t} />
                    ))}
                </Chips>
                <Section>Feeds</Section>
                <Chips>{feeds.length ? feeds : <span>Recommendations only</span>}</Chips>
                <References
                    slugs={['log-assessment-framework', ...d.checks.map((c) => lifecycle.refs[c])]}
                    sections={section ? { 'log-assessment-framework': section } : {}}
                />
            </div>
        );
    }
    const [oid, k] = sel.kind === 'item' ? sel.id.split(':') : [sel.id, null];
    const o = lifecycle.outputs.find((x) => x.id === oid);
    if (!o) return <P>Select an output.</P>;
    const l = lifecycle.layers.find((x) => x.id === o.layer);
    const items = k === null ? o.items : [o.items[Number(k)]];
    const from = [...new Set(items.flatMap(([, f]) => f))]
        .map((n) => lifecycle.domains.find((d) => d.n === n))
        .filter((d): d is NonNullable<typeof d> => Boolean(d));
    return (
        <div>
            <Kicker>
                {o.icon} {o.title} · {o.stage}
            </Kicker>
            <Heading level={3}>{k === null ? o.title : o.items[Number(k)][0]}</Heading>
            {k === null && (
                <>
                    <Section>Items</Section>
                    <Chips>{o.items.map(([t], j) => pick(t, { kind: 'item', id: `${o.id}:${j}` }))}</Chips>
                </>
            )}
            <Section>Fed by domains</Section>
            <Chips>{from.map((d) => pick(domainName(d), { kind: 'domain', id: d.n }))}</Chips>
            {l && (
                <>
                    <Section>Used in lifecycle stage</Section>
                    <Chips>{pick(`${l.num} · ${l.title}`, { kind: 'layer', id: l.id })}</Chips>
                </>
            )}
            <References slugs={items.map(([t]) => lifecycle.refs[t])} />
        </div>
    );
}

const INITIAL: LifecycleSelection = { kind: 'layer', id: 'L3' };

/** A link's `?item=layer:<id>` or `?item=domain:<n>` (a search result), if it names one. */
function linkedSelection(item: string): LifecycleSelection | null {
    const [kind, id] = item.split(':');
    if (kind === 'layer' && lifecycle.layers.some((l) => l.id === id)) return { kind: 'layer', id };
    if (kind === 'domain' && lifecycle.domains.some((d) => String(d.n) === id)) return { kind: 'domain', id: Number(id) };
    return null;
}

/**
 * Log assessment lifecycle & framework: select a lifecycle layer, an
 * assessment domain or an output to see how they connect; "How it works"
 * steps through the framework.
 */
function LifecyclePage(): React.JSX.Element {
    const linkedItem = useLinkParam('item');
    const [sel, setSel] = useState<LifecycleSelection>(() => linkedSelection(linkedItem) ?? INITIAL);
    const [step, setStep] = useState(-1);
    const [query, setQuery] = useState('');
    const lights = lifecycleLights(sel, step);
    const m = lifecycleMatches(query);

    const select = (next: LifecycleSelection) => {
        setStep(-1);
        setSel(next);
    };
    const tone = (on: boolean, selected: boolean, anyLit: boolean): Tone => {
        if (m.active) return on ? 'lit' : 'dim';
        if (selected) return 'selected';
        if (on) return 'lit';
        return anyLit ? 'dim' : 'normal';
    };
    const noSelection = step >= 0;
    let hits = 0;
    if (m.active) {
        hits += lifecycle.layers.filter(m.layer).length + lifecycle.domains.filter(m.domain).length;
        hits += lifecycle.outputs.reduce((n, o) => n + o.items.filter(([t]) => m.text(t)).length, 0);
        hits += lifecycle.rows.reduce((n, r) => n + r.terms.filter(m.text).length, 0);
    }

    return (
        <StaticContentPage pageKey="refLogAssessmentLifecycle" title="Log assessment lifecycle" bodyFilter={() => false}>
            <Toolbar>
                <ControlGroup label="Find a term" labelPosition="top">
                    <Text
                        value={query}
                        canClear
                        placeholder="timestamp, HEC, CVI, multiline"
                        onChange={(_e, data) => {
                            setQuery(data.value);
                            setStep(-1);
                        }}
                    />
                </ControlGroup>
                <span role="status">{m.active ? `${hits} match${hits === 1 ? '' : 'es'}` : ''}</span>
                {step < 0 ? (
                    <Button appearance="primary" label="How it works" onClick={() => setStep(0)} />
                ) : (
                    <>
                        <Button appearance="secondary" label="Previous step" disabled={step === 0} onClick={() => setStep(step - 1)} />
                        <Button
                            appearance="primary"
                            label={step === lifecycle.steps.length - 1 ? 'Finish' : 'Next step'}
                            onClick={() => setStep(step === lifecycle.steps.length - 1 ? -1 : step + 1)}
                        />
                    </>
                )}
                <Button
                    appearance="secondary"
                    label="Reset"
                    onClick={() => {
                        setQuery('');
                        select(INITIAL);
                    }}
                />
            </Toolbar>
            <Layout>
                <div>
                    <Card aria-labelledby="lalLayersTitle">
                        <Heading level={3} id="lalLayersTitle">
                            Lifecycle layers
                        </Heading>
                        {lifecycle.layers.map((l, i) => {
                            const selected = !noSelection && sel.kind === 'layer' && sel.id === l.id;
                            const on = m.active ? m.layer(l) : lights.layers.has(l.id);
                            return (
                                <LayerButton
                                    key={l.id}
                                    type="button"
                                    $color={l.color}
                                    $width={60 + i * 10}
                                    $tone={tone(on, selected, noSelection || sel.kind !== 'layer')}
                                    aria-pressed={selected}
                                    onClick={() => select({ kind: 'layer', id: l.id })}
                                >
                                    <strong>
                                        {l.num} · {l.title}
                                    </strong>
                                    <span>{lifecycle.lenses[l.lens].name}</span>
                                </LayerButton>
                            );
                        })}
                    </Card>
                    <Card aria-labelledby="lalDomainsTitle">
                        <Heading level={3} id="lalDomainsTitle">
                            Log Assessment Framework (Stage 3)
                        </Heading>
                        <P>Comprehensive analysis of raw logs across the assessment domains: select one.</P>
                        <DomainGrid>
                            {lifecycle.domains.map((d) => {
                                const selected = !noSelection && sel.kind === 'domain' && sel.id === d.n;
                                const on = m.active ? m.domain(d) : lights.domains.has(d.n);
                                return (
                                    <DomainButton
                                        key={d.n}
                                        type="button"
                                        $color={d.color}
                                        $tone={tone(on, selected, lights.domains.size > 0)}
                                        aria-pressed={selected}
                                        onClick={() => select({ kind: 'domain', id: d.n })}
                                    >
                                        {lifecycle.domainIcons[String(d.n)]} {domainName(d)}
                                        <small>{d.checks.length} checks</small>
                                    </DomainButton>
                                );
                            })}
                        </DomainGrid>
                    </Card>
                    <Card aria-labelledby="lalOutputsTitle">
                        <Heading level={3} id="lalOutputsTitle">
                            Framework outputs feed multiple areas
                        </Heading>
                        <Outputs>
                            {lifecycle.outputs.map((o) => {
                                const areaSelected = !noSelection && sel.kind === 'area' && sel.id === o.id;
                                return (
                                    <OutputCard key={o.id} $color={o.color} $tone={lights.outputs.has(o.id) && !m.active ? 'lit' : 'normal'}>
                                        <Button
                                            appearance={areaSelected ? 'secondary' : 'subtle'}
                                            aria-pressed={areaSelected}
                                            onClick={() => select({ kind: 'area', id: o.id })}
                                        >
                                            {o.icon} {o.title} · {o.stage}
                                        </Button>
                                        <ul>
                                            {o.items.map(([t], k) => {
                                                const id = `${o.id}:${k}`;
                                                const selected = !noSelection && sel.kind === 'item' && sel.id === id;
                                                const on = m.active ? m.text(t) : lights.items.has(id);
                                                return (
                                                    <li key={id}>
                                                        <ItemButton
                                                            type="button"
                                                            $color={o.color}
                                                            $tone={tone(on, selected, false)}
                                                            aria-pressed={selected}
                                                            onClick={() => select({ kind: 'item', id })}
                                                        >
                                                            {t}
                                                        </ItemButton>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </OutputCard>
                                );
                            })}
                        </Outputs>
                    </Card>
                    <Card aria-labelledby="lalStepsTitle">
                        <Heading level={3} id="lalStepsTitle">
                            How the framework works
                        </Heading>
                        <Steps>
                            {lifecycle.steps.map((s, i) => (
                                <li key={s.text}>
                                    <Button
                                        appearance={i === step ? 'secondary' : 'subtle'}
                                        aria-current={i === step ? 'step' : undefined}
                                        label={s.text}
                                        onClick={() => setStep(i)}
                                    />
                                </li>
                            ))}
                        </Steps>
                    </Card>
                </div>
                <Aside aria-label="Selected item" aria-live="polite">
                    <Detail sel={sel} step={step} onSelect={select} />
                </Aside>
            </Layout>
            <Card aria-labelledby="lalTableTitle">
                <Heading level={3} id="lalTableTitle">
                    Stages, key terms and outputs
                </Heading>
                <Table stripeRows>
                    <Table.Head>
                        <Table.HeadCell width={90}>Stage</Table.HeadCell>
                        <Table.HeadCell>Activity</Table.HeadCell>
                        <Table.HeadCell>Key terms / assessments</Table.HeadCell>
                        <Table.HeadCell>Outputs</Table.HeadCell>
                    </Table.Head>
                    <Table.Body>
                        {lifecycle.rows.map((r) => (
                            <Table.Row key={r.stage}>
                                <Table.Cell>{lights.rows.has(r.stage) && !m.active ? <strong>{r.stage.replace('-', '–')}</strong> : r.stage.replace('-', '–')}</Table.Cell>
                                <Table.Cell>{r.label}</Table.Cell>
                                <Table.Cell>
                                    <Chips>
                                        {r.terms.map((t) => (
                                            <Term key={t} text={t} />
                                        ))}
                                    </Chips>
                                </Table.Cell>
                                <Table.Cell>{r.outputs}</Table.Cell>
                            </Table.Row>
                        ))}
                    </Table.Body>
                </Table>
            </Card>
            <Message type="info">
                <P>
                    The Log Assessment Framework establishes the evidence base for every decision. Consistent application
                    ensures reliable, valuable and operationally effective logging. Domain numbering follows the source
                    diagram, which numbers the domains 1–9 and 11 and leaves Line Analysis unnumbered. Which domains feed
                    which output items is indicative.
                </P>
            </Message>
        </StaticContentPage>
    );
}

export default LifecyclePage;
