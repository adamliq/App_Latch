import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import SizingCalculatorPage from './SizingCalculatorPage';

function renderPage() {
    return render(
        <MemoryRouter initialEntries={['/sizing-calculator']}>
            <SizingCalculatorPage />
        </MemoryRouter>
    );
}

describe('SizingCalculatorPage', () => {
    it('sizes the default on-premises deployment and switches to Splunk Cloud', async () => {
        const user = userEvent.setup();
        renderPage();
        const table = await screen.findByRole('table', { name: 'Sizing results' });
        expect(within(table).getAllByText('4.39 TB')).toHaveLength(2);
        expect(screen.getByText('Recommended indexer count: 1')).toBeInTheDocument();
        await user.click(screen.getByRole('radio', { name: 'Splunk Cloud Platform' }));
        expect(screen.queryByRole('heading', { name: 'Indexer clustering' })).not.toBeInTheDocument();
        expect(screen.getByText(/Daily ingest to licence/)).toBeInTheDocument();
    });

    it('holds the result while a field is invalid', async () => {
        const user = userEvent.setup();
        renderPage();
        await screen.findByRole('table', { name: 'Sizing results' });
        const ingest = screen.getByLabelText('Daily ingest volume (GB/day)');
        await user.clear(ingest);
        expect(screen.getByText(/1 field needs a valid value/)).toBeInTheDocument();
    });
});
