import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';

import PortsMatrixPage from './PortsMatrixPage';
import { PORT_OVERRIDE_STORAGE_KEY, gridState } from '../services/portsGrid';
import { flowsForPattern, portFlows } from '../services/portsMatrixService';
import * as csv from '../utils/csv';

let location = '';
function LocationProbe(): null {
    const current = useLocation();
    location = current.pathname + current.search;
    return null;
}

function renderPage(path: string) {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <PortsMatrixPage />
            <LocationProbe />
        </MemoryRouter>
    );
}

const matrix = () => screen.getByRole('region', { name: 'Component-to-component ports matrix' });

describe('PortsMatrixPage', () => {
    beforeEach(() => window.localStorage.removeItem(PORT_OVERRIDE_STORAGE_KEY));

    it('shows the cross-matrix and keeps the reference tables after it', async () => {
        renderPage('/ports-matrix');
        expect(await screen.findByRole('columnheader', { name: 'Universal Forwarder (UF)' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Key Port Meanings in the Matrix' })).toBeInTheDocument();
        expect(screen.getByText('52 / 52')).toBeInTheDocument();
        expect(screen.getByText('191 / 191')).toBeInTheDocument();
    });

    it('highlights a logging pattern from the URL, and exports its firewall rules', async () => {
        const user = userEvent.setup();
        const download = jest.spyOn(csv, 'downloadFile').mockImplementation(() => undefined);
        renderPage('/ports-matrix?pattern=LP-001-SC');
        const expected = gridState({ kind: 'pattern', id: 'LP-001-SC' }, false);
        expect(await screen.findByText(expected.caption)).toBeInTheDocument();
        expect(within(matrix()).getAllByRole('row')).toHaveLength(2 + expected.rows.length);
        await user.click(screen.getByRole('button', { name: 'Export firewall rules' }));
        const [fileName, content] = download.mock.calls[0];
        expect(fileName).toBe('Splunk-Firewall-Rules-LP-001-SC.csv');
        expect(content.split('\r\n')).toHaveLength(1 + flowsForPattern('LP-001-SC').length);
        expect(screen.getByText(`Exported ${flowsForPattern('LP-001-SC').length} firewall rules to ${fileName}.`)).toBeInTheDocument();
        download.mockRestore();
    });

    it('isolates a component group and keeps the view in the URL', async () => {
        const user = userEvent.setup();
        renderPage('/ports-matrix');
        await user.click(await screen.findByRole('button', { name: /Data Source Integrations/ }));
        expect(location).toBe('/ports-matrix?group=Data+Source+Integrations');
        expect(screen.getByText(/in the "Data Source Integrations" group/)).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Clear filters' }));
        expect(location).toBe('/ports-matrix');
    });

    it('overlays the TLS defaults', async () => {
        const user = userEvent.setup();
        renderPage('/ports-matrix');
        await user.click(await screen.findByRole('checkbox', { name: 'Show TLS defaults' }));
        expect(location).toBe('/ports-matrix?tls=1');
        expect(within(matrix()).getAllByText('TLS: Capable').length).toBeGreaterThan(5);
        expect(screen.getByText(/^Sourced from three places/)).toBeInTheDocument();
    });

    it('shows your custom ports, kept in this browser', async () => {
        const user = userEvent.setup();
        renderPage('/ports-matrix?search=Universal+Forwarder');
        await user.click(await screen.findByRole('button', { name: /Your environment's ports/ }));
        await user.type(screen.getByRole('textbox', { name: 'Forwarding receiver (S2S)' }), '19997');
        expect(JSON.parse(window.localStorage.getItem(PORT_OVERRIDE_STORAGE_KEY) || '{}')).toEqual({ s2s: '19997' });
        expect(screen.getAllByText('1 custom port active: 9997 → 19997').length).toBeGreaterThan(0);
        expect(within(matrix()).getAllByText('Custom port: 9997 → 19997').length).toBeGreaterThan(0);
        expect(within(matrix()).getAllByText('19997 (S2S, TCP, optionally TLS)').length).toBeGreaterThan(0);

        await user.type(screen.getByRole('textbox', { name: 'KV Store' }), '99999');
        expect(screen.getByText('Enter a port from 1 to 65535, or leave it blank for the default.')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Reset to Splunk defaults' }));
        expect(JSON.parse(window.localStorage.getItem(PORT_OVERRIDE_STORAGE_KEY) || '{}')).toEqual({});
    });

    it('opens a cell’s flow record, then that flow in the flow schema table', async () => {
        const user = userEvent.setup();
        renderPage('/ports-matrix?pattern=LP-001-SC');
        const flow = flowsForPattern('LP-001-SC')[0];
        const grid = await screen.findByRole('region', { name: 'Component-to-component ports matrix' });
        const row = within(grid).getByRole('rowheader', { name: flow.srcComponent }).closest('tr') as HTMLElement;
        await user.click(within(row).getByRole('button', { name: new RegExp(flow.dstPort) }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText(flow.id)).toBeInTheDocument();
        await user.click(within(dialog).getByRole('button', { name: 'View in the flow schema table' }));
        await waitFor(() => expect(location).toContain('view=flows'));
        expect(location).toContain(`flowSearch=${flow.id}`);
        expect(await screen.findByText(`Showing 1 of ${portFlows.length} flows`)).toBeInTheDocument();
    });

    it("lists a logging pattern's flows from a deep link", async () => {
        const expected = flowsForPattern('LP-001-SC').length;
        expect(expected).toBeGreaterThan(0);
        renderPage('/ports-matrix?view=flows&pattern=LP-001-SC');
        expect(await screen.findByText(`Showing ${expected} of ${portFlows.length} flows`)).toBeInTheDocument();
    });
});
