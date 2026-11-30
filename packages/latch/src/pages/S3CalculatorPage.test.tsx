import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import S3CalculatorPage, { splitSections } from './S3CalculatorPage';
import page from '../data/generated/content/pages/s3calc.json';
import type { RichNode } from '../types/richContent';

function renderPage(path = '/s3-calculator') {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <S3CalculatorPage />
        </MemoryRouter>
    );
}

describe('S3CalculatorPage', () => {
    beforeEach(() => window.localStorage.clear());

    it('splits the page into its sections, titled by their headings', () => {
        const sections = splitSections(page.body as RichNode[]);
        expect(sections.map((s) => s.id)).toEqual([
            's3c-overview',
            's3c-volume',
            's3c-ingest',
            's3c-storage',
            's3c-objects',
            's3c-ancillary',
            's3c-search',
            's3c-replication',
            's3c-cost-summary',
            's3c-capacity',
            's3c-scenarios',
            's3c-projection',
            's3c-recommendations',
            's3c-pricing',
            's3c-export',
        ]);
        expect(sections[1].title).toBe('Data volume, compression & retention');
    });

    it('recalculates as inputs change and remembers them', async () => {
        const user = userEvent.setup();
        renderPage();
        expect(await screen.findByRole('heading', { name: /Federated Search Cost & Size Calculator/, level: 2 })).toBeInTheDocument();
        const bar = screen.getAllByRole('status').find((el) => /^Monthly A\$/.test(el.textContent ?? '')) as HTMLElement;
        expect(bar).toHaveTextContent('Monthly A$1,370.17 · Annual A$16,442.07');

        const raw = screen.getByLabelText('Raw GB/day (user-entered if volume-driven)');
        await user.clear(raw);
        await user.type(raw, '1000');
        expect(screen.getByRole('row', { name: /GB\/day \(raw\)/ })).toHaveTextContent('1,000.0');
        expect(bar).not.toHaveTextContent('Monthly A$1,370.17');
        expect(JSON.parse(window.localStorage.getItem('latch.s3calc.state.v1') ?? '{}').volume.rawGbDay).toBe(1000);
    });

    it('flags optimisation opportunities from the inputs', async () => {
        const user = userEvent.setup();
        renderPage();
        await user.click(await screen.findByRole('button', { name: 'Cost optimisation recommendations' }));
        expect(screen.getByText(/^No automatic flags raised/)).toBeInTheDocument();
        const stored = screen.getByLabelText('Stored percentage of raw (%)');
        await user.clear(stored);
        await user.type(stored, '70');
        expect(screen.getByText(/^Compression represents a significant storage optimisation opportunity -- current stored percentage is 70%/)).toBeInTheDocument();
    });

    it('opens the section a link points at', async () => {
        renderPage('/s3-calculator?section=s3c-pricing');
        expect(await screen.findByLabelText('S3 PUT current value')).toHaveValue('0.0054');
        expect(screen.getByLabelText('S3 PUT source or notes')).toHaveAttribute('placeholder', 'e.g. AWS Pricing Calculator, 2026-08');
    });

    it('compares the four architecture scenarios and charts the costs', async () => {
        const user = userEvent.setup();
        renderPage();
        await user.click(await screen.findByRole('button', { name: 'Expand all' }));
        const scenarioRows = screen.getAllByRole('row').filter((row) => /^[ABCD] -- /.test(row.textContent ?? ''));
        expect(scenarioRows).toHaveLength(4);
        expect(within(scenarioRows[0]).getByText('Lowest total cost')).toBeInTheDocument();
        expect(screen.getByRole('list', { name: 'Capacity dashboard' })).toHaveTextContent('Stored TB54.75');
        const breakdown = screen.getByRole('list', { name: 'Monthly cost by category' });
        expect(within(breakdown).getByRole('listitem', { name: /^S3 storage: A\$1,368\.75$/ })).toBeInTheDocument();
        await user.click(screen.getAllByRole('button', { name: 'Show data table' })[1]);
        expect(screen.getByRole('columnheader', { name: 'Month' })).toBeInTheDocument();
        // Rendering every section at once is slow under jsdom.
    }, 30000);

    it('saves, renames and deletes named scenarios', async () => {
        const user = userEvent.setup();
        renderPage('/s3-calculator?section=s3c-export');
        await user.click(await screen.findByRole('button', { name: 'Save current inputs as a named scenario' }));
        const list = screen.getByRole('list', { name: 'Saved scenarios' });
        expect(within(list).getByText('Baseline')).toBeInTheDocument();

        await user.click(within(list).getByRole('button', { name: 'Rename Baseline' }));
        const dialog = await screen.findByRole('dialog');
        const name = within(dialog).getByRole('textbox', { name: 'Scenario name' });
        await user.clear(name);
        await user.type(name, 'Archive heavy');
        await user.click(within(dialog).getByRole('button', { name: 'Save' }));
        expect(within(list).getByText('Archive heavy')).toBeInTheDocument();
        expect(JSON.parse(window.localStorage.getItem('latch.s3calc.scenarios.v1') ?? '[]')[0].name).toBe('Archive heavy');

        await user.click(within(list).getByRole('button', { name: 'Delete Archive heavy' }));
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
        expect(screen.getByText('No saved scenarios yet.')).toBeInTheDocument();
    });
});
