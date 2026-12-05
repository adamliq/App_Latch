import fs from 'fs';
import path from 'path';

import brand from './data/generated/brand.json';
import { APP_DISPLAY_NAME } from './appInfo';

const APP_DIR = path.join(__dirname, '..', '..', '..', 'splunk-app', 'latch');
const read = (file: string) => fs.readFileSync(path.join(APP_DIR, file), 'utf8');

/** A PNG's pixel size, from its header. */
function pngSize(file: string): [number, number] {
    const png = fs.readFileSync(file);
    expect(png.subarray(1, 4).toString('latin1')).toBe('PNG');
    return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

describe("the app's title and images (as the web page's)", () => {
    it('takes its title, wordmark and tagline from the web page', () => {
        expect(brand.title).toBe('LATCH — SIEM Onboarding & Assurance');
        expect(brand.wordmark).toBe('LATCH');
        expect(brand.tagline).toBe('SIEM Onboarding & Assurance');
        expect(brand.release).toMatch(/^v\d{4}\.\d{2}\.\d{2} · build \d+$/);
    });

    it("is named with the web page's wordmark everywhere Splunk shows a name", () => {
        expect(APP_DISPLAY_NAME).toBe(brand.wordmark);
        expect(read('default/app.conf')).toMatch(new RegExp(`^label = ${brand.wordmark}$`, 'm'));
        expect(JSON.parse(read('app.manifest')).info.title).toBe(brand.wordmark);
        expect(read('default/data/ui/views/latch_app.xml')).toContain(`<label>${brand.wordmark}</label>`);
        expect(read('default/data/ui/nav/default.xml')).toContain(`label="${brand.wordmark}"`);
    });

    it("ships Splunk's app images at the sizes Splunk expects", () => {
        const sizes: Record<string, [number, number]> = {
            'appIcon.png': [36, 36],
            'appIcon_2x.png': [72, 72],
            'appIconAlt.png': [36, 36],
            'appIconAlt_2x.png': [72, 72],
            'appLogo.png': [40, 40],
            'appLogo_2x.png': [80, 80],
        };
        Object.entries(sizes).forEach(([name, size]) => {
            const file = path.join(APP_DIR, 'static', name);
            expect(pngSize(file)).toEqual(size);
            // The logo, not a flat placeholder: a real image doesn't compress to a few hundred bytes.
            expect(fs.statSync(file).size).toBeGreaterThan(1000);
        });
        expect(fs.readdirSync(path.join(APP_DIR, 'static')).sort()).toEqual(Object.keys(sizes).sort());
    });

    it('ships the logo and corner icon the header and home page show', () => {
        expect(pngSize(path.join(__dirname, 'assets', 'latch-logo.png'))).toEqual([340, 340]);
        expect(pngSize(path.join(__dirname, 'assets', 'corner-icon.png'))).toEqual([64, 64]);
    });
});
