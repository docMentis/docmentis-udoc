/**
 * Equations in the texts the tools give and take: each its LaTeX between
 * brackets, one offset of its text; one kept left as it is, one written set as
 * the text it goes in or the equation it replaces; and one that doesn't read
 * refused, saying why.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { initSync, mathFromLatex, mathLatex } from "@docmentis/udoc-wasm";
import type { MathContent, TextSpan, TextStory } from "@docmentis/udoc-wasm";
import { bundledWasmUrl } from "@docmentis/udoc-wasm/meta-url";

import { rangeIn } from "../src/address.ts";
import { unitsWritten } from "../src/equation.ts";
import { paragraphRead } from "../src/read.ts";
import { blocksOf, engineText, occurrences, readText, readUnits, rewrites, storyUnits } from "../src/text.ts";
import { story } from "./model.ts";

// The engine's LaTeX reader and writer are free functions: the module, no session.
initSync({ module: readFileSync(new URL(bundledWasmUrl)) });

/** The equation `latex` writes. */
function equation(latex: string): MathContent {
    const reading = mathFromLatex(latex);
    assert.ok("content" in reading);
    return reading.content;
}

const text = (text: string, props: object[] = []): TextSpan =>
    ({ regular: { properties: { props }, text } }) as unknown as TextSpan;
const math = (latex: string): TextSpan => ({ math: { content: equation(latex) } }) as TextSpan;

/** What the first paragraph of `from` reads as. */
function read(from: TextStory): string {
    const placed = blocksOf(from)[0]!;
    return paragraphRead(from, placed, (placed.block as { paragraph: never }).paragraph, {}).text;
}

/** The rewrites writing `next` in place of all of `from`, a paragraph, each with the spans it writes, the last first. */
function written(from: TextStory, next: string) {
    const end = storyUnits(from).length - 1;
    return rewrites(from, { start: 0, end }, unitsWritten(next)).map(({ range, units, command }) => {
        const [block] = command.replaceText.fragment.blocks;
        return { range, units, spans: block && "paragraph" in block ? block.paragraph.spans : [] };
    });
}

/** The LaTeX of the equation `span` is. */
function latexOf(span: TextSpan | undefined): string {
    assert.ok(span && "math" in span && span.math.content);
    return mathLatex(span.math.content);
}

const MEAN = story([text("A mean, "), math("\\frac{1}{n}\\sum x"), text(", here.")]);

test("an equation reads as its LaTeX, one offset of its text", () => {
    assert.equal(read(MEAN), "A mean, \\(\\frac{1}{n}\\sum x\\), here.");
    assert.equal(readText(MEAN), read(MEAN));
    assert.equal(storyUnits(MEAN)[8], "\\(\\frac{1}{n}\\sum x\\)");
    assert.equal(storyUnits(MEAN).length, 8 + 1 + 7 + 1);
    assert.equal(engineText(MEAN), "A mean, \uFFFC, here.\n");
    assert.equal(read(story([text("none: "), { math: {} } as TextSpan])), "none: ");
});

test("a bracket that's only text reads with a second backslash, and is written so", () => {
    const literal = story([text("see \\(x\\) and C:\\dir "), math("x")]);
    const says = "see \\\\(x\\\\) and C:\\dir \\(x\\)";
    assert.equal(read(literal), says);
    assert.equal(readText(literal), says);
    assert.deepEqual(unitsWritten(says), readUnits(literal).slice(0, -1));
    assert.deepEqual(written(literal, says), []);
    const [bare] = written(story([text("so ")]), "so \\\\(x\\\\)");
    assert.deepEqual(bare!.spans, [text("\\(x\\)")]);
    // One that nothing closes is only text too.
    assert.deepEqual(written(story([text("so ")]), "so f\\(x")[0]!.spans, [text("f\\(x")]);
});

test("what a rewrite keeps, it leaves, an equation written with other spaces too", () => {
    assert.deepEqual(written(MEAN, read(MEAN)), []);
    assert.deepEqual(written(MEAN, "A mean, \\( \\frac 1 n \\sum x \\), here."), []);
    const [only, ...others] = written(MEAN, "A mean, \\(\\frac{1}{n}\\sum x\\), there.");
    assert.deepEqual(others, []);
    assert.deepEqual(only, { range: { start: 11, end: 15 }, units: [..."there"], spans: [text("there")] });
});

test("an equation is written whole, in the size and colors of the text it goes in", () => {
    const large = story([text("Where ", [{ size: 20 }, { bold: true }]), text("it holds", [{ size: 20 }])]);
    const [change] = written(large, "Where \\(a\\\n= b\\) and \\(c^2\\) it holds".replace("\\\n", "\n"));
    assert.deepEqual(change!.units, ["\\(a=b\\)", ..." and ", "\\(c^2\\)", " "]);
    assert.equal(latexOf(change!.spans[0]), "a=b");
    const placed = mathFromLatex("a=b", { text: { props: [{ size: 20 }] } });
    assert.ok("content" in placed);
    assert.deepEqual(change!.spans[0], { math: { content: placed.content } });
});

test("an equation in place of one is set as that one was", () => {
    const inline = equation("a");
    assert.ok("inline" in inline);
    const display = { display: { align: "left", expressions: [inline.inline] } } as unknown as MathContent;
    const shown = story([{ math: { content: display } } as TextSpan]);
    const [change] = written(shown, "\\(b\\)");
    const [span] = change!.spans;
    assert.equal(latexOf(span), "b");
    assert.ok(span && "math" in span && span.math.content && "display" in span.math.content);
    assert.equal(span.math.content.display.align, "left");
});

test("LaTeX that isn't an equation is refused, saying why", () => {
    const refused = (given: string, message: RegExp) =>
        assert.throws(() => unitsWritten(given), { code: "bad_equation", message });
    refused("so \\(\\frac{a}\\)", /`\\\(\\frac\{a\}\\\)` isn't an equation: \\frac needs an argument/);
    refused("\\(\\nosuch\\)", /\\nosuch isn't a command/);
    refused("\\( \\)", /nothing in it/);
});

test("a quote takes an equation whole, and one of a part of it is refused, saying which", () => {
    assert.deepEqual(occurrences(MEAN, "mean, \\(\\frac{1}{n}\\sum x\\),"), [{ start: 2, end: 10 }]);
    assert.deepEqual(occurrences(MEAN, "{n}"), []);
    assert.deepEqual(rangeIn(MEAN, "it", { quote: "\\(\\frac{1}{n}\\sum x\\)" }), {
        start: { offset: 8 },
        end: { offset: 9 },
    });
    for (const quote of ["\\sum x", "mean, \\(\\frac"]) {
        assert.throws(() => rangeIn(MEAN, "it", { start: { offset: 2 }, end: { offset: 9 }, quote }), {
            code: "no_match",
            message: /only in a part of the equation `\\\(\\frac\{1\}\{n\}\\sum x\\\)`/,
        });
    }
});
