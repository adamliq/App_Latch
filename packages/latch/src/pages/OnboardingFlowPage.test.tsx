import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import OnboardingFlowPage from './OnboardingFlowPage';

describe('OnboardingFlowPage', () => {
    it('shows both journeys with their stages and gates', async () => {
        render(
            <MemoryRouter initialEntries={['/onboarding-flow']}>
                <OnboardingFlowPage />
            </MemoryRouter>
        );
        expect(await screen.findByRole('heading', { name: /Candidate log source identified/ })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Detection lifecycle' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: /Gate · Viability Decision/ })).toBeInTheDocument();
        expect(screen.queryByText(/Track log sources and detections/)).not.toBeInTheDocument();
    });
});
