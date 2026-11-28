import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

import RichContent, { internalTarget, richText } from './RichContent';
import type { RichNode } from '../types/richContent';

function LocationProbe(): React.JSX.Element {
    const location = useLocation();
    return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function renderContent(nodes: RichNode[]) {
    return render(
        <MemoryRouter initialEntries={['/start']}>
            <Routes>
                <Route
                    path="*"
                    element={
                        <>
                            <RichContent nodes={nodes} />
                            <LocationProbe />
                        </>
                    }
                />
            </Routes>
        </MemoryRouter>
    );
}

describe('RichContent', () => {
    it('renders nested elements, with or without props', () => {
        renderContent([
            ['h3', { id: 'intro' }, 'Introduction'],
            ['p', 'Plain ', ['code', 'TIME_FORMAT'], ' text.'],
            ['ul', ['li', 'One'], ['li', 'Two']],
        ]);
        const heading = screen.getByRole('heading', { level: 3, name: 'Introduction' });
        expect(heading).toHaveAttribute('id', 'latch-intro');
        expect(screen.getByText('TIME_FORMAT').tagName).toBe('CODE');
        expect(screen.getAllByRole('listitem')).toHaveLength(2);
    });

    it('never creates elements or attributes outside the allowlist', () => {
        const { container } = renderContent([
            ['script', 'window.pwned = true'],
            ['div', { onClick: 'evil()', style: 'color:red', className: 'rc-note injected', 'data-x': '1' }, 'Note'],
            ['img', { src: 'x', onError: 'evil()' }],
        ]);
        expect(container.querySelector('script')).toBeNull();
        expect(container.querySelector('img')).toBeNull();
        const note = screen.getByText('Note');
        expect(note).toHaveClass('rc-note');
        expect(note).not.toHaveClass('injected');
        expect(note).not.toHaveAttribute('style');
        expect(note).not.toHaveAttribute('onclick');
        expect(note).not.toHaveAttribute('data-x');
    });

    it('renders internal links as hash-router links that navigate in-app', async () => {
        const user = userEvent.setup();
        renderContent([['p', ['a', { to: '/reference/eccs', section: 'eccs-matrix' }, 'Scoring matrix']]]);
        const link = screen.getByRole('link', { name: 'Scoring matrix' });
        expect(link).toHaveAttribute('href', '#/reference/eccs?section=eccs-matrix');

        await user.click(link);

        expect(screen.getByTestId('location')).toHaveTextContent('/reference/eccs?section=eccs-matrix');
    });

    it('opens external links in a new context and refuses unsafe URLs', () => {
        const scriptUrl = ['javascript', 'alert(1)'].join(':');
        renderContent([
            ['p', ['a', { href: 'https://docs.splunk.com/' }, 'Splunk docs']],
            ['p', ['a', { href: scriptUrl }, 'Bad link']],
            ['p', ['a', { to: scriptUrl }, 'Bad route']],
        ]);
        expect(screen.getByRole('link', { name: /Splunk docs/ })).toHaveAttribute('target', '_blank');
        expect(screen.queryByRole('link', { name: /Bad link/ })).toBeNull();
        expect(screen.queryByRole('link', { name: /Bad route/ })).toBeNull();
        expect(screen.getByText('Bad link')).toBeInTheDocument();
    });

    it('extracts plain text for search indexes', () => {
        expect(richText([['p', 'A ', ['strong', { className: 'x' }, 'bold']], ' move'])).toBe('A bold move');
    });
});

describe('internalTarget', () => {
    it('splits a query string off the pathname and appends a section anchor', () => {
        expect(internalTarget('/roles?capability=x')).toEqual({ pathname: '/roles', search: '?capability=x' });
        expect(internalTarget('/reference/a', 'b c')).toEqual({ pathname: '/reference/a', search: '?section=b%20c' });
        expect(internalTarget('/health?test=T1', 's')).toEqual({ pathname: '/health', search: '?test=T1&section=s' });
        expect(internalTarget('/')).toEqual({ pathname: '/', search: '' });
    });
});
