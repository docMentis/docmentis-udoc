// Move snapping: where a dragged selection lands once it is pulled onto the
// lines it comes near — the sides and centre lines of its page and of the
// other objects on it, which the engine reads once as the drag starts
// (`WorkerClient.snapTargets`) — and the guides that show what it lined up
// with.
//
// Everything is in the page-local points the targets and the drag's delta are
// already in, so a turned page view needs nothing of its own here. Each axis
// snaps on its own: the box's left, centre and right are compared with the
// vertical lines, its top, middle and bottom with the horizontal ones, and the
// nearest within the tolerance wins. Every line the winning distance lines the
// box up with is drawn, so a box landing flush with two objects at once shows
// both.
//
// Pure, with type-only imports, so `node --test` runs it straight off disk.

import type { SnapLine, SnapTargets } from "../../geometry.js";

/** A box along the page's axes, in page-local points. */
export interface SnapBox {
    readonly x0: number;
    readonly y0: number;
    readonly x1: number;
    readonly y1: number;
}

/** A move delta in page-local points. */
export interface SnapDelta {
    readonly x: number;
    readonly y: number;
}

/**
 * A guide to draw: a line the snapped box lies on, in page-local points —
 * vertical at x = `at` for axis `"x"`, horizontal at y = `at` for `"y"` —
 * running from `from` to `to` along it, which covers both the box and what it
 * lined up with.
 */
export interface SnapGuide {
    readonly axis: "x" | "y";
    readonly at: number;
    readonly from: number;
    readonly to: number;
}

/** Where a drag snapped to: the delta to move by, and the guides to draw. */
export interface Snapped {
    readonly delta: SnapDelta;
    readonly guides: readonly SnapGuide[];
}

/** Which axes snap: an axis that doesn't moves by the raw delta alone. */
export interface SnapAxes {
    readonly x: boolean;
    readonly y: boolean;
}

/** How far apart, in points, two distances can be and still count as the same
 *  — float noise between boxes a document lines up. */
const SAME = 1e-6;

const BOTH: SnapAxes = { x: true, y: true };

/** The best pull on one axis: how far to move, and the lines that distance
 *  lines the box up with. */
interface AxisSnap {
    readonly shift: number;
    readonly lines: readonly SnapLine[];
}

/**
 * The box's three lines on one axis after the raw move — low side, centre,
 * high side — pulled onto the nearest of `lines` within `tolerance`: how far to
 * shift it, and every line that shift lines one of its lines up with. No shift
 * and no lines with none within reach.
 */
function snapAxis(low: number, high: number, lines: readonly SnapLine[], tolerance: number): AxisSnap {
    const sides = [low, (low + high) / 2, high];
    let best = Infinity;
    for (const line of lines) {
        for (const side of sides) {
            const gap = line.at - side;
            if (Math.abs(gap) <= tolerance && Math.abs(gap) < Math.abs(best) - SAME) best = gap;
        }
    }
    if (best === Infinity) return { shift: 0, lines: [] };
    const hit = lines.filter((line) => sides.some((side) => Math.abs(line.at - side - best) <= SAME));
    return { shift: best, lines: hit };
}

/**
 * Where a drag moving `box` by `raw` lands once snapped to `targets` — each
 * axis `axes` lets snap pulled onto the nearest line within `tolerance`
 * points — and the guides of every line it lands on, each run along the
 * moved box as well as what the line marks. `targets` `null` (a doc type
 * that offers none, or a read not back yet) moves by `raw` with no guides.
 */
export function snapDelta(
    box: SnapBox,
    raw: SnapDelta,
    targets: SnapTargets | null,
    tolerance: number,
    axes: SnapAxes = BOTH,
): Snapped {
    if (!targets || !(tolerance > 0)) return { delta: raw, guides: [] };
    const x = axes.x ? snapAxis(box.x0 + raw.x, box.x1 + raw.x, targets.x, tolerance) : null;
    const y = axes.y ? snapAxis(box.y0 + raw.y, box.y1 + raw.y, targets.y, tolerance) : null;
    const delta = { x: raw.x + (x?.shift ?? 0), y: raw.y + (y?.shift ?? 0) };
    const moved = { x0: box.x0 + delta.x, y0: box.y0 + delta.y, x1: box.x1 + delta.x, y1: box.y1 + delta.y };
    const guides: SnapGuide[] = [];
    for (const line of x?.lines ?? []) {
        guides.push({ axis: "x", at: line.at, from: Math.min(line.from, moved.y0), to: Math.max(line.to, moved.y1) });
    }
    for (const line of y?.lines ?? []) {
        guides.push({ axis: "y", at: line.at, from: Math.min(line.from, moved.x0), to: Math.max(line.to, moved.x1) });
    }
    return { delta, guides };
}

/**
 * `raw` held to the axis it moves further along — Shift's straight drag, which
 * moves the selection only across or only down the page — with the axes left
 * to snap: only the one it moves along.
 */
export function lockAxis(raw: SnapDelta): { delta: SnapDelta; axes: SnapAxes } {
    return Math.abs(raw.x) >= Math.abs(raw.y)
        ? { delta: { x: raw.x, y: 0 }, axes: { x: true, y: false } }
        : { delta: { x: 0, y: raw.y }, axes: { x: false, y: true } };
}
