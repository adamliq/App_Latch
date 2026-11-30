import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import RestApiPage from './RestApiPage';
import { apiAtlas } from '../services/splunkApiService';

function renderPage(path = '/rest-api') {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <RestApiPage />
        </MemoryRouter>
    );
}

describe('RestApiPage', () => {
    it('lists every endpoint and filters by product when a product card is selected', async () => {
        const user = userEvent.setup();
        renderPage();
        const total = apiAtlas.endpoints.length;
        expect(screen.getByText(`Showing ${total} of ${total} endpoints`)).toBeInTheDocument();

        const hecCount = apiAtlas.endpoints.filter((e) => e.component === 'hec').length;
        await user.click(screen.getByRole('button', { name: new RegExp(`Show ${apiAtlas.components.hec.name} endpoints`) }));

        expect(screen.getByText(`Showing ${hecCount} of ${total} endpoints`)).toBeInTheDocument();
    });

    it('builds a request for an endpoint in each format', async () => {
        const user = userEvent.setup();
        renderPage();
        await user.type(screen.getByRole('textbox', { name: 'Search endpoints' }), 'auth/login');
        await user.click(screen.getAllByRole('button', { name: /^Build request: auth\/login/ })[0]);

        const dialog = await screen.findByRole('dialog');
        const snippet = within(dialog).getByLabelText('curl request');
        expect(snippet.textContent).toMatch(/^curl -X POST 'https:\/\/<host>:8089\/services\/auth\/login/);

        await user.click(within(dialog).getByRole('radio', { name: 'Python' }));
        expect(within(dialog).getByLabelText('python request').textContent).toContain('import requests');
    });
});
