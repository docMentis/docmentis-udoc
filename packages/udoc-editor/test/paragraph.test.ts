/**
 * The Paragraph dialog's pure half: what it opens on, and the paragraph
 * properties its OK sets.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { TextSelectionProperties } from "@docmentis/udoc-wasm";

import { paragraphPatch, paragraphSeed } from "../src/paragraph-edits.ts";

/** The paragraph half of a selection's text properties: left aligned, a
 *  half-inch left indent hanging a quarter inch, 6pt after, single spaced,
 *  kept with the next paragraph. */
function text(overrides: Partial<TextSelectionProperties> = {}): TextSelectionProperties {
    return {
        align: { value: "left" },
        lineSpacing: { value: { percent: 1 } },
        spacingBefore: { value: 0 },
        spacingAfter: { value: 6 },
        indentLeft: { value: 36 },
        indentRight: { value: 0 },
        indentFirstLine: { value: -18 },
        mirrorIndents: { value: false },
        contextualSpacing: { value: false },
        keepWithNext: { value: true },
        keepLinesTogether: { value: false },
        pageBreakBefore: { value: false },
        widowOrphanControl: { value: true },
        ...overrides,
    } as TextSelectionProperties;
}

test("it opens on the paragraphs' format, a hanging indent as Special and By", () => {
    const { values } = paragraphSeed(text(), true);
    assert.equal(values.special, "hanging");
    assert.equal(values.by, 18);
    assert.equal(values.rule, "single");
    assert.equal(values.keepWithNext, true);
});

test("what the paragraphs disagree on opens blank", () => {
    const { values } = paragraphSeed(text({ indentFirstLine: "mixed", keepWithNext: "mixed" }), true);
    assert.equal(values.special, null);
    assert.equal(values.by, null);
    assert.equal(values.keepWithNext, null);
});

test("OK with nothing changed sets nothing", () => {
    const seed = paragraphSeed(text(), true);
    assert.deepEqual(paragraphPatch(seed, seed.values), []);
});

test("OK sets only what changed", () => {
    const seed = paragraphSeed(text(), true);
    assert.deepEqual(paragraphPatch(seed, { ...seed.values, align: "center", spacingBefore: 12 }), [
        { align: "center" },
        { spacingBefore: { points: 12 } },
    ]);
    assert.deepEqual(paragraphPatch(seed, { ...seed.values, pageBreakBefore: true }), [{ pageBreakBefore: true }]);
});

test("Special and By make one first-line indent, negative for a hanging one", () => {
    const seed = paragraphSeed(text(), true);
    assert.deepEqual(paragraphPatch(seed, { ...seed.values, special: "firstLine" }), [{ indentFirstLine: 18 }]);
    assert.deepEqual(paragraphPatch(seed, { ...seed.values, by: 36 }), [{ indentFirstLine: -36 }]);
    assert.deepEqual(paragraphPatch(seed, { ...seed.values, special: "none", by: null }), [{ indentFirstLine: 0 }]);
});

test("a line spacing rule takes its At, and a fixed one none", () => {
    const seed = paragraphSeed(text(), true);
    assert.deepEqual(paragraphPatch(seed, { ...seed.values, rule: "exactly", at: 14 }), [
        { lineSpacing: { exact: 14 } },
    ]);
    assert.deepEqual(paragraphPatch(seed, { ...seed.values, rule: "multiple", at: 1.15 }), [
        { lineSpacing: { percent: 1.15 } },
    ]);
    assert.deepEqual(paragraphPatch(seed, { ...seed.values, rule: "double", at: null }), [
        { lineSpacing: { percent: 2 } },
    ]);
    const spaced = paragraphSeed(text({ lineSpacing: { value: { atLeast: 12 } } }), true);
    assert.equal(spaced.values.rule, "atLeast");
    assert.deepEqual(paragraphPatch(spaced, spaced.values), []);
});

test("a deck's text sets none of Word's own", () => {
    const seed = paragraphSeed(text(), false);
    assert.deepEqual(
        paragraphPatch(seed, { ...seed.values, indentRight: 12, keepWithNext: false, mirrorIndents: true }),
        [],
    );
});
