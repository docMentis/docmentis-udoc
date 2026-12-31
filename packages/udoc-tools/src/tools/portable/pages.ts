import type { Action, Affine, Annotation, Color, Destination, Page, Rect, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import type { Paged } from "../../render.ts";
import { VIEWER } from "../../search.ts";

/**
 * The index of the page a bookmark or a link goes to, as a reader follows
 * it: where its action goes, a structure element before a page, else to its
 * destination, a named one through the document's named destinations. None where
 * it goes elsewhere, another file, a web page or a script, or to a page the
 * document no longer holds.
 */
export function pageOf(
    session: WasmSession,
    { action, destination }: { action: Action | null; destination: Destination | null },
): number | undefined {
    const kind = action?.kind;
    const goTo = typeof kind === "object" && "goTo" in kind ? kind.goTo : null;
    const element = goTo?.structureDestination;
    const goes = [element ? { structure: element } : null, kind === undefined ? destination : goTo?.destination];
    const { portable } = session;
    for (const at of goes) {
        const explicit = at ? portable.resolveDestination(at) : undefined;
        if (explicit && "explicit" in explicit) return portable.model.root.pageIndexById(explicit.explicit.page);
    }
    return undefined;
}

/** A box on a page, in points from its top left corner as it shows. */
export const box = z
    .object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() })
    .describe(
        "Where it is on the page, in points, 72 to the inch: from the page's top left corner as it shows, turned " +
            "as it's turned, across and down, as get_structure sizes the page.",
    );

/** A box on a page, as read. */
export type Box = z.output<typeof box>;

/**
 * `rect`, a rectangle on `page` as the model holds it, as a box on the page as
 * it shows: turned as the page is, to a tenth of a point. The model holds a
 * page upright, from its media box's top left corner and down, the media box
 * itself from 0, 0, as get_structure sizes it.
 */
export function boxOn(page: Page, rect: Rect): Box {
    const { x0, y0, x1, y1 } = page.mediaBox;
    const [width, height] = [Math.abs(x1 - x0), Math.abs(y1 - y0)];
    const across = Math.abs(rect.x1 - rect.x0);
    const down = Math.abs(rect.y1 - rect.y0);
    const x = Math.min(rect.x0, rect.x1) - Math.min(x0, x1);
    const y = Math.min(rect.y0, rect.y1) - Math.min(y0, y1);
    const turned: Box =
        page.rotation === "clockwise90"
            ? { x: height - (y + down), y: x, width: down, height: across }
            : page.rotation === "clockwise180"
              ? { x: width - (x + across), y: height - (y + down), width: across, height: down }
              : page.rotation === "clockwise270"
                ? { x: y, y: width - (x + across), width: down, height: across }
                : { x, y, width: across, height: down };
    const tenth = (n: number) => Math.round(n * 10) / 10;
    return { x: tenth(turned.x), y: tenth(turned.y), width: tenth(turned.width), height: tenth(turned.height) };
}

/** A point on a page, in points from its top left corner as it shows. */
export const point = z
    .object({ x: z.number(), y: z.number() })
    .describe("A point on the page, in points from its top left corner as it shows, across and down.");

/** The size of `page` upright, as the model holds it, and its media box's top left corner. */
function upright(page: Page): { width: number; height: number; left: number; top: number } {
    const { x0, y0, x1, y1 } = page.mediaBox;
    return { width: Math.abs(x1 - x0), height: Math.abs(y1 - y0), left: Math.min(x0, x1), top: Math.min(y0, y1) };
}

/** `at`, a point on `page` as it shows, as the model holds it: {@link boxOn}'s turn undone. */
export function pointOn(page: Page, at: { x: number; y: number }): { x: number; y: number } {
    const { width, height, left, top } = upright(page);
    const [x, y] =
        page.rotation === "clockwise90"
            ? [at.y, height - at.x]
            : page.rotation === "clockwise180"
              ? [width - at.x, height - at.y]
              : page.rotation === "clockwise270"
                ? [width - at.y, at.x]
                : [at.x, at.y];
    return { x: x + left, y: y + top };
}

/** `given`, a box on `page` as it shows, as the rectangle the model holds: {@link boxOn} undone. */
export function rectOn(page: Page, given: Box): Rect {
    const a = pointOn(page, given);
    const b = pointOn(page, { x: given.x + given.width, y: given.y + given.height });
    return { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) };
}

/** A move of `dx` across and `dy` down `page` as it shows, as the model holds it. */
export function moveOn(page: Page, dx: number, dy: number): { dx: number; dy: number } {
    const from = pointOn(page, { x: 0, y: 0 });
    const to = pointOn(page, { x: dx, y: dy });
    return { dx: to.x - from.x, dy: to.y - from.y };
}

/**
 * A resize by `sx` across and `sy` down `page` as it shows, about the point
 * `x`, `y` of each box, as fractions of it from its top left corner as it
 * shows, as the model holds them: across and down swapped on a page turned a
 * quarter, and the fractions turned with the page.
 */
