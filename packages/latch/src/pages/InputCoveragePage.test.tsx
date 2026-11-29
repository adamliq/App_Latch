import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';

import InputCoveragePage from './InputCoveragePage';
import coverage from '../data/generated/input-coverage.json';
import * as csv from '../utils/csv';

let currentSearch = '';
function LocationProbe(): null {
    currentSearch = useLocation().search;
    return null;
}

function renderPage(search = '') {
    return render(
        <MemoryRouter initialEntries={[`/input-coverage${search}`]}>
            <InputCoveragePage />
            <LocationProbe />
        </MemoryRouter>
    );
}

describe('InputCoveragePage', () => {
    it('lists the Microsoft add-ons and their inputs, with details per input', async () => {
        const user = userEvent.setup();
        renderPage();
        expect(await screen.findByRole('heading', { name: 'Input coverage', level: 2 })).toBeInTheDocument();
        expect(screen.getByText(new RegExp(`^${coverage.microsoft.inputs.length} inputs across 4 Splunk-maintained`))).toBeInTheDocument();
        coverage.microsoft.groups.forEach((group) => expect(screen.getByRole('heading', { name: group.friendlyName })).toBeInTheDocument());
        expect(screen.getByRole('link', { name: /^Splunk Add-on for Microsoft Office 365 on Splunkbase/ })).toHaveAttribute(
            'href',
            'https://splunkbase.splunk.com/app/4055'
        );
        expect(screen.getByText(`Showing ${coverage.microsoft.inputs.length} of ${coverage.microsoft.inputs.length} inputs`)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'View details: Cloud Application Security:Files' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('o365:cas:api')).toBeInTheDocument();
        expect(within(dialog).getByText('Microsoft Defender for Cloud Apps')).toBeInTheDocument();
        expect(within(dialog).getByRole('heading', { name: 'Fields (20)' })).toBeInTheDocument();
        expect(within(dialog).getByText('sharingLevel')).toBeInTheDocument();
        expect(within(dialog).getByText('One of: private, internal, external, public.')).toBeInTheDocument();
    });

    it('filters inputs by add-on', async () => {
        const user = userEvent.setup();
        renderPage();
        await screen.findByRole('heading', { name: 'Input coverage', level: 2 });
        await user.click(screen.getByRole('combobox', { name: /^Add-on/ }));
        await user.click(await screen.findByRole('option', { name: /^Microsoft 365 \/ Office 365 \(\d+\)$/ }));
        const o365 = coverage.microsoft.inputs.filter((input) => input.tag === 'splunk_ta_o365').length;
        expect(screen.getByText(`Showing ${o365} of ${coverage.microsoft.inputs.length} inputs`)).toBeInTheDocument();
    });

    it('builds the Microsoft schema explorer from the inputs’ documented fields', async () => {
        renderPage('?view=schema');
        const fields = coverage.microsoft.inputs.reduce((total, input) => total + input.fields.length, 0);
        expect(await screen.findByText(`Showing ${fields.toLocaleString()} of ${fields.toLocaleString()} fields`)).toBeInTheDocument();
        expect(screen.getByText(/Search, filter and browse every field documented/)).toBeInTheDocument();
    });

    it('switches vendor and view through the tabs and keeps them in the URL', async () => {
        const user = userEvent.setup();
        renderPage();
        await user.click(await screen.findByRole('tab', { name: 'Amazon AWS' }));
        expect(currentSearch).toBe('?vendor=aws');
        expect(screen.getByText(new RegExp(`^${coverage.aws.inputs.length} inputs across 1 Splunk-maintained AWS add-on\\.`))).toBeInTheDocument();
        await user.click(screen.getByRole('tab', { name: 'Permissions' }));
        expect(currentSearch).toBe('?vendor=aws&view=permissions');
        expect(screen.getByText(`Showing ${coverage.aws.permissions.length} of ${coverage.aws.permissions.length} permissions`)).toBeInTheDocument();
        // The Data Management app's bare "y" marks read as "Required".
        expect(screen.queryByRole('cell', { name: 'y' })).not.toBeInTheDocument();
    });

    it('shows Zscaler CIM coverage, field mapping and extra sourcetypes', async () => {
        renderPage('?vendor=zscaler&view=cim');
        expect(await screen.findByText(`Showing ${coverage.zscaler.cimCoverage.length} of ${coverage.zscaler.cimCoverage.length} eventtypes`)).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'CIM Field Mapping crosswalk' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'TA extra sourcetypes' })).toBeInTheDocument();
    });

    it('explains vendors without a permissions table', async () => {
        renderPage('?vendor=fortinet&view=permissions');
        expect(await screen.findByText(/Not applicable to this vendor/)).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: 'Sourcetypes' })).toBeInTheDocument();
    });

    it('offers the Azure resource collection matrix for Microsoft only', async () => {
        renderPage('?view=resources');
        expect(await screen.findByText(`Showing ${coverage.microsoft.resourceInputs.length} of ${coverage.microsoft.resourceInputs.length} resources`)).toBeInTheDocument();
        expect(screen.getByRole('columnheader', { name: /Universal Forwarder \(UF\)/ })).toBeInTheDocument();
    });
});

