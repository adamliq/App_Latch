import React from 'react';

import FilterableTable from '../components/FilterableTable';
import type { TableColumn, TableFilter } from '../components/FilterableTable';
import { InternalLink } from '../components/RichContent';
import StaticContentPage from './StaticContentPage';
import questionsData from '../data/generated/cisa-questions.json';
import { resolveNodeReference } from '../services/taxonomyService';
import { useLinkParam } from '../routing/useLinkParam';

interface QuestionRow {
    Section: string;
    Subsection: string;
    Question: string;
    Taxonomy: string;
    'Onboarding Phase': string;
}

const questions = questionsData as QuestionRow[];

/** "TAX-03.02.01 Logging Pattern" -> the taxonomy code at the start, if it resolves to a record. */
function taxonomyCode(value: string): string | undefined {
    const [code] = value.split(' ');
    return resolveNodeReference(code)?.code;
}

const columns: TableColumn<QuestionRow>[] = [
    { key: 'section', label: 'Section', value: (row) => row.Section, width: 200 },
    { key: 'subsection', label: 'Subsection', value: (row) => row.Subsection, width: 180 },
    { key: 'question', label: 'Question', value: (row) => row.Question, sortable: false },
    {
        key: 'taxonomy',
        label: 'Taxonomy',
        value: (row) => row.Taxonomy,
        render: (row) => {
            const code = taxonomyCode(row.Taxonomy);
            return code ? <InternalLink to={`/taxonomy?code=${encodeURIComponent(code)}`}>{row.Taxonomy}</InternalLink> : row.Taxonomy;
        },
        width: 220,
    },
    { key: 'phase', label: 'Onboarding phase', value: (row) => row['Onboarding Phase'], width: 150 },
];

const filters: TableFilter<QuestionRow>[] = [
    { key: 'section', label: 'Section', values: (row) => row.Section },
    { key: 'phase', label: 'Onboarding phase', values: (row) => row['Onboarding Phase'] },
    { key: 'taxonomy', label: 'Taxonomy', values: (row) => row.Taxonomy },
];

/** CISA logging questions: every question from the CISA Logging Reference Architecture, mapped to the taxonomy. */
function CisaQuestionsPage(): React.JSX.Element {
    const linkedQuery = useLinkParam('q');
    return (
        <StaticContentPage
            pageKey="refQuestions"
            title="CISA logging questions"
            slots={{
                questionsTableBody: (
                    <FilterableTable
                        rows={questions}
                        columns={columns}
                        filters={filters}
                        initialQuery={linkedQuery}
                        caption="CISA logging reference architecture questions"
                        noun="questions"
                        searchPlaceholder="Search questions, sections and taxonomy"
                        exportFileName="cisa-logging-questions"
                    />
                ),
            }}
        />
    );
}

export default CisaQuestionsPage;
