import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import AssurancePage from './AssurancePage';
import HealthChecksPage from './HealthChecksPage';
import { assuranceOnboardingNodes, assuranceRecords } from '../services/assuranceService';

function renderApp(path = '/assurance') {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route path="/assurance" element={<AssurancePage />} />
                <Route path="/health" element={<HealthChecksPage />} />
            </Routes>
        </MemoryRouter>
    );
}

describe('AssurancePage', () => {
    it('shows the KPI summary, every operational source and the onboarding pipeline', async () => {
        renderApp();
        const kpis = await screen.findByRole('list', { name: 'Assurance summary' });
        expect(within(kpis).getAllByRole('listitem')).toHaveLength(6);
        expect(
            screen.getByText(`Showing ${assuranceRecords.length} of ${assuranceRecords.length} sources`)
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                `Showing ${Math.min(25, assuranceOnboardingNodes.length)} of ${assuranceOnboardingNodes.length} onboarding records`,
                { exact: false }
            )
        ).toBeInTheDocument();
    });

    it('opens a source profile and follows a health test link to its definition', async () => {
        const user = userEvent.setup();
        const record = assuranceRecords.find((r) => r.results.length > 0);
        if (!record) throw new Error('fixture data should include a tested source');
        renderApp();
        await screen.findByRole('list', { name: 'Assurance summary' });

        const row = screen.getByRole('cell', { name: new RegExp(`^${record.id}`) }).closest('tr');
        if (!row) throw new Error('row not found');
        await user.click(within(row as HTMLElement).getByRole('button', { name: /^Open profile/ }));

        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByRole('link', { name: 'Open in taxonomy' })).toHaveAttribute(
            'href',
            `#/taxonomy?code=${encodeURIComponent(record.component.code)}`
        );
        await user.click(within(dialog).getByRole('tab', { name: 'Health' }));
        const testId = String(record.results[0].fields['Test ID']);
        await user.click(within(dialog).getAllByRole('link', { name: testId })[0]);

        // The health checks page opens that test's details.
        const detail = await screen.findByRole('dialog');
        expect(within(detail).getByText(new RegExp(`^${testId} — `))).toBeInTheDocument();
    });
});
