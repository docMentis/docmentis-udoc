/**
 * Which selections are text, for the host's `enableTextSelection`: turning it
 * off drops these and leaves any other.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocSelection } from "@docmentis/udoc-wasm";

import { isTextSelection } from "../../src/app/text-selection.ts";

/** A selection the test only needs the shape of, its ids made up. */
const sel = (selection: unknown): UDocSelection => selection as UDocSelection;

test("a PDF's text, in one object or across several, is text; its objects, annotations and pages aren't", () => {
    assert.equal(isTextSelection(sel({ portable: { objectText: { page: "0-1", anchor: {}, focus: {} } } })), true);
    assert.equal(isTextSelection(sel({ portable: { documentText: { anchor: {}, focus: {} } } })), true);
    assert.equal(isTextSelection(sel({ portable: { objects: { page: "0-1", ids: ["0-2"] } } })), false);
    assert.equal(isTextSelection(sel({ portable: { annotations: { page: "0-1", ids: ["0-3"] } } })), false);
    assert.equal(isTextSelection(sel({ portable: { pages: { ids: ["0-1"] } } })), false);
    assert.equal(isTextSelection(sel({ portable: "none" })), false);
});

test("any of a word document's selections is text", () => {
    assert.equal(isTextSelection(sel({ wordprocessing: { bodyText: { selection: {} } } })), true);
    assert.equal(
        isTextSelection(sel({ wordprocessing: { headerText: { section: 0, header: "0-1", selection: {} } } })),
        true,
    );
    assert.equal(isTextSelection(sel({ wordprocessing: "none" })), false);
});

test("a deck's or an image's text in a shape is text; the shape, slides and pages picked whole aren't", () => {
    const text = { shapeText: ["0-4", {}] };
    const shape = { shapes: ["0-4"] };
    assert.equal(isTextSelection(sel({ presentation: { shapes: { container: {}, selection: text } } })), true);
    assert.equal(isTextSelection(sel({ presentation: { shapes: { container: {}, selection: shape } } })), false);
    assert.equal(isTextSelection(sel({ presentation: { slides: { ids: ["0-5"] } } })), false);
    assert.equal(isTextSelection(sel({ image: { shapes: { page: "0-6", selection: text } } })), true);
    assert.equal(isTextSelection(sel({ image: { pages: { ids: ["0-6"] } } })), false);
});

test("a workbook's cells aren't text, nor is no selection at all", () => {
    assert.equal(
        isTextSelection(
            sel({ spreadsheet: { cells: { sheet: "0-7", ranges: [], activeRange: 0, activeCell: {}, entry: null } } }),
        ),
        false,
    );
    assert.equal(isTextSelection(null), false);
});
