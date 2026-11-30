import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import Card from '@splunk/react-ui/Card';
import CardLayout from '@splunk/react-ui/CardLayout';
import Heading from '@splunk/react-ui/Heading';
import List from '@splunk/react-ui/List';
import P from '@splunk/react-ui/Paragraph';
import { mixins, variables } from '@splunk/themes';

import ApiRequestBuilder from '../components/ApiRequestBuilder';
import FilterableTable from '../components/FilterableTable';
import type { FilterState, TableColumn, TableFilter } from '../components/FilterableTable';
import PageHeader from '../components/PageHeader';
import { InternalLink } from '../components/RichContent';
import {
    API_AVAILABILITY_LABELS,
    API_AVAILABILITY_ORDER,
    API_METHOD_ORDER,
    apiAtlas,
    apiBaseUrls,
    apiEndpointRefs,
    apiFullUrls,
    apiProductName,
    confFilesForEndpoint,
    orderedMethods,
    requiredCapabilities,
} from '../services/splunkApiService';
import type { ApiEndpoint } from '../services/splunkApiService';
import { confArticleSlug } from '../services/referenceArticleService';
import { mutedText } from '../theme';
import { useLinkParam } from '../routing/useLinkParam';

const { endpoints } = apiAtlas;
const productKeys = Object.keys(apiAtlas.components);

const Mono = styled.code`
    ${mixins.typography('monoSmallBody')};
    display: block;
    word-break: break-all;
`;

const Muted = styled.span`
    ${mixins.typography('smallBody')};
    color: ${mutedText};
    display: block;
`;

const Pill = styled.span`
    display: inline-block;
    ${mixins.typography('monoSmallBody')};
    border: 1px solid ${variables.borderColor};
    border-radius: 999px;
    padding: 0 ${variables.spacingSmall};
    margin: 0 ${variables.spacingXSmall} ${variables.spacingXSmall} 0;
`;

const XrefLine = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingXSmall} ${variables.spacingSmall};
    align-items: baseline;
    margin-top: ${variables.spacingXSmall};
    ${mixins.typography('smallBody')};
`;

const Details = styled.details`
    ${mixins.typography('smallBody')};
    margin-top: ${variables.spacingXSmall};

    summary {
        cursor: pointer;
        color: ${variables.contentColorLink};
    }
`;

const ProductCardBody = styled.div`
    ${mixins.typography('smallBody')};

    code {
        ${mixins.typography('monoSmallBody')};
        display: block;
        word-break: break-all;
    }
