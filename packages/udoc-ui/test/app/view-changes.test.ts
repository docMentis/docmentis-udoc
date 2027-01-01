/** Which changes of the view a screen reader is told of. */

import assert from "node:assert/strict";
import { test } from "node:test";

import { viewChanges } from "../../src/app/view-changes.ts";
import type { ViewSnapshot } from "../../src/app/view-changes.ts";

const FIT_WIDTH = { mode: "width", zoomCap: null } as const;
const VIEW: ViewSnapshot = { docGeneration: 1, sheet: null, page: 0, shownPercent: 100, zoom: 1, fit: FIT_WIDTH };
const changes = (now: Partial<ViewSnapshot>, before: Partial<ViewSnapshot> = {}) =>
    viewChanges({ ...VIEW, ...before }, { ...VIEW, ...now });

test("a page gone to is told, and none where there are no pages to go to", () => {
    assert.deepEqual(changes({ page: 4 }), ["page"]);
    assert.deepEqual(changes({}), []);
    assert.deepEqual(changes({ page: null }), []);
    // A word document back from its pageless view.
    assert.deepEqual(changes({ page: 4 }, { page: null }), ["page"]);
});

test("a zoom is told when it was asked for and the percentage moved", () => {
    assert.deepEqual(changes({ zoom: 1.25, shownPercent: 125, fit: { mode: "none", zoomCap: null } }), ["zoom"]);
    assert.deepEqual(changes({ shownPercent: 140, fit: { mode: "width", zoomCap: 2 } }), ["zoom"]);
    // The window resized, its width still fitted.
    assert.deepEqual(changes({ shownPercent: 80 }), []);
    // Another fit that comes to the same.
    assert.deepEqual(changes({ fit: { mode: "height", zoomCap: null } }), []);
    assert.deepEqual(changes({ page: 4, zoom: 2, shownPercent: 200 }), ["page", "zoom"]);
});

test("a sheet is told without the page and the zoom it comes with", () => {
    assert.deepEqual(changes({ sheet: "Costs", page: 3, zoom: 2, shownPercent: 200 }, { sheet: "Sales" }), ["sheet"]);
    // A page of the same sheet, in its Page Layout view.
    assert.deepEqual(changes({ sheet: "Sales", page: 3 }, { sheet: "Sales" }), ["page"]);
});

test("nothing is told of a document that opens, or while none is open", () => {
    assert.deepEqual(changes({ docGeneration: 2, page: 4, zoom: 2, shownPercent: 200 }), []);
    assert.deepEqual(changes({ page: 4 }, { docGeneration: null }), []);
    assert.deepEqual(changes({ docGeneration: null, zoom: 2, shownPercent: 200 }, { docGeneration: null }), []);
});
