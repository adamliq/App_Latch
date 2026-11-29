import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import PatternAdvisorPage from './PatternAdvisorPage';
import { DEFAULT_ANSWERS, recommend } from '../services/advisorService';
import { checklistItemsForPattern, checklistStorageKey } from '../services/advisorReport';
import * as csv from '../utils/csv';

function renderPage() {
    return render(
        <MemoryRouter initialEntries={['/pattern-advisor']}>
            <PatternAdvisorPage />
        </MemoryRouter>
    );
}

describe('PatternAdvisorPage', () => {
    it('recommends a pattern for the answers', async () => {
        const user = userEvent.setup();
        renderPage();
        expect(await screen.findByText('Ready to assess')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Suggest pattern' }));
        const expected = recommend(DEFAULT_ANSWERS);
        const result = screen.getByRole('region', { name: expected.primary.pattern.name });
        expect(within(result).getByRole('progressbar', { name: 'Recommendation confidence' })).toHaveAttribute(
            'aria-valuenow',
            String(expected.confidence)
        );
        expect(within(result).getByText(`Recommendation confidence ${expected.confidence}%`)).toBeInTheDocument();
        expect(within(result).getByRole('heading', { name: 'Closest alternatives' })).toBeInTheDocument();
    });

    it('keeps the implementation checklist ticks in this browser, and exports them', async () => {
        const user = userEvent.setup();
        const download = jest.spyOn(csv, 'downloadFile').mockImplementation(() => undefined);
        const { pattern } = recommend(DEFAULT_ANSWERS).primary;
        const groups = checklistItemsForPattern(pattern);
        const total = groups.reduce((n, g) => n + g.items.length, 0);
        window.localStorage.removeItem(checklistStorageKey(pattern.id));

        const { unmount } = renderPage();
        await user.click(await screen.findByRole('button', { name: 'Suggest pattern' }));
        await user.click(screen.getByRole('button', { name: /^Implementation/ }));
        const checklist = screen.getByRole('region', { name: 'Implementation checklist' });
        expect(within(checklist).getByText(`0 of ${total} · 0% complete`)).toBeInTheDocument();
        const first = groups[0].items[0];
        await user.click(within(checklist).getByRole('checkbox', { name: first.text }));
        expect(within(checklist).getByRole('checkbox', { name: first.text })).toHaveAttribute('aria-checked', 'true');
        expect(within(checklist).getByRole('progressbar', { name: 'Implementation checklist progress' })).toHaveAttribute(
            'aria-valuenow',
            String(Math.round(100 / total))
        );
        expect(JSON.parse(window.localStorage.getItem(checklistStorageKey(pattern.id)) || '{}')).toEqual({ [first.key]: true });

        await user.click(within(checklist).getByRole('button', { name: 'Export checklist' }));
        const [fileName, content] = download.mock.calls[0];
        expect(fileName).toBe(`${pattern.id.toLowerCase()}-implementation-checklist.md`);
        expect(content).toContain(`- [x] ${first.text}`);
        expect(within(checklist).getByRole('status')).toHaveTextContent(`Exported ${fileName}.`);

        // Coming back to the same recommendation restores the ticks.
        unmount();
        renderPage();
        await user.click(await screen.findByRole('button', { name: 'Suggest pattern' }));
        await user.click(screen.getByRole('button', { name: /^Implementation/ }));
        expect(screen.getByRole('checkbox', { name: first.text })).toHaveAttribute('aria-checked', 'true');
        download.mockRestore();
    });

    it('exports the suggested final pattern in the chosen format', async () => {
        const user = userEvent.setup();
        const download = jest.spyOn(csv, 'downloadFile').mockImplementation(() => undefined);
        renderPage();
        await user.click(await screen.findByRole('button', { name: 'Suggest pattern' }));
        const panel = screen.getByRole('group', { name: 'Export suggested final pattern' });
        await user.click(within(panel).getByRole('combobox', { name: 'Final pattern export format' }));
        await user.click(screen.getByRole('option', { name: 'Standalone HTML report' }));
        await user.click(within(panel).getByRole('button', { name: 'Export final result' }));
        const [fileName, content, mimeType] = download.mock.calls[0];
        const { pattern } = recommend(DEFAULT_ANSWERS).primary;
        expect(fileName).toMatch(new RegExp(`^splunk-logging-pattern-final-${pattern.id.toLowerCase()}-\\d{4}-\\d{2}-\\d{2}\\.html$`));
        expect(mimeType).toBe('text/html;charset=utf-8');
        expect(content).toContain(`<title>${pattern.id} — ${pattern.name}</title>`);
        download.mockRestore();
    });

    it('compares two patterns', async () => {
        const user = userEvent.setup();
        renderPage();
        await user.click(await screen.findByRole('button', { name: 'Compare' }));
        expect(screen.getByText(/Select at least two patterns/)).toBeInTheDocument();
    });
});
