import type { Affine, Rect, WasmSession } from "@docmentis/udoc-wasm";

import type { Paged } from "../../render.ts";

/** The plane of a presentation's slides: a page per slide, in slide order. */
export const SLIDES = 0;

/** Where a shape stands on its slide, in points: its box as it would stand unturned, and how far it's turned. */
export interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
    rotation?: number;
}

/** Where a shape stands, by its id: undefined for one with nowhere to stand. */
export type Place = (id: string) => Box | undefined;

/** A slide's page as laid out: what the layout says of the slide. */
export type SlidePage = ReturnType<ReturnType<WasmSession["presentation"]["layout"]["plane"]>["page"]>;

/**
 * Slide `n`'s page, the slide laid out where it isn't current: undefined for
 * a slide that fails to lay out, which still reads.
 */
export function laidOut(session: WasmSession, n: number): SlidePage | undefined {
    const plane = session.presentation.layout.plane(SLIDES);
    try {
        plane.update({ pages: { start: n - 1, limit: n - 1 } });
    } catch {
        return undefined;
    }
    return plane.page(n - 1);
}

/**
 * Where each shape on slide `n` stands, the slide laid out where it isn't
 * current. Nowhere on a slide that fails to lay out, which still reads.
 */
export function placer(session: WasmSession, n: number): Place {
    const page = laidOut(session, n);
    return (id) => {
        const placement = page?.nodePlacement(id);
        return placement && boxOf(...placement);
    };
}

/**
 * `bounds`, lifted onto the slide by `transform`, as a presentation gives a
 * shape's box: where it would stand unturned, its size, and how far it's
 * turned clockwise about its center, to a tenth. A mirrored shape reads as one
 * turned the other way up, as it looks.
 */
export function boxOf(bounds: Rect, transform: Affine): Box {
    const { x, y, width, height, rotation: degrees } = exactBox(bounds, transform);
    // Rounded after it's brought into a turn, so 359.96° reads as none.
    const rotation = round(degrees) % 360;
    return {
        x: round(x),
        y: round(y),
        width: round(width),
        height: round(height),
        ...(rotation ? { rotation } : {}),
    };
}

/** `bounds`, lifted onto the slide by `transform`, as `boxOf` reads it, unrounded, its turn in [0, 360). */
export function exactBox(bounds: Rect, transform: Affine): Required<Box> {
    const at = (x: number, y: number) => ({
        x: transform.scaleX * x + transform.skewX * y + transform.translateX,
        y: transform.skewY * x + transform.scaleY * y + transform.translateY,
    });
    // Its upper left, upper right and lower left corners.
    const [a, b, d] = [at(bounds.x0, bounds.y0), at(bounds.x1, bounds.y0), at(bounds.x0, bounds.y1)];
    const width = Math.hypot(b.x - a.x, b.y - a.y);
    const height = Math.hypot(d.x - a.x, d.y - a.y);
    // The middle of a diagonal is the middle of the box.
    const [x, y] = [(b.x + d.x) / 2 - width / 2, (b.y + d.y) / 2 - height / 2];
    // Its left edge runs down when it's unturned, mirrored left to right or
    // not; a box without one, a level line's, turns as its top edge does.
    const degrees =
        height > 0
            ? (Math.atan2(d.y - a.y, d.x - a.x) * 180) / Math.PI - 90
            : (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    return { x, y, width, height, rotation: ((degrees % 360) + 360) % 360 };
}

/** `value` to a tenth, closer than anyone places a shape by hand. */
export function round(value: number): number {
    return Math.round(value * 10) / 10 || 0;
}

/** A presentation's slides, each laid out on its own, all of them known from the open. */
export const presentationSlides: Paged = {
    plane: SLIDES,
    layOut(session, first, last) {
        const count = session.presentation.model.root.slideIds().length;
        const { layout } = session.presentation;
        for (let page = first; page <= Math.min(last, count - 1); page++) {
            layout.plane(SLIDES).update({ pages: { start: page, limit: page } });
        }
        return count;
    },
};
