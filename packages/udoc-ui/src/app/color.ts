/**
 * Colour as the paint panel handles it: the `#rrggbb` a paint carries, its
 * bytes, and hue / saturation / value — the custom picker's own coordinates
 * (its square is saturation across and value down, the strip beneath it hue).
 * Then contrast, for a colour a document brings into the UI: a sheet tab's, a
 * bookmark's. Pure, so it is tested off the DOM.
 */

/** A colour in HSV: `h` in degrees, `[0, 360)`; `s` and `v` in `[0, 1]`. */
export interface Hsv {
    h: number;
    s: number;
    v: number;
}

/** `text` as a lowercase `#rrggbb` — it may be `#rgb` or `#rrggbb`, the `#`
 *  optional, space around it ignored — or `null` when it is neither. */
export function parseHex(text: string): string | null {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim());
    if (!m?.[1]) return null;
    const digits = m[1].toLowerCase();
    return digits.length === 3 ? `#${[...digits].map((d) => d + d).join("")}` : `#${digits}`;
}

/** A `#rrggbb` hex's three bytes, `0..255`. */
export function hexToRgb(hex: string): [number, number, number] {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

/** Three channels, `0..255` (rounded and clamped), as a `#rrggbb` hex. */
export function rgbToHex(r: number, g: number, b: number): string {
    const h = (c: number) =>
        Math.round(Math.min(255, Math.max(0, c)))
            .toString(16)
            .padStart(2, "0");
    return `#${h(r)}${h(g)}${h(b)}`;
}

/** A `#rrggbb` hex in HSV. A grey has no hue of its own, and gets `0`. */
export function hexToHsv(hex: string): Hsv {
    const [r, g, b] = hexToRgb(hex).map((c) => c / 255) as [number, number, number];
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    let h = 0;
    if (d > 0) {
        if (max === r) h = ((g - b) / d) % 6;
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h = (h * 60 + 360) % 360;
    }
    return { h, s: max === 0 ? 0 : d / max, v: max };
}

/** An HSV colour as a `#rrggbb` hex. */
export function hsvToHex({ h, s, v }: Hsv): string {
    const f = (n: number): number => {
        const k = (n + h / 60) % 6;
        return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
    };
    return rgbToHex(f(5), f(3), f(1));
}

/** The contrast text needs against what it is on: WCAG's AA, for text of any size. */
const TEXT_CONTRAST = 4.5;

/** How much light a `#rrggbb` hex gives off, black `0` and white `1`: WCAG's
 *  relative luminance. */
function luminance(hex: string): number {
    const [r, g, b] = hexToRgb(hex).map((c) => {
        const v = c / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The contrast between two `#rrggbb` hexes as WCAG counts it: `1` for one
 *  colour twice, `21` for black and white. */
export function contrastRatio(a: string, b: string): number {
    const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
    return (light + 0.05) / (dark + 0.05);
}

/** `share` of one `#rrggbb` hex mixed with the rest of another, as CSS's
 *  `color-mix(in srgb, …)` mixes them. */
export function mixColors(hex: string, share: number, other: string): string {
    const [r, g, b] = hexToRgb(hex);
    const [r2, g2, b2] = hexToRgb(other);
    const mix = (c: number, c2: number) => c * share + c2 * (1 - share);
    return rgbToHex(mix(r, r2), mix(g, g2), mix(b, b2));
}

/** Black or white, whichever reads better on `background`: always at 4.5:1 or
 *  more. */
export function blackOrWhiteOn(background: string): string {
    return contrastRatio("#000000", background) >= contrastRatio("#ffffff", background) ? "#000000" : "#ffffff";
}

/** `hex` as text on `background`: as it is where it reads, otherwise darker, or
 *  lighter on a dark background, by as little as brings it to 4.5:1. */
export function readableOn(hex: string, background: string): string {
    const end = blackOrWhiteOn(background);
    for (let share = 1; share > 0; share -= 0.02) {
        const color = mixColors(hex, share, end);
        if (contrastRatio(color, background) >= TEXT_CONTRAST) return color;
    }
    return end;
}

/** How much of its text's colour the pointer tints a row with, where a host leaves
 *  `--udoc-state-hover-opacity` as it is. */
const HOVER_OPACITY = 0.06;

/** What an item of a PDF's outline shows in, its own colour being `color`, on a
 *  panel of `background` (`null` where that isn't known): one that reads there,
 *  with the pointer over it too. */
export function outlineItemColor(color: string, background: string | null): string {
    if (background === null) return color;
    return readableOn(color, mixColors(blackOrWhiteOn(background), HOVER_OPACITY, background));
}

/** What the tab of a sheet coloured `color` is drawn in: all of that colour while
 *  it is open, and half of it over the status bar's, `background`, while it is
 *  closed (all of it where that isn't known). Its label is black or white,
 *  whichever reads better on that. */
export function sheetTabColors(color: string, background: string | null) {
    const tint = background === null ? color : mixColors(color, 0.5, background);
    return {
        open: { fill: color, label: blackOrWhiteOn(color) },
        closed: { fill: tint, label: blackOrWhiteOn(tint) },
    };
}
