import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';

import GlobalSearch from './GlobalSearch';
import LoggingPatternsPage from '../pages/LoggingPatternsPage';
import LifecyclePage from '../pages/LifecyclePage';
import StaticContentPage from '../pages/StaticContentPage';

let location = '';
function LocationProbe(): null {
    const current = useLocation();
    location = current.pathname + current.search;
    return null;
}

describe('GlobalSearch', () => {
    it('finds records across the app and opens the chosen one', async () => {
        const user = userEvent.setup();
        render(
            <MemoryRouter initialEntries={['/']}>
                <GlobalSearch />
                <main id="main-content" tabIndex={-1} />
                <LocationProbe />
            </MemoryRouter>
        );
        const input = screen.getByRole('combobox', { name: 'Search across the app' });
        await user.click(input);
        await user.type(input, 'collection hop');
        const options = await screen.findAllByRole('option', { name: /^Collection Hop/ }, { timeout: 10000 });
        const listbox = screen.getByRole('listbox');
        expect(within(listbox).getByText('Concepts & definitions')).toBeInTheDocument();
        expect(within(listbox).getByText('Onboard taxonomy')).toBeInTheDocument();
        // The match in the concepts group (the taxonomy has a term of the same name).
        const concept = options.find((option) => option.getAttribute('data-test-value')?.startsWith('concepts:')) as HTMLElement;
        await user.click(concept);
        await waitFor(() => expect(location).toBe('/concepts?q=Collection+Hop'));
    }, 20000);

    it('focuses from anywhere with Ctrl+K', async () => {
        const user = userEvent.setup();
        render(
            <MemoryRouter>
                <GlobalSearch />
            </MemoryRouter>
        );
        await user.keyboard('{Control>}k{/Control}');
        expect(screen.getByRole('combobox', { name: 'Search across the app' })).toHaveFocus();
    });
});

describe('pages opened from a search result', () => {
    it('pre-fills a page’s search from ?q=', async () => {
        render(
            <MemoryRouter initialEntries={['/patterns?q=LP-001-SC']}>
                <LoggingPatternsPage />
            </MemoryRouter>
        );
        expect(await screen.findByDisplayValue('LP-001-SC')).toBeInTheDocument();
    });

    it('selects a lifecycle domain from ?item=', async () => {
        render(
            <MemoryRouter initialEntries={['/log-assessment-lifecycle?item=domain:5']}>
                <LifecyclePage />
            </MemoryRouter>
        );
        const aside = await screen.findByRole('complementary', { name: 'Selected item' });
        expect(within(aside).getByRole('heading', { name: 'Event Boundary Analysis' })).toBeInTheDocument();
    });

    it('marks the reference card named by ?highlight=', async () => {
        render(
            <MemoryRouter initialEntries={['/assessment-methodologies?highlight=Log%20Onboarding%20Viability']}>
                <main id="main-content">
                    <StaticContentPage pageKey="refAssessmentMethods" />
                </main>
            </MemoryRouter>
        );
        const heading = await screen.findByRole('heading', { name: 'Log Onboarding Viability' });
        await waitFor(() => expect(heading.closest('.rc-highlight')).not.toBeNull());
    });
});
