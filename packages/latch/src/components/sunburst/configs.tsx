import React from 'react';
import Button from '@splunk/react-ui/Button';
import DefinitionList from '@splunk/react-ui/DefinitionList';
import Heading from '@splunk/react-ui/Heading';
import P from '@splunk/react-ui/Paragraph';

import { renderDefinitionRows } from '../DefinitionRows';
import { InternalLink } from '../RichContent';
import { sotDomainNames } from '../../services/objectTaxonomyService';
import type { SotObject } from '../../services/objectTaxonomyService';
import { buildSotTree, buildTaxTree, sotItems, taxTerms } from '../../services/sunburst';
import type { SbNode } from '../../services/sunburst';
import { taxonomyNodes } from '../../services/taxonomyService';
import type { TaxonomyNode } from '../../types/taxonomy';
import type { SunburstConfig } from './SunburstExplorer';

const TBC = 'To be confirmed';
const plural = (n: number, word: string) => `${word}${n === 1 ? '' : 's'}`;

/** The Splunk object taxonomy: domain > class > subclass > object > component, each arc sized by the objects beneath it. */
export const SOT_SUNBURST: SunburstConfig<SotObject> = {
    id: 'sot',
    title: 'Splunk object taxonomy',
    build: buildSotTree,
    items: sotItems,
    item: (n) => (n.kind === 'object' && n.obj ? n.obj : null),
    code: (n) => (n.kind === 'object' && n.obj ? n.obj.instanceId : n.code || ''),
    unit: (c) => plural(c, 'object'),
    otherLabel: 'Other objects',
    ringKey: 'Domain, class and subclass rings',
    defaultMode: 'type',
    modes: {
        // Knowledge, Platform and Hybrid take the first three slots; External folds to the muted grey.
        type: {
            label: 'Object type',
            get: (o) => o.type,
            categories: [
                { value: 'Knowledge Object', label: 'Knowledge', slot: 0 },
                { value: 'Platform Object', label: 'Platform', slot: 1 },
                { value: 'Hybrid (Knowledge + Platform)', label: 'Hybrid', slot: 2 },
                { value: 'External Platform Object', label: 'External (SOAR/UEBA/Observability)', slot: 'muted' },
            ],
        },
        product: { label: 'Product', get: (o) => o.product },
        lifecycle: { label: 'Lifecycle', get: (o) => o.lifecycle },
        validationMethod: { label: 'Validation method', get: (o) => o.validationMethod },
        rest: { label: 'REST endpoint recorded', test: (o) => Boolean(o.restEndpoint) && o.restEndpoint !== TBC },
    },
    childHeading: (n) => {
        if (n.kind === 'object') return 'Components';
        return n.kind === 'root' ? 'Domains' : 'Contents';
    },
    searchText: (n) => `${n.code || ''} ${n.name} ${n.kind === 'object' && n.obj ? `${n.obj.instanceId} ${n.obj.sotCode}` : ''}`,
    tooltip: (n) => (n.kind === 'object' && n.obj ? `${n.obj.type} · ${n.obj.product}` : ''),
    details: (node, { count, unit, parent, focus }) => {
        if (node.kind !== 'object' || !node.obj) {
            return (
                <>
                    <P>
                        <strong>{count}</strong> {unit}
                        {node.kind === 'root' ? ` in ${Object.keys(sotDomainNames).length} domains` : ''}
                    </P>
                    {node.desc && <P>{node.desc}</P>}
                </>
            );
        }
        const o = node.obj;
        return (
            <>
                <P>
                    {o.instanceId} · {o.type}
                </P>
                <P>{o.def}</P>
                <DefinitionList layout="auto" termWidth="110px">
                    {renderDefinitionRows([
                        ['SOT code', o.sotCode],
                        ...(o.parent && parent
                            ? [['Part of', <Button key="parent" appearance="subtle" label={o.parent} onClick={() => focus(parent.key)} />] as [string, React.ReactNode]]
                            : []),
                        ['Product', o.product],
                        ['Lifecycle', o.lifecycle],
                        ['Validation', o.validationMethod],
                    ])}
                </DefinitionList>
            </>
        );
    },
    openLabel: 'Open in the tree explorer',
    openTo: (n) => (n?.kind === 'object' && n.obj ? `/object-taxonomy?object=${encodeURIComponent(n.obj.name)}` : '/object-taxonomy'),
};

