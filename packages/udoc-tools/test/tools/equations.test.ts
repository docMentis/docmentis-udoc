/**
 * Equations through the tools, live: a text gives one as its LaTeX between
 * `\(` and `\)`, and takes one so, on test cases with equations in them. How a
 * text's units are read and written is in `test/equation.test.ts`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type * as z from "zod";

import { callTool } from "../../src/call.ts";
import { ToolError } from "../../src/error.ts";
import type { EditTextPath } from "../../src/tools/wordprocessing/address.ts";
import type { wordprocessingFindText } from "../../src/tools/wordprocessing/find-text.ts";
import { liveCase, withCase } from "../live.ts";

/** A match in a Word document, at a place an editing tool takes. */
type Match = z.output<typeof wordprocessingFindText.output>["matches"][number] & {
    at: EditTextPath;
    start: { offset: number };
    end: { offset: number };
};

const DOCUMENT = "docx/math_equations/document.docx";
const SLIDES = "pptx/math_slides/document.pptx";

/** An equation as a text gives it. */
const EQUATION = /\\\(.+?\\\)/su;

/** The first paragraph of `texts` with an equation in it. */
function withEquation(texts: readonly { blocks: readonly unknown[] }[]): string {
    const read = texts.flatMap(({ blocks }) => blocks as { text?: string }[]);
    const found = read.find(({ text }) => text !== undefined && EQUATION.test(text));
    assert.ok(found?.text, "an equation");
    return found.text;
}

test("live: a Word document's equations are read, found and changed", liveCase(DOCUMENT), async () => {
    await withCase(DOCUMENT, async (session) => {
        const paragraph = async () => withEquation((await callTool(session, "read_text", {})).texts);
        const there = await paragraph();
        const equation = EQUATION.exec(there)![0];

        // Found by what it says, and by a part of it, which is the whole of it.
        const found = async (query: string) =>
            (await callTool(session, "find_text", { query })).matches as readonly Match[];
        const whole = (await found(equation))[0]!;
        assert.equal(whole.text, equation);
        assert.equal(whole.end.offset, whole.start.offset + 1, "one offset");

        // Quoted and written over, and one undo puts it back.
        const written = "\\(\\frac{q}{z}\\)";
        const answer = await callTool(session, "replace_text", {
            at: whole.at,
            quote: equation,
            start: whole.start,
            end: whole.end,
            paragraphs: [{ text: written }],
        });
        assert.ok(withEquation([answer.text as { blocks: unknown[] }]).includes(written), JSON.stringify(answer));
        assert.deepEqual((await found(written))[0]?.start, whole.start);
        session.undo();
        assert.equal((await found(written)).length, 0);
        assert.equal(await paragraph(), there);

        // A part of it finds it whole, and a replacement passes over that.
        const part = equation.slice(0, -2);
        assert.equal((await found(part))[0]?.text, equation);
        const passed = await callTool(session, "find_and_replace_text", { query: part, replacement: "gone" });
        assert.ok(passed.skipped! > 0);
        assert.equal(passed.replaced, 0);

        // What isn't an equation changes nothing.
        const version = session.frontier();
        await assert.rejects(
            callTool(session, "replace_text", {
                at: whole.at,
                quote: equation,
                start: whole.start,
                end: whole.end,
                paragraphs: [{ text: "so \\(\\foo\\)" }],
            }),
            (error) => error instanceof ToolError && error.code === "bad_equation" && error.message.includes("\\foo"),
        );
        assert.deepEqual(session.frontier(), version);
    });
});

test("live: a slide's equations are read, and one goes in a text box", liveCase(SLIDES), async () => {
    await withCase(SLIDES, async (session) => {
        const { slides } = await callTool(session, "read_slides", {});
        assert.match(JSON.stringify(slides), /\\\\\(.+?\\\\\)/u);
        const text = "Area is \\(\\pi r^2\\), at $5 to $10.";
        const box = await callTool(session, "insert_text_box", {
            at: [{ slide: slides[0]!.id }],
            x: 20,
            y: 20,
            width: 300,
            height: 60,
            text,
        });
        assert.ok(JSON.stringify(box).includes(JSON.stringify(text).slice(1, -1)), JSON.stringify(box));
        const { matches } = await callTool(session, "find_text", { query: "\\(\\pi r^2\\)" });
        assert.deepEqual(
            matches.map((match) => match.text),
            ["\\(\\pi r^2\\)"],
        );
    });
});
