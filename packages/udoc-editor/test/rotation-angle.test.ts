/**
 * The angle a rotation grip's drag shows: the grabbed object's turn on its
 * page, clockwise in whole degrees, a flip read as the engine reads it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Affine } from "@docmentis/udoc-ui/internal";

import { turnedDegrees } from "../src/rotation-angle.ts";

/** A turn of `degrees` clockwise (page space is y-down), scaled by `s`. */
function turned(degrees: number, s = 1): Affine {
    const r = (degrees * Math.PI) / 180;
    return [s * Math.cos(r), s * Math.sin(r), -s * Math.sin(r), s * Math.cos(r), 40, 60];
}

/** `m` mirrored across its own vertical axis first — a horizontal flip. */
function flippedH(m: Affine): Affine {
    return [-m[0], -m[1], m[2], m[3], m[4], m[5]];
}

/** `m` mirrored across its own horizontal axis first — a vertical flip. */
function flippedV(m: Affine): Affine {
    return [m[0], m[1], -m[2], -m[3], m[4], m[5]];
}

const DEG = Math.PI / 180;

test("an upright object reads 0°, and the drag's turn adds to it", () => {
    assert.equal(turnedDegrees(turned(0), 0), 0);
    assert.equal(turnedDegrees(turned(0), 45 * DEG), 45);
    assert.equal(turnedDegrees(turned(30), 15 * DEG), 45);
});

test("the angle is clockwise and runs from 0 up to 359", () => {
    assert.equal(turnedDegrees(turned(0), -90 * DEG), 270);
    assert.equal(turnedDegrees(turned(350), 20 * DEG), 10);
    assert.equal(turnedDegrees(turned(180), 0), 180);
    assert.equal(turnedDegrees(turned(0), 359.6 * DEG), 0);
    assert.ok(!Object.is(turnedDegrees(turned(0), -0.2 * DEG), -0));
});

test("whole degrees, whatever the object's size", () => {
    assert.equal(turnedDegrees(turned(12.4, 3.5), 0), 12);
    assert.equal(turnedDegrees(turned(12.6, 0.25), 0), 13);
});

test("a flipped object reads its turn, not the flip", () => {
    assert.equal(turnedDegrees(flippedH(turned(30)), 0), 30);
    assert.equal(turnedDegrees(flippedH(turned(30)), 15 * DEG), 45);
    // A vertical flip is a horizontal one turned half round, as the engine
    // writes it back.
    assert.equal(turnedDegrees(flippedV(turned(30)), 0), 210);
    // Both flips are a half turn.
    assert.equal(turnedDegrees(flippedV(flippedH(turned(30))), 0), 210);
});
