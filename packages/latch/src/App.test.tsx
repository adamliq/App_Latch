import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import App from './App';
import { appRoutes, navGroups } from './routes';
import pagePaths from './routing/pagePaths.json';

function sidebar(): HTMLElement {
    return screen.getByRole('navigation', { name: 'Main menu' });
}

describe('App', () => {
    afterEach(() => {
        window.location.hash = '';
    });

    it('renders the Home page by default with an accessible page heading', async () => {
        render(<App />);
        expect(await screen.findByRole('heading', { level: 1, name: 'LATCH' })).toBeInTheDocument();
        expect(
            await screen.findByRole('heading', { level: 2, name: 'LATCH turns log onboarding into a governed decision path.' })
        ).toBeInTheDocument();
        expect(screen.getByRole('list', { name: 'LATCH at a glance' })).toBeInTheDocument();
        expect(within(sidebar()).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    });

    it('groups pages in the sidebar and expands the group of the current page', async () => {
        window.location.hash = '#/health';
        render(<App />);
        await screen.findByRole('heading', { level: 2, name: 'Health Checks' });

        const nav = sidebar();
        expect(within(nav).getByRole('button', { name: 'Patterns & checks' })).toHaveAttribute('aria-expanded', 'true');
        expect(within(nav).getByRole('link', { name: 'Health checks' })).toHaveAttribute('aria-current', 'page');
        expect(within(nav).getByRole('button', { name: 'Framework & methods' })).toHaveAttribute('aria-expanded', 'false');
    });

    it('navigates via a sidebar link inside a collapsed group', async () => {
        const user = userEvent.setup();
        render(<App />);
        await screen.findByRole('heading', { level: 2, name: 'LATCH turns log onboarding into a governed decision path.' });

        await user.click(within(sidebar()).getByRole('button', { name: 'Taxonomies' }));
        await user.click(within(sidebar()).getByRole('link', { name: 'Onboard taxonomy' }));

        expect(await screen.findByRole('heading', { level: 2, name: 'Taxonomy Explorer' })).toBeInTheDocument();
        expect(window.location.hash).toBe('#/taxonomy');
    });

    it('keeps the browser back button working across in-app navigation', async () => {
        const user = userEvent.setup();
        render(<App />);
        await screen.findByRole('heading', { level: 2, name: 'LATCH turns log onboarding into a governed decision path.' });

        await user.click(within(sidebar()).getByRole('button', { name: 'Framework & methods' }));
        await user.click(within(sidebar()).getByRole('link', { name: 'Concepts & definitions' }));
        expect(await screen.findByRole('heading', { level: 2, name: 'Concepts & definitions' })).toBeInTheDocument();

        window.history.back();

        expect(await screen.findByRole('heading', { level: 2, name: 'LATCH turns log onboarding into a governed decision path.' })).toBeInTheDocument();
    });

    it('shows a not-found message for an unknown in-app route', async () => {
        window.location.hash = '#/this-route-does-not-exist';
        render(<App />);
        expect(await screen.findByRole('heading', { level: 2, name: 'Page not found' })).toBeInTheDocument();
    });

    it('provides a skip link that moves focus to the main content without changing the route', async () => {
        const user = userEvent.setup();
        window.location.hash = '#/health';
        render(<App />);
        await screen.findByRole('heading', { level: 2, name: 'Health Checks' });

        await user.click(screen.getByRole('link', { name: 'Skip to main content' }));

        expect(screen.getByRole('main')).toHaveFocus();
        expect(window.location.hash).toBe('#/health');
    });

    it('registers every route under a path from routing/pagePaths.json and a known nav group', () => {
        const groupIds = new Set(navGroups.map((group) => group.id));
        appRoutes.forEach((route) => {
            expect(route.path).toBe(pagePaths[route.key]);
            if (route.group !== null) expect(groupIds.has(route.group)).toBe(true);
        });
        expect(new Set(appRoutes.map((route) => route.path)).size).toBe(appRoutes.length);
    });
});
