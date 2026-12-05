import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import NamingConventionPage from './NamingConventionPage';

describe('NamingConventionPage', () => {
    it('validates a proposed name against the chosen object type', async () => {
        const user = userEvent.setup();
        render(
            <MemoryRouter>
                <NamingConventionPage />
            </MemoryRouter>
        );
        expect(await screen.findByRole('heading', { level: 3, name: 'Name validator' })).toBeInTheDocument();
        const verdict = () => screen.getByRole('status').textContent;
        // Opens as upstream does: Platform ID, with a valid example.
        expect(screen.getByRole('combobox', { name: 'Object type' })).toHaveTextContent('Platform ID');
        expect(verdict()).toContain('Valid. PLT-001 matches the Platform ID convention.');

        const name = screen.getByRole('textbox', { name: 'Proposed name' });
        await user.clear(name);
        expect(verdict()).toContain('Example: PLT-001. Use PLT- followed by exactly three digits.');
        await user.type(name, 'plt-01');
        expect(verdict()).toContain('Not valid. Use PLT- followed by exactly three digits. Example: PLT-001');

        await user.click(screen.getByRole('combobox', { name: 'Object type' }));
        await user.click(await screen.findByRole('option', { name: 'Index' }));
        await user.clear(name);
        await user.type(name, 'aws_cloudtrail');
        expect(verdict()).toContain('Valid. aws_cloudtrail matches the Index convention.');
    });
});
