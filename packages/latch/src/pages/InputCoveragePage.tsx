import React from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import DefinitionList from '@splunk/react-ui/DefinitionList';
import Heading from '@splunk/react-ui/Heading';
import Link from '@splunk/react-ui/Link';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import TabLayout from '@splunk/react-ui/TabLayout';
import Table from '@splunk/react-ui/Table';
import { mixins, variables } from '@splunk/themes';

import CoverageTracker from '../components/coverage/CoverageTracker';
import { renderDefinitionRows } from '../components/DefinitionRows';
import FilterableTable from '../components/FilterableTable';
import type { TableColumn, TableFilter } from '../components/FilterableTable';
import StaticContentPage from './StaticContentPage';
import coverageJson from '../data/generated/input-coverage.json';
import { mutedText } from '../theme';
import { useLinkParam } from '../routing/useLinkParam';

type Row = Record<string, unknown>;

interface AddOnGroup {
    tag: string;
    friendlyName: string;
    description: string;
    appName: string;
    appId: string;
    baseLink: string;
    inputs: string[];
}

interface SchemaField {
    name: string;
    type?: string;
    description?: string;
    enum?: string[];
}

/** One explanatory section of an upstream view: heading, intro and notes. */
interface ViewText {
    title: string;
    intro: string;
    notes: string[];
}

interface VendorData {
    groups: AddOnGroup[];
    inputs: Row[];
    schema?: Row[];
    permissions?: Row[];
    cimCoverage?: Row[];
    cimFieldMapping?: Row[];
    extraSourcetypes?: Row[];
    resourceInputs?: Row[];
    /** The Coverage tracker's identifying columns (tenant, account or device). */
    trackerIdentity: string[];
    text: Record<string, ViewText[]>;
}

type VendorId = 'microsoft' | 'aws' | 'zscaler' | 'fortinet';

const coverage = coverageJson as unknown as Record<VendorId, VendorData>;

interface VendorConfig {
    id: VendorId;
    label: string;
    /** Short name used in captions and export file names. */
    name: string;
    /** What a deployment is scoped by ("not every tenant will need every input"). */
    scope: string;
    /** Fortinet's "inputs" are the sourcetypes its TA reclassifies syslog into. */
    noun: string;
    /** Notes under the Inputs list, given the number of inputs. */
    inputNotes: (count: number) => string[];
    /** The Coverage tracker: what it tracks by, how it names the inputs, and its CSV file. */
    tracker: { subject: string; inputs: string; fileName: string };
}

const VENDORS: VendorConfig[] = [
    {
        id: 'microsoft',
        label: 'Microsoft cloud',
        name: 'Microsoft cloud',
        scope: 'tenant/subscription',
        noun: 'input',
        inputNotes: (count) => [
            `Azure Metrics appears under both Splunk_TA_microsoft-cloudservices and TA-MS-AAD -- these are two distinct inputs from two different apps, not a duplicate. See the Coverage tab for tenant/subscription-level enablement tracking against these ${count} inputs.`,
        ],
        tracker: { subject: 'tenant/subscription-level', inputs: 'Microsoft cloud inputs', fileName: 'Microsoft-Cloud-Input-Coverage.csv' },
    },
    {
        id: 'aws',
        label: 'Amazon AWS',
        name: 'AWS',
        scope: 'account/region',
        noun: 'input',
        inputNotes: (count) => [
            `App/Input/Sourcetype data transcribed from a supplied Splunk_TA_aws_sourcetypes.csv; Splunkbase app name/ID/base link confirmed against Splunkbase directly. See the Coverage tab for AWS account-level enablement tracking against these ${count} inputs, and the Schema tab for the AWS field-level schema (transcribed separately from a supplied CSV, organised by sourcetype rather than by these input names).`,
        ],
        tracker: { subject: 'AWS account-level', inputs: 'AWS cloud inputs', fileName: 'AWS-Cloud-Input-Coverage.csv' },
    },
    {
        id: 'zscaler',
        label: 'Zscaler',
        name: 'Zscaler',
        scope: 'tenant',
        noun: 'input',
        inputNotes: (count) => [
            `See the Coverage tab for Zscaler tenant-level enablement tracking against these ${count} inputs, and the Schema tab for the Zscaler field-level schema.`,
        ],
        tracker: { subject: 'Zscaler tenant-level', inputs: 'Zscaler cloud inputs', fileName: 'Zscaler-Cloud-Input-Coverage.csv' },
    },
    {
        id: 'fortinet',
        label: 'Fortinet',
        name: 'Fortinet',
        scope: 'device',
        noun: 'sourcetype',
        inputNotes: (count) => [
            `See the Coverage tab for per-device enablement tracking against these ${count} sourcetypes, and the Schema tab for the full field-level CIM crosswalk.`,
        ],
        tracker: { subject: 'per-FortiGate-device', inputs: 'Fortinet sourcetypes', fileName: 'Fortinet-Input-Coverage.csv' },
    },
];

