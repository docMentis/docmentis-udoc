/**
 * Where the arrow keys go among a menu's items, or a radio group's buttons, by where they stand.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { menuStep, optionStep, radioStep } from "../../src/framework/menu.ts";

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

test("a row of radio buttons goes round at its ends", () => {
    const row = [item(0, 0), item(1, 0), item(2, 0)];
    assert.equal(radioStep(row, 0, "ArrowRight"), 1);
    assert.equal(radioStep(row, 2, "ArrowRight"), 0);
    assert.equal(radioStep(row, 0, "ArrowLeft"), 2);
    // Up and Down do the same where there is one row.
    assert.equal(radioStep(row, 1, "ArrowDown"), 2);
    assert.equal(radioStep(row, 0, "ArrowUp"), 2);
    assert.equal(radioStep(row, 1, "Home"), -1);
});

test("rows of radio buttons", () => {
    const tiles = [0, 1].flatMap((y) => [0, 1, 2].map((x) => item(x, y)));
    assert.equal(radioStep(tiles, 1, "ArrowDown"), 4);
    assert.equal(radioStep(tiles, 4, "ArrowUp"), 1);
    assert.equal(radioStep(tiles, 4, "ArrowDown"), -1);
    // Left and Right go through them all.
    assert.equal(radioStep(tiles, 2, "ArrowRight"), 3);
    assert.equal(radioStep(tiles, 5, "ArrowRight"), 0);
    assert.equal(radioStep(tiles, 3, "ArrowLeft"), 2);
});

test("rows of screens, the first of them not at the top", () => {
    // A laptop under two monitors.
    const screens = [item(0, 1), item(0, 0), item(1, 0)];
    assert.equal(radioStep(screens, 0, "ArrowUp"), 1);
    assert.equal(radioStep(screens, 1, "ArrowDown"), 0);
    // One alone in its row goes round.
    assert.equal(radioStep(screens, 0, "ArrowDown"), 1);
});

test("the options of a list", () => {
    assert.equal(optionStep(30, 4, "ArrowDown"), 5);
    assert.equal(optionStep(30, 4, "PageDown"), 14);
    assert.equal(optionStep(30, 4, "Home"), 0);
    assert.equal(optionStep(30, 4, "End"), 29);
    // No further than the ends.
    assert.equal(optionStep(30, 29, "ArrowDown"), 29);
    assert.equal(optionStep(30, 4, "PageUp"), 0);
    // Into the list, from none of it.
    assert.equal(optionStep(30, -1, "ArrowDown"), 0);
    assert.equal(optionStep(30, 4, "Enter"), null);
});
