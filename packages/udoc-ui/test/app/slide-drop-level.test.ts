/**
 * Where a drag of slides in the thumbnails lands them among a deck's slide
 * binding places: the pointer's depth picks among those open at the gap, its
 * side of the gap between those ending above and those beginning below.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SlideBindingRun } from "../../src/app/state.ts";
import { slideDropLevel } from "../../src/app/slide-drop-level.ts";

const run = (id: string, start: number, end: number, depth: number, part = false): SlideBindingRun => ({
    id,
    start,
    end,
    depth,
    label: id,
    part,
});

/** A repeat over slides 1 and 2, a condition inside it over slide 2, a choice
 *  over slide 4 with one option, and an empty run at 6. */
const RUNS: SlideBindingRun[] = [
    run("repeat", 1, 3, 0),
    run("condition", 2, 3, 1),
    run("choice", 4, 5, 0),
    run("option", 4, 5, 0, true),
    run("empty", 6, 6, 0),
];

test("after binding places that end, the pointer's depth picks how far out", () => {
    assert.deepEqual(slideDropLevel(RUNS, 3, 0, true), { level: "top", depth: 0 });
    assert.deepEqual(slideDropLevel(RUNS, 3, 1, true), { level: { in: { bindingPlace: "repeat" } }, depth: 1 });
    assert.deepEqual(slideDropLevel(RUNS, 3, 9, true), { level: { in: { bindingPlace: "condition" } }, depth: 2 });
    // Over the slide below, which begins none: outside them.
    assert.deepEqual(slideDropLevel(RUNS, 3, 9, false), { level: "top", depth: 0 });
});

test("a binding place the slides on both sides share holds them at any depth", () => {
    const inside = { level: { in: { bindingPlace: "repeat" } }, depth: 1 };
    assert.deepEqual(slideDropLevel(RUNS, 2, 0, false), inside);
    assert.deepEqual(slideDropLevel(RUNS, 2, 9, true), inside);
    // Over the slide below, which begins the condition.
    assert.deepEqual(slideDropLevel(RUNS, 2, 9, false), {
        level: { in: { bindingPlace: "condition" } },
        depth: 2,
    });
});

test("a choice's part is no level, and an empty run or none open names none", () => {
    assert.deepEqual(slideDropLevel(RUNS, 4, 9, false), { level: { in: { bindingPlace: "choice" } }, depth: 1 });
    assert.equal(slideDropLevel(RUNS, 6, 9, true), null);
    assert.equal(slideDropLevel(RUNS, 8, 9, true), null);
});
