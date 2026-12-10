/**
 * What an edit answers with: what it changed, read as the read tools read it,
 * laid out, alike in every doc type: the paragraphs a text edit changed, as
 * they show, and how their text fits its box; a table, a slide's a shape
 * with its box, a Word document's a block on its pages; the shapes, where
 * each stands; each once the fonts it asks for have arrived, saying the edit
 * is made where they haven't in time; and a long answer cut short, saying
 * where it goes on.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Affine } from "@docmentis/udoc-wasm";

import { callTool } from "../../src/call.ts";
import type { SlideTextPath } from "../../src/tools/presentation/address.ts";
import type { SectionTextPath } from "../../src/tools/wordprocessing/address.ts";
import {
    VERSION,
    documentSession,
    executing,
    paragraph,
    shape,
    slidesSession,
    tableFrame,
    textRead,
} from "../model.ts";

const IDENTITY: Affine = { scaleX: 1, skewY: 0, skewX: 0, scaleY: 1, translateX: 0, translateY: 0 };

/** Moved by `x` and `y`. */
const at = (x: number, y: number): Affine => ({ ...IDENTITY, translateX: x, translateY: y });

/** The body's paragraphs: `Revenue grew in every region` from 0, `Asia` from 29, an empty one, `Costs fell` from 35. */
const BODY = ["Revenue grew in every region", "Asia", "", "Costs fell"];

/**
 * A slide whose content placeholder `body` says {@link BODY}, laid out
 * taller than its box, `Asia` a sub-bullet; a table `table` whose first cell
 * is a bullet; and a text box `box`. Executing as `executing` logs.
 */
function slide(more: Parameters<typeof slidesSession>[1] = {}) {
    return executing(
        slidesSession(
            [
                {
                    id: "a",
                    shapes: [
                        shape("body", "Content Placeholder 2", { placeholder: "body", text: BODY }),
                        tableFrame("table", "Table 3", [["Risks", "Owner"]]),
                        shape("box", "TextBox 4", { text: ["Draft"] }),
                    ],
                    placements: {
                        body: [{ x0: 0, y0: 0, x1: 400, y1: 100 }, at(40, 120)],
                        table: [{ x0: 0, y0: 0, x1: 300, y1: 60 }, at(40, 300)],
                        box: [{ x0: 0, y0: 0, x1: 100, y1: 20 }, at(500, 40)],
                    },
                    texts: {
                        body: {
                            height: 120,
                            room: 100,
                            labels: [
                                [0, "• "],
                                [29, "– "],
                            ],
                            levels: { 29: 1 },
                            lines: { 0: [0, 1], 29: [2], 34: [3], 35: [4] },
                        },
                        box: { height: 14.4, room: 16 },
                    },
                    cells: { "r0/c0": { height: 14, room: null, labels: [[0, "• "]] } },
                },
            ],
            more,
        ),
    );
}

const body = { at: [{ slide: "a" }, { shape: "body" }] } satisfies { at: SlideTextPath };

/** The shapes a shape edit answers with, on a slide. */
function shapesOf<Answer extends object>(answer: Answer): Extract<Answer, { shapes: unknown }>["shapes"] {
    assert.ok("shapes" in answer);
    return (answer as Extract<Answer, { shapes: unknown }>).shapes;
}

test("a text edit answers with the paragraphs it changed, as read_slides reads them, and how the text fits", async () => {
    const { session } = slide();
    const answer = await callTool(session, "replace_text", { ...body, quote: "Asia", paragraphs: [{ text: "Asia" }] });
    const [revenue, asia] = textRead(body.at, BODY, "&slide=1").blocks as object[];
    // `Asia` alone, the one it changed, as read_slides gives it: a sub-bullet, in a box it overflows.
    assert.deepEqual(answer, {
        start: { offset: 29 },
        end: { offset: 33 },
        text: { at: body.at, fit: { height: 120, room: 100 }, blocks: [{ ...asia, level: 2, label: "–" }] },
        version: VERSION,
    });
    // A range over two paragraphs, each of them.
    const patched = await callTool(session, "patch_paragraph_properties", {
        ...body,
        start: { offset: 3 },
        end: { offset: 30 },
        align: "center",
    });
    assert.deepEqual(patched.text.blocks, [
        { ...revenue, label: "•", lines: 2 },
        { ...asia, level: 2, label: "–" },
    ]);
});

