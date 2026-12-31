// Opening the address a link in a document names. It is whatever the document's
// author wrote, so the browser is asked to open only the kinds of address a
// link is for, and any other is left alone.
//
// Nothing here imports a sibling at runtime, so the tests can load it from `src`.

/** The schemes opened: a page or a file on the web, a mail, a call and a text message. */
const OPENED = new Set(["http:", "https:", "ftp:", "mailto:", "tel:", "sms:"]);

/** The scheme of `url` as the browser reads it, its colon with it, or `null`
 *  where it reads as no address. One that names no scheme is relative to the
 *  page, and has the page's. */
function schemeOf(url: string): string | null {
    try {
        // The browser's own parser, which reads past the spaces, line breaks and
        // capitals that a comparison of the text would have to know of.
        return new URL(url, document.baseURI).protocol;
    } catch {
        return null;
    }
}

/**
 * Open `url`, that of a link the user clicked: hand it to `onLinkClick`, the
 * host's, whatever its scheme, but for a script, since what a host does with a
 * link's URL is open it; or without one, open it in a new browser tab where its
 * scheme is one of {@link OPENED}. Any other opens nothing.
 */
export function openLink(url: string, onLinkClick: ((url: string) => void) | undefined): void {
    const scheme = schemeOf(url);
    if (onLinkClick) {
        if (scheme !== "javascript:") onLinkClick(url);
    } else if (scheme !== null && OPENED.has(scheme)) {
        window.open(url, "_blank", "noopener");
    }
}