export function resizeOn(
    page: Page,
    { sx, sy, x, y }: { sx: number; sy: number; x: number; y: number },
): { sx: number; sy: number; anchorX: number; anchorY: number } {
    switch (page.rotation) {
        case "clockwise90":
            return { sx: sy, sy: sx, anchorX: y, anchorY: 1 - x };
        case "clockwise180":
            return { sx, sy, anchorX: 1 - x, anchorY: 1 - y };
        case "clockwise270":
            return { sx: sy, sy: sx, anchorX: 1 - y, anchorY: x };
        default:
            return { sx, sy, anchorX: x, anchorY: y };
    }
}

/**
 * How `page` turns what the model holds into what shows: the affine taking a
 * point the model holds to the point on the page as it shows, {@link boxOn}'s
 * turn as a matrix.
 */
export function turnOf(page: Page): Affine {
    const { width, height, left, top } = upright(page);
    // x' = scaleX·x + skewX·y + translateX, y' = skewY·x + scaleY·y + translateY.
    switch (page.rotation) {
        case "clockwise90":
            return { scaleX: 0, skewY: 1, skewX: -1, scaleY: 0, translateX: height + top, translateY: -left };
        case "clockwise180":
            return { scaleX: -1, skewY: 0, skewX: 0, scaleY: -1, translateX: width + left, translateY: height + top };
        case "clockwise270":
            return { scaleX: 0, skewY: -1, skewX: 1, scaleY: 0, translateX: -top, translateY: width + left };
        default:
            return { scaleX: 1, skewY: 0, skewX: 0, scaleY: 1, translateX: -left, translateY: -top };
    }
}

/** `a` after `b`: the affine applying `b`, then `a`. */
export function after(a: Affine, b: Affine): Affine {
    return {
        scaleX: a.scaleX * b.scaleX + a.skewX * b.skewY,
        skewY: a.skewY * b.scaleX + a.scaleY * b.skewY,
        skewX: a.scaleX * b.skewX + a.skewX * b.scaleY,
        scaleY: a.skewY * b.skewX + a.scaleY * b.scaleY,
        translateX: a.scaleX * b.translateX + a.skewX * b.translateY + a.translateX,
        translateY: a.skewY * b.translateX + a.scaleY * b.translateY + a.translateY,
    };
}

/** The affine undoing `a`, which turns and moves only, as {@link turnOf}'s do. */
export function inverse(a: Affine): Affine {
    const det = a.scaleX * a.scaleY - a.skewX * a.skewY;
    const scaleX = a.scaleY / det;
    const skewY = -a.skewY / det;
    const skewX = -a.skewX / det;
    const scaleY = a.scaleX / det;
    return {
        scaleX,
        skewY,
        skewX,
        scaleY,
        translateX: -(scaleX * a.translateX + skewX * a.translateY),
        translateY: -(skewY * a.translateX + scaleY * a.translateY),
    };
}

/** `delta`, a change on `page` as it shows, as the model holds it. */
export function changeOn(page: Page, delta: Affine): Affine {
    const turn = turnOf(page);
    return after(inverse(turn), after(delta, turn));
}

/** A PDF color, as a tool's input takes one. */
export const hex = z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/u, { message: "A color is `#RRGGBB`." })
    .describe("A color, `#RRGGBB`.");

/** `given`, `#RRGGBB`, as a PDF's RGB color. */
export function colorOf(given: string): Color {
    const rgb = Number.parseInt(given.slice(1), 16);
    return { components: [rgb >> 16, (rgb >> 8) & 0xff, rgb & 0xff].map((c) => c / 255), colorSpace: "deviceRgb" };
}

/**
 * `color` as `#RRGGBB`: gray, RGB and CMYK by their usual conversions.
 * Undefined for one in a color space of the file's own, which only its
 * appearance says how to paint.
 */
export function hexOf(color: Color): string | undefined {
    const c = color.components;
    let rgb: number[];
    if (color.colorSpace === "deviceGray" && c.length === 1) {
        rgb = [c[0]!, c[0]!, c[0]!];
    } else if ((color.colorSpace === "deviceRgb" || color.colorSpace === "srgb") && c.length === 3) {
        rgb = c;
    } else if (color.colorSpace === "deviceCmyk" && c.length === 4) {
        const k = 1 - c[3]!;
        rgb = [(1 - c[0]!) * k, (1 - c[1]!) * k, (1 - c[2]!) * k];
    } else {
        return undefined;
    }
    const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
    return `#${rgb.map((v) => byte(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/** What `annotation` is, as the PDF names its subtype: `highlight`, `freeText`, `link`, …. */
export function kindOf({ kind }: Annotation): string {
    if (typeof kind === "string") return kind;
    if ("unknown" in kind) return kind.unknown.subtype;
    return Object.keys(kind)[0] ?? "unknown";
}

/** A PDF's pages, each laid out on its own, all of them known from the open. */
export const portablePages: Paged = {
    plane: () => 0,
    layOut(session, first, last) {
        const count = session.portable.model.root.pageIds().length;
        if (first < count) session.updateLayout(VIEWER, { pages: { start: first, limit: Math.min(last, count - 1) } });
        return count;
    },
};
