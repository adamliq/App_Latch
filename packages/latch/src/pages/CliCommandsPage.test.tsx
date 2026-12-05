import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import CliCommandsPage from './CliCommandsPage';
import * as clipboard from '../utils/clipboard';

function renderAt(entry = '/cli-commands') {
    return render(
        <MemoryRouter initialEntries={[entry]}>
            <CliCommandsPage />
        </MemoryRouter>
    );
}

describe('CliCommandsPage', () => {
    beforeAll(() => {
        // jsdom has no layout, so no scrollIntoView.
        Element.prototype.scrollIntoView = jest.fn();
    });

    it('lists every command with an A-Z index, shareable links and a caution badge', async () => {
        renderAt();
        const table = within(await screen.findByRole('region', { name: 'Complete Splunk CLI command reference' }));
        expect(table.getAllByRole('rowheader')).toHaveLength(39);
        const index = within(screen.getByRole('navigation', { name: 'Commands A to Z' }));
        expect(index.getAllByRole('link')).toHaveLength(39);
        expect(index.getByRole('link', { name: 'clean' })).toHaveAttribute('href', '#/cli-commands?command=clean');
        expect(table.getByRole('link', { name: 'clean' })).toHaveAttribute('href', '#/cli-commands?command=clean');
        const badge = table.getAllByText('Removes', { selector: '.rc-badge' });
        expect(badge).toHaveLength(2);
        expect(badge[0]).toHaveAttribute('title', expect.stringMatching(/^From its examples: Removes data from Splunk installation\./));
    });

    it('copies an example command', async () => {
        const user = userEvent.setup();
        const copy = jest.spyOn(clipboard, 'copyText').mockResolvedValue(true);
        renderAt();
        await user.click(await screen.findByRole('button', { name: 'Copy: ./splunk clean eventdata' }));
        expect(copy).toHaveBeenCalledWith('./splunk clean eventdata');
        expect(await screen.findByText('Copied to clipboard')).toBeInTheDocument();
        copy.mockRestore();
    });

    it('narrows the table and the index as you search', async () => {
        const user = userEvent.setup();
        renderAt();
        await user.type(await screen.findByRole('textbox', { name: 'Search CLI commands' }), 'cluster-bundle');
        expect(screen.getByText('4 of 39 commands match')).toBeInTheDocument();
        expect(within(screen.getByRole('navigation', { name: 'Commands A to Z' })).getAllByRole('link')).toHaveLength(4);
        await user.clear(screen.getByRole('textbox', { name: 'Search CLI commands' }));
        await user.type(screen.getByRole('textbox', { name: 'Search CLI commands' }), 'no such thing');
        expect(screen.getByText('No command matches “no such thing”.')).toBeInTheDocument();
    });

    it('opens at a linked command, marked, with any search cleared', async () => {
        renderAt('/cli-commands?command=rolling-restart');
        const table = within(await screen.findByRole('region', { name: 'Complete Splunk CLI command reference' }));
        const row = table.getByRole('link', { name: 'rolling-restart' }).closest('tr');
        expect(row).toHaveClass('rc-highlight');
        expect(row).toHaveAttribute('id', 'latch-bin-rolling-restart');
        expect(table.getAllByRole('rowheader')).toHaveLength(39);
    });
});
