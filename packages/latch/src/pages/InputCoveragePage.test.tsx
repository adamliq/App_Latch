import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';

import InputCoveragePage from './InputCoveragePage';
import coverage from '../data/generated/input-coverage.json';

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
