import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import BrandHeader from './BrandHeader';
import brand from '../data/generated/brand.json';
import { APP_VERSION } from '../appInfo';

describe('BrandHeader', () => {
    it("shows the web page's logo, wordmark and tagline, with this app's version", () => {
        const { container } = render(
            <MemoryRouter>
                <BrandHeader />
            </MemoryRouter>
        );
        const header = screen.getByRole('banner');
        // The wordmark is the app's level-1 heading and, with the logo, the link home.
        const title = within(header).getByRole('heading', { level: 1, name: brand.wordmark });
        const home = within(title).getByRole('link', { name: brand.wordmark });
        expect(home).toHaveAttribute('href', '/');
        expect(home).toHaveAttribute('title', `${brand.wordmark} home`);
        expect(within(header).getByText(brand.tagline)).toBeInTheDocument();
        const version = within(header).getByText(`v${APP_VERSION}`);
        expect(version).toHaveAttribute('title', expect.stringContaining(brand.release));
        // Two images, both decorative: the corner icon and the logo beside the wordmark.
        const images = container.querySelectorAll('img');
        expect(images).toHaveLength(2);
        images.forEach((image) => expect(image).toHaveAttribute('alt', ''));
        expect(within(header).getByRole('search')).toBeInTheDocument();
    });
});
