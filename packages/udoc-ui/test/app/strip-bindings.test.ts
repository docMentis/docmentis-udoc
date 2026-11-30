/**
 * How the thumbnails draw a deck's slide binding places: each run's brackets
 * 5px out for each ring of runs inside it, and the room the cards make for
 * their brackets and stacked bars.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SlideBindingRun } from "../../src/app/state.ts";
import {
    BAR_GAP,
    BAR_H,
    ROOM,
    bindingRings,
    bracketGap,
    coveringTick,
    roomAbove,
    roomBelow,
    roomForEmpties,
    sideRoom,
    stackBars,
} from "../../src/app/strip-bindings.ts";

const run = (id: string, start: number, end: number, depth: number, part = false): SlideBindingRun => ({
    id,
    start,
    end,
    depth,
    label: id,
    part,
});

/** A repeat over slides 1 and 2 with a condition inside over slide 2, a choice
 *  over slides 4 and 5 with an option each, and an empty run at 7. */
const RUNS: SlideBindingRun[] = [
    run("repeat", 1, 3, 0),
    run("condition", 2, 3, 1),
    run("choice", 4, 6, 0),
    run("a", 4, 5, 0, true),
    run("b", 5, 6, 0, true),
    run("empty", 7, 7, 0),
];

test("a run's brackets stand a step further out for each ring of runs inside it", () => {
    const rings = bindingRings(RUNS);
    assert.deepEqual(Object.fromEntries(rings), { repeat: 1, condition: 0, choice: 1, a: 0, b: 0 });
    assert.equal(bracketGap(0), 5);
    assert.equal(bracketGap(1), 10);
    assert.equal(sideRoom(rings), 10 + ROOM);
    assert.equal(sideRoom(bindingRings([])), 0);
});

test("a card makes room above for the bars of the runs it begins, and below for the brackets it ends", () => {
    const rings = bindingRings(RUNS);
    assert.equal(roomAbove(RUNS, rings, 0), 0);
    assert.equal(roomAbove(RUNS, rings, 1), 10 + BAR_H + ROOM);
    // The choice and its first option begin together: two bars.
    assert.equal(roomAbove(RUNS, rings, 4), 5 + 2 * BAR_H + BAR_GAP + ROOM);
    assert.equal(roomBelow(RUNS, rings, 2), 10 + ROOM);
    assert.equal(roomBelow(RUNS, rings, 1), 0);
    assert.equal(roomForEmpties(RUNS, 7), BAR_H + 2 * ROOM);
    assert.equal(roomForEmpties(RUNS, 6), 0);
});

test("bars stack over the bar inside them, outer over inner", () => {
    // The innermost's bracket top at 100, the one around it 5px higher.
    assert.deepEqual(stackBars([100, 95]), [100, 100 - BAR_H - BAR_GAP]);
    assert.deepEqual(stackBars([100]), [100]);
});

test("a bar covers its opening bracket's top tick, its stroke's outer edges and all", () => {
    // A 1.5px stroke, and a current bracket's 2px one, centred on the corner.
    assert.deepEqual(coveringTick({ x: 10, y: 20 }, false), { x: 9.25, y: 20.75 });
    assert.deepEqual(coveringTick({ x: 10, y: 20 }, true), { x: 9, y: 21 });
});