const Groups = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: ${variables.spacingMedium};
    margin: ${variables.spacingMedium} 0 ${variables.spacingLarge};
`;

const GroupCard = styled.section`
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};
`;

const Muted = styled.span`
    display: block;
    ${mixins.typography('body')};
    color: ${mutedText};
`;

const Note = styled.p`
    margin: ${variables.spacingSmall} 0;
    ${mixins.typography('body')};
    color: ${mutedText};
`;

const Section = styled.section`
    margin-top: ${variables.spacingLarge};
`;

const Pre = styled.span`
    white-space: pre-line;
`;

const LABELS: Record<string, string> = {
    uf: 'Universal Forwarder (UF)',
    hec: 'HEC',
    eventHub: 'Event Hub',
    api: 'API',
    setVia: 'Set via',
    cimModel: 'CIM model',
    cimTags: 'CIM tags',
    cimDataModel: 'CIM data model',
    cimDataModels: 'CIM data models',
    cimField: 'CIM field',
    rawField: 'Raw field',
    productFeed: 'Product feed',
    eventtype: 'Eventtype',
    sourcetype: 'Sourcetype',
    name: 'Field',
    field: 'Field',
    app: 'App',
    addon: 'Add-on',
    apiFamily: 'API family',
};

/** Columns with long prose: not sortable. */
const PROSE = ['description', 'notes', 'purpose', 'search', 'telemetry'];

/** Filters whose values are lists ("Web, Network Traffic" or "Web / Network Traffic"). */
const LIST_VALUED = ['cimDataModel', 'cimDataModels', 'cimModel'];

const text = (value: unknown) => (value === null || value === undefined ? '' : String(value));

/** "inputCategory" -> "Input category". */
function labelFor(key: string): string {
    if (LABELS[key]) return LABELS[key];
    const words = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Drops wording about upstream controls this page doesn't have (matrix cells, hover filters). */
function tidy(value: string): string {
    return value
        .replace(/\s*--\s*select a marked cell for the full detail[^.]*\./i, '.')
        .replace(/\s*Select a marked cell for the full detail[^.]*\./i, '')
        .replace(/\s*--\s*hover a Sourcetype filter for its specific source/i, '');
}

function ViewIntro({ section }: { section?: ViewText }): React.JSX.Element | null {
    if (!section) return null;
    return (
        <>
            {section.intro && <P>{tidy(section.intro)}</P>}
            {section.notes.map((note) => (
                <Note key={note}>{tidy(note)}</Note>
            ))}
        </>
    );
}

/** Columns for every scalar field of the rows, in first-seen order. */
function columnsFor(rows: Row[], exclude: string[] = []): TableColumn<Row>[] {
    const keys: string[] = [];
    rows.forEach((row) =>
        Object.entries(row).forEach(([key, value]) => {
            if (!keys.includes(key) && !exclude.includes(key) && typeof value !== 'object') keys.push(key);
        })
    );
    return keys.map((key) => ({
        key,
        label: labelFor(key),
        value: (row) => text(row[key]),
        render: (row) => <Pre>{text(row[key])}</Pre>,
        sortable: !PROSE.includes(key),
    }));
}

const splitList = (value: string) => value.split(/\s*,\s*|\s+\/\s+/);

/** Filters for the given keys that would offer a real choice (two or more values). */
function filtersFor(rows: Row[], keys: string[]): TableFilter<Row>[] {
    return keys
        .map((key) => ({
            key,
            label: labelFor(key),
            values: (row: Row) => (LIST_VALUED.includes(key) ? splitList(text(row[key])) : text(row[key])),
        }))
        .filter((filter) => new Set(rows.flatMap((row) => filter.values(row)).filter(Boolean)).size > 1);
}

interface DataTableProps {
    rows: Row[];
    noun: string;
    caption: string;
    filters?: string[];
    initialQuery?: string;
}

function DataTable({ rows, noun, caption, filters = [], initialQuery }: DataTableProps): React.JSX.Element {
    return (
        <FilterableTable
            rows={rows}
            columns={columnsFor(rows)}
            filters={filtersFor(rows, filters)}
            initialQuery={initialQuery}
            caption={caption}
            noun={noun}
            exportFileName={caption}
        />
    );
}

/** The detail rows upstream shows for an input, in its order; absent values are skipped. */
const DETAIL_ROWS: Array<[string, string]> = [
    ['Splunk app ID', 'appId'],
    ['Splunk app name', 'appName'],
    ['Input category', 'inputCategory'],
    ['Input name', 'label'],
    ['Description', 'description'],
    ['Content type', 'contentType'],
    ['Entra ID type', 'entraIdType'],
    ['Input type sub', 'inputTypeSub'],
    ['Source', 'source'],
    ['Collection method', 'collectionMethod'],
    ['Sourcetype', 'sourcetype'],
    ['Configuration settings', 'configurationSettings'],
    ['API endpoint description', 'apiEndpointDescription'],
    ['API endpoint dataset(s)', 'apiEndpointDataset'],
    ['API endpoint CIM data model(s)', 'apiEndpointCimDataModels'],
    ['API family', 'apiFamily'],
    ['API base URL', 'apiBaseUrl'],
    ['API base URL pattern', 'apiBaseUrlPattern'],
    ['Specific API endpoint', 'apiEndpointSpecific'],
];

function fieldDescription(field: SchemaField): string {
    const values = field.enum?.length ? `One of: ${field.enum.join(', ')}.` : '';
    return [field.description ?? '', values].filter(Boolean).join(' ');
}

function FieldsTable({ fields }: { fields: SchemaField[] }): React.JSX.Element {
    return (
        <Table stripeRows>
            <Table.Head>
                <Table.HeadCell>Field</Table.HeadCell>
                <Table.HeadCell>Type</Table.HeadCell>
                <Table.HeadCell>Description</Table.HeadCell>
            </Table.Head>
            <Table.Body>
                {fields.map((field, index) => (
                    // Field names can repeat within a schema (one per documented event shape).
                    // eslint-disable-next-line react/no-array-index-key
                    <Table.Row key={`${field.name}-${index}`}>
                        <Table.Cell>
                            <code>{field.name}</code>
                        </Table.Cell>
                        <Table.Cell>{field.type ?? ''}</Table.Cell>
                        <Table.Cell>{fieldDescription(field)}</Table.Cell>
                    </Table.Row>
                ))}
            </Table.Body>
        </Table>
    );
}

function InputDetail({ input }: { input: Row }): React.JSX.Element {
    const rows: Array<[string, React.ReactNode]> = DETAIL_ROWS.filter(([, key]) => text(input[key]) !== '').map(([label, key]) => {
        const value = text(input[key]);
        if (key === 'apiBaseUrl' && /^https?:\/\/[^{}\s]+$/.test(value)) {
            return [
                label,
                <Link to={value} openInNewContext>
                    {value}
                </Link>,
            ];
        }
        return [label, <Pre>{value}</Pre>];
    });
    rows.splice(2, 0, [
        'Splunk app base link',
        <Link to={text(input.baseLink)} openInNewContext>
            {text(input.baseLink)}
        </Link>,
    ]);
    const schema = Array.isArray(input.schema) ? input.schema.map(text) : [text(input.schema)].filter(Boolean);
    if (schema.length) rows.push(['Schema', schema.join(', ')]);
    const fields = (Array.isArray(input.fields) ? input.fields : []) as SchemaField[];
    const fieldsUnknown = text(input.schema) === 'To be confirmed';
    if (fieldsUnknown || fields.length === 0) {
        rows.push(['Fields', fieldsUnknown ? 'To be confirmed' : 'No individual fields documented in the schema']);
    }
    return (
        <div>
            <DefinitionList layout="auto" termWidth="200px">{renderDefinitionRows(rows)}</DefinitionList>
            {!fieldsUnknown && fields.length > 0 && (
                <Section>
                    <Heading level={3}>Fields ({fields.length})</Heading>
                    <FieldsTable fields={fields} />
                </Section>
            )}
        </div>
    );
}

function Inputs({ vendor, config }: { vendor: VendorData; config: VendorConfig }): React.JSX.Element {
    const groupName = (tag: unknown) => vendor.groups.find((g) => g.tag === tag)?.friendlyName ?? text(tag);
    const { noun } = config;
    const count = vendor.inputs.length;
    const groups = vendor.groups.length;
    const addOns = `${groups} Splunk-maintained ${config.name} add-on${groups === 1 ? '' : 's'}`;
    const intro =
        noun === 'input'
            ? `${count} inputs across ${addOns}. Each input is a distinct, separately-enabled data feed within its TA -- not every ${config.scope} will need every input. Select an input to see its details.`
            : `${count} ${noun}s across ${addOns}. Select a ${noun} to see its details, including the CIM fields it contributes (the Schema tab has the full per-field crosswalk).`;
    // (Upstream replaces its static note with these when the page loads.)
    const notes = config.inputNotes(count);
    const description = (row: Row) => {
        const own = text(row.description);
        return own === 'To be confirmed' && row.apiEndpointDescription ? text(row.apiEndpointDescription) : own;
    };
    const rows: Row[] = vendor.inputs.map((row) => ({ ...row, addon: groupName(row.tag) }));
    const columns: TableColumn<Row>[] = [
        { key: 'label', label: noun === 'input' ? 'Input' : 'Sourcetype', value: (r) => text(r.label) },
        { key: 'addon', label: 'Add-on', value: (r) => text(r.addon) },
    ];
    if (noun === 'input') {
        columns.push({ key: 'sourcetype', label: 'Sourcetype', value: (r) => text(r.sourcetype), render: (r) => <code>{text(r.sourcetype)}</code> });
    }
    columns.push({ key: 'description', label: 'Description', value: description, sortable: false });
    return (
        <div>
            <P>{intro}</P>
            {notes.map((note) => (
                <Note key={note}>{note}</Note>
            ))}
            <Groups>
                {vendor.groups.map((g) => (
                    <GroupCard key={g.tag} aria-labelledby={`addon-${g.tag}`}>
                        <Heading level={3} id={`addon-${g.tag}`}>
                            {g.friendlyName}
                        </Heading>
                        <Muted>
                            <code>{g.tag}</code> · {g.inputs.length} {noun}
                            {g.inputs.length === 1 ? '' : 's'}
                        </Muted>
                        <P>{g.description}</P>
                        <Link to={g.baseLink} openInNewContext>
                            {g.appName} on Splunkbase
                        </Link>
                    </GroupCard>
                ))}
            </Groups>
            <FilterableTable
                rows={rows}
                columns={columns}
                filters={filtersFor(rows, ['addon', 'inputCategory', 'apiFamily'])}
                caption={`${config.name} ${noun}s`}
                noun={`${noun}s`}
                exportFileName={`${config.name} ${noun}s`}
                exportColumns={columnsFor(vendor.inputs, ['key', 'tag']).map(({ label, value }) => ({ label, value }))}
                detail={{
                    title: (r) => text(r.label),
                    subtitle: (r) => `${text(r.appName)} (${text(r.tag)})`,
                    render: (r) => <InputDetail input={r} />,
                }}
            />
        </div>
    );
}

/** Microsoft's schema explorer rows: every field documented in the inputs' linked schemas. */
function schemaFieldRows(vendor: VendorData): Row[] {
    return vendor.inputs.flatMap((input) =>
        ((Array.isArray(input.fields) ? input.fields : []) as SchemaField[]).map((field) => ({
            app: text(input.tag),
            input: text(input.label),
            name: field.name,
            type: field.type ?? '',
            description: fieldDescription(field),
        }))
    );
}

/** AWS marks the Data Management app's permissions with a bare "y": show it as "Required". */
const permissionRows = (rows: Row[]) => rows.map((row) => (row.family === 'y' ? { ...row, family: 'Required' } : row));

function PermissionsView({ vendor, config }: { vendor: VendorData; config: VendorConfig }): React.JSX.Element {
    const section = vendor.text.permissions?.[0];
    if (!vendor.permissions?.length) {
        return (
            <div>
                {section?.intro && <P>{tidy(section.intro)}</P>}
                <Message type="info">
                    <P>{tidy(section?.notes[0] ?? `No ${config.name} permissions have been documented.`)}</P>
                </Message>
            </div>
        );
    }
    return (
        <div>
            <ViewIntro section={section} />
            <DataTable rows={permissionRows(vendor.permissions)} noun="permissions" caption={`${config.name} permissions`} filters={['app', 'family', 'service']} />
        </div>
    );
}

function CimView({ vendor, config }: { vendor: VendorData; config: VendorConfig }): React.JSX.Element {
    const [summary, mapping, extra] = vendor.text.cim ?? [];
    return (
        <div>
            <ViewIntro section={summary} />
            <DataTable rows={vendor.cimCoverage ?? []} noun="eventtypes" caption={`${config.name} CIM coverage`} filters={['sourcetype', 'cimDataModels', 'cimDataModel']} />
            {vendor.cimFieldMapping && (
                <Section aria-labelledby={`${config.id}-cim-mapping`}>
                    <Heading level={3} id={`${config.id}-cim-mapping`}>
                        {mapping?.title || 'CIM field mapping'}
                    </Heading>
                    <ViewIntro section={mapping} />
                    <DataTable
                        rows={vendor.cimFieldMapping}
                        noun="field mappings"
                        caption={`${config.name} CIM field mapping`}
                        filters={['sourcetype', 'cimDataModel', 'setVia']}
                    />
                </Section>
            )}
            {vendor.extraSourcetypes && (
                <Section aria-labelledby={`${config.id}-cim-extra`}>
                    <Heading level={3} id={`${config.id}-cim-extra`}>
                        {extra?.title || 'Other sourcetypes'}
                    </Heading>
                    <ViewIntro section={extra} />
                    <DataTable rows={vendor.extraSourcetypes} noun="sourcetypes" caption={`${config.name} other sourcetypes`} />
                </Section>
            )}
        </div>
    );
}

interface View {
    id: string;
    label: string;
    content: React.ReactNode;
}

/** `linkedQuery` pre-sets the schema table's search (a search result for a field). */
/** One input's tooltip in the tracker (upstream inputCoverageColumnTooltip and its per-vendor variants). */
function inputTooltip(input: Row): string {
    const schema = Array.isArray(input.schema) ? input.schema.join(', ') : text(input.schema);
    return [
        ['Splunk app ID', input.appId],
        ['Splunk app name', input.appName],
        ['Splunk app base link', input.baseLink],
        ['Input category', input.inputCategory],
        ['Input name', input.label],
        ['Content type', input.contentType],
        ['Entra ID type', input.entraIdType],
        ['Input type sub', input.inputTypeSub],
        ['Source', input.source],
        ['Collection method', input.collectionMethod],
        ['Sourcetype', input.sourcetype],
        ['Schema', schema],
    ]
        .filter(([, value]) => text(value))
        .map(([label, value]) => `${label}: ${text(value)}`)
        .join('\n');
}

const joinList = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items.join(''));

/** The Coverage tab: an editable tracker of which inputs each tenant, account or device has enabled. */
function Coverage({ vendor, config, inputsLabel }: { vendor: VendorData; config: VendorConfig; inputsLabel: string }): React.JSX.Element {
    const groups = vendor.groups.map((g) => ({
        tag: g.tag,
        inputs: vendor.inputs.filter((i) => i.tag === g.tag).map((i) => ({ key: text(i.key), label: text(i.label), tooltip: inputTooltip(i) })),
    }));
    const identity = vendor.trackerIdentity;
    const count = vendor.inputs.length;
    const total = identity.length + count;
    const perAddOn = joinList(groups.map((g) => `${g.inputs.length} for ${g.tag}`));
    const columnNote =
        config.noun === 'input'
            ? `${total} columns: ${identity.join(', ')} (free text) followed by one Y/N column per input -- ${perAddOn}.`
            : `${total} columns: ${identity.join(', ')} (free text) followed by one Y/N column per ${config.noun}.`;
    return (
        <div>
            <P>
                Editable {config.tracker.subject} enablement tracking against the {count} {config.tracker.inputs} listed under {inputsLabel}. Edits are
                saved in this browser automatically.
            </P>
            <CoverageTracker vendor={config.id} name={config.name} identity={identity} groups={groups} fileName={config.tracker.fileName} />
            <Note>
                {columnNote}
                {config.id === 'microsoft' &&
                    ' Azure Metrics appears under both Splunk_TA_microsoft-cloudservices and TA-MS-AAD as two distinct tracked columns. Exported/imported CSV headers use the full Input Name [TA] form to keep those two unambiguous.'}
            </Note>
        </div>
    );
}

function vendorViews(vendor: VendorData, config: VendorConfig, linkedQuery: string): View[] {
    const schemaRows = vendor.schema ?? schemaFieldRows(vendor);
    const inputsLabel = config.noun === 'input' ? 'Inputs' : 'Sourcetypes';
    const views: View[] = [
        { id: 'inputs', label: inputsLabel, content: <Inputs vendor={vendor} config={config} /> },
        { id: 'coverage', label: 'Coverage', content: <Coverage vendor={vendor} config={config} inputsLabel={inputsLabel} /> },
        {
            id: 'schema',
            label: 'Schema',
            content: (
                <div>
                    <ViewIntro section={vendor.text.schema?.[0]} />
                    <DataTable
                        rows={schemaRows}
                        noun="fields"
                        caption={`${config.name} schema fields`}
                        initialQuery={linkedQuery}
                        filters={['app', 'input', 'sourcetype', 'category', 'setVia', 'cimModel']}
                    />
                </div>
            ),
        },
        { id: 'permissions', label: 'Permissions', content: <PermissionsView vendor={vendor} config={config} /> },
    ];
    if (vendor.cimCoverage) views.push({ id: 'cim', label: 'CIM coverage', content: <CimView vendor={vendor} config={config} /> });
    if (vendor.resourceInputs) {
        views.push({
            id: 'resources',
            label: 'Resource input',
            content: (
                <div>
                    <ViewIntro section={vendor.text.resources?.[0]} />
                    <DataTable
                        rows={vendor.resourceInputs}
                        noun="resources"
                        caption={`${config.name} resource inputs`}
                        filters={['layer', 'uf', 'hec', 'eventHub', 'api']}
                    />
                </div>
            ),
        });
    }
    return views;
}

/**
 * Input coverage: the inputs each vendor's Splunk add-ons expose, with their
 * details, an editable coverage tracker, field schemas, required permissions
 * and CIM coverage.
 * `?vendor=microsoft|aws|zscaler|fortinet` and `?view=inputs|coverage|schema|permissions|cim|resources`
 * open a tab directly.
 */
function InputCoveragePage(): React.JSX.Element {
    const [searchParams, setSearchParams] = useSearchParams();
    const config = VENDORS.find((v) => v.id === searchParams.get('vendor')) ?? VENDORS[0];
    const linkedQuery = useLinkParam('q');
    const views = vendorViews(coverage[config.id], config, linkedQuery);
    const viewParam = searchParams.get('view') ?? '';
    const view = views.some((v) => v.id === viewParam) ? viewParam : 'inputs';

    const select = (next: { vendor?: string; view?: string }) => {
        const params = new URLSearchParams(searchParams);
        if (next.vendor !== undefined) {
            params.set('vendor', next.vendor);
            params.delete('view');
        }
        if (next.view !== undefined) {
            if (next.view === 'inputs') params.delete('view');
            else params.set('view', next.view);
        }
        if (params.get('vendor') === VENDORS[0].id) params.delete('vendor');
        params.delete('section');
        setSearchParams(params, { replace: true });
    };

    return (
        <StaticContentPage pageKey="inputCoverage" title="Input coverage" bodyFilter={() => false}>
            <TabLayout activePanelId={config.id} onChange={(_e, data) => select({ vendor: String(data.activePanelId) })}>
                {VENDORS.map((v) => (
                    <TabLayout.Panel key={v.id} label={v.label} panelId={v.id}>
                        {v.id === config.id && (
                            <TabLayout activePanelId={view} onChange={(_e, data) => select({ view: String(data.activePanelId) })}>
                                {views.map((item) => (
                                    <TabLayout.Panel key={item.id} label={item.label} panelId={item.id}>
                                        {item.content}
                                    </TabLayout.Panel>
                                ))}
                            </TabLayout>
                        )}
                    </TabLayout.Panel>
                ))}
            </TabLayout>
        </StaticContentPage>
    );
}

export default InputCoveragePage;
