import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import LifecyclePage from './LifecyclePage';

function renderPage() {
    return render(
        <MemoryRouter initialEntries={['/log-assessment-lifecycle']}>
            <LifecyclePage />
        </MemoryRouter>
    );
}

describe('LifecyclePage', () => {
    it('explains the selected layer and switches to a domain', async () => {
        const user = userEvent.setup();
        renderPage();
        const aside = await screen.findByRole('complementary', { name: 'Selected item' });
        expect(within(aside).getByRole('heading', { name: 'Log Assessment Framework' })).toBeInTheDocument();
        await user.click(screen.getAllByRole('button', { name: /5 · Event Boundary Analysis/ })[0]);
        expect(within(aside).getByRole('heading', { name: 'Event Boundary Analysis' })).toBeInTheDocument();
        expect(within(aside).getByRole('link', { name: 'Line Breaking' })).toHaveAttribute('href', '#/reference/line-break');
    });

    it('steps through how the framework works', async () => {
        const user = userEvent.setup();
        renderPage();
        await user.click(await screen.findByRole('button', { name: 'How it works' }));
        const aside = screen.getByRole('complementary', { name: 'Selected item' });
        expect(within(aside).getByText(/step 1 of 5/)).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Next step' }));
        expect(within(aside).getByText(/step 2 of 5/)).toBeInTheDocument();
    });

    it('finds terms', async () => {
        const user = userEvent.setup();
        renderPage();
        await user.type(await screen.findByRole('textbox', { name: 'Find a term' }), 'multiline');
        expect(screen.getByText(/^\d+ match(es)?$/)).toBeInTheDocument();
    });
});
