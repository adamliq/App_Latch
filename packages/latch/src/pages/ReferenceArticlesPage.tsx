import React, { useMemo, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import styled from 'styled-components';
import AnchorMenu from '@splunk/react-ui/AnchorMenu';
import Card from '@splunk/react-ui/Card';
import CardLayout from '@splunk/react-ui/CardLayout';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Heading from '@splunk/react-ui/Heading';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';
import Select from '@splunk/react-ui/Select';
import Text from '@splunk/react-ui/Text';
import { variables, mixins } from '@splunk/themes';

import PageHeader from '../components/PageHeader';
import PageLoadingFallback from '../components/PageLoadingFallback';
import RichContent, { InternalLink, sectionHref, useScrollToSection } from '../components/RichContent';
import { useAsyncResource } from '../hooks/useAsyncResource';
import {
    articleCategory,
    articleSearchText,
    compareCategories,
    findReferenceArticle,
    loadReferenceArticle,
    referenceArticles,
} from '../services/referenceArticleService';
import type { ReferenceArticle } from '../types/richContent';
import { mutedText } from '../theme';

const Toolbar = styled.div`
    display: flex;
    gap: ${variables.spacingMedium};
    flex-wrap: wrap;
    margin-bottom: ${variables.spacingMedium};

    > * {
        min-width: 240px;
    }
`;

const Muted = styled.p`
    ${mixins.typography('smallBody')};
    color: ${mutedText};
    margin: 0;
`;

const ArticleLayout = styled.div`
    display: flex;
    gap: ${variables.spacingXLarge};
    align-items: flex-start;

    @media (max-width: 1100px) {
        flex-direction: column-reverse;
    }
`;

const ArticleBody = styled.div`
    flex: 1 1 auto;
    min-width: 0;
`;

const ArticleToc = styled.aside`
    flex: 0 0 240px;
    position: sticky;
    top: 0;
    max-height: calc(100vh - 200px);
    overflow-y: auto;

    @media (max-width: 1100px) {
        position: static;
        max-height: none;
        flex-basis: auto;
    }
`;

const Breadcrumb = styled.div`
    ${mixins.typography('smallBody')};
    margin-bottom: ${variables.spacingSmall};
`;

const CATEGORY_ALL = '';

function ArticleIndex(): React.JSX.Element {
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState(CATEGORY_ALL);

    const categories = useMemo(
        () => [...new Set(referenceArticles.map(articleCategory))].sort(compareCategories),
        []
    );

    const grouped = useMemo(() => {
        const needle = query.trim().toLowerCase();
        const matches = referenceArticles.filter(
            (article) =>
                (!category || articleCategory(article) === category) &&
                (!needle || articleSearchText(article).includes(needle))
        );
        const groups = new Map<string, typeof matches>();
        matches.forEach((article) => {
            const name = articleCategory(article);
            groups.set(name, [...(groups.get(name) ?? []), article]);
        });
        return [...groups.entries()].sort(([a], [b]) => compareCategories(a, b));
    }, [query, category]);

    const total = grouped.reduce((sum, [, list]) => sum + list.length, 0);

    return (
        <div>
            <PageHeader
                eyebrow="Framework reference"
                title="Reference articles"
                summary={
                    'Detailed reference articles explaining how each LATCH score and method works, plus ' +
                    'stanza-by-stanza references for the Splunk .conf files used when onboarding data.'
                }
            />
            <Toolbar>
                <ControlGroup label="Search reference articles" labelPosition="left" hideLabel>
                    <Text
                        placeholder="Search titles, summaries and sections"
                        value={query}
                        onChange={(_event, data) => setQuery(data.value)}
                        canClear
                    />
                </ControlGroup>
                <ControlGroup label="Filter by category" labelPosition="left" hideLabel>
                    <Select value={category} onChange={(_event, data) => setCategory(String(data.value))}>
                        <Select.Option label="All categories" value={CATEGORY_ALL} />
                        {categories.map((name) => (
                            <Select.Option key={name} label={name} value={name} />
                        ))}
                    </Select>
                </ControlGroup>
            </Toolbar>
            <P aria-live="polite">
                Showing {total} of {referenceArticles.length} articles.
            </P>
            {total === 0 ? (
                <Message type="info">
                    <P>No reference articles match the current search.</P>
                </Message>
            ) : (
                grouped.map(([name, articles]) => (
                    <section key={name} aria-labelledby={`ref-group-${name.replace(/\W+/g, '-')}`}>
                        <Heading level={3} id={`ref-group-${name.replace(/\W+/g, '-')}`}>
                            {name} ({articles.length})
                        </Heading>
                        <CardLayout cardMinWidth={280} gutterSize={16} wrapCards>
                            {articles.map((article) => (
                                <Card key={article.slug}>
                                    <Card.Header title={article.title} />
                                    <Card.Body>
                                        <Muted>{article.summary}</Muted>
                                    </Card.Body>
                                    <Card.Footer>
                                        <InternalLink to={`/reference/${article.slug}`}>
                                            Read article
                                            <ScreenReaderContent>: {article.title}</ScreenReaderContent>
                                        </InternalLink>
                                    </Card.Footer>
                                </Card>
                            ))}
                        </CardLayout>
                    </section>
                ))
            )}
        </div>
    );
}

function ArticleView({ slug }: { slug: string }): React.JSX.Element {
    const summary = findReferenceArticle(slug);
    const resource = useAsyncResource<ReferenceArticle>(slug, loadReferenceArticle);
    const location = useLocation();
    const navigate = useNavigate();
    useScrollToSection(resource.status === 'ready');

    if (!summary) {
        return (
            <div>
                <PageHeader title="Article not found" />
                <Message type="warning">
                    <P>
                        There is no reference article called &quot;{slug}&quot;.{' '}
                        <InternalLink to="/reference">Browse all reference articles</InternalLink>.
                    </P>
                </Message>
            </div>
        );
    }

    const activeSection = new URLSearchParams(location.search).get('section') ?? undefined;
    const breadcrumb = (
        <Breadcrumb>
            <InternalLink to="/reference">Reference articles</InternalLink> / {articleCategory(summary)}
        </Breadcrumb>
    );

    if (resource.status === 'loading') {
        return (
            <div>
                {breadcrumb}
                <PageHeader title={summary.title} />
                <PageLoadingFallback />
            </div>
        );
    }
    if (resource.status === 'error') {
        return (
            <div>
                {breadcrumb}
                <PageHeader title={summary.title} />
                <Message type="error">
                    <P>This article could not be loaded. Try reloading the page.</P>
                </Message>
            </div>
        );
    }

    const article = resource.value;
    const path = `/reference/${slug}`;
    return (
        <div>
            {breadcrumb}
            <PageHeader eyebrow={articleCategory(summary)} title={article.title} summary={article.summary} />
            <ArticleLayout>
                <ArticleBody>
                    <RichContent nodes={article.body} />
                </ArticleBody>
                {article.toc.length > 0 && (
                    <ArticleToc>
                        <AnchorMenu label="On this page" activeItemId={activeSection}>
                            {article.toc.map((entry) => (
                                <AnchorMenu.Item
                                    key={entry.id}
                                    itemId={entry.id}
                                    label={entry.label}
                                    to={sectionHref(path, entry.id)}
                                    onClick={(event: React.MouseEvent) => {
                                        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
                                        event.preventDefault();
                                        navigate({ pathname: path, search: `?section=${encodeURIComponent(entry.id)}` });
                                    }}
                                />
                            ))}
                        </AnchorMenu>
                    </ArticleToc>
                )}
            </ArticleLayout>
        </div>
    );
}

/** Reference articles: the index at /reference and each article at /reference/:slug. */
function ReferenceArticlesPage(): React.JSX.Element {
    const { slug } = useParams();
    return slug ? <ArticleView slug={slug} /> : <ArticleIndex />;
}

export default ReferenceArticlesPage;
