/**
 * A picture for the tests that insert one, and a host that reads it: a PNG of
 * 96 by 48 pixels, 72 by 36 points, its quarters red, green, blue and yellow.
 */

/** Its bytes, in base64. */
export const PNG =
    "iVBORw0KGgoAAAANSUhEUgAAAGAAAAAwCAIAAABhdOiYAAAAeklEQVR4nO3QMQ3AMBAEsMB5EAXRuegKJyACohACIer0N1gyAo9VFaXeO8po" +
    "HxEkSJCgIO0jggQJEhREkCBBggQJEiRIUIj2EUGCBAkKIugUVM+M8s0riiBBggQJEiRIkKAQ7SOCBAkSFESQIEGCBAkSJEhQiPYRQf9snSrK" +
    "aagK2zgAAAAASUVORK5CYII=";

/** An SVG as a drawing program writes one, a comment before its root: 120 by 60 pixels, 90 by 45 points. */
export const SVG =
    '<?xml version="1.0"?>\n<!-- Generator: a drawing program -->\n' +
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="120" height="60" fill="#0b6e4f"/></svg>';

/** What a host reads at `four.png`, `logo.svg` and `notes.txt`, and nothing else. */
const FILES: Readonly<Record<string, Uint8Array>> = {
    "four.png": Uint8Array.from(atob(PNG), (char) => char.charCodeAt(0)),
    "logo.svg": new TextEncoder().encode(SVG),
    "notes.txt": new TextEncoder().encode("No picture."),
};

/** The context of a call by a host that reads {@link FILES}. */
export const READING = {
    readFile: async (path: string): Promise<Uint8Array> => {
        const file = FILES[path];
        if (!file) throw new Error("no such file");
        return file;
    },
};
