/** Fired on the document once the address is on the visitor's clipboard. */
export const EMAIL_COPIED = 'emailcopied';

/** Puts a text on the clipboard. Browsers only offer the clipboard itself to pages with a certificate. */
export async function copyText(text: string) {
    try {
        await navigator.clipboard.writeText(text);

        return true;
    } catch {
        return copyBySelection(text);
    }
}

/** The way every browser still supports without one: select a text and have the page copy it. */
function copyBySelection(text: string) {
    const focused = document.activeElement;
    const field = document.createElement('textarea');
    field.value = text;
    field.readOnly = true;
    Object.assign(field.style, { position: 'fixed', top: '0', opacity: '0' });
    document.body.append(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();

    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });

    return copied;
}
