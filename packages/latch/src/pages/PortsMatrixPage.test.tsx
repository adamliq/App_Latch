import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import PortsMatrixPage from './PortsMatrixPage';
import { flowsForPattern, portFlows } from '../services/portsMatrixService';

function renderPage(path: string) {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <PortsMatrixPage />
        </MemoryRouter>
    );
}

describe('PortsMatrixPage', () => {
    it('shows the cross-matrix without the controls it does not offer', async () => {
        renderPage('/ports-matrix');
        expect(await screen.findByRole('heading', { name: 'Expanded Cross-Matrix' })).toBeInTheDocument();
        expect(screen.queryByText(/TLS defaults \(optional overlay/)).not.toBeInTheDocument();
        expect(screen.queryByText(/Your environment's ports/)).not.toBeInTheDocument();
    });

    it("lists a logging pattern's flows from a deep link", async () => {
        const expected = flowsForPattern('LP-001-SC').length;
        expect(expected).toBeGreaterThan(0);
        renderPage('/ports-matrix?view=flows&pattern=LP-001-SC');
        expect(await screen.findByText(`Showing ${expected} of ${portFlows.length} flows`)).toBeInTheDocument();
    });
});
