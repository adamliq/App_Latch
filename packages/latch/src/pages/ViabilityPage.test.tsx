import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import ViabilityPage from './ViabilityPage';
import { allCalculatorQuestions, buildCalculatorResult, viabilityForm, withTypicalAnswers } from '../services/viabilityCalculator';
import { viabilityRecords } from '../services/viabilityService';

function renderPage() {
    return render(
        <MemoryRouter initialEntries={['/viability']}>
            <ViabilityPage />
        </MemoryRouter>
    );
}

describe('ViabilityPage', () => {
    it('lists the viability register with its summary', async () => {
        renderPage();
        const kpis = await screen.findByRole('list', { name: 'Viability register summary' });
        expect(within(kpis).getAllByRole('listitem')).toHaveLength(6);
        expect(screen.getByText(`Showing ${viabilityRecords.length} of ${viabilityRecords.length} viability records`)).toBeInTheDocument();
    });

    it('withholds the result until every question is answered, then calculates it', async () => {
        const user = userEvent.setup();
        renderPage();
        const result = await screen.findByRole('region', { name: 'Calculated viability' });
        expect(within(result).getByRole('heading', { name: 'Not calculated yet' })).toBeInTheDocument();
        expect(within(result).getByText(`0 of ${allCalculatorQuestions.length}`)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Export this assessment (CSV)' }));
        expect(screen.getByText(/Answer every question before exporting/)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Fill typical answers' }));
        const defaults = Object.fromEntries(viabilityForm.details.map((d) => [d.id, d.defaultValue]));
        const expected = buildCalculatorResult(withTypicalAnswers(defaults));
        expect(within(result).getByRole('heading', { level: 4, name: expected.decision })).toBeInTheDocument();
        expect(within(result).getByText(`${expected.baseScore}%`)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Clear answers' }));
        expect(within(result).getByRole('heading', { name: 'Not calculated yet' })).toBeInTheDocument();
    });
});
