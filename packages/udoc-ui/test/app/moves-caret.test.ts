/** Which arrow keys a text field in a toolbar keeps, and which go on along the toolbar. */

import assert from "node:assert/strict";
import { test } from "node:test";

import { movesCaret } from "../../src/app/a11y.ts";

/** Whether the field "120" keeps `key`, with `from`–`to` selected in it. */
function keeps(key: string, from: number, to = from, more: { typed?: string; open?: boolean; repeat?: boolean } = {}) {
    const field = {
        value: more.typed ?? "120",
        selectionStart: from,
        selectionEnd: to,
        getAttribute: (name: string) => (name === "aria-expanded" ? String(more.open ?? false) : null),
    };
    return movesCaret({ key, shiftKey: false, repeat: more.repeat ?? false }, field, "120");
}

test("the caret moves in the text", () => {
    assert.equal(keeps("ArrowLeft", 3), true);
    assert.equal(keeps("ArrowRight", 0), true);
    // From all of it picked, as Tab leaves it: to its start, or its end.
    assert.equal(keeps("ArrowLeft", 0, 3), true);
    assert.equal(keeps("ArrowRight", 0, 3), true);
});

test("Home and End are always the text's", () => {
    assert.equal(keeps("Home", 0), true);
    assert.equal(keeps("End", 3), true);
});

test("an arrow goes on from the end of the text", () => {
    assert.equal(keeps("ArrowLeft", 0), false);
    assert.equal(keeps("ArrowRight", 3), false);
});

test("but not with something typed, a list open, or the key held down", () => {
    assert.equal(keeps("ArrowRight", 2, 2, { typed: "15" }), true);
    assert.equal(keeps("ArrowRight", 3, 3, { open: true }), true);
    assert.equal(keeps("ArrowRight", 3, 3, { repeat: true }), true);
});
