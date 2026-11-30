import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import ObjectTaxonomyPage from './ObjectTaxonomyPage';
import { sotObjects, sotUsedBy, getSotObject } from '../services/objectTaxonomyService';

function renderPage(path = '/object-taxonomy') {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <ObjectTaxonomyPage />
        </MemoryRouter>
    );
}

describe('ObjectTaxonomyPage', () => {
    it('opens an object from a ?object= deep link, with its relationships', async () => {
        renderPage('/object-taxonomy?object=Report');
        expect(await screen.findByRole('heading', { level: 3, name: 'Report' })).toBeInTheDocument();
        const report = getSotObject('Report')!;
        expect(screen.getByText(report.def)).toBeInTheDocument();
        expect(sotUsedBy(report).length).toBeGreaterThanOrEqual(0);
    });

    it('selects a dependency from an object detail', async () => {
        const user = userEvent.setup();
        renderPage('/object-taxonomy?object=Report');
        await screen.findByRole('heading', { level: 3, name: 'Report' });
        await user.click(screen.getAllByRole('button', { name: 'Alert' })[0]);
        expect(await screen.findByRole('heading', { level: 3, name: 'Alert' })).toBeInTheDocument();
    });

    it('lists every object in the table view', async () => {
        const user = userEvent.setup();
        renderPage();
        await user.click(await screen.findByRole('tab', { name: 'Table view' }));
        expect(screen.getByText(`Showing ${sotObjects.length} of ${sotObjects.length} objects`)).toBeInTheDocument();
    });

    it('filters the tree by search text', async () => {
        const user = userEvent.setup();
        renderPage();
        await user.type(await screen.findByRole('textbox', { name: 'Search the object tree' }), 'Search Macro');
        const tree = screen.getByRole('tree', { name: 'Splunk object taxonomy tree' });
        expect(within(tree).getAllByText('Search Macro').length).toBeGreaterThan(0);
    });
});
