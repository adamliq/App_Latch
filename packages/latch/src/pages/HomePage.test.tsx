import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import HomePage from './HomePage';
import brand from '../data/generated/brand.json';
import journey from '../data/generated/onboarding-journey.json';
import { APP_VERSION } from '../appInfo';

describe('HomePage', () => {
    it("shows the web page's hero with the LATCH logo and both releases", async () => {
        render(
            <MemoryRouter>
                <HomePage />
            </MemoryRouter>
        );
        expect(await screen.findByRole('heading', { level: 2, name: 'LATCH turns log onboarding into a governed decision path.' })).toBeInTheDocument();
        expect(screen.getByRole('img', { name: brand.logoAlt })).toBeInTheDocument();
        expect(screen.getByText(`Release ${APP_VERSION} (${brand.wordmark} ${brand.release})`)).toBeInTheDocument();
    });

    it('counts what the app holds in six tiles, the journey among them', async () => {
        render(
            <MemoryRouter>
                <HomePage />
            </MemoryRouter>
        );
        const glance = await screen.findByRole('list', { name: 'LATCH at a glance' });
        const { items } = journey.routes.onboarding;
        const stages = items.filter((item) => item.type === 'stage').length;
        const steps = await within(glance).findByRole('link', { name: new RegExp(`^${items.length}\\s*onboarding steps \\(${stages} stages, ${items.length - stages} gates\\)`) });
        expect(steps).toHaveAttribute('href', '/onboarding-flow');
        await within(glance).findByRole('link', { name: /reference articles/ });
        expect(within(glance).getAllByRole('listitem')).toHaveLength(6);
    });

    it('marks the four capability cards whose initials spell LATCH, and lays out the path as a grid', async () => {
        const { container } = render(
            <MemoryRouter>
                <HomePage />
            </MemoryRouter>
        );
        await screen.findByRole('heading', { level: 3, name: 'What LATCH covers' });
        const initials = [...container.querySelectorAll('.rc-feature > strong')].map((el) => el.textContent?.[0]).join('');
        expect(initials).toBe('LATC');
        expect(container.querySelector('ol.rc-steps.rc-steps-grid')?.querySelectorAll('li')).toHaveLength(6);
    });
});
