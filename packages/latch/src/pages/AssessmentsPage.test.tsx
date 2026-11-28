import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import AssessmentsPage from './AssessmentsPage';

function renderAt(path: string) {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route path="/assessments" element={<AssessmentsPage />} />
                <Route path="/assessments/:id" element={<AssessmentsPage />} />
            </Routes>
        </MemoryRouter>
    );
}

describe('AssessmentsPage', () => {
    it('shows the hub with links to the calculators', async () => {
        renderAt('/assessments');
        expect(await screen.findByRole('heading', { level: 2, name: 'Assessment hub' })).toBeInTheDocument();
        expect(screen.getAllByRole('link').some((a) => a.getAttribute('href') === '#/assessments/cdc')).toBe(true);
    });

    it('calculates context dimension coverage from pasted events', async () => {
        const user = userEvent.setup();
        renderAt('/assessments/cdc');
        expect(await screen.findByRole('heading', { level: 2, name: 'Context Dimension Coverage (CDC)' })).toBeInTheDocument();
        const events = screen.getByLabelText('Events — one per line');
        await user.click(events);
        await user.paste('7\n1,1,1,1,1,0,1\nwhen, who');
        const result = screen.getByRole('list', { name: 'CDC result' });
        expect(within(result).getByText('71.4%')).toBeInTheDocument();
        expect(screen.getByText('Acceptable')).toBeInTheDocument();
    });

    it('scores a quality assessment once all six criteria are scored', async () => {
        renderAt('/assessments/timestamp-quality');
        expect(await screen.findByRole('heading', { level: 2, name: 'Timestamp Quality Assessment' })).toBeInTheDocument();
        expect(screen.getByText('Incomplete')).toBeInTheDocument();
        expect(screen.getByText('0 / 24')).toBeInTheDocument();
    });

    it('shows not found for an unknown calculator', async () => {
        renderAt('/assessments/nope');
        expect(await screen.findByRole('heading', { name: /not found/i })).toBeInTheDocument();
    });
});
