import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import LoggingPatternsPage from './LoggingPatternsPage';
import { loggingPatterns } from '../services/loggingPatternService';
import { LOGGING_PATTERN_COLUMNS } from '../types/loggingPattern';
import * as csv from '../utils/csv';

describe('LoggingPatternsPage', () => {
    it('exports the visible patterns, every column, as CSV', async () => {
        const user = userEvent.setup();
        const download = jest.spyOn(csv, 'downloadFile').mockImplementation(() => undefined);
        const pattern = loggingPatterns[0];
        render(
            <MemoryRouter initialEntries={[`/patterns?q=${encodeURIComponent(pattern.Pattern)}`]}>
                <LoggingPatternsPage />
            </MemoryRouter>
        );
        await user.click(screen.getByRole('button', { name: 'Export CSV' }));
        const [fileName, content] = download.mock.calls[0];
        expect(fileName).toBe('splunk-logging-patterns-visible.csv');
        const lines = content.split('\r\n');
        expect(lines[0]).toBe(LOGGING_PATTERN_COLUMNS.map(csv.csvCell).join(','));
        expect(lines.length).toBeLessThan(loggingPatterns.length + 1);
        expect(lines[1].startsWith(`${pattern['Pattern ID']},`)).toBe(true);
        download.mockRestore();
    });
});
