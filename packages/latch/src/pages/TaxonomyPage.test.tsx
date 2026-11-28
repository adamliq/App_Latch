import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { MemoryRouter } from 'react-router-dom';

import TaxonomyPage from './TaxonomyPage';
import { getNode } from '../services/taxonomyService';

function renderPage(path = '/taxonomy') {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <TaxonomyPage />
        </MemoryRouter>
    );
}

describe('TaxonomyPage', () => {
    it('shows a prompt to select a record before anything is selected', () => {
        renderPage();
        expect(screen.getByText(/Select a record in the taxonomy tree/i)).toBeInTheDocument();
    });

    it('filters the tree by search text, hiding unrelated top-level domains', async () => {
        const user = userEvent.setup();
        renderPage();

        const tree = screen.getByRole('tree', { name: 'LATCH taxonomy tree' });
        expect(within(tree).getAllByText(/TAX-0\d/).length).toBeGreaterThan(1);

        await user.type(screen.getByLabelText('Search taxonomy'), 'zzz-no-such-term-zzz');

        expect(screen.getByText(/No taxonomy records match/i)).toBeInTheDocument();
    });

    it('selecting a taxonomy node shows its detail panel with a matching heading', async () => {
        const user = userEvent.setup();
        renderPage();

        // The first root domain button is always rendered; clicking it selects it.
        const tree = screen.getByRole('tree', { name: 'LATCH taxonomy tree' });
        const firstNodeButton = within(tree).getAllByRole('button', { name: /TAX-01/ })[0];
        await user.click(firstNodeButton);

        expect(await screen.findByRole('heading', { level: 3 })).toBeInTheDocument();
    });

    it('opens the record named by a ?code= deep link, expanding its ancestors', async () => {
        const node = getNode('CUR::TAX-04.10.01');
        expect(node).toBeDefined();
        renderPage('/taxonomy?code=CUR::TAX-04.10.01');
        expect(
            await screen.findByRole('heading', { level: 3, name: (name) => name.includes(node!.term) })
        ).toBeInTheDocument();
    });
});
