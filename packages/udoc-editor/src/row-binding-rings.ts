// How a deck's row binding places stand beside their rows on a slide: each
// one's brackets as far out as a slide binding place's around its slide, a
// ring further out for each ring of row binding places inside it — a choice
// of rows' options and otherwise inside their choice — so brackets of places
// beginning or ending on one row stand apart.
import type { BindingPlaceGeometry } from "./automation-binding-places.js";

/** Two edges of rows nearer than this, in page points, are one. */
const SAME = 1.5;

/** How many rings of row binding places stand inside each one on page `page`
 *  among `geometries`, by id: 0 for one with none inside it, else one more
 *  than the most inside any one inside it. One stands inside another of its
 *  table where its rows are among the other's, and where they are all of them,
 *  after it, as a page lists each before those inside it. */
export function rowRings(geometries: readonly BindingPlaceGeometry[], page: number): Map<string, number> {
    const bands = geometries.flatMap((geometry, order) => {
        if (geometry.level !== "rows") return [];
        const points = geometry.quads.filter((quad) => quad.page === page).flatMap((quad) => quad.points);
        if (points.length === 0) return [];
        const xs = points.map((p) => p.x);
        const ys = points.map((p) => p.y);
        return [
            {
                id: geometry.id,
                order,
                left: Math.min(...xs),
                right: Math.max(...xs),
                top: Math.min(...ys),
                bottom: Math.max(...ys),
            },
        ];
    });
    type Band = (typeof bands)[number];
    const near = (a: number, b: number) => Math.abs(a - b) < SAME;
    const inside = (inner: Band, outer: Band) =>
        inner !== outer &&
        near(inner.left, outer.left) &&
        near(inner.right, outer.right) &&
        inner.top > outer.top - SAME &&
        inner.bottom < outer.bottom + SAME &&
        (inner.order > outer.order || inner.top > outer.top + SAME || inner.bottom < outer.bottom - SAME);
    const rings = new Map<string, number>();
    const ring = (band: Band): number => {
        const known = rings.get(band.id);
        if (known !== undefined) return known;
        const value = bands
            .filter((other) => inside(other, band))
            .reduce((most, other) => Math.max(most, ring(other) + 1), 0);
        rings.set(band.id, value);
        return value;
    };
    for (const band of bands) ring(band);
    return rings;
}
