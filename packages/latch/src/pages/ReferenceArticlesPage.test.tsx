import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import ReferenceArticlesPage from './ReferenceArticlesPage';
import { referenceArticles } from '../services/referenceArticleService';

function renderAt(path: string) {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route path="/reference" element={<ReferenceArticlesPage />} />
                <Route path="/reference/:slug" element={<ReferenceArticlesPage />} />
            </Routes>
        </MemoryRouter>
    );
}

describe('ReferenceArticlesPage', () => {
    it('lists every reference article, grouped by category', () => {
        renderAt('/reference');
        expect(screen.getByRole('heading', { level: 2, name: 'Reference articles' })).toBeInTheDocument();
        expect(screen.getByText(`Showing ${referenceArticles.length} of ${referenceArticles.length} articles.`)).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 3, name: /^Splunk platform configuration/ })).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 3, name: /^Detailed reference/ })).toBeInTheDocument();
    });

    it('filters the index by search text', async () => {
        const user = userEvent.setup();
        renderAt('/reference');
        await user.type(screen.getByRole('textbox', { name: 'Search reference articles' }), 'outputs.conf');
        expect(screen.getByText('Forwarder Outputs Configuration')).toBeInTheDocument();
        expect(screen.queryByText('Event Context Completeness Score (ECCS)')).not.toBeInTheDocument();
    });

    it('loads an article with its sections and an on-this-page menu', async () => {
        renderAt('/reference/datetime-parse');
        expect(await screen.findByRole('heading', { level: 2, name: 'Datetime Parse' })).toBeInTheDocument();
        expect(await screen.findByRole('heading', { level: 3, name: 'Splunk timestamp parsing settings' })).toBeInTheDocument();
        const toc = screen.getByRole('navigation', { name: 'On this page' });
        expect(within(toc).getByRole('link', { name: 'Settings' })).toHaveAttribute(
            'href',
            '#/reference/datetime-parse?section=datetime-parse-settings'
        );
        expect(screen.getByRole('link', { name: 'Reference articles' })).toHaveAttribute('href', '#/reference');
    });

    it('explains when an article does not exist', () => {
        renderAt('/reference/not-a-real-article');
        expect(screen.getByRole('heading', { level: 2, name: 'Article not found' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Browse all reference articles' })).toBeInTheDocument();
    });
});