describe('InputCoveragePage coverage trackers', () => {
    beforeEach(() => window.localStorage.clear());

    it('tracks Y/N per input for each account, saved in this browser, with CSV export', async () => {
        const user = userEvent.setup();
        const download = jest.spyOn(csv, 'downloadFile').mockImplementation(() => undefined);
        renderPage('?vendor=aws&view=coverage');
        const tracker = await screen.findByRole('region', { name: 'AWS coverage tracker' });
        expect(screen.getByText(new RegExp(`^Editable AWS account-level enablement tracking against the ${coverage.aws.inputs.length} AWS cloud inputs`))).toBeInTheDocument();
        expect(screen.getByText('1 row')).toBeInTheDocument();
        await user.type(within(tracker).getByRole('textbox', { name: 'AWS Account Number, row 1' }), '123456789012');

        // Add-on groups start collapsed, showing their counts.
        const [group] = coverage.aws.groups;
        await user.click(within(tracker).getByRole('button', { name: `▸ [${group.tag}] (${group.inputs.length})` }));
        const first = coverage.aws.inputs[0];
        await user.selectOptions(within(tracker).getByRole('combobox', { name: `${first.label} [${first.tag}], row 1` }), 'Y');
        await user.click(within(tracker).getByRole('button', { name: `▾ [${group.tag}]` }));
        expect(within(tracker).getByRole('button', { name: `Expand ${group.tag} for row 1: 1 Y, 0 N, ${group.inputs.length - 1} unset of ${group.inputs.length}` })).toHaveTextContent('1Y · 0N');

        const saved = JSON.parse(window.localStorage.getItem('latch.coverage.aws.rows.v1') || '[]');
        expect(saved[0]).toMatchObject({ 'AWS Account Number': '123456789012', [first.key]: 'Y' });

        await user.click(screen.getByRole('button', { name: 'Export CSV' }));
        const [fileName, content] = download.mock.calls[0];
        expect(fileName).toBe('AWS-Cloud-Input-Coverage.csv');
        expect(content.split('\r\n')[1].startsWith('123456789012,Y,')).toBe(true);
        download.mockRestore();
    });

    it('imports a CSV, asking before it replaces rows, and clears them', async () => {
        const user = userEvent.setup();
        renderPage('?vendor=fortinet&view=coverage');
        const tracker = await screen.findByRole('region', { name: 'Fortinet coverage tracker' });
        const [identity] = coverage.fortinet.trackerIdentity;
        const [input] = coverage.fortinet.inputs;
        const file = new File([`"${identity}","${input.key}"\r\nFGT-1,yes\r\nFGT-2,no\r\n`], 'coverage.csv', { type: 'text/csv' });
        await user.upload(document.querySelector('input[type="file"]') as HTMLInputElement, file);
        const dialog = await screen.findByRole('dialog', { name: 'Replace the tracker rows?' });
        await user.click(within(dialog).getByRole('button', { name: 'Replace rows' }));
        expect(await screen.findByText('Imported 2 rows.')).toBeInTheDocument();
        expect(within(tracker).getAllByRole('textbox').map((box) => (box as HTMLInputElement).value)).toEqual(['FGT-1', 'FGT-2']);

        await user.upload(document.querySelector('input[type="file"]') as HTMLInputElement, new File(['a,b\r\n1,2'], 'bad.csv', { type: 'text/csv' }));
        expect(await screen.findByText(`Import failed: header row must include a "${identity}" column.`)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Clear all rows' }));
        await user.click(within(await screen.findByRole('dialog', { name: 'Clear all rows?' })).getByRole('button', { name: 'Remove all rows' }));
        expect(screen.getByText(/^No rows yet/)).toBeInTheDocument();
        expect(window.localStorage.getItem('latch.coverage.fortinet.rows.v1')).toBe('[]');
    });
});
