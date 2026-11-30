import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import ConfigFilesPage from './ConfigFilesPage';

function renderPage(path = '/config-files') {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <ConfigFilesPage />
        </MemoryRouter>
    );
}

describe('ConfigFilesPage', () => {
    it('lists the configuration file references and searches their settings', async () => {
        const user = userEvent.setup();
        renderPage();
        expect(await screen.findByRole('heading', { name: 'Agent Management Configuration' })).toBeInTheDocument();
        await user.type(screen.getByRole('textbox', { name: 'Search configuration settings' }), 'TIME_PREFIX');
        const results = await screen.findByText(/matching setting/);
        expect(results).toBeInTheDocument();
        const link = screen.getAllByRole('link').find((a) => a.getAttribute('href')?.startsWith('#/reference/props-conf?section='));
        expect(link).toBeDefined();
    });

    it('checks a pasted .conf file', async () => {
        const user = userEvent.setup();
        renderPage('/config-files?tool=check');
        const input = await screen.findByRole('textbox', { name: 'Paste a .conf file to check' });
        await user.click(input);
        await user.paste('[monitor:///var/log/secure]\nsourcetype = linux_secure\nINDEX = main\nhost_segmnt = 3');
        await user.click(screen.getByRole('button', { name: 'Check' }));
        expect(screen.getByText(/Checked as/)).toBeInTheDocument();
        const findings = screen.getByRole('table', { name: 'Findings' });
        expect(within(findings).getByText('Wrong case')).toBeInTheDocument();
        expect(within(findings).getByText('Unknown setting')).toBeInTheDocument();
    });

    it('explains the effective configuration of the example layers', async () => {
        const user = userEvent.setup();
        renderPage('/config-files?tool=merge');
        await user.click(await screen.findByRole('button', { name: 'Load an example' }));
        const table = screen.getByRole('table', { name: 'Effective settings' });
        const indexRow = within(table)
            .getAllByRole('row')
            .find((row) => within(row).queryByText('index') && within(row).queryByText('security'));
        expect(indexRow).toBeDefined();
        expect(screen.getByRole('heading', { name: 'Read order' })).toBeInTheDocument();
    });

    it('shows where a file lives for each installation role', async () => {
        renderPage('/config-files?tool=tree');
        expect(await screen.findByRole('heading', { level: 4, name: 'props.conf' })).toBeInTheDocument();
        expect(screen.getByText(/of 5 locations apply to Splunk Enterprise/)).toBeInTheDocument();
    });
});
