/**
 * Copies text to the clipboard. The async Clipboard API only exists in
 * secure contexts (HTTPS or localhost), and Splunk Web is often served over
 * plain HTTP, so this falls back to a temporary textarea + execCommand.
 * Resolves to whether the copy succeeded.
 */
export async function copyText(text: string): Promise<boolean> {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // Fall through to the legacy path (e.g. permission denied).
        }
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-1000px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    const previousFocus = document.activeElement as HTMLElement | null;
    textarea.select();
    let copied = false;
    try {
        copied = document.execCommand('copy');
    } catch {
        copied = false;
    }
    document.body.removeChild(textarea);
    previousFocus?.focus?.();
    return copied;
}
