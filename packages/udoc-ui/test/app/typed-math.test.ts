/**
 * When typing or a plain paste is followed by the edit that makes equations of
 * its `$`s: where it holds one, in text that takes an equation.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SelectionCapabilities } from "../../src/geometry.ts";
import { typedMathEdit } from "../../src/app/typed-math.ts";

const allowing = (...allowed: string[]): SelectionCapabilities =>
    ({ count: 0, copyable: false, allowed }) as SelectionCapabilities;

const equations = allowing("text.insertText", "text.insertMath", "text.convertTypedMath");

test("a `$` typed or pasted into text that takes an equation is followed by the edit", () => {
    assert.deepEqual(typedMathEdit("$", equations), { family: "text", kind: "convertTypedMath", typed: "$" });
    const pasted = "costs $5, and $x^2$\n$$y$$";
    assert.deepEqual(typedMathEdit(pasted, equations), { family: "text", kind: "convertTypedMath", typed: pasted });
});

test("text with no `$`, or text that takes no equation, is followed by nothing", () => {
    assert.equal(typedMathEdit("x", equations), null);
    assert.equal(typedMathEdit("", equations), null);
    assert.equal(typedMathEdit("$x$", allowing("text.insertText")), null, "a PDF's free text");
});
