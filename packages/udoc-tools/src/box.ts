import type { Affine, Rect } from "@docmentis/udoc-wasm";

/** Where a shape stands on its page or slide, in points: its box as it would stand unturned, and how far it's turned. */
export interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
    rotation?: number;
}

/**
 * `bounds`, lifted onto the page by `transform`, as a read gives a shape's
 * box: where it would stand unturned, its size, and how far it's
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

/** `bounds`, lifted onto the page by `transform`, as `boxOf` reads it, unrounded, its turn in [0, 360). */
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

/** `outer` after `inner`: the transform that lifts by `inner`, then by `outer`. */
export function concat(outer: Affine, inner: Affine): Affine {
    return {
        scaleX: outer.scaleX * inner.scaleX + outer.skewX * inner.skewY,
        skewY: outer.skewY * inner.scaleX + outer.scaleY * inner.skewY,
        skewX: outer.scaleX * inner.skewX + outer.skewX * inner.scaleY,
        scaleY: outer.skewY * inner.skewX + outer.scaleY * inner.scaleY,
        translateX: outer.scaleX * inner.translateX + outer.skewX * inner.translateY + outer.translateX,
        translateY: outer.skewY * inner.translateX + outer.scaleY * inner.translateY + outer.translateY,
    };
}

/** The rect `rect` covers once `transform` lifts it: where a turned one stands, upright, on its page. */
export function lifted(rect: Rect, transform: Affine): Rect {
    const at = (x: number, y: number): [number, number] => [
        transform.scaleX * x + transform.skewX * y + transform.translateX,
        transform.skewY * x + transform.scaleY * y + transform.translateY,
    ];
    const corners = [at(rect.x0, rect.y0), at(rect.x1, rect.y0), at(rect.x0, rect.y1), at(rect.x1, rect.y1)];
    const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)];
    return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/** The rect `a` and `b` cover together: `b` where `a` is none. */
export function union(a: Rect | undefined, b: Rect): Rect {
    if (!a) return b;
    return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
}

/** The transform that moves a space by `x` across and `y` down: a cell's space into its table's, from its corner. */
export function translation(x: number, y: number): Affine {
    return { scaleX: 1, skewY: 0, skewX: 0, scaleY: 1, translateX: x, translateY: y };
}
