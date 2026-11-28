import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import FilterableTable from './FilterableTable';
import type { TableColumn } from './FilterableTable';
import * as csv from '../utils/csv';

interface Row {
    name: string;
    kind: string;
    size: number;
}

const rows: Row[] = Array.from({ length: 30 }, (_, i) => ({
    name: `Item ${i + 1}`,
    kind: i % 3 === 0 ? 'alpha' : 'beta',
    size: 30 - i,
}));

const columns: TableColumn<Row>[] = [
    { key: 'name', label: 'Name', value: (row) => row.name },
    { key: 'kind', label: 'Kind', value: (row) => row.kind },
    { key: 'size', label: 'Size', value: (row) => row.size },
];

function renderTable(extra: Partial<React.ComponentProps<typeof FilterableTable<Row>>> = {}) {
    return render(
        <FilterableTable
            rows={rows}
            columns={columns}
            caption="Things"
            noun="things"
            filters={[{ key: 'kind', label: 'Kind', values: (row) => row.kind }]}
            pageSize={10}
            {...extra}
        />
    );
}

function bodyRows(): HTMLElement[] {
    const table = screen.getByRole('table');
    return within(table).getAllByRole('row').slice(1);
}

describe('FilterableTable', () => {
    it('shows a page of rows and the total count', () => {
        renderTable();
        expect(screen.getByText('Showing 30 of 30 things')).toBeInTheDocument();
        expect(bodyRows()).toHaveLength(10);
        expect(screen.getByRole('navigation', { name: /pag/i })).toBeInTheDocument();
    });

    it('matches every search term', async () => {
        const user = userEvent.setup();
        renderTable();
        await user.type(screen.getByRole('textbox', { name: 'Search things' }), 'item 1 alpha');
        // "Item 1", "Item 10", "Item 13", "Item 16", "Item 19" (alpha when (n-1) % 3 === 0)
        expect(screen.getByText('Showing 5 of 30 things')).toBeInTheDocument();
    });

    it('sorts by a column and toggles the direction', async () => {
        const user = userEvent.setup();
        renderTable();
        await user.click(screen.getByRole('columnheader', { name: /Size/ }).querySelector('[role="button"], button') ?? screen.getByText('Size'));
        expect(within(bodyRows()[0]).getByText('1')).toBeInTheDocument();
        await user.click(screen.getByRole('columnheader', { name: /Size/ }).querySelector('[role="button"], button') ?? screen.getByText('Size'));
        expect(within(bodyRows()[0]).getByText('30')).toBeInTheDocument();
    });

    it('opens a detail dialog for a row', async () => {
        const user = userEvent.setup();
        renderTable({ detail: { title: (row) => row.name, render: (row) => <p>Size is {row.size}</p> } });
        await user.click(screen.getByRole('button', { name: 'View details: Item 2' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Size is 29')).toBeInTheDocument();
    });

    it('exports the visible rows as CSV', async () => {
        const user = userEvent.setup();
        const download = jest.spyOn(csv, 'downloadFile').mockImplementation(() => undefined);
        renderTable({ exportFileName: 'things export' });
        await user.type(screen.getByRole('textbox', { name: 'Search things' }), 'Item 30');
        await user.click(screen.getByRole('button', { name: 'Export CSV' }));
        // Both terms match "Item 30", and "Item 1" (whose size is 30).
        expect(download).toHaveBeenCalledWith(
            'things-export.csv',
            ['Name,Kind,Size', 'Item 1,alpha,30', 'Item 30,beta,1'].join('\r\n')
        );
        download.mockRestore();
    });
});
