import React, { useState } from 'react';
import styled from 'styled-components';
import Checkbox from '@splunk/react-ui/Checkbox';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Heading from '@splunk/react-ui/Heading';
import Message from '@splunk/react-ui/Message';
import NumberInput from '@splunk/react-ui/Number';
import P from '@splunk/react-ui/Paragraph';
import RadioBar from '@splunk/react-ui/RadioBar';
import Select from '@splunk/react-ui/Select';
import Table from '@splunk/react-ui/Table';
import { variables } from '@splunk/themes';

import StaticContentPage from './StaticContentPage';
import { SIZING_PRESETS, computeSizing, formatStorage } from '../services/sizingService';

const Section = styled.section`
    margin-bottom: ${variables.spacingLarge};
`;

const Grid = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: ${variables.spacingMedium} ${variables.spacingLarge};
    align-items: end;
    margin: ${variables.spacingMedium} 0;
`;

interface FieldSpec {
    key: NumberKey;
    label: string;
    min: number;
    max?: number;
}

type NumberKey =
    | 'dailyIngestGb'
    | 'rawPct'
    | 'tsidxPct'
    | 'searchableDays'
    | 'archiveDays'
    | 'replicationFactor'
    | 'searchFactor'
    | 'ingestPerIndexerGb';

type Values = Record<NumberKey, number | undefined>;

const INITIAL: Values = {
    dailyIngestGb: 100,
    rawPct: 15,
    tsidxPct: 35,
    searchableDays: 90,
    archiveDays: 365,
    replicationFactor: 1,
    searchFactor: 1,
    ingestPerIndexerGb: 300,
};

const RANGES: Record<NumberKey, { min: number; max?: number }> = {
    dailyIngestGb: { min: 0 },
    rawPct: { min: 1, max: 100 },
    tsidxPct: { min: 0, max: 200 },
    searchableDays: { min: 0 },
    archiveDays: { min: 0 },
    replicationFactor: { min: 1 },
    searchFactor: { min: 1 },
    ingestPerIndexerGb: { min: 1 },
};

function fieldError(key: NumberKey, value: number | undefined): string {
    const { min, max } = RANGES[key];
    if (value === undefined || Number.isNaN(value)) return 'Enter a value.';
    if (value < min || (max !== undefined && value > max)) {
        return max !== undefined ? `Enter a number from ${min} to ${max}.` : `Enter a number of ${min} or more.`;
    }
    return '';
}

/**
 * Index sizing: storage per tier and, for on-premises deployments, indexer
 * count from a daily ingest volume and retention period. Results update as
 * the values change.
 */
function SizingCalculatorPage(): React.JSX.Element {
    const [cloud, setCloud] = useState(false);
    const [preset, setPreset] = useState(0);
    const [values, setValues] = useState<Values>(INITIAL);
    const [archive, setArchive] = useState(false);

    const set = (key: NumberKey, value: number | undefined) => setValues((current) => ({ ...current, [key]: value }));
    const number = ({ key, label }: FieldSpec, disabled = false) => {
        const error = disabled ? '' : fieldError(key, values[key]);
        return (
            <ControlGroup key={key} label={label} labelPosition="top" error={Boolean(error)} help={error || undefined}>
                <NumberInput
                    value={values[key]}
                    min={RANGES[key].min}
                    max={RANGES[key].max}
                    step={1}
                    disabled={disabled}
                    error={Boolean(error)}
                    onChange={(_e, data) => set(key, data.value)}
                />
            </ControlGroup>
        );
    };

    const visible: NumberKey[] = [
        'dailyIngestGb',
        'rawPct',
        'tsidxPct',
        'searchableDays',
        ...(archive ? (['archiveDays'] as NumberKey[]) : []),
        ...(cloud ? [] : (['replicationFactor', 'searchFactor', 'ingestPerIndexerGb'] as NumberKey[])),
    ];
    const invalid = visible.filter((key) => fieldError(key, values[key]));
    const result =
        invalid.length === 0
            ? computeSizing({
                cloud,
                dailyIngestGb: values.dailyIngestGb as number,
                rawPct: values.rawPct as number,
                tsidxPct: values.tsidxPct as number,
                searchableDays: values.searchableDays as number,
                archiveEnabled: archive,
                archiveDays: values.archiveDays ?? 0,
                replicationFactor: values.replicationFactor as number,
                searchFactor: values.searchFactor as number,
                ingestPerIndexerGb: values.ingestPerIndexerGb as number,
            })
            : null;
    let archiveRetention = cloud ? 'Not enabled' : 'Not archived (deleted on freeze)';
    if (archive && result) archiveRetention = `${result.archiveDays} days`;
    const rawPct = values.rawPct ?? 0;
    const tsidxPct = values.tsidxPct ?? 0;

    return (
        <StaticContentPage pageKey="sizing" title="Index sizing calculator" bodyFilter={() => false}>
            <Section aria-labelledby="sizingDeployTitle">
                <Heading level={3} id="sizingDeployTitle">
                    Deployment type
                </Heading>
                <P>Index tier terminology and available inputs change depending on whether Splunk manages the indexing tier for you.</P>
                <RadioBar value={cloud ? 'cloud' : 'onprem'} onChange={(_e, data) => setCloud(data.value === 'cloud')}>
                    <RadioBar.Option value="onprem" label="On-premises (Splunk Enterprise)" />
                    <RadioBar.Option value="cloud" label="Splunk Cloud Platform" />
                </RadioBar>
                <Message type="info">
                    {cloud ? (
                        <P>
                            <strong>Splunk Cloud index tiers: Dynamic Data Active (searchable) → Dynamic Data Self Storage (archive).</strong>{' '}
                            Splunk manages replication, search availability and the underlying indexer fleet for you: there is no
                            customer-configurable Replication Factor, Search Factor or indexer count. Self Storage exports aged-out
                            data to your own S3-compatible bucket; it is not directly searchable without restoration.
                        </P>
                    ) : (
                        <P>
                            <strong>On-premises index tiers: Hot → Warm → Cold → Frozen → Thawed.</strong> You configure and pay for
                            storage across all of these yourself via <code>indexes.conf</code>. Replication Factor and Search Factor
                            determine how many copies of each bucket exist across your indexer cluster.
                        </P>
                    )}
                </Message>
            </Section>
            <Section aria-labelledby="sizingCompressionTitle">
                <Heading level={3} id="sizingCompressionTitle">
                    Compression assumptions
                </Heading>
                <P>
                    Splunk&apos;s published guidance (15% raw journal + 35% <code>tsidx</code> metadata, about 50% in total) is an
                    average across all data. Real compression depends heavily on how repetitive and structured the source is; adjust
                    the two percentages directly, or start from a typical-sourcetype preset and refine from your own sample data.
                </P>
                <Grid>
                    <ControlGroup label="Typical sourcetype (optional preset)" labelPosition="top">
                        <Select
                            value={preset}
                            onChange={(_e, data) => {
                                const chosen = SIZING_PRESETS[Number(data.value)];
                                setPreset(Number(data.value));
                                setValues((current) => ({ ...current, rawPct: chosen.rawPct, tsidxPct: chosen.tsidxPct }));
                            }}
                        >
                            {SIZING_PRESETS.map((p, i) => (
                                <Select.Option key={p.label} label={p.label} value={i} />
                            ))}
                        </Select>
                    </ControlGroup>
                    {number({ key: 'rawPct', label: 'Raw journal compression (% of raw ingest)', min: 1, max: 100 })}
                    {number({ key: 'tsidxPct', label: 'tsidx metadata overhead (% of raw ingest)', min: 0, max: 200 })}
                </Grid>
                <Message type="warning">
                    <P>
                        <strong>These are illustrative starting points, not published Splunk figures for any specific sourcetype.</strong>{' '}
                        Splunk does not publish per-sourcetype compression ratios: actual compression depends on field cardinality,
                        value repetition and event structure in your real data. Measure against a representative sample where the
                        estimate materially affects a purchasing or capacity decision.
                    </P>
                </Message>
            </Section>
            <Section aria-labelledby="sizingRetentionTitle">
                <Heading level={3} id="sizingRetentionTitle">
                    Ingest &amp; retention
                </Heading>
                <Grid>
                    {number({ key: 'dailyIngestGb', label: 'Daily ingest volume (GB/day)', min: 0 })}
                    {number({
                        key: 'searchableDays',
                        label: cloud ? 'Dynamic Data Active retention, searchable (days)' : 'Hot + Warm + Cold retention, searchable (days)',
                        min: 0,
                    })}
                    <Checkbox checked={archive} onChange={() => setArchive(!archive)}>
                        {cloud ? 'Enable Dynamic Data Self Storage' : 'Archive to Frozen (coldToFrozenDir / coldToFrozenScript configured)'}
                    </Checkbox>
                    {number(
                        {
                            key: 'archiveDays',
                            label: cloud ? 'Self Storage retention beyond searchable (days)' : 'Frozen archive retention beyond searchable (days)',
                            min: 0,
                        },
                        !archive
                    )}
                </Grid>
            </Section>
            {!cloud && (
                <Section aria-labelledby="sizingClusterTitle">
                    <Heading level={3} id="sizingClusterTitle">
                        Indexer clustering
                    </Heading>
                    <Grid>
                        {number({ key: 'replicationFactor', label: 'Replication Factor (RF)', min: 1 })}
                        {number({ key: 'searchFactor', label: 'Search Factor (SF)', min: 1 })}
                        {number({ key: 'ingestPerIndexerGb', label: 'Ingest capacity per indexer (GB/day)', min: 1 })}
                    </Grid>
                </Section>
            )}
            <P>Results update as you change the values.</P>
            <div aria-live="polite">
                {!result ? (
                    <Message type="error">
                        <P>
                            {invalid.length === 1 ? '1 field needs' : `${invalid.length} fields need`} a valid value before the sizing can
                            be calculated.
                        </P>
                    </Message>
                ) : (
                    <>
                        <Table stripeRows>
                            <Table.Caption>Sizing results</Table.Caption>
                            <Table.Head>
                                <Table.HeadCell>Tier</Table.HeadCell>
                                <Table.HeadCell>Retention</Table.HeadCell>
                                <Table.HeadCell>Storage</Table.HeadCell>
                            </Table.Head>
                            <Table.Body>
                                <Table.Row>
                                    <Table.Cell>{cloud ? 'Dynamic Data Active (searchable)' : 'Hot + Warm + Cold (searchable)'}</Table.Cell>
                                    <Table.Cell>{result.searchableDays} days</Table.Cell>
                                    <Table.Cell>{formatStorage(result.searchableStorageGb)}</Table.Cell>
                                </Table.Row>
                                <Table.Row>
                                    <Table.Cell>{cloud ? 'Dynamic Data Self Storage (archive)' : 'Frozen (archive)'}</Table.Cell>
                                    <Table.Cell>{archiveRetention}</Table.Cell>
                                    <Table.Cell>{formatStorage(result.archiveStorageGb)}</Table.Cell>
                                </Table.Row>
                                <Table.Row>
                                    <Table.Cell>
                                        <strong>Total</strong>
                                    </Table.Cell>
                                    <Table.Cell>{result.searchableDays + result.archiveDays} days</Table.Cell>
                                    <Table.Cell>
                                        <strong>{formatStorage(result.totalStorageGb)}</strong>
                                    </Table.Cell>
                                </Table.Row>
                            </Table.Body>
                        </Table>
                        {cloud ? (
                            <Message type="info">
                                <P>
                                    <strong>Daily ingest to licence: {formatStorage(values.dailyIngestGb as number)}/day.</strong> Splunk Cloud
                                    manages replication, search availability and the indexer fleet for this ingest volume: there is no
                                    customer-configurable Replication Factor, Search Factor or indexer count to plan. Self Storage data is
                                    exported to your own S3-compatible bucket and is not directly searchable without restoration.
                                </P>
                            </Message>
                        ) : (
                            <Message type="info">
                                <P>
                                    <strong>Recommended indexer count: {result.indexerCount}</strong> at {values.ingestPerIndexerGb} GB/day
                                    ingest capacity each, roughly {formatStorage(result.perIndexerStorageGb as number)} of searchable-tier
                                    storage per indexer, before host-level headroom. Replication Factor {result.replicationFactor} / Search
                                    Factor {result.searchFactor} means each bucket is stored as {result.replicationFactor} raw{' '}
                                    {result.replicationFactor === 1 ? 'copy' : 'copies'} ({rawPct.toFixed(0)}% of raw each) with{' '}
                                    {result.searchFactor} of those also searchable ({tsidxPct.toFixed(0)}% extra each); non-clustered (RF=SF=1)
                                    gives {(rawPct + tsidxPct).toFixed(0)}% total compression at the configured percentages.
                                </P>
                            </Message>
                        )}
                        <Message type="warning">
                            <P>
                                <strong>Planning estimate only.</strong>{' '}
                                {cloud
                                    ? 'This is a technical footprint estimate, not an official Splunk Cloud quote or licence recommendation: confirm actual licensed capacity and Self Storage terms with Splunk.'
                                    : "Actual compression varies by data structure and field cardinality; actual indexer throughput depends on hardware, parsing complexity and search load. Validate against Splunk's official capacity-planning documentation and, ideally, a representative pilot before committing to a design."}
                            </P>
                        </Message>
                    </>
                )}
            </div>
        </StaticContentPage>
    );
}

export default SizingCalculatorPage;
