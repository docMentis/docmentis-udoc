/**
 * The numbers a dialog's field takes: what its text says of them, and what the field asks
 * for where it says none.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { I18n } from "../src/i18n/index.ts";
import { rangeMessage, readNumber } from "../src/number-range.ts";

const MARGIN = { min: 0, max: 22 };

test("a number in the range is read, its decimal sign a point or a comma", () => {
    assert.equal(readNumber("1.25", MARGIN), 1.25);
    assert.equal(readNumber(" 1,25 ", MARGIN), 1.25);
    assert.equal(readNumber(".5", MARGIN), 0.5);
    assert.equal(readNumber("0", MARGIN), 0);
    assert.equal(readNumber("22", MARGIN), 22);
    assert.equal(readNumber("−45", { min: -90, max: 90 }), -45);
});

test("nothing else is, nor a number with a unit after it", () => {
    for (const text of ["", "abc", "1.2.3", "-1", "22.1", "210mm", "1e1", "Infinity", "-"]) {
        assert.ok(Number.isNaN(readNumber(text, MARGIN)), text);
    }
});

test("a size is more than 0", () => {
    const size = { min: 0, max: 22, aboveMin: true };
    assert.ok(Number.isNaN(readNumber("0", size)));
    assert.equal(readNumber("0.01", size), 0.01);
});

test("a count is a whole number", () => {
    const count = { min: 1, max: 9, whole: true };
    assert.equal(readNumber("3", count), 3);
    for (const text of ["2.5", "1,000", "3."]) assert.ok(Number.isNaN(readNumber(text, count)), text);
});

test("a field may be left blank only where that changes nothing", () => {
    assert.equal(readNumber("  ", { ...MARGIN, blank: true }), null);
    assert.ok(Number.isNaN(readNumber("  ", MARGIN)));
});

test("the field asks for what it takes, to two decimals", () => {
    const i18n = { t: (key: string, { min, max }: { min: number; max: number }) => `${key} ${min} ${max}` };
    const asked = (range: Parameters<typeof rangeMessage>[1]) => rangeMessage(i18n as unknown as I18n, range);
    assert.equal(asked({ min: 0.06, max: 1584 / 72 }), "number.fromTo 0.06 22");
    assert.equal(asked({ min: 0, max: 5080, aboveMin: true }), "number.aboveUpTo 0 5080");
    assert.equal(asked({ min: 1, max: 16384, whole: true }), "number.wholeFromTo 1 16384");
});
