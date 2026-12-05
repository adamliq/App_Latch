/*
 * A minimal PNG codec for the brand images: 8-bit RGBA, non-interlaced
 * (what the upstream page embeds), over Node's own zlib. Enough to read an
 * image, scale it down and write it back, so generating the app's icons
 * needs no image library.
 */
const zlib = require('zlib');

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CHANNELS = 4;

const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
        let c = n;
        for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
    }
    return table;
})();

function crc32(buffer) {
    let crc = 0xffffffff;
    for (let i = 0; i < buffer.length; i += 1) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
}

/** PNG's Paeth predictor: whichever of left, up and upper-left is closest to left + up - upper-left. */
function paeth(a, b, c) {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    return pb <= pc ? b : c;
}

/** What a filter type predicts for byte `x` of a scanline, from the bytes already known. */
function predict(filter, line, previous, x) {
    const left = x >= CHANNELS ? line[x - CHANNELS] : 0;
    const up = previous ? previous[x] : 0;
    const upLeft = previous && x >= CHANNELS ? previous[x - CHANNELS] : 0;
    switch (filter) {
        case 0:
            return 0;
        case 1:
            return left;
        case 2:
            return up;
        case 3:
            return (left + up) >> 1;
        case 4:
            return paeth(left, up, upLeft);
        default:
            throw new Error(`Unknown PNG filter type ${filter}.`);
    }
}

/** Reads a PNG into `{ width, height, pixels }`, pixels as RGBA bytes, row by row. */
function decodePng(buffer) {
    if (!buffer.subarray(0, 8).equals(SIGNATURE)) throw new Error('Not a PNG file.');
    let header = null;
    const data = [];
    let offset = 8;
    while (offset < buffer.length) {
        const length = buffer.readUInt32BE(offset);
        const type = buffer.toString('latin1', offset + 4, offset + 8);
        const body = buffer.subarray(offset + 8, offset + 8 + length);
        if (type === 'IHDR') {
            header = {
                width: body.readUInt32BE(0),
                height: body.readUInt32BE(4),
                bitDepth: body[8],
                colorType: body[9],
                interlace: body[12],
            };
        } else if (type === 'IDAT') {
            data.push(body);
        } else if (type === 'IEND') {
            break;
        }
        offset += 12 + length;
    }
    if (!header) throw new Error('PNG has no IHDR chunk.');
    const { width, height, bitDepth, colorType, interlace } = header;
    if (bitDepth !== 8 || colorType !== 6 || interlace !== 0) {
        throw new Error(
            `Unsupported PNG (bit depth ${bitDepth}, colour type ${colorType}, interlace ${interlace}): ` +
                'only 8-bit RGBA, non-interlaced images are handled.'
        );
    }
    const stride = width * CHANNELS;
    const raw = zlib.inflateSync(Buffer.concat(data));
    if (raw.length !== (stride + 1) * height) throw new Error('PNG image data has an unexpected length.');
    const pixels = Buffer.alloc(stride * height);
    for (let y = 0; y < height; y += 1) {
        const start = y * (stride + 1);
        const filter = raw[start];
        const line = pixels.subarray(y * stride, (y + 1) * stride);
        const previous = y > 0 ? pixels.subarray((y - 1) * stride, y * stride) : null;
        for (let x = 0; x < stride; x += 1) {
            line[x] = (raw[start + 1 + x] + predict(filter, line, previous, x)) & 0xff;
        }
    }
    return { width, height, pixels };
}

/** Writes `{ width, height, pixels }` (RGBA bytes) as a PNG, choosing each row's filter by the usual smallest-residue heuristic. */
function encodePng({ width, height, pixels }) {
    const stride = width * CHANNELS;
    if (pixels.length !== stride * height) throw new Error('Pixel data does not match the image size.');
    const raw = Buffer.alloc((stride + 1) * height);
    const candidate = Buffer.alloc(stride);
    for (let y = 0; y < height; y += 1) {
        const line = pixels.subarray(y * stride, (y + 1) * stride);
        const previous = y > 0 ? pixels.subarray((y - 1) * stride, y * stride) : null;
        const start = y * (stride + 1);
        let bestScore = Infinity;
        for (let filter = 0; filter < 5; filter += 1) {
            let score = 0;
            for (let x = 0; x < stride; x += 1) {
                const value = (line[x] - predict(filter, line, previous, x)) & 0xff;
                candidate[x] = value;
                score += value < 128 ? value : 256 - value;
            }
            if (score < bestScore) {
                bestScore = score;
                raw[start] = filter;
                candidate.copy(raw, start + 1);
            }
        }
    }
    const chunk = (type, body) => {
        const typed = Buffer.concat([Buffer.from(type, 'latin1'), body]);
        const out = Buffer.alloc(typed.length + 8);
        out.writeUInt32BE(body.length, 0);
        typed.copy(out, 4);
        out.writeUInt32BE(crc32(typed), typed.length + 4);
        return out;
    };
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header[8] = 8; // bit depth
    header[9] = 6; // RGBA
    return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** For each output pixel along one axis: the source pixels it covers and how much of it each one fills. */
function coverage(sourceSize, targetSize) {
    const scale = sourceSize / targetSize;
    return Array.from({ length: targetSize }, (_unused, index) => {
        const start = index * scale;
        const end = (index + 1) * scale;
        const spans = [];
        for (let source = Math.floor(start); source < Math.ceil(end) && source < sourceSize; source += 1) {
            const weight = Math.min(end, source + 1) - Math.max(start, source);
            if (weight > 0) spans.push([source, weight / scale]);
        }
        return spans;
    });
}

/**
 * Scales an image down by area averaging: each output pixel is the average
 * of the source pixels it covers, weighted by how much of each it covers.
 * Colour is averaged premultiplied by alpha, so transparent pixels don't
 * tint the edges of the shape.
 */
function scaleDown(image, width, height) {
    if (width > image.width || height > image.height) throw new Error('scaleDown only makes an image smaller.');
    const columns = coverage(image.width, width);
    const rows = coverage(image.height, height);
    // Horizontal pass: source rows at the new width, premultiplied.
    const narrow = new Float64Array(width * image.height * CHANNELS);
    for (let y = 0; y < image.height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            const out = (y * width + x) * CHANNELS;
            columns[x].forEach(([source, weight]) => {
                const at = (y * image.width + source) * CHANNELS;
                const alpha = (image.pixels[at + 3] / 255) * weight;
                narrow[out] += image.pixels[at] * alpha;
                narrow[out + 1] += image.pixels[at + 1] * alpha;
                narrow[out + 2] += image.pixels[at + 2] * alpha;
                narrow[out + 3] += alpha;
            });
        }
    }
    // Vertical pass, then back to straight alpha.
    const pixels = Buffer.alloc(width * height * CHANNELS);
    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            let red = 0;
            let green = 0;
            let blue = 0;
            let alpha = 0;
            rows[y].forEach(([source, weight]) => {
                const at = (source * width + x) * CHANNELS;
                red += narrow[at] * weight;
                green += narrow[at + 1] * weight;
                blue += narrow[at + 2] * weight;
                alpha += narrow[at + 3] * weight;
            });
            const out = (y * width + x) * CHANNELS;
            if (alpha > 0) {
                pixels[out] = Math.round(Math.min(255, red / alpha));
                pixels[out + 1] = Math.round(Math.min(255, green / alpha));
                pixels[out + 2] = Math.round(Math.min(255, blue / alpha));
            }
            pixels[out + 3] = Math.round(Math.min(1, alpha) * 255);
        }
    }
    return { width, height, pixels };
}

module.exports = { decodePng, encodePng, scaleDown };
