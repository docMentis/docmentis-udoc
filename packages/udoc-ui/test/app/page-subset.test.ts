/**
 * The pages a host lets the document show: which show, the steps over the
 * others, the page shown nearest one left out, and the thumbnail strip's rows
 * without them.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
    pageSubsetOf,
    nearestShownPage,
    nextShownPage,
    previousShownPage,
    showsPage,
    shownPageCountBefore,
} from "../../src/app/page-subset.ts";
import { pageRows, thumbnailRows } from "../../src/app/thumbnail-rows.ts";
import type { ThumbnailRow } from "../../src/app/thumbnail-rows.ts";

const SET = [2, 3, 7];

test("a page's place counts only the pages shown before it", () => {
    assert.equal(shownPageCountBefore(null, 5), 5);
    assert.deepEqual(
        [2, 3, 7, 9].map((page) => shownPageCountBefore(SET, page)),
        [0, 1, 2, 3],
    );
});

test("every page shows with no set; with one, only its pages", () => {
    assert.equal(showsPage(null, 0), true);
    assert.equal(showsPage(null, 999), true);
    assert.deepEqual(
        [0, 1, 2, 3, 4, 7, 8].map((page) => showsPage(SET, page)),
        [false, false, true, true, false, true, false],
    );
});

test("the next and previous pages shown step over the pages left out", () => {
    assert.equal(nextShownPage(null, 5), 5);
    assert.equal(previousShownPage(null, 5), 5);
    assert.equal(nextShownPage(SET, 0), 2);
    assert.equal(nextShownPage(SET, 4), 7);
    assert.equal(nextShownPage(SET, 8), null);
    assert.equal(previousShownPage(SET, 6), 3);
    assert.equal(previousShownPage(SET, 1), null);
    assert.equal(previousShownPage(SET, 100), 7);
});

test("the page shown nearest one left out is the next shown, else the one before", () => {
    assert.equal(nearestShownPage(null, 4), 4);
    assert.equal(nearestShownPage(SET, 4), 7);
    assert.equal(nearestShownPage(SET, 9), 7);
    assert.equal(nearestShownPage(SET, 3), 3);
});

test("a set is sorted with repeats dropped, and refuses no pages or one the document doesn't have", () => {
    assert.deepEqual(pageSubsetOf("call", [7, 2, 3, 2], 10), [2, 3, 7]);
    assert.throws(() => pageSubsetOf("call", [], 10), /call: name at least one page/);
    assert.throws(() => pageSubsetOf("call", [2, 10], 10), /call: there is no page at index 10, of 10/);
    assert.throws(() => pageSubsetOf("call", [-1], 10), /index -1/);
    assert.throws(() => pageSubsetOf("call", [1.5], 10), /index 1.5/);
    // A count not known yet bounds nothing: the engine checks the pages.
    assert.deepEqual(pageSubsetOf("call", [40, 3], null), [3, 40]);
});

/** Whether a page shows, for a document showing `pages`. */
const shows = (pages: readonly number[]) => (page: number) => showsPage(pages, page);

/** `rows` spelled compactly: `p3` a page's, `s1` a section's header. */
function spell(rows: readonly ThumbnailRow[]): string[] {
    return rows.map((row) => (row.kind === "page" ? `p${row.page}` : `s${row.section}`));
}

test("the strip shows a row for each page shown and none for the others", () => {
    const rows = thumbnailRows(6, [], new Set(), shows([1, 4]));
    assert.deepEqual(spell(rows), ["p1", "p4"]);
    assert.deepEqual(pageRows(6, rows, [], shows([1, 4])), [-1, 0, -1, -1, 1, -1]);
});

test("a section keeps its header, and a folded one stands for its slides shown alone", () => {
    const sections = [
        { id: "a", name: "A", start: 0, count: 3 },
        { id: "b", name: "B", start: 3, count: 3 },
    ];
    const shown = shows([1, 4]);
    assert.deepEqual(spell(thumbnailRows(6, sections, new Set(), shown)), ["s0", "p1", "s1", "p4"]);
    const folded = thumbnailRows(6, sections, new Set(["a"]), shown);
    assert.deepEqual(spell(folded), ["s0", "s1", "p4"]);
    assert.deepEqual(pageRows(6, folded, sections, shown), [-1, 0, -1, -1, 2, -1]);
});
