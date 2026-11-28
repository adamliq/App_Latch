import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import PromptLibraryPage from './PromptLibraryPage';
import prompts from '../data/generated/content/prompts.json';

function renderAt(path: string) {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route path="/prompts" element={<PromptLibraryPage />} />
                <Route path="/prompts/:slug" element={<PromptLibraryPage />} />
            </Routes>
        </MemoryRouter>
    );
}

describe('PromptLibraryPage', () => {
    it('lists every prompt and shows the first one by default', () => {
        renderAt('/prompts');
        const list = screen.getByRole('navigation', { name: `Prompts (${prompts.length})` });
        expect(within(list).getAllByRole('link')).toHaveLength(prompts.length);
        expect(screen.getByRole('heading', { level: 3, name: prompts[0].title })).toBeInTheDocument();
    });

    it('shows the prompt named in the URL, with its full text and a copy button', () => {
        renderAt('/prompts/timestamp-quality');
        expect(screen.getByRole('heading', { level: 3, name: 'Timestamp Quality' })).toBeInTheDocument();
        const promptText = screen.getByLabelText('Timestamp Quality prompt text');
        expect(promptText.textContent?.length).toBeGreaterThan(200);
        expect(screen.getByRole('button', { name: 'Copy prompt' })).toBeInTheDocument();
    });

    it('copies the prompt text and announces the result', async () => {
        const user = userEvent.setup();
        const execCommand = jest.fn().mockReturnValue(true);
        Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
        renderAt('/prompts/line-length');

        await user.click(screen.getByRole('button', { name: 'Copy prompt' }));

        expect(execCommand).toHaveBeenCalledWith('copy');
        expect(await screen.findByRole('status')).toHaveTextContent('Copied to clipboard');
    });

    it('filters the prompt list by search text', async () => {
        const user = userEvent.setup();
        renderAt('/prompts');
        await user.type(screen.getByRole('textbox', { name: 'Search prompts' }), 'Retention');
        const list = screen.getByRole('navigation', { name: /^Prompts \(/ });
        expect(within(list).getByRole('link', { name: 'Retention Policy' })).toBeInTheDocument();
        expect(within(list).queryByRole('link', { name: 'Timestamp Quality' })).not.toBeInTheDocument();
    });

    it('explains when a prompt does not exist', () => {
        renderAt('/prompts/no-such-prompt');
        expect(screen.getByText(/There is no prompt called/)).toBeInTheDocument();
    });
});
