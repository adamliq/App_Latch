#!/usr/bin/env node
/*
 * Extracts the upstream page's branding (its title, the header's wordmark,
 * tagline and release, and the images embedded in it) and generates the
 * app's own images from them, so the Splunk app carries the same title and
 * logo as the web page:
 *
 *   packages/latch/src/data/generated/brand.json   title, wordmark, tagline, release
 *   packages/latch/src/assets/latch-logo.png       the LATCH logo (header and home page)
 *   packages/latch/src/assets/corner-icon.png      the header's corner icon, as upstream ships it
 *   splunk-app/latch/static/appIcon*.png           Splunk's app icons, from the same logo
 *   splunk-app/latch/static/appLogo*.png           Splunk's app-bar logo, from the same logo
 *
 * Not part of the production build: run it (with scripts/extract-data.js and
 * scripts/extract-content.js) whenever the source HTML is refreshed, then
 * review and commit what it regenerates. Resizing is done here, over Node's
 * zlib (scripts/lib/png.js), so it needs nothing beyond Node and parse5.
 */
const fs = require('fs');
const path = require('path');
const upstream = require('./lib/upstream');
const { decodePng, encodePng, scaleDown } = require('./lib/png');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'packages', 'latch', 'src', 'data', 'generated');
const ASSET_DIR = path.join(ROOT, 'packages', 'latch', 'src', 'assets');
const STATIC_DIR = path.join(ROOT, 'splunk-app', 'latch', 'static');

/** The in-app logo: twice the largest size it is shown at (170px, the home page), for high-density screens. */
const LOGO_SIZE = 340;

/**
 * Splunk's app images (static/ in the app). appIcon is the app's icon in
 * Splunk's menus and app list, appIconAlt the one used on light backgrounds
 * (the logo carries its own background, so they are the same image), and
 * appLogo the mark at the right of the app bar (at most 160 x 40, 320 x 80
 * at double density).
 */
const SPLUNK_IMAGES = [
    ['appIcon.png', 36],
    ['appIcon_2x.png', 72],
    ['appIconAlt.png', 36],
    ['appIconAlt_2x.png', 72],
    ['appLogo.png', 40],
    ['appLogo_2x.png', 80],
];

const document = upstream.parseDocument();

function required(node, what) {
    if (!node) throw new Error(`The upstream page no longer has ${what}; update scripts/extract-brand.js.`);
    return node;
}

const byClass = (className, tagName) => (node) => upstream.hasClass(node, className) && (!tagName || node.tagName === tagName);
const text = (node) => upstream.textContent(node).replace(/\s+/g, ' ').trim();

/** The bytes of an <img> whose source is an embedded PNG. */
function embeddedPng(node, what) {
    const source = upstream.attr(required(node, what), 'src') || '';
    const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(source);
    if (!match) throw new Error(`${what} is no longer an embedded PNG; update scripts/extract-brand.js.`);
    return Buffer.from(match[1], 'base64');
}

function write(file, contents) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, contents);
    console.log(`${path.relative(ROOT, file).padEnd(54)} ${String(contents.length).padStart(7)} bytes`);
}

function main() {
    const header = required(upstream.findFirst(document, byClass('app-header', 'header')), 'its header (header.app-header)');
    const logoMark = required(upstream.findFirst(document, byClass('info-logo-mark')), "the home page's logo (.info-logo-mark)");
    const logoImage = upstream.findFirst(logoMark, (node) => node.tagName === 'img');

    const brand = {
        // The page's <title>: the browser tab's title.
        title: text(required(upstream.findFirst(document, (node) => node.tagName === 'title'), 'a <title>')),
        // The header's wordmark, tagline and release badge.
        wordmark: text(required(upstream.findFirst(header, byClass('app-header-wordmark')), 'a header wordmark')),
        tagline: text(required(upstream.findFirst(header, byClass('app-header-tagline')), 'a header tagline')),
        release: text(required(upstream.findFirst(header, byClass('app-header-version')), 'a header release badge')),
        logoAlt: upstream.attr(required(logoImage, "the home page's logo image"), 'alt') || '',
    };
    Object.entries(brand).forEach(([key, value]) => {
        if (!value) throw new Error(`The upstream page's ${key} is empty; update scripts/extract-brand.js.`);
    });
    write(path.join(DATA_DIR, 'brand.json'), `${JSON.stringify(brand, null, 4)}\n`);

    const logo = decodePng(embeddedPng(logoImage, "The home page's logo"));
    if (logo.width !== logo.height) throw new Error(`The logo is ${logo.width} x ${logo.height}; a square image is expected.`);
    write(path.join(ASSET_DIR, 'latch-logo.png'), encodePng(scaleDown(logo, LOGO_SIZE, LOGO_SIZE)));
    write(
        path.join(ASSET_DIR, 'corner-icon.png'),
        embeddedPng(upstream.findFirst(header, byClass('app-header-corner-icon', 'img')), "The header's corner icon")
    );
    SPLUNK_IMAGES.forEach(([name, size]) => write(path.join(STATIC_DIR, name), encodePng(scaleDown(logo, size, size))));

    console.log(`\n"${brand.title}", ${brand.release}; logo ${logo.width} x ${logo.height} scaled to ${LOGO_SIZE} and Splunk's sizes.`);
}

main();
