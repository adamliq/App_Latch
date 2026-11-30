import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';

import OnboardingFlowPage from './OnboardingFlowPage';
import { TRACKER_STORAGE_KEY, journeyRoutes } from '../services/journey';
import * as csv from '../utils/csv';

let location = '';
function LocationProbe(): null {
    const current = useLocation();
    location = current.pathname + current.search;
    return null;
}

function renderPage(path = '/onboarding-flow') {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <OnboardingFlowPage />
            <LocationProbe />
        </MemoryRouter>
    );
}

const inspector = () => screen.getByRole('complementary', { name: 'Selected stage or gate' });

describe('OnboardingFlowPage', () => {
    beforeEach(() => window.localStorage.removeItem(TRACKER_STORAGE_KEY));

    it('shows the journey map, with the first stage selected, above both routes in full', async () => {
        renderPage();
        expect(await screen.findByRole('heading', { name: 'Journey map' })).toBeInTheDocument();
        expect(within(inspector()).getByRole('heading', { name: 'Candidate log source identified' })).toBeInTheDocument();
        expect(screen.getByRole('group', { name: /^Log source onboarding route: \d+ stages and gates$/ })).toBeInTheDocument();
        // The static flow below the map.
        expect(screen.getByRole('heading', { name: /Gate · Viability Decision/ })).toBeInTheDocument();
    });

    it('selects a gate on the map, and steps along the route with the arrow keys', async () => {
        const user = userEvent.setup();
        renderPage();
        const gate = journeyRoutes.onboarding.items.find((i) => i.type === 'gate')!;
        await user.click(await screen.findByRole('button', { name: `Gate: ${gate.name}` }));
        expect(location).toBe(`/onboarding-flow?step=${gate.id}`);
        expect(within(inspector()).getByText('◆ Decision gate')).toBeInTheDocument();
        await user.keyboard('{ArrowDown}');
        const next = journeyRoutes.onboarding.items[journeyRoutes.onboarding.items.indexOf(gate) + 1];
        await waitFor(() => expect(location).toBe(`/onboarding-flow?step=${next.id}`));
    });

    it('switches to the detection lifecycle and opens its review gate from a link', async () => {
        renderPage('/onboarding-flow?route=detection&step=gate-dl-review');
        const reviewGate = journeyRoutes.detection.byId.get('gate-dl-review')!;
        expect(await within(await screen.findByRole('complementary', { name: 'Selected stage or gate' })).findByRole('heading', { name: reviewGate.name })).toBeInTheDocument();
        expect(screen.getByRole('group', { name: /^Detection lifecycle route/ })).toBeInTheDocument();
        expect(within(inspector()).getByText('Go / no-go checklist')).toBeInTheDocument();
    });

    it('tracks a detection, ticks its checklist, advances it and exports the tracker', async () => {
        const user = userEvent.setup();
        const download = jest.spyOn(csv, 'downloadFile').mockImplementation(() => undefined);
        renderPage('/onboarding-flow?route=detection&step=gate-dl-review');
        await user.click(await screen.findByRole('button', { name: 'Tracker (0)' }));
        await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Impossible travel');
        // Track it at the stage the review gate decides.
        await user.click(screen.getByRole('combobox', { name: 'Route' }));
        await user.click(screen.getByRole('option', { name: 'Detection lifecycle' }));
        await user.click(screen.getByRole('combobox', { name: 'Step' }));
        await user.click(screen.getByRole('option', { name: journeyRoutes.detection.byId.get('dl-review')!.name }));
        await user.click(screen.getByRole('button', { name: 'Add' }));
        expect(screen.getByRole('button', { name: 'Tracker (1)' })).toBeInTheDocument();
        expect(screen.getByText(/^Added Impossible travel at/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: `Stage: ${journeyRoutes.detection.byId.get('dl-review')!.name}, 1 tracked` })).toBeInTheDocument();

        // Its checklist at the gate.
        const [first] = journeyRoutes.detection.byId.get('gate-dl-review')!.checklist![0].items;
        await user.click(within(inspector()).getByRole('checkbox', { name: first }));
        expect(within(inspector()).getByRole('checkbox', { name: first })).toHaveAttribute('aria-checked', 'true');
        const saved = JSON.parse(window.localStorage.getItem(TRACKER_STORAGE_KEY) || '[]');
        expect(saved[0]).toMatchObject({ name: 'Impossible travel', route: 'detection', step: 'dl-review', checks: { 'gate-dl-review': ['s0'] } });

        await user.click(screen.getByRole('button', { name: 'Export CSV' }));
        const [fileName, content] = download.mock.calls[0];
        expect(fileName).toBe('latch-journey-tracker.csv');
        expect(content.split('\n')[1]).toMatch(/^Impossible travel,detection,dl-review,.*,gate-dl-review:s0$/);

        // Advance it from the stage it's at.
        await user.click(within(screen.getByRole('table')).getByRole('button', { name: 'Show on map' }));
        await user.click(within(inspector()).getByRole('button', { name: /^Advance to / }));
        expect(JSON.parse(window.localStorage.getItem(TRACKER_STORAGE_KEY) || '[]')[0].step).toBe('gate-dl-review');
        download.mockRestore();
    });
});
