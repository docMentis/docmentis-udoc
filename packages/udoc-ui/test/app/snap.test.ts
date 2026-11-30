/**
 * Move snapping: a dragged box is pulled onto the nearest line within reach on
 * each axis by its sides or its centre, and every line it then lies on is
 * drawn as a guide.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { lockAxis, snapDelta } from "../../src/app/components/snap.ts";
import type { SnapTargets } from "../../src/geometry.ts";

/** A 100 × 100 page with one 20 × 20 object at (60, 60). */
const TARGETS: SnapTargets = {
    page: 0,
    x: [
        { at: 0, from: 0, to: 100 },
        { at: 50, from: 0, to: 100 },
        { at: 60, from: 60, to: 80 },
        { at: 70, from: 60, to: 80 },
        { at: 80, from: 60, to: 80 },
        { at: 100, from: 0, to: 100 },
    ],
    y: [
        { at: 0, from: 0, to: 100 },
        { at: 50, from: 0, to: 100 },
        { at: 60, from: 60, to: 80 },
        { at: 70, from: 60, to: 80 },
        { at: 80, from: 60, to: 80 },
        { at: 100, from: 0, to: 100 },
    ],
};

/** A 10 × 10 box at (20, 20). */
const BOX = { x0: 20, y0: 20, x1: 30, y1: 30 };

test("a side within reach of a line is pulled onto it", () => {
    // Left moves to 58, 2 short of the object's left side.
    const { delta } = snapDelta(BOX, { x: 38, y: 5 }, TARGETS, 3);
    assert.deepEqual(delta, { x: 40, y: 5 });
});

test("the nearest line wins, by a side or by the centre", () => {
    // Right lands at 48.5, centre at 43.5 — the right side is 1.5 from the
    // page's centre line, nearer than anything else.
    const { delta } = snapDelta(BOX, { x: 18.5, y: 0 }, TARGETS, 3);
    assert.equal(delta.x, 20);
    // Centre at 71, 1 past the object's centre line; the sides at 66 and 76
    // reach nothing.
    assert.equal(snapDelta(BOX, { x: 46, y: 0 }, TARGETS, 3).delta.x, 45);
});

test("each axis snaps on its own", () => {
    // x reaches nothing; y's middle lands at 61, a point below the object's
    // top, while its top and bottom, at 56 and 66, are 4 from a line.
    const { delta, guides } = snapDelta(BOX, { x: 10, y: 36 }, TARGETS, 3);
    assert.deepEqual(delta, { x: 10, y: 35 });
    assert.deepEqual(guides, [{ axis: "y", at: 60, from: 30, to: 80 }]);
});

test("out of reach, the drag moves as the pointer does, with no guides", () => {
    assert.deepEqual(snapDelta(BOX, { x: 12, y: 12 }, TARGETS, 3), { delta: { x: 12, y: 12 }, guides: [] });
});

test("no targets, or no reach, snaps nothing", () => {
    assert.deepEqual(snapDelta(BOX, { x: 39, y: 0 }, null, 3), { delta: { x: 39, y: 0 }, guides: [] });
    assert.deepEqual(snapDelta(BOX, { x: 39, y: 0 }, TARGETS, 0), { delta: { x: 39, y: 0 }, guides: [] });
});

test("a box landing on two lines at one distance shows both", () => {
    // Top at 61 and bottom at 71: each a point past the object's top and
    // centre lines.
    const { delta, guides } = snapDelta(BOX, { x: 10, y: 41 }, TARGETS, 3);
    assert.deepEqual(delta, { x: 10, y: 40 });
    assert.deepEqual(
        guides.map((g) => g.at),
        [60, 70],
    );
});

test("every line the snap lines the box up with is a guide, run along both", () => {
    // A 20 × 20 box dropped 1 off the object: all three of its x lines meet the
    // object's, and its top, left and centre lines run through both boxes.
    const box = { x0: 0, y0: 0, x1: 20, y1: 20 };
    const { delta, guides } = snapDelta(box, { x: 61, y: 20 }, TARGETS, 3);
    assert.deepEqual(delta, { x: 60, y: 20 });
    assert.deepEqual(
        guides.map((g) => [g.axis, g.at, g.from, g.to]),
        [
            ["x", 60, 20, 80],
            ["x", 70, 20, 80],
            ["x", 80, 20, 80],
        ],
    );
});

test("an axis left out of the snap moves by the raw delta", () => {
    const { delta, guides } = snapDelta(BOX, { x: 39, y: 36 }, TARGETS, 3, { x: false, y: true });
    assert.deepEqual(delta, { x: 39, y: 35 });
    assert.deepEqual(guides, [{ axis: "y", at: 60, from: 59, to: 80 }]);
});

test("Shift holds the drag to the axis it moves further along", () => {
    assert.deepEqual(lockAxis({ x: 12, y: -5 }), { delta: { x: 12, y: 0 }, axes: { x: true, y: false } });
    assert.deepEqual(lockAxis({ x: 3, y: -5 }), { delta: { x: 0, y: -5 }, axes: { x: false, y: true } });
});
