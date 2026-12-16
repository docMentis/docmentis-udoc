/**
 * Where an edit was made, from what the tools of each doc type take and answer
 * with, for the person's view to go there.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { placeOf } from "../src/server/place.ts";

const VERSION = { version: "1" };

test("an edit of a deck is on the slide its path names, or the one it made", () => {
    const at = [{ slide: "4-a" }, { shape: "9" }];
    assert.deepEqual(placeOf("presentation", { at, start: 0, paragraphs: [] }, VERSION), { slide: "4-a" });
    assert.deepEqual(placeOf("presentation", { layout: "Blank" }, { id: "4-b", n: 3, ...VERSION }), { page: 3 });
    assert.deepEqual(placeOf("presentation", { slides: ["4-c", "4-d"] }, VERSION), { slide: "4-c" });
    assert.equal(placeOf("presentation", {}, VERSION), undefined);
});

test("an edit of a workbook is on its sheet, at its cells", () => {
    const written = { sheet: "Plan", at: "B2", rows: [["1"]] };
    assert.deepEqual(placeOf("spreadsheet", written, { range: "B2:C3", ...VERSION }), {
        sheet: "Plan",
        range: "B2:C3",
    });
    assert.deepEqual(placeOf("spreadsheet", { name: "Plan" }, { name: "Plan", ...VERSION }), { sheet: "Plan" });
    assert.equal(placeOf("spreadsheet", {}, VERSION), undefined);
});

test("an edit of a Word document is on the page its answer says", () => {
    assert.deepEqual(placeOf("wordprocessing", { start: { page: 9 } }, { at: { page: 2 }, ...VERSION }), { page: 2 });
    assert.equal(
        placeOf("wordprocessing", { start: { page: 9 } }, VERSION),
        undefined,
        "the input's is from before it",
    );
});

test("an edit of a PDF is on the page it's given", () => {
    assert.deepEqual(placeOf("portable", { page: 4, text: "Note" }, VERSION), { page: 4 });
    assert.deepEqual(placeOf("portable", { pages: [5, 6], by: 90 }, VERSION), { page: 5 });
    assert.equal(placeOf("portable", { pages: [0] }, undefined), undefined);
});
