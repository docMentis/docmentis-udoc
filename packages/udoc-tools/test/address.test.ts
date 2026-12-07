/**
 * Where in a text a tool acts, as `rangeIn` finds it: between the pointers
 * given, all of the text short of its last paragraph's end where they're
 * absent, or through it with `marks`; narrowed to a quote said once there; a
 * quote moved since found again where it's said once; the markup a pointer is
 * in kept as given, or taken from the block it's in; and what isn't there
 * refused.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { TextBlock, TextStory } from "@docmentis/udoc-wasm";

import { ordered, pointerAt, rangeIn } from "../src/address.ts";
import { ToolError } from "../src/error.ts";
import { paragraph } from "./model.ts";

/**
 * `Alpha`, from 0 to 5; then in content control `cc`, `Beta beta`, from 6 to
 * 15; then `Gamma`, from 16 to 21.
 */
const STORY = {
    id: "story",
    blocks: [
        paragraph("Alpha"),
        { control: { control: { id: "cc" }, blocks: [paragraph("Beta beta")] } } as unknown as TextBlock,
        paragraph("Gamma"),
    ],
} as TextStory;

const at = (offset: number, markup?: string) => (markup ? { offset, markup } : { offset });

test("the pointers given, or all of the text, its last paragraph's end too with `marks`", () => {
    assert.deepEqual(rangeIn(STORY, "it", { start: at(2), end: at(4) }), { start: at(2), end: at(4) });
    assert.deepEqual(rangeIn(STORY, "it", {}), { start: at(0), end: at(21) });
    assert.deepEqual(rangeIn(STORY, "it", {}, true), { start: at(0), end: at(22) });
    assert.deepEqual(rangeIn(STORY, "it", { start: at(16) }), { start: at(16), end: at(21) });
});

test("a quote narrows the range to where it's said, in the markup there; the range it all keeps its own", () => {
    assert.deepEqual(rangeIn(STORY, "it", { quote: "Gam" }), { start: at(16), end: at(19) });
    // In the control, whose pointers say so.
    assert.deepEqual(rangeIn(STORY, "it", { quote: "Beta" }), { start: at(6, "cc"), end: at(10, "cc") });
    const given = { start: at(6, "cc"), end: at(15, "cc") };
    assert.deepEqual(rangeIn(STORY, "it", { ...given, quote: "Beta beta" }), given);
    // Across paragraphs, a line each.
    assert.deepEqual(rangeIn(STORY, "it", { quote: "pha\nBe" }), { start: at(2), end: at(8, "cc") });
});

test("a quote others' edits moved is found again where it's said once, and refused where it isn't", () => {
    assert.deepEqual(rangeIn(STORY, "it", { start: at(0), end: at(5), quote: "Gamma" }), {
        start: at(16),
        end: at(21),
    });
    const refused = (given: Parameters<typeof rangeIn>[2], code: string, message: RegExp) =>
        assert.throws(
            () => rangeIn(STORY, "shape x's text", given),
            (error: unknown) => error instanceof ToolError && error.code === code && message.test(error.message),
        );
    refused(
        { start: at(0), end: at(5), quote: "eta" },
        "stale",
        /^Shape x's text doesn't say `eta` between 0 and 5, and says it 2 times elsewhere/u,
    );
    refused(
        { start: at(0), end: at(5), quote: "Delta" },
        "stale",
        /or anywhere else: it has changed since you read it/u,
    );
    refused({ quote: "Delta" }, "no_match", /^Shape x's text doesn't say `Delta`, as written\./u);
    refused({ quote: "eta" }, "ambiguous", /^Shape x's text says `eta` 2 times\./u);
    refused({ start: at(6), end: at(15), quote: "eta" }, "ambiguous", /2 times between 6 and 15/u);
    refused({ start: at(5), end: at(4) }, "bad_range", /^Shape x's text runs from 0 to 22: 5 to 4 isn't in it/u);
    refused({ end: at(23) }, "bad_range", /0 to 23 isn't in it/u);
});

test("a pointer takes the markup of the block it's in; a selection's ends are put in order", () => {
    assert.deepEqual([pointerAt(STORY, 3), pointerAt(STORY, 12), pointerAt(STORY, 18)], [at(3), at(12, "cc"), at(18)]);
    assert.deepEqual(ordered(at(9), at(2)), { start: at(2), end: at(9) });
    assert.deepEqual(ordered(at(2), at(2)), { start: at(2), end: at(2) });
});
