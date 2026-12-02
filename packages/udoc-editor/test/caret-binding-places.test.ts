/**
 * The binding places the caret is in, as the binding bars read them off the
 * selection's properties: a deck's and a Word document's alike.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocSelectionProperties } from "@docmentis/udoc-wasm";

import { bindingPlacesOf } from "../src/caret-binding-places.ts";

/** A selection's properties with only its binding places: those of the shapes
 *  around it, and those in its text. */
function properties(
    docType: "presentation" | "wordprocessing" | "spreadsheet",
    shape: string[] | undefined,
    text: string[] | undefined,
): UDocSelectionProperties {
    const common = { shape: { bindingPlaces: shape }, text: { bindingPlaces: text }, table: {} };
    return { [docType]: common } as unknown as UDocSelectionProperties;
}

test("a deck's caret is in the shapes made binding places around it, then those in its text", () => {
    assert.deepEqual(bindingPlacesOf(properties("presentation", ["s"], ["outer", "inner"])), ["s", "outer", "inner"]);
});

test("a Word document's caret is in the binding places in its text", () => {
    assert.deepEqual(bindingPlacesOf(properties("wordprocessing", undefined, ["repeat", "variable"])), [
        "repeat",
        "variable",
    ]);
});

test("no other selection is in a binding place", () => {
    assert.deepEqual(bindingPlacesOf(properties("spreadsheet", ["s"], ["t"])), []);
    assert.deepEqual(bindingPlacesOf(null), []);
});
