import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import PatternAdvisorPage from './PatternAdvisorPage';
import { DEFAULT_ANSWERS, recommend } from '../services/advisorService';

function renderPage() {
    return render(
        <MemoryRouter initialEntries={['/pattern-advisor']}>
            <PatternAdvisorPage />
        </MemoryRouter>
    );
}

describe('PatternAdvisorPage', () => {
    it('recommends a pattern for the answers', async () => {
        const user = userEvent.setup();
        renderPage();
        expect(await screen.findByText('Ready to assess')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Suggest pattern' }));
        const expected = recommend(DEFAULT_ANSWERS);
        const result = screen.getByRole('region', { name: expected.primary.pattern.name });
        expect(within(result).getByRole('progressbar', { name: 'Recommendation confidence' })).toHaveAttribute(
            'aria-valuenow',
            String(expected.confidence)
        );
        expect(within(result).getByText(`Recommendation confidence ${expected.confidence}%`)).toBeInTheDocument();
        expect(within(result).getByRole('heading', { name: 'Closest alternatives' })).toBeInTheDocument();
    });

    it('compares two patterns', async () => {
        const user = userEvent.setup();
        renderPage();
        await user.click(await screen.findByRole('button', { name: 'Compare' }));
        expect(screen.getByText(/Select at least two patterns/)).toBeInTheDocument();
    });
});
