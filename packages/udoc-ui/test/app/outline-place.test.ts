/** Which item of an outline Tab comes to, and has the focus, after an edit to the document. */

import assert from "node:assert/strict";
import { test } from "node:test";

import { outlinePlaceAfterEdit } from "../../src/app/outline-place.ts";

/** The item at `at` of `before`, which `after` has at the place found for it. */
function found(before: string[], after: string[], at: number): string | undefined {
    return after[outlinePlaceAfterEdit(before, after, at)];
}

test("an edit below an item leaves it where it was", () => {
    assert.equal(outlinePlaceAfterEdit(["Intro", "Methods"], ["Intro", "Methods", "Results"], 1), 1);
    assert.equal(outlinePlaceAfterEdit(["Intro", "Methods", "Results"], ["Intro"], 0), 0);
});

test("one added or taken away above it moves it, its number changed or not", () => {
    assert.equal(found(["1 Intro", "2 Methods"], ["1 Scope", "2 Intro", "3 Methods"], 1), "3 Methods");
    assert.equal(found(["1 Intro", "2 Scope", "3 Methods"], ["1 Intro", "2 Methods"], 2), "2 Methods");
});

test("of two of one title it stays the one it was", () => {
    const before = ["Summary", "Part", "Summary"];
    assert.equal(outlinePlaceAfterEdit(before, ["New", "Other", ...before], 2), 4);
    assert.equal(outlinePlaceAfterEdit(before, [...before, "Summary"], 2), 2);
});

test("edits on both sides of it, or itself moved, leave it found by its title", () => {
    assert.equal(outlinePlaceAfterEdit(["A", "B", "C", "D", "E"], ["A", "C", "E"], 2), 1);
    assert.equal(outlinePlaceAfterEdit(["A", "B", "C"], ["C", "A", "B"], 2), 0);
});

test("taken away with those under it, it is the one before them", () => {
    assert.equal(found(["A", "B", "C", "D", "D.1", "D.2", "E"], ["A", "B", "C", "E"], 3), "C");
    assert.equal(found(["A", "B", "B.1"], ["A"], 1), "A");
});

test("with its title changed it is the one in its place", () => {
    assert.equal(found(["Intro", "Methods", "Results"], ["Intro", "Method", "Results"], 1), "Method");
});

test("taken away itself, it is the one before, or the first", () => {
    assert.equal(found(["Intro", "Methods", "Results"], ["Intro", "Results"], 1), "Intro");
    assert.equal(found(["Intro", "Methods"], ["Methods"], 0), "Methods");
});
