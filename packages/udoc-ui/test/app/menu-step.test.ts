/**
 * Where the arrow keys go among a menu's items, by where the items stand.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { menuStep } from "../../src/framework/menu.ts";

/** An item at column `x` and row `y`, `wide` columns wide. */
const item = (x: number, y: number, wide = 1) => ({
    left: x * 20,
    top: y * 20,
    right: (x + wide) * 20 - 2,
    bottom: y * 20 + 18,
});

test("a list goes round at its ends", () => {
    const list = [item(0, 0, 8), item(0, 1, 8), item(0, 2, 8)];
    assert.equal(menuStep(list, 0, "ArrowDown"), 1);
    assert.equal(menuStep(list, 2, "ArrowDown"), 0);
    assert.equal(menuStep(list, 0, "ArrowUp"), 2);
    assert.equal(menuStep(list, 1, "Home"), 0);
    assert.equal(menuStep(list, 1, "End"), 2);
    // Left and Right are left to a fly-out.
    assert.equal(menuStep(list, 1, "ArrowRight"), -1);
    assert.equal(menuStep(list, 1, "ArrowLeft"), -1);
});

test("into a menu, from none of its items", () => {
    const list = [item(0, 0), item(0, 1), item(0, 2)];
    assert.equal(menuStep(list, -1, "ArrowDown"), 0);
    assert.equal(menuStep(list, -1, "ArrowUp"), 2);
    assert.equal(menuStep(list, -1, "ArrowRight"), 0);
    assert.equal(menuStep([], -1, "ArrowDown"), -1);
});

test("a grid of colors between two rows", () => {
    // No Fill, two rows of three colors, More Colors.
    const panel = [item(0, 0, 3), ...[1, 2].flatMap((y) => [0, 1, 2].map((x) => item(x, y))), item(0, 3, 3)];
    assert.equal(menuStep(panel, 0, "ArrowDown"), 1, "into its first color");
    assert.equal(menuStep(panel, 1, "ArrowRight"), 2);
    assert.equal(menuStep(panel, 2, "ArrowDown"), 5, "to the color under it");
    assert.equal(menuStep(panel, 5, "ArrowUp"), 2);
    assert.equal(menuStep(panel, 3, "ArrowRight"), -1, "no further than its row");
    assert.equal(menuStep(panel, 4, "ArrowLeft"), -1);
    assert.equal(menuStep(panel, 6, "ArrowDown"), 7, "out of it");
    assert.equal(menuStep(panel, 7, "ArrowDown"), 0, "and round");
});

test("a grid alone doesn't go round", () => {
    const grid = [0, 1].flatMap((y) => [0, 1].map((x) => item(x, y)));
    assert.equal(menuStep(grid, 1, "ArrowUp"), -1);
    assert.equal(menuStep(grid, 2, "ArrowDown"), -1);
});

test("a row shorter than the one before, and items not in order", () => {
    // Colors 0 to 2, then a last row of one; then the same, listed backward.
    const uneven = [item(0, 0), item(1, 0), item(2, 0), item(0, 1)];
    assert.equal(menuStep(uneven, 2, "ArrowDown"), 3);
    const backward = [...uneven].reverse();
    assert.equal(menuStep(backward, 1, "ArrowLeft"), 2);
    assert.equal(menuStep(backward, 1, "Home"), 3);
});