test("a table edit answers with the table, a shape on a slide, where it stands and its cells as laid out", async () => {
    const { session } = slide();
    const { table } = await callTool(session, "set_table_cells", {
        at: [{ slide: "a" }],
        table: "table",
        cells: [{ row: 1, column: 2, text: "Owner" }],
    });
    const cell = (column: number, text: string) =>
        textRead([{ slide: "a" }, { table: "table", row: 1, column }], [text], "&slide=1", "story");
    const [risks] = cell(1, "Risks").blocks as object[];
    assert.deepEqual(table, {
        id: "table",
        name: "Table 3",
        kind: "table",
        x: 40,
        y: 300,
        width: 300,
        height: 60,
        cells: [[{ ...cell(1, "Risks"), blocks: [{ ...risks, label: "•" }] }, cell(2, "Owner")]],
    });
});

test("a shape edit answers with the shapes, each where it stands and how its text fits it", async () => {
    const { session } = slide();
    const filled = await callTool(session, "set_shapes_fill", {
        at: [{ slide: "a" }],
        shapes: ["box", "box"],
        fill: "none",
    });
    assert.deepEqual(shapesOf(filled), [
        {
            id: "box",
            name: "TextBox 4",
            kind: "shape",
            x: 500,
            y: 40,
            width: 100,
            height: 20,
            text: {
                ...textRead([{ slide: "a" }, { shape: "box" }], ["Draft"], "&slide=1"),
                fit: { height: 14.4, room: 16 },
            },
        },
    ]);
});

test("in a Word document, the paragraphs an edit changed come with the pages they're on", async () => {
    // `Intro` from 0 and the bullet `Item` from 6 on page 1, `End` from 11 on page 2.
    const { session } = executing(
        documentSession([[paragraph("Intro"), paragraph("Item"), paragraph("End")]], [], [], {
            pages: [
                [{ section: "section0", start: 0, end: 11, lines: [0, 6], labels: { 6: "• " }, levels: { 6: 1 } }],
                [{ section: "section0", start: 11, end: 15, lines: [11] }],
            ],
        }),
    );
    const section = [{ section: "section0" }] as SectionTextPath;
    const { text } = await callTool(session, "patch_paragraph_properties", {
        at: section,
        start: { offset: 6 },
        end: { offset: 14 },
        align: "center",
    });
    const [, item, end] = textRead(section, ["Intro", "Item", "End"], "", "section0-story").blocks as object[];
    assert.deepEqual(text, {
        at: section,
        blocks: [
            { ...item, page: 1, level: 2, label: "•" },
            { ...end, page: 2 },
        ],
    });
});

test("a long answer stops short, saying where the blocks it changed go on", async () => {
    const long = Array.from({ length: 8 }, (_, n) => `${n}`.repeat(5_000));
    const { session } = executing(slidesSession([{ id: "a", shapes: [shape("body", "Body", { text: long })] }]));
    const { text, next } = await callTool(session, "patch_character_properties", { ...body, bold: true });
    // As many as some 20,000 characters hold, at least one, and where the first left out starts.
    assert.equal(text.blocks.length, 3);
    assert.deepEqual(next, { offset: 3 * 5_001 });
});

test("an edit's answer waits for the fonts it asks for, and past the time limit says the edit is made", async (t) => {
    let laid = 0;
    const standIns = [{ family: "Brand Sans", with: "Arial", sameMetrics: false }];
    const { session, commands } = slide({ onLayout: () => laid++, standIns });
    // The fonts the first layout ordered arrive; the second orders none.
    const arrivals = [true, false];
    const settle = async () => arrivals.shift()!;
    const answer = await callTool(
        session,
        "set_shapes_fill",
        { at: [{ slide: "a" }], shapes: ["box"], fill: "none" },
        {
            settle,
        },
    );
    assert.equal(laid, 2);
    assert.deepEqual(answer.substitutions, [{ font: "Brand Sans", with: "Arial", sameMetrics: false }]);

    t.mock.timers.enable({ apis: ["setTimeout"] });
    const waiting = (signal: AbortSignal) =>
        new Promise<boolean>((resolve) => signal.addEventListener("abort", () => resolve(false)));
    const call = callTool(
        session,
        "replace_text",
        { ...body, quote: "Asia", paragraphs: [{ text: "Europe" }] },
        {
            settle: waiting,
        },
    );
    await Promise.resolve();
    t.mock.timers.tick(30_000);
    await assert.rejects(call, {
        code: "layout_not_ready",
        message: /^The edit is made, .* Don't make it again: read what it changed with read_slides in a moment\.$/u,
    });
    // The edit was made all the same.
    assert.equal(commands.length, 2);
});