const records = (n: SbNode): TaxonomyNode[] => n.records || [];
const recordCount = taxonomyNodes.filter((n) => n.nodeType === 'instance').length;
/** For the "Has current records" mode: each term's records. */
const recordsByTerm = (() => {
    const tree = buildTaxTree();
    const map = new Map<string, number>();
    const walk = (n: SbNode) => {
        if (n.term) map.set(n.term.code, records(n).length);
        (n.children || []).forEach(walk);
    };
    walk(tree);
    return map;
})();

/** The Onboard taxonomy: TAX terms, domain outwards, sized by the terms at the ends of its branches or by current records. */
export const TAX_SUNBURST: SunburstConfig<TaxonomyNode> = {
    id: 'tax',
    title: 'Onboard taxonomy',
    build: buildTaxTree,
    items: taxTerms,
    item: (n) => (n.kind === 'term' && n.term ? n.term : null),
    code: (n) => (n.kind === 'term' && n.term ? n.term.code : ''),
    unit: (c) => plural(c, 'term'),
    otherLabel: 'Other terms',
    sizes: {
        terms: { label: 'Terms', value: (n) => (n.kind === 'term' && !n.children ? 1 : 0), unit: (c) => `${plural(c, 'term')} at the end of its branches` },
        records: { label: 'Current records', value: (n) => (n.kind === 'term' ? records(n).length : 0), unit: (c) => `current ${plural(c, 'record')}` },
    },
    defaultMode: 'status',
    modes: {
        status: {
            label: 'Status',
            get: (t) => t.status,
            categories: [
                { value: 'Active', label: 'Active', slot: 0 },
                { value: 'Proposed', label: 'Proposed', slot: 1 },
            ],
        },
        records: { label: 'Has current records', test: (t) => (recordsByTerm.get(t.code) || 0) > 0 },
        sot: { label: 'Linked to Splunk objects', test: (t) => Boolean(t.relatedSot?.length) },
        owner: { label: 'Owner', get: (t) => t.owner || '' },
        entityType: { label: 'Entity type', get: (t) => t.entityType },
        sourceWorksheet: { label: 'Source worksheet', get: (t) => t.sourceWorksheet },
    },
    childHeading: (n) => (n.kind === 'root' ? 'Domains' : 'Contents'),
    searchText: (n) => (n.term ? `${n.term.code} ${n.name} ${n.term.entityType}` : n.name),
    tooltip: (n) => (n.term ? `${n.term.entityType} · ${n.term.status}` : ''),
    details: (node, { count, unit }) => {
        if (node.kind === 'root' || !node.term) {
            return (
                <P>
                    <strong>{taxTerms().length}</strong> terms in {(node.children || []).length} domains · <strong>{recordCount}</strong> current records
                </P>
            );
        }
        const t = node.term;
        const recs = records(node);
        const shown = recs.slice(0, 8);
        return (
            <>
                <P>
                    {t.entityType} · {t.status} · <strong>{count}</strong> {unit}
                </P>
                <P>{t.definition}</P>
                <DefinitionList layout="auto" termWidth="110px">
                    {renderDefinitionRows([
                        ['Code', t.code],
                        ...(t.owner ? [['Owner', t.owner] as [string, string]] : []),
                        ['Source', t.sourceWorksheet],
                        ...(t.relatedSot?.length
                            ? [
                                [
                                    'Splunk objects',
                                    <span key="sot">
                                        {t.relatedSot.map((code) => (
                                            <React.Fragment key={code}>
                                                <InternalLink to={`/object-taxonomy?view=sunburst&focus=${encodeURIComponent(code)}`}>{code}</InternalLink>{' '}
                                            </React.Fragment>
                                        ))}
                                    </span>,
                                ] as [string, React.ReactNode],
                            ]
                            : []),
                    ])}
                </DefinitionList>
                {recs.length > 0 && (
                    <>
                        <Heading level={4}>Current records ({recs.length})</Heading>
                        <ul>
                            {shown.map((r) => (
                                <li key={r.code}>
                                    <code>{r.displayCode || r.primaryKey}</code> {r.term}
                                </li>
                            ))}
                        </ul>
                        {recs.length > shown.length && <P>and {recs.length - shown.length} more in the Onboard taxonomy.</P>}
                    </>
                )}
            </>
        );
    },
    openLabel: 'Open in the Onboard taxonomy',
    openTo: (n) => (n?.term ? `/taxonomy?code=${encodeURIComponent(n.term.code)}` : '/taxonomy'),
};
