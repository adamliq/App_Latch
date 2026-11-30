import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import RolesPage from './RolesPage';
import { roleRows } from '../services/rolesService';

function renderPage(path = '/roles') {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <RolesPage />
        </MemoryRouter>
    );
}

describe('RolesPage', () => {
    it('lists every role/capability assignment', async () => {
        renderPage();
        expect(await screen.findByText(`Showing ${roleRows.length} of ${roleRows.length} assignments`)).toBeInTheDocument();
    });

    it('filters to one capability from a ?capability= deep link', async () => {
        renderPage('/roles?capability=schedule_search');
        const expected = roleRows.filter((row) => row.Capability === 'schedule_search').length;
        expect(await screen.findByText(`Showing ${expected} of ${roleRows.length} assignments`)).toBeInTheDocument();
    });

    it('audits the example authorize.conf and can compare an audited role', async () => {
        const user = userEvent.setup();
        renderPage();
        await user.click(await screen.findByRole('tab', { name: 'Audit authorize.conf' }));
        await user.click(screen.getByRole('button', { name: 'Load example' }));

        expect(screen.getByRole('heading', { level: 4, name: 'role_secops_analyst' })).toBeInTheDocument();
        expect(screen.getByText(/did you mean/)).toBeInTheDocument();

        const card = screen.getByRole('article', { name: 'role_legacy_ops' });
        expect(within(card).getByText(/isn't defined in this file/)).toBeInTheDocument();

        const analystCard = screen.getByRole('article', { name: 'role_secops_analyst' });
        await user.click(within(analystCard).getByRole('button', { name: /^Compare with / }));
        expect(screen.getByRole('tab', { name: 'Compare two roles' })).toHaveAttribute('aria-selected', 'true');
        expect(screen.getByRole('columnheader', { name: /A: secops_analyst \(your authorize\.conf\)/ })).toBeInTheDocument();
    });

    it('opens an audited role in the builder with a generated stanza', async () => {
        const user = userEvent.setup();
        renderPage();
        await user.click(await screen.findByRole('tab', { name: 'Audit authorize.conf' }));
        await user.click(screen.getByRole('button', { name: 'Load example' }));
        const card = screen.getByRole('article', { name: 'role_secops_analyst' });
        await user.click(within(card).getByRole('button', { name: 'Edit in role builder' }));

        const stanza = screen.getByLabelText('Generated authorize.conf stanza');
        expect(stanza.textContent).toContain('[role_secops_analyst]');
        expect(stanza.textContent).toContain('importRoles = user');
    });
});
