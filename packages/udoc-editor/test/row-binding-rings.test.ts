/**
 * A deck's row binding places as the canvas brackets them beside their rows:
 * one around another a ring further out, a choice of rows' parts inside it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { BindingPlaceGeometry } from "../src/automation-binding-places.ts";
import { rowRings } from "../src/row-binding-rings.ts";

/** A band of rows across a table from `left` to `right`, `top` to `bottom`,
 *  on page 0. */
function band(
    id: string,
    top: number,
    bottom: number,
    binding: BindingPlaceGeometry["binding"] = { condition: { not: false, path: "p" } },
    left = 10,
    right = 110,
): BindingPlaceGeometry {
    return {
        id,
        binding,
        level: "rows",
        quads: [
            {
                page: 0,
                points: [
                    { x: left, y: top },
                    { x: right, y: top },
                    { x: right, y: bottom },
                    { x: left, y: bottom },
                ],
            },
        ],
    };
}

test("a row binding place stands a ring outside each one inside it", () => {
    // A repeat over two rows, a condition around its second.
    const rings = rowRings([band("repeat", 20, 60), band("condition", 40, 60)], 0);
    assert.deepEqual(Object.fromEntries(rings), { repeat: 1, condition: 0 });
});

test("one around all the rows of another stands outside it, as it is listed first", () => {
    const rings = rowRings([band("repeat", 20, 60), band("condition", 20, 60)], 0);
    assert.deepEqual(Object.fromEntries(rings), { repeat: 1, condition: 0 });
});

test("a choice of rows stands outside its options, which stand side by side", () => {
    const choice = { choice: { path: "kind" } };
    const rings = rowRings(
        [
            band("choice", 20, 60, choice),
            band("a", 20, 40, { option: { values: ["a"] } }),
            band("b", 40, 60, { option: { values: ["b"] } }),
        ],
        0,
    );
    assert.deepEqual(Object.fromEntries(rings), { choice: 1, a: 0, b: 0 });
});

test("another table's, another page's and a shape's stand apart", () => {
    const shape: BindingPlaceGeometry = { ...band("shape", 0, 100), level: "shape" };
    const elsewhere = band("other", 20, 40, undefined, 200, 300);
    const rings = rowRings([band("repeat", 10, 90), elsewhere, shape, { ...band("late", 20, 40), quads: [] }], 0);
    assert.deepEqual(Object.fromEntries(rings), { repeat: 0, other: 0 });
});
