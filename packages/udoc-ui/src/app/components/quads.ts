/**
 * The shapes a search match is drawn in, from its quads: the engine gives one
 * for each piece of text a match covers, which a PDF may cut anywhere, even
 * between two letters of a word.
 */

import type { Point, SearchQuad } from "@docmentis/udoc-wasm";

/** A quad's corners: top left, top right, bottom right, bottom left. */
type Corners = SearchQuad["points"];

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** How far the left side of `b` is from the right side of `a`, where the two are in one
 *  line of text, with a space between them at most; otherwise `Infinity`. */
function gap(a: Corners, b: Corners): number {
    const between = distance(middle(a[1], a[2]), middle(b[0], b[3]));
    const height = Math.min(distance(a[1], a[2]), distance(b[0], b[3]));
    return between <= height / 2 ? between : Infinity;
}

/**
 * `quads`, in reading order, with those that follow on from each other in a line
 * joined into one polygon, which goes along their tops and back along their
 * bottoms. Text read from right to left has each quad left of the one before: a
 * narrow letter is near both ends of the one it follows, and joins the nearer.
 */
export function joinQuads(quads: readonly Corners[]): Point[][] {
    const runs: { first: Corners; last: Corners; tops: Point[]; bottoms: Point[] }[] = [];
    for (const quad of quads) {
        const [topLeft, topRight, bottomRight, bottomLeft] = quad;
        const run = runs.at(-1);
        const after = run ? gap(run.last, quad) : Infinity;
        const before = run ? gap(quad, run.first) : Infinity;
        if (run && after < Infinity && after <= before) {
            run.last = quad;
            run.tops.push(topLeft, topRight);
            run.bottoms.push(bottomLeft, bottomRight);
        } else if (run && before < Infinity) {
            run.first = quad;
            run.tops.unshift(topLeft, topRight);
            run.bottoms.unshift(bottomLeft, bottomRight);
        } else {
            runs.push({ first: quad, last: quad, tops: [topLeft, topRight], bottoms: [bottomLeft, bottomRight] });
        }
    }
    return runs.map((run) => [...run.tops, ...run.bottoms.reverse()]);
}
