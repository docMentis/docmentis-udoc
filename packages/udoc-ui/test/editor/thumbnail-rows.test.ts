/**
 * The thumbnail strip's rows: each page, and each section's header above its
 * slides, a folded section's slides left out — where each page shows, which
 * page a key goes to, and which rows are in the DOM.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { pageForKey, pageRows, rowsToMount, thumbnailRows } from "../../src/app/thumbnail-rows.ts";
import type { ThumbnailRow } from "../../src/app/thumbnail-rows.ts";

const SECTIONS = [
    { id: "s1", name: "Intro", start: 0, count: 2 },
    { id: "s2", name: "Empty", start: 2, count: 0 },
    { id: "s3", name: "Body", start: 2, count: 3 },
];

/** `rows` spelled compactly: `p3` a page's, `s1` a section's header. */
function spell(rows: readonly ThumbnailRow[]): string[] {
    return rows.map((row) => (row.kind === "page" ? `p${row.page}` : `s${row.section}`));
}

test("without sections each page is a row", () => {
    assert.deepEqual(spell(thumbnailRows(3, [], new Set())), ["p0", "p1", "p2"]);
});

test("each section's header heads its slides, an empty one's where it sits", () => {
    assert.deepEqual(spell(thumbnailRows(5, SECTIONS, new Set())), ["s0", "p0", "p1", "s1", "s2", "p2", "p3", "p4"]);
});

test("a folded section's slides are left out, its header kept", () => {
    assert.deepEqual(spell(thumbnailRows(5, SECTIONS, new Set(["s1"]))), ["s0", "s1", "s2", "p2", "p3", "p4"]);
    assert.deepEqual(spell(thumbnailRows(5, SECTIONS, new Set(["s1", "s3"]))), ["s0", "s1", "s2"]);
});

test("a section past the last page heads nothing, at the end", () => {
    const sections = [...SECTIONS, { id: "s4", name: "Last", start: 5, count: 0 }];
    assert.deepEqual(spell(thumbnailRows(5, sections, new Set())).slice(-2), ["p4", "s3"]);
});

test("a page shows in its row, or its folded section's header", () => {
    const rows = thumbnailRows(5, SECTIONS, new Set(["s1"]));
    assert.deepEqual(pageRows(5, rows, SECTIONS), [0, 0, 3, 4, 5]);
    const open = thumbnailRows(5, SECTIONS, new Set());
    assert.deepEqual(pageRows(5, open, SECTIONS), [1, 2, 5, 6, 7]);
});

test("a key goes to the next page with a row of its own, or the first or last", () => {
    const to = (rows: ThumbnailRow[], page: number) =>
        (["ArrowDown", "ArrowUp", "Home", "End"] as const).map((key) => pageForKey(key, rows, page));
    assert.deepEqual(to(thumbnailRows(5, SECTIONS, new Set()), 2), [3, 1, 0, 4]);
    assert.deepEqual(to(thumbnailRows(5, SECTIONS, new Set()), 4), [null, 3, 0, 4]);
    // From a page folded away, and with others folded away.
    assert.deepEqual(to(thumbnailRows(5, SECTIONS, new Set(["s1"])), 1), [2, null, 2, 4]);
    assert.deepEqual(to(thumbnailRows(5, SECTIONS, new Set(["s1", "s3"])), 3), [null, null, null, null]);
    // Only some pages shown, from one of them and from one left out.
    const some = thumbnailRows(9, [], new Set(), (page) => [2, 3, 7].includes(page));
    assert.deepEqual(to(some, 3), [7, 2, 2, 7]);
    assert.deepEqual(to(some, 5), [7, 3, 2, 7]);
    // From a page not composed yet, and with none.
    assert.deepEqual(to(thumbnailRows(3, [], new Set()), 6), [null, 2, 0, 2]);
    assert.deepEqual(to([], 0), [null, null, null, null]);
});

test("the current page's row is mounted wherever the strip is scrolled", () => {
    assert.deepEqual(rowsToMount(4, 7, 5), [4, 5, 6]);
    assert.deepEqual(rowsToMount(4, 7, 1), [1, 4, 5, 6]);
    assert.deepEqual(rowsToMount(4, 7, 7), [4, 5, 6, 7]);
    assert.deepEqual(rowsToMount(4, 7, -1), [4, 5, 6]);
    assert.deepEqual(rowsToMount(0, 0, -1), []);
});
