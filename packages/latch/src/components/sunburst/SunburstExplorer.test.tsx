import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';

import ObjectTaxonomyPage from '../../pages/ObjectTaxonomyPage';
import TaxonomyPage from '../../pages/TaxonomyPage';
import { buildSotTree, buildTaxTree } from '../../services/sunburst';

let location = '';
function LocationProbe(): null {
    const current = useLocation();
    location = current.pathname + current.search;
    return null;
}

const panel = (title: string) => screen.getByRole('complementary', { name: title });

describe('Splunk object taxonomy sunburst', () => {
    it('opens from ?view=sunburst, zooms through the panel and keeps the zoom in the URL', async () => {
        const user = userEvent.setup();
        render(
            <MemoryRouter initialEntries={['/object-taxonomy?view=sunburst']}>
                <ObjectTaxonomyPage />
                <LocationProbe />
            </MemoryRouter>
        );
        const chart = await screen.findByRole('img', { name: /^Splunk object taxonomy sunburst: \d+ objects/ });
        expect(chart.querySelectorAll('path.arc').length).toBeGreaterThan(100);
        const domain = buildSotTree().children![0];
        await user.click(within(panel('Splunk object taxonomy')).getByRole('button', { name: new RegExp(`^${domain.key} ${domain.name}`) }));
        expect(location).toBe(`/object-taxonomy?view=sunburst&focus=${domain.key}`);
        expect(screen.getByRole('img', { name: new RegExp(`zoomed to ${domain.name}`) })).toBeInTheDocument();
        expect(within(panel(domain.name)).getByRole('navigation', { name: 'Zoom path' })).toHaveTextContent(`All domains›${domain.key}`);

        // Colour by: a test mode keys the matching objects against the rest.
        await user.click(screen.getByRole('combobox', { name: 'Colour by' }));
        await user.click(screen.getByRole('option', { name: 'REST endpoint recorded' }));
        expect(location).toContain('color=rest');
        expect(screen.getByLabelText('Key')).toHaveTextContent(/REST endpoint recorded \d+/);

        await user.click(within(panel(domain.name)).getByRole('button', { name: 'Zoom out' }));
        expect(location).toBe('/object-taxonomy?view=sunburst&color=rest');
    });
});

describe('Onboard taxonomy sunburst', () => {
    it('finds a term, sizes by current records, and opens the term in the tree', async () => {
        const user = userEvent.setup();
        render(
            <MemoryRouter initialEntries={['/taxonomy?view=sunburst']}>
                <TaxonomyPage />
                <LocationProbe />
            </MemoryRouter>
        );
        await screen.findByRole('img', { name: /^Onboard taxonomy sunburst/ });
        const term = buildTaxTree().children![0].children![0];
        await user.type(screen.getByRole('textbox', { name: 'Find' }), term.key);
        await user.click(within(screen.getByLabelText('Matches')).getByRole('button', { name: new RegExp(term.name) }));
        expect(location).toContain(`focus=${term.key}`);
        expect(within(panel(term.name)).getByRole('link', { name: 'Open in the Onboard taxonomy ›' })).toHaveAttribute(
            'href',
            `#/taxonomy?code=${encodeURIComponent(term.key)}`
        );

        await user.click(screen.getByRole('combobox', { name: 'Size by' }));
        await user.click(screen.getByRole('option', { name: 'Current records' }));
        expect(location).toBe('/taxonomy?view=sunburst&size=records');
        expect(screen.getByRole('img', { name: /current records\./ })).toBeInTheDocument();
    });
});
