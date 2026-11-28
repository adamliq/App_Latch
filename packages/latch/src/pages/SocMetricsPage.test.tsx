import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import SocMetricsPage from './SocMetricsPage';
import metrics from '../data/generated/soc-metrics.json';

function renderPage() {
    return render(
        <MemoryRouter>
            <SocMetricsPage />
        </MemoryRouter>
    );
}

describe('SocMetricsPage', () => {
    it('shows all metrics in the table', async () => {
        renderPage();
        expect(await screen.findByText(`Showing ${metrics.length} of ${metrics.length} metrics`)).toBeInTheDocument();
    });

    it('drills from a pivot count into the filtered table', async () => {
        const user = userEvent.setup();
        renderPage();
        await user.click(await screen.findByRole('tab', { name: 'Pivot explorer' }));

        const family = metrics[0]['Top-Level Capability Family'];
        const expected = metrics.filter((m) => m['Top-Level Capability Family'] === family).length;
        await user.click(screen.getByRole('button', { name: `${family}, all: ${expected} metrics` }));

        expect(await screen.findByText(`Showing ${expected} of ${metrics.length} metrics`)).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: 'Metrics table' })).toHaveAttribute('aria-selected', 'true');
    });

    it('shows how a metric is calculated in its detail dialog', async () => {
        const user = userEvent.setup();
        renderPage();
        const [firstDetails] = await screen.findAllByRole('button', { name: /^View details: / });
        await user.click(firstDetails);
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('How to calculate')).toBeInTheDocument();
    });
});
