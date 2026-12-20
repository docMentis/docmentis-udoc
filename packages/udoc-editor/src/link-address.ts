// What the Link dialog's Address reads as a link's target: a web address or an
// email address, written as a person writes one, and how a link's target shows
// in the box.

import type { TextHyperlink, TextHyperlinkTarget } from "@docmentis/udoc-wasm";

/** A scheme followed by `//` — `https://`, `ftp://` — or one that names no
 *  host: `mailto:`, `tel:`. */
const SCHEMED = /^(?:[a-z][a-z0-9+.-]*:\/\/|(?:mailto|tel|sms|callto|news):)/i;

/** An email address on its own: something, an `@`, and a domain with a dot. */
const EMAIL = /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/;

/** A host as a person writes one: a name with a dot, or `localhost`, with a
 *  port, a path, a query or a fragment after it. */
const HOST = /^(?:localhost|[^\s/?#.:]+(?:\.[^\s/?#.:]+)+)(?::\d+)?(?:[/?#]\S*)?$/i;

/**
 * The URL a link goes to for `address`, as typed into the Link dialog: as it is
 * where it names its scheme, `mailto:` before an email address, and `https://`
 * before a bare host (`example.com/page`), as Word and Google Docs complete
 * one. `null` where it is none of these, or empty.
 */
export function linkUrl(address: string): string | null {
    const typed = address.trim();
    if (typed === "" || /\s/.test(typed)) return null;
    if (SCHEMED.test(typed)) return typed;
    if (EMAIL.test(typed)) return `mailto:${typed}`;
    if (HOST.test(typed)) return `https://${typed}`;
    return null;
}

/** How `target` shows in the Link dialog's Address: its URL; a bookmark's name
 *  after a `#`; nothing for a slide, which the box can't name. */
export function shownAddress(target: TextHyperlinkTarget | undefined): string {
    if (target === undefined) return "";
    if ("url" in target) return target.url;
    if ("anchor" in target) return `#${target.anchor}`;
    return "";
}

/**
 * The link the Link dialog sets for `address`, given the `link` the selection
 * is in, if any: that link as it is where the address is what the dialog showed
 * for it, so a link to a bookmark or a slide keeps its target when only its
 * text changes; else one to {@link linkUrl}'s URL. A link it replaces keeps
 * how it shows — its tooltip, its frame, its color — and loses what went with
 * its old target: what following it did, and the place in it. `null` where
 * `address` reads as no URL.
 */
export function linkFor(address: string, link: TextHyperlink | undefined): TextHyperlink | null {
    if (link !== undefined && address.trim() === shownAddress(link.target)) return link;
    const url = linkUrl(address);
    if (url === null) return null;
    const next: TextHyperlink = { ...link, target: { url } };
    delete next.action;
    delete next.location;
    delete next.invalidUrl;
    delete next.endSound;
    delete next.extensionList;
    return next;
}
