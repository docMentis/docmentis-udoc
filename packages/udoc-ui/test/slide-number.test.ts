/**
 * The numbers a reader sees for a deck's slides, which count from the one the
 * deck gives its first: shown, typed, and printed by.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
    parsePageList,
    parsePageNumber,
    indexOfSlideNumber,
    slideNumber,
    slideCountLabel,
} from "../src/slide-number.ts";

test("a slide's number counts from the first's, and leads back to the slide", () => {
    for (const [first, numbers] of [
        [1, [1, 2, 3, 4]],
        [5, [5, 6, 7, 8]],
        [0, [0, 1, 2, 3]],
    ] as const) {
        assert.deepEqual(
            [0, 1, 2, 3].map((index) => slideNumber(index, first)),
            numbers,
        );
        assert.deepEqual(
            numbers.map((number) => indexOfSlideNumber(number, first)),
            [0, 1, 2, 3],
        );
    }
});

test("the page box tells how many slides there are, or their numbers where they don't count from 1", () => {
    assert.equal(slideCountLabel(4, 1), "4");
    assert.equal(slideCountLabel(4, 5), "5–8");
    assert.equal(slideCountLabel(4, 0), "0–3");
    assert.equal(slideCountLabel(0, 5), "0");
    assert.equal(slideCountLabel(1, 5), "5", "one slide has one number");
    assert.equal(slideCountLabel(1, 1), "1");
});

test("the count is written in the digits of the reader's language", () => {
    const { format } = new Intl.NumberFormat("ar-EG", { useGrouping: false });
    assert.equal(slideCountLabel(12, 1, format), "١٢");
    assert.equal(slideCountLabel(4, 5, format), "٥–٨");
    assert.equal(slideCountLabel(1, 5, format), "٥");
});

test("the slides printed are named by their numbers", () => {
    assert.deepEqual(parsePageList("5, 7-8", 4, 5), [0, 2, 3]);
    assert.deepEqual(parsePageList("0", 4, 0), [0]);
    assert.deepEqual(parsePageList("1,3-4", 4, 1), [0, 2, 3]);
    assert.equal(parsePageNumber("8", 4, 5), 3);
    assert.equal(parsePageNumber("", 4, 0), null, "nothing typed is not slide 0");
    // None of the four has the number, or one is left out.
    for (const [typed, first] of [
        ["4", 5],
        ["9", 5],
        ["1-4", 5],
        ["0", 1],
        ["4", 0],
        ["1-", 0],
        ["-1", 0],
        ["", 0],
    ] as const) {
        assert.equal(parsePageList(typed, 4, first), null, `${typed} from ${first}`);
    }
});