`;

function capabilityLinks(expression: string): React.ReactNode[] {
    return expression.split(/([a-z][a-z0-9_]*)/g).map((part, index) => {
        if (!/^[a-z][a-z0-9_]*$/.test(part) || part === 'and' || part === 'or') {
            // eslint-disable-next-line react/no-array-index-key
            return <React.Fragment key={index}>{part}</React.Fragment>;
        }
        return (
            // eslint-disable-next-line react/no-array-index-key
            <InternalLink key={index} to={`/roles?capability=${encodeURIComponent(part)}`}>
                {part}
            </InternalLink>
        );
    });
}

function EndpointCrossReferences({ endpoint }: { endpoint: ApiEndpoint }): React.JSX.Element | null {
    const rules = requiredCapabilities(endpoint);
    const confs = confFilesForEndpoint(endpoint)
        .map((file) => ({ file, slug: confArticleSlug(file) }))
        .filter((entry): entry is { file: string; slug: string } => Boolean(entry.slug));
    if (rules.length === 0 && confs.length === 0) return null;
    return (
        <XrefLine>
            {rules.length > 0 && <Muted as="span">Requires</Muted>}
            {rules.map((rule) => (
                <span key={`${rule.path}|${rule.methods}|${rule.requires}`}>
                    {rule.path ? `${rule.path}: ` : ''}
                    {rule.methods ? `${rule.methods} ` : ''}
                    {capabilityLinks(rule.requires)}
                </span>
            ))}
            {confs.length > 0 && <Muted as="span">Config</Muted>}
            {confs.map(({ file, slug }) => (
                <InternalLink key={file} to={`/reference/${slug}`}>
                    {file}
                </InternalLink>
            ))}
        </XrefLine>
    );
}

const columns: TableColumn<ApiEndpoint>[] = [
    {
        key: 'endpoint',
        label: 'Endpoint',
        value: (e) => apiEndpointRefs(e).join(' · '),
        render: (e) => {
            const urls = apiFullUrls(e);
            return (
                <div>
                    {apiEndpointRefs(e).map((ref) => (
                        <Mono key={ref}>{ref}</Mono>
                    ))}
                    {e.paths ? (
                        <Details>
                            <summary>Full URL{urls.length === 1 ? '' : 's'}</summary>
                            <List>
                                {urls.map((url) => (
                                    <List.Item key={url}>
                                        <Mono as="span">{url}</Mono>
                                    </List.Item>
                                ))}
                            </List>
                        </Details>
                    ) : (
                        <Details>
                            <summary>Where&apos;s the URL?</summary>
                            <P>
                                {apiAtlas.components[e.component]?.notes ||
                                    "Operation IDs aren't URLs; look the path up in the product's OpenAPI spec."}
                            </P>
                        </Details>
                    )}
                </div>
            );
        },
    },
    {
        key: 'methods',
        label: 'Methods',
        value: (e) => orderedMethods(e).join(' '),
        sortValue: (e) => Math.min(...e.methods.map((m) => (API_METHOD_ORDER.indexOf(m) + 1 || 99))) * 10 + e.methods.length,
        render: (e) => orderedMethods(e).map((m) => <Pill key={m}>{m}</Pill>),
        width: 120,
    },
    {
        key: 'description',
        label: 'Description',
        value: (e) => e.description,
        render: (e) => (
            <div>
                {e.description}
                <EndpointCrossReferences endpoint={e} />
            </div>
        ),
    },
    {
        key: 'product',
        label: 'Product',
        value: (e) => apiAtlas.components[e.component]?.name || e.component,
        sortValue: (e) => `${apiProductName(e.component)}|${e.group}`,
        render: (e) => (
            <div>
                {apiProductName(e.component)}
                <Muted>{e.group}</Muted>
            </div>
        ),
    },
    {
        key: 'availability',
        label: 'Works on',
        value: (e) => API_AVAILABILITY_LABELS[e.availability] || e.availability,
        sortValue: (e) => API_AVAILABILITY_ORDER.indexOf(e.availability),
        width: 140,
    },
];

const filters: TableFilter<ApiEndpoint>[] = [
    { key: 'product', label: 'Product', values: (e) => e.component, options: productKeys, optionLabel: apiProductName },
    { key: 'group', label: 'Group', values: (e) => e.group, options: [...new Set(endpoints.map((e) => e.group))] },
    { key: 'method', label: 'Method', values: (e) => e.methods, options: API_METHOD_ORDER },
    {
        key: 'availability',
        label: 'Works on',
        values: (e) => e.availability,
        options: API_AVAILABILITY_ORDER,
        optionLabel: (value) => API_AVAILABILITY_LABELS[value as keyof typeof API_AVAILABILITY_LABELS] ?? value,
    },
];

/** REST API: the Splunk REST endpoint atlas with a request builder. */
function RestApiPage(): React.JSX.Element {
    const [searchParams] = useSearchParams();
    const linkedQuery = useLinkParam('q');
    const [filterState, setFilterState] = useState<FilterState>(() => ({
        product: searchParams.get('product') ?? '',
    }));
    const expanded = endpoints.filter((e) => e.paths_as_listed);
    const count = (key: string) => endpoints.filter((e) => e.component === key).length;

    return (
        <div>
            <PageHeader
                eyebrow="Splunk REST API"
                title="REST API"
                summary={`${endpoints.length} REST endpoints across ${productKeys.length} Splunk products -- core splunkd, the deployment server, DB Connect, HEC, Splunk Cloud ACS, Enterprise Security / Mission Control and SOAR -- with the methods each accepts, where each one works, and a request builder for each.`}
            />
            <Heading level={3}>Products</Heading>
            <P>Select a product to show only its endpoints; select it again to show all.</P>
            <CardLayout cardMinWidth={260} gutterSize={12} wrapCards>
                {productKeys.map((key) => {
                    const component = apiAtlas.components[key];
                    const { bases, cloud, cloudNote } = apiBaseUrls(key);
                    const selected = filterState.product === key;
                    return (
                        <Card
                            key={key}
                            selected={selected}
                            onClick={() => setFilterState({ ...filterState, product: selected ? '' : key, group: '' })}
                            aria-label={`${selected ? 'Show all endpoints' : `Show ${component.name} endpoints`} (${count(key)})`}
                        >
                            <Card.Header title={component.name} subtitle={`${count(key)} endpoints`} />
                            <Card.Body>
                                <ProductCardBody>
                                    {bases.map((base) => (
                                        <code key={base}>{base}</code>
                                    ))}
                                    {cloud && <code>{cloud}</code>}
                                    {cloudNote && <Muted>Cloud: {cloudNote}</Muted>}
                                    <Muted>Auth: {(component.auth || []).join(' · ')}</Muted>
                                    {component.version && <Muted>{component.version}</Muted>}
                                </ProductCardBody>
                            </Card.Body>
                        </Card>
                    );
                })}
            </CardLayout>
            <Heading level={3}>Endpoints</Heading>
            <FilterableTable
                rows={endpoints}
                columns={columns}
                filters={filters}
                initialQuery={linkedQuery}
                filterState={filterState}
                onFiltersChange={setFilterState}
                caption="Splunk REST endpoints"
                noun="endpoints"
                searchPlaceholder="Search paths, descriptions and products"
                searchText={(e) =>
                    [...apiEndpointRefs(e), e.description, e.group, e.component_name, apiProductName(e.component)].join(' ')
                }
                exportFileName="splunk-api-endpoints"
                detail={{
                    buttonLabel: 'Build request',
                    available: (e) => Boolean(e.paths && e.paths.length),
                    title: (e) => (e.paths ?? [])[0] ?? e.description,
                    subtitle: (e) => `${apiProductName(e.component)} · ${e.group} -- ${e.description}`,
                    render: (e) => <ApiRequestBuilder endpoint={e} />,
                }}
            />
            <Details>
                <summary>About this data</summary>
                <P>
                    <strong>Source:</strong> {apiAtlas.title}, generated {apiAtlas.generated}.
                </P>
                <P>
                    <strong>Works on:</strong>
                </P>
                <List>
                    {API_AVAILABILITY_ORDER.map((key) => (
                        <List.Item key={key}>
                            <strong>{API_AVAILABILITY_LABELS[key]}</strong> -- {apiAtlas.availability_legend[key]}
                        </List.Item>
                    ))}
                </List>
                <P>
                    <strong>Paths</strong> are relative to each product&apos;s base URL, shown on its card and under
                    &quot;Full URL&quot; on each row. The ES 8 and Mission Control v1 rows list official operation IDs
                    rather than paths.
                </P>
                {expanded.length > 0 && (
                    <>
                        <P>
                            <strong>Expanded short-form paths:</strong> {expanded.length} rows in the source listed later
                            paths as shorthand for part of the first one. They&apos;re expanded to full paths here:
                        </P>
                        <List>
                            {expanded.map((e) => (
                                <List.Item key={(e.paths ?? []).join('|')}>
                                    <code>{(e.paths_as_listed ?? []).join(' · ')}</code> &rarr;{' '}
                                    <code>{(e.paths ?? []).join(' · ')}</code>
                                </List.Item>
                            ))}
                        </List>
                    </>
                )}
            </Details>
        </div>
    );
}

export default RestApiPage;
