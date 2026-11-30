/** Quotes a CSV cell when it contains a comma, quote, or line break (RFC 4180). */
export function csvCell(value: unknown): string {
    const text = value === null || value === undefined ? '' : String(value);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
    return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

/** Builds a filesystem-safe file name fragment. */
export function safeFileName(value: string): string {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || 'export';
}

/**
 * Offers `content` to the user as a file download (generated entirely in the
 * browser). CSV gets a UTF-8 byte-order mark so Excel decodes it correctly.
 */
export function downloadFile(fileName: string, content: string, mimeType = 'text/csv;charset=utf-8'): void {
    const body = mimeType.startsWith('text/csv') ? `\uFEFF${content}` : content;
    const blob = new Blob([body], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(url), 0);
}
