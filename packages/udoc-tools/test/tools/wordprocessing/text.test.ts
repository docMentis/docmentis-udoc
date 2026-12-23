/**
 * The text tools in a Word document, each the engine's text command it's
 * named for, run on a section's text, a table cell's or a text box's:
 * `replace_text` replacing part of a section's text, in the format where it
 * starts, or all of a cell's; `insert_text` after the text meant, before it
 * or at the end, a paragraph of its own after an empty first, each put in
 * the style given, found by name in any case or by id; `delete_text`
 * deleting paragraphs and a table whole, short of the last paragraph's end;
 * a footnote's and an endnote's text edited by its id, each the engine's
 * command for it;
 * the character and paragraph properties patched, a superscript a
 * superscript and a paragraph kept with the next, and cleared; the
 * paragraphs indented and put in a style; what isn't there refused before
 * anything is edited; and, live, the demo's sample document edited, then
 * undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ParagraphStyleSummary, TextBlock, TextSpan, TextStory, UDocCommand } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import type { BodyTextPath } from "../../../src/tools/wordprocessing/address.ts";
import { formatAt } from "../../../src/text.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, documentSession, editOnly, executing, bodyRead, paragraph, said, shape, table } from "../../model.ts";

const STYLES = [
    { id: "Normal", name: "Normal", default: true, inGallery: true },
    { id: "Heading1", name: "heading 1", default: false, inGallery: true },
    { id: "ListBullet", name: "List Bullet", default: false, inGallery: false },
] as ParagraphStyleSummary[];

/** A paragraph of `text` in style `style`, its characters bold. */
function para(text: string, style?: string): TextBlock {
    return {
        paragraph: {
            properties: { props: style ? [{ styleRef: style }] : [] },
            end: { mark: { properties: { props: [] } } },
            spans: text ? [{ regular: { properties: { props: [{ bold: true }] }, text } }] : [],
        },
    } as unknown as TextBlock;
}

/** A drawing `id` of `node`, in the text. */
function drawing(id: string, node: unknown): TextSpan {
    return { drawing: { id, extents: { width: 1, height: 1 }, tree: { root: node } } } as unknown as TextSpan;
}

/** `block`, a paragraph, its mark ending a section. */
function endingSection(block: TextBlock): TextBlock {
    const { paragraph } = block as unknown as { paragraph: { end: { mark: object } } };
    return {
        paragraph: { ...paragraph, end: { mark: { ...paragraph.end.mark, section: {} } } },
    } as unknown as TextBlock;
}

/**
 * A stand-in Word document, which executes nothing. Its body holds `Title`,
 * from 0 to 5, in heading 1; `First paragraph.`, from 6 to 22; a table at 23,
 * rows `r0`, `r1` and columns `c0`, `c1`; and `Last one.`, from 24 to 33, its
 * mark ending the first section; then a paragraph with text box `box`, whose
 * shape is `t`, at 34, and picture `pic` at 35.
 */
function document() {
    return executing(
        documentSession(
            [
                para("Title", "Heading1"),
                para("First paragraph."),
                {
                    table: {
                        table: table([
                            ["A", "B"],
                            ["C", "D"],
                        ]),
                    },
                } as unknown as TextBlock,
                endingSection(para("Last one.")),
                {
                    paragraph: {
                        properties: { props: [] },
                        spans: [
                            drawing("box", shape("t", "Text Box 1", { text: ["Box text"] })),
                            drawing("pic", { picture: { id: "p", nonVisual: { name: "Picture 2" } } }),
                        ],
                    },
                } as unknown as TextBlock,
            ],
            STYLES,
        ),
    );
}

/** `command`, run on the body's text. */
function inBody(command: unknown): UDocCommand {
    return { wordprocessing: { editBodyText: { command } } } as UDocCommand;
}

/** `command`, run on the text of cell `row`, `column` of the table at 23 in the body. */
function inCell(row: string, column: string, command: unknown): UDocCommand {
    return inBody({ editTable: { offset: 23, command: { editCellText: { cell: { row, column }, command } } } });
}

/** `command`, run on the text of text box `box`'s shape, at 34 in the body. */
function inBox(command: unknown): UDocCommand {
    return inBody({
        editDrawing: { offset: 34, command: { editShape: { command: { editShapeText: { id: "t", command } } } } },
    });
}

/** `call`'s rejection, as a `ToolError` of `code` whose message matches `message`. */
async function refused(call: Promise<unknown>, code: string, message: RegExp): Promise<void> {
    await assert.rejects(call, (error: unknown) => {
        assert.ok(error instanceof ToolError, String(error));
        assert.equal(error.code, code);
        assert.match(error.message, message);
        return true;
    });
}

/** A range of offsets of a pointer each. */
function range(start: number, end: number) {
    return { start: { offset: start }, end: { offset: end } };
}

test("replace_text replaces part of the body's text in the format where it starts, a paragraph in its style", async () => {
    const { session, commands, steps } = document();
    const first = { at: [{ body: true }] as BodyTextPath, ...range(6, 22) };
    assert.deepEqual(
        editOnly(
            await callTool(session, "replace_text", {
                ...first,
                quote: "paragraph",
                paragraphs: [{ text: "passage" }],
            }),
        ),
        { ...range(12, 19), version: VERSION },
    );
    // `First paragraph.` whole, as two paragraphs, the second a heading.
    assert.deepEqual(
        editOnly(
            await callTool(session, "replace_text", {
                ...first,
                quote: "First paragraph.",
                paragraphs: [{ text: "One" }, { text: "Two", style: "HEADING 1" }],
            }),
        ),
        { ...range(6, 13), version: VERSION },
    );
    assert.deepEqual(commands, [
        inBody({ replaceText: { range: range(12, 21), fragment: { blocks: [para("passage")] } } }),
        inBody({ replaceText: { range: range(6, 22), fragment: { blocks: [para("One"), para("Two")] } } }),
        inBody({ applyParagraphStyle: { range: { start: 10, end: 13 }, style: "Heading1" } }),
    ]);
    assert.equal(steps.length, 2);
});

test("replace_text replaces all of a table cell's text, or part of a text box's", async () => {
    const { session, commands } = document();
    const cell = { at: [{ body: true }, { table: "table", row: 2, column: 1 }] } satisfies {
        at: BodyTextPath;
    };
    assert.deepEqual(editOnly(await callTool(session, "replace_text", { ...cell, paragraphs: [{ text: "Cee" }] })), {
        ...range(0, 3),
        version: VERSION,
    });
    assert.deepEqual(
        editOnly(
            await callTool(session, "replace_text", {
                at: [{ body: true }, { drawing: "box", shape: "t" }],
                quote: "text",
                paragraphs: [{ text: "words" }],
            }),
        ),
        { ...range(4, 9), version: VERSION },
    );
    const [whole, box] = commands as [UDocCommand, UDocCommand];
    const { command: set } = (
        whole as {
            wordprocessing: {
                editBodyText: { command: { editTable: { command: { editCellText: { command: unknown } } } } };
            };
        }
    ).wordprocessing.editBodyText.command.editTable.command.editCellText;
    assert.deepEqual(
        (set as { replaceText: { range: unknown } }).replaceText.range,
        range(0, 1),
        "the cell's text, short of its last paragraph's end",
    );
    assert.deepEqual(whole, inCell("r1", "c0", set));
    const { command } = (box as { wordprocessing: { editBodyText: { command: unknown } } }).wordprocessing.editBodyText;
    const { replaceText } = (
        command as { editDrawing: { command: { editShape: { command: { editShapeText: { command: unknown } } } } } }
    ).editDrawing.command.editShape.command.editShapeText.command as { replaceText: { range: unknown } };
    assert.deepEqual(replaceText.range, range(4, 8));
    assert.deepEqual(box, inBox({ replaceText }));
});

test("insert_text inserts after the text meant, before it or at the end, an empty first ending its paragraph", async () => {
    const { session, commands } = document();
    // After `First paragraph.`: the empty first joins it, so `Heading` is a paragraph of its own.
    assert.deepEqual(
        editOnly(
            await callTool(session, "insert_text", {
                at: [{ body: true }],
                ...range(6, 22),
                quote: "First paragraph.",
                paragraphs: [{ text: "" }, { text: "Heading", style: "heading 1" }],
            }),
        ),
        { ...range(22, 30), version: VERSION },
    );
    // Before `Last one.`, a paragraph of its own, given with a line's end.
    assert.deepEqual(
        editOnly(
            await callTool(session, "insert_text", {
                at: [{ body: true }],
                quote: "Last",
                before: true,
                paragraphs: [{ text: "Two\n", style: "ListBullet" }],
            }),
        ),
        { ...range(24, 28), version: VERSION },
    );
    // At the end of the body's text, and of a cell's.
    assert.deepEqual(
        editOnly(
            await callTool(session, "insert_text", {
                at: [{ body: true }],
                paragraphs: [{ text: "" }, { text: "End" }],
            }),
        ),
        { ...range(36, 40), version: VERSION },
    );
    await callTool(session, "insert_text", {
        at: [{ body: true }, { table: "table", row: 1, column: 1 }],
        paragraphs: [{ text: "!" }],
    });
    // Text put where text has no properties of its own, after the body's drawings and in a cell, takes none.
    const plain = (text: string) => ({
        paragraph: {
            properties: { props: [] },
            end: { mark: { properties: { props: [] } } },
            spans: [{ regular: { properties: { props: [] }, text } }],
        },
    });
    assert.deepEqual(commands, [
        inBody({ replaceText: { range: range(22, 22), fragment: { blocks: [para(""), para("Heading")] } } }),
        inBody({ applyParagraphStyle: { range: { start: 23, end: 30 }, style: "Heading1" } }),
        inBody({ replaceText: { range: range(24, 24), fragment: { blocks: [para("Two"), para("")] } } }),
        inBody({ applyParagraphStyle: { range: { start: 24, end: 27 }, style: "ListBullet" } }),
        inBody({ applyParagraphStyle: { range: { start: 28, end: 28 }, style: "ListBullet" } }),
        inBody({ replaceText: { range: range(36, 36), fragment: { blocks: [para(""), plain("End")] } } }),
        inCell("r0", "c0", { replaceText: { range: range(1, 1), fragment: { blocks: [plain("!")] } } }),
    ]);
});

test("delete_text deletes paragraphs and a table whole, short of the last paragraph's end", async () => {
    const deleting = async (given: object) => {
        const { session, commands } = document();
        const { start } = await callTool(session, "delete_text", { at: [{ body: true }], ...given } as never);
        return [start, commands];
    };
    const deleted = (start: number, end: number) =>
        inBody({ replaceText: { range: range(start, end), fragment: { blocks: [] } } });
    // `First paragraph.` and the table, from its start to the start of `Last one.`.
    assert.deepEqual(await deleting(range(6, 24)), [{ offset: 6 }, [deleted(6, 24)]]);
    // A word, by its quote.
    assert.deepEqual(await deleting({ quote: "one" }), [{ offset: 29 }, [deleted(29, 32)]]);
    // To the end of all of it: the last paragraph's end stays.
    assert.deepEqual(await deleting(range(22, 37)), [{ offset: 22 }, [deleted(22, 36)]]);
    // Nothing, at a place.
    assert.deepEqual(await deleting(range(3, 3)), [{ offset: 3 }, []]);
    // A cell's text all.
    assert.deepEqual(await deleting({ at: [{ body: true }, { table: "table", row: 2, column: 2 }] }), [
        { offset: 0 },
        [inCell("r1", "c1", { replaceText: { range: range(0, 1), fragment: { blocks: [] } } })],
    ]);
});

/** The levels `command` runs through, a Word document's, to the command it runs at the last, by name. */
function nesting(command: UDocCommand): string[] {
    const { command: first } = (command as { wordprocessing: { editBodyText: { command: unknown } } }).wordprocessing
        .editBodyText;
    const levels = ["body"];
    let next = first as Record<string, Record<string, unknown>>;
    for (;;) {
        const [name, value] = Object.entries(next)[0]!;
        const inner = value["command"] as Record<string, Record<string, unknown>>;
        if (name === "editTable") levels.push(`table at ${String(value["offset"])}`);
        else if (name === "editCellText") levels.push(`cell ${Object.values(value["cell"]!).join(" ")}`);
        else if (name === "editDrawing") levels.push(`drawing at ${String(value["offset"])}`);
        else if (name === "editShapeText") levels.push(`shape ${String(value["id"])}`);
        else return [...levels, name];
        next = name === "editDrawing" ? (inner["editShape"]!["command"] as typeof next) : inner;
    }
}

test("a note's text takes the text tools by its id, each edit its own command, a revision with `track`", async () => {
    const reference = (kind: string, note: string) => ({
        noteRef: { kind, note, customMark: false, properties: { props: [] } },
    });
    const { session, commands } = executing(
        documentSession(
            [
                paragraph([
                    { regular: { text: "Claim" } },
                    reference("footnote", "n1"),
                    reference("endnote", "e1"),
                ] as unknown as TextSpan[]),
            ],
            [],
            [],
            {
                footnotes: {
                    n1: [paragraph([{ noteMark: {} }, { regular: { text: " Source: NASA" } }] as TextSpan[])],
                },
                endnotes: { e1: [paragraph("See appendix")] },
            },
        ),
    );
    const wordOf = (command: UDocCommand | undefined) =>
        (
            command as {
                wordprocessing: Record<
                    string,
                    { note: string; command: { replaceText: { revision?: { author: string } } } }
                >;
            }
        ).wordprocessing;

    await callTool(session, "replace_text", {
        at: [{ footnote: "n1" }],
        quote: "NASA",
        paragraphs: [{ text: "ESA" }],
        track: true,
    });
    const footnote = wordOf(commands[0])["editFootnoteText"]!;
    assert.equal(footnote.note, "n1");
    assert.equal(footnote.command.replaceText.revision?.author, "AI");

    await callTool(session, "insert_text", { at: [{ endnote: "e1" }], paragraphs: [{ text: " B" }] });
    const endnote = wordOf(commands[1])["editEndnoteText"]!;
    assert.equal(endnote.note, "e1");
    assert.equal(endnote.command.replaceText.revision, undefined);

    // One there isn't is refused, editing nothing.
    await assert.rejects(callTool(session, "insert_text", { at: [{ footnote: "x" }], paragraphs: [{ text: "x" }] }), {
        code: "no_note",
    });
    assert.equal(commands.length, 2);
});

test("a path reaches a table in a cell and a text box in it, each tool's command nested a level a step", async () => {
    // Cell 1, 2 holds `In`, from 0 to 2, table `inner` at 3, and text box `box`, whose shape is `t`, at 4.
    const outer = table([["A", "In"]]);
    const cell = (outer.rows[0] as { regular: { cells: { regular: { body: { content: { story: TextStory } } } }[] } })
        .regular.cells[1]!.regular.body.content.story;
    (cell.blocks as TextBlock[]).push(
        { table: { table: { ...table([["Deep"]]), id: "inner" } } } as unknown as TextBlock,
        {
            paragraph: {
                properties: { props: [] },
                spans: [drawing("box", shape("t", "Text Box 1", { text: ["Boxed"] }))],
            },
        } as unknown as TextBlock,
    );
    const { session, commands } = executing(
        documentSession([{ table: { table: outer } } as unknown as TextBlock, para("After")], STYLES),
    );
    const at = [{ body: true }, { table: "table", row: 1, column: 2 }] satisfies BodyTextPath;
    const inner = { table: "inner", row: 1, column: 1 };
    await callTool(session, "replace_text", { at: [...at, inner], quote: "Deep", paragraphs: [{ text: "Deeper" }] });
    await callTool(session, "patch_character_properties", { at: [...at, { drawing: "box", shape: "t" }], bold: true });
    await callTool(session, "set_table_cells", { at, table: "inner", cells: [{ row: 1, column: 1, text: "Set" }] });
    await callTool(session, "delete_shapes", { at, shapes: ["box"] });
    const cellOf = ["body", "table at 0", "cell r0 c1"];
    assert.deepEqual(commands.map(nesting), [
        [...cellOf, "table at 3", "cell r0 c0", "replaceText"],
        [...cellOf, "drawing at 4", "shape t", "patchCharacterProperties"],
        [...cellOf, "table at 3", "cell r0 c0", "replaceText"],
        [...cellOf, "replaceText"],
    ]);
    // The drawing goes with the text it's in, the cell's.
    const deleted = commands.at(-1) as unknown as {
        wordprocessing: {
            editBodyText: { command: { editTable: { command: { editCellText: { command: unknown } } } } };
        };
    };
    assert.deepEqual(deleted.wordprocessing.editBodyText.command.editTable.command.editCellText.command, {
        replaceText: { range: range(4, 5), fragment: { blocks: [] } },
    });
    await refused(
        callTool(session, "replace_text", {
            at: [...at, { table: "inner", row: 2, column: 1 }],
            paragraphs: [{ text: "x" }],
        }),
        "no_cell",
        /^Table inner has 1 row: no row 2/u,
    );
    await refused(
        callTool(session, "delete_shapes", { at: [{ body: true }], shapes: ["box"] }),
        "no_shape",
        /^The body's text has no drawing or shape with the id box/u,
    );
});

test("the text tools refuse an address that isn't there, the body's text whole, and a style it hasn't", async () => {
    const { session, commands } = document();
    const replace = (given: object) =>
        callTool(session, "replace_text", {
            at: [{ body: true }],
            ...given,
            paragraphs: [{ text: "x" }],
        } as never);
    const cell = (step: object) => ({ at: [{ body: true }, step] });
    await refused(
        replace(cell({ table: "x", row: 1, column: 1 })),
        "no_table",
        /^The body's text has no table with the id x/u,
    );
    await refused(
        replace(cell({ table: "table", row: 3, column: 1 })),
        "no_cell",
        /^Table table has 2 rows: no row 3/u,
    );
    await refused(
        replace({
            at: [{ body: true }, { table: "table", row: 1, column: 1 }, { table: "x", row: 1, column: 1 }],
        }),
        "no_table",
        /^Cell 1, 1 of table table has no table with the id x/u,
    );
    await refused(
        replace({ at: [{ body: true }, { drawing: "x", shape: "t" }] }),
        "no_drawing",
        /^The body's text has no drawing with the id x/u,
    );
    await refused(
        replace({ at: [{ body: true }, { drawing: "box", shape: "x" }] }),
        "no_shape",
        /^Drawing box has no shape with the id x/u,
    );
    await refused(
        replace({ at: [{ body: true }, { drawing: "pic", shape: "p" }] }),
        "no_text",
        /^Shape p is a picture, which has no text/u,
    );
    // A step short of what it takes, or a first step that isn't the body's, a header's or a footer's, is refused
    // before the tool runs.
    for (const at of [
        [{ body: true }, { table: "table", row: 1 }],
        [{ body: true }, { row: 1, column: 1 }],
        [{ body: true }, { drawing: "box" }],
        [{ section: 1 }],
        [{ table: "table", row: 1, column: 1 }],
        [],
    ]) {
        await assert.rejects(replace({ at }), (error) => error instanceof UDocError && error.code === "invalidRequest");
    }
    await refused(
        replace({}),
        "bad_range",
        /^Give the `start` and `end` of the text to replace, or its `quote`, rather than all of the body's text\.$/u,
    );
    await refused(replace({ quote: "r" }), "ambiguous", /^The body's text says `r` 3 times/u);
    await refused(replace({ quote: "Nothing" }), "no_match", /^The body's text doesn't say `Nothing`/u);
    await refused(
        callTool(session, "delete_text", { at: [{ body: true }] }),
        "bad_range",
        /^Give the `start` and `end` of the text to delete, or its `quote`/u,
    );
    await refused(
        callTool(session, "insert_text", {
            at: [{ body: true }],
            quote: "Last",
            paragraphs: [{ text: "Fine" }, { text: "Not", style: "Title" }],
        }),
        "no_style",
        /^The document has no paragraph style named `Title`\. Those in its style gallery: `Normal`, `heading 1`\.$/u,
    );
    assert.deepEqual(commands, []);
});

test("the properties patched and cleared, as the Text tab sets them, a Word document's superscript its own", async () => {
    const { session, commands, steps } = document();
    const first = { at: [{ body: true }] as BodyTextPath, ...range(6, 22) };
    assert.deepEqual(
        editOnly(
            await callTool(session, "patch_character_properties", {
                ...first,
                quote: "First",
                italic: true,
                baseline: "superscript",
                link: "https://example.com/",
            }),
        ),
        { version: VERSION },
    );
    await callTool(session, "patch_character_properties", {
        at: [{ body: true }, { table: "table", row: 1, column: 2 }],
        size: 9,
    });
    await callTool(session, "patch_character_properties", { at: [{ body: true }], bold: false });
    await callTool(session, "patch_paragraph_properties", {
        at: [{ body: true }],
        quote: "Title",
        align: "center",
        keepWithNext: true,
        keepLinesTogether: true,
        pageBreakBefore: false,
    });
    await callTool(session, "clear_character_properties", { ...first, properties: ["baseline", "link"] });
    await callTool(session, "clear_paragraph_properties", {
        at: [{ body: true }],
        properties: ["align", "keepWithNext"],
    });
    assert.deepEqual(commands, [
        inBody({
            patchCharacterProperties: {
                range: { start: 6, end: 11 },
                properties: {
                    props: [
                        { italic: true },
                        { baselineAlign: "superscript" },
                        { hyperlink: { target: { url: "https://example.com/" } } },
                    ],
                },
            },
        }),
        // A cell's text all, its last paragraph's end too.
        inCell("r0", "c1", {
            patchCharacterProperties: { range: { start: 0, end: 2 }, properties: { props: [{ size: 9 }] } },
        }),
        inBody({
            patchCharacterProperties: { range: { start: 0, end: 37 }, properties: { props: [{ bold: false }] } },
        }),
        inBody({
            patchParagraphProperties: {
                range: { start: 0, end: 5 },
                properties: {
                    props: [
                        { align: "center" },
                        { keepWithNext: true },
                        { keepLinesTogether: true },
                        { pageBreakBefore: false },
                    ],
                },
            },
        }),
        inBody({ clearCharacterProperties: { range: { start: 6, end: 22 }, keys: ["baselineAlign", "hyperlink"] } }),
        inBody({ clearParagraphProperties: { range: { start: 0, end: 37 }, keys: ["align", "keepWithNext"] } }),
    ]);
    assert.equal(steps.length, 6);
});

test("indent_paragraphs and apply_paragraph_style act on the paragraphs a range touches, a style by name or id", async () => {
    const { session, commands } = document();
    const first = { at: [{ body: true }] as BodyTextPath, ...range(6, 22) };
    assert.deepEqual(editOnly(await callTool(session, "indent_paragraphs", { ...first, levels: 2 })), {
        version: VERSION,
    });
    assert.deepEqual(editOnly(await callTool(session, "apply_paragraph_style", { ...first, style: "HEADING 1" })), {
        version: VERSION,
    });
    await callTool(session, "apply_paragraph_style", {
        at: [{ body: true }],
        quote: "Last",
        style: "ListBullet",
    });
    await callTool(session, "apply_paragraph_style", {
        at: [{ body: true }, { table: "table", row: 2, column: 2 }],
        style: "normal",
    });
    assert.deepEqual(commands, [
        inBody({ indentParagraphs: { range: { start: 6, end: 22 }, delta: 2 } }),
        inBody({ applyParagraphStyle: { range: { start: 6, end: 22 }, style: "Heading1" } }),
        inBody({ applyParagraphStyle: { range: { start: 24, end: 28 }, style: "ListBullet" } }),
        // A cell's text all, its last paragraph's end too.
        inCell("r1", "c1", { applyParagraphStyle: { range: { start: 0, end: 2 }, style: "Normal" } }),
    ]);
    await refused(
        callTool(session, "apply_paragraph_style", { ...first, style: "Title" }),
        "no_style",
        /^The document has no paragraph style named `Title`\. Those in its style gallery: `Normal`, `heading 1`\.$/u,
    );
    await refused(
        callTool(session, "apply_paragraph_style", { at: [{ body: true }], style: "Normal" }),
        "bad_range",
        /^Give the `start` and `end` of the paragraphs to style, or a `quote`\.$/u,
    );
    assert.equal(commands.length, 4);
});

test(
    "live: a paragraph's words replaced, restyled and made bold, a cell's text replaced, then undone",
    live,
    async () => {
        await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
            const read = async () => await bodyRead(session);
            const was = await read();
            const paragraph = was.blocks.find(({ text }) => text?.startsWith("The Artemis program represents"))!;
            const at = { at: [{ body: true }] as BodyTextPath, start: paragraph.start, end: paragraph.end };
            const replaced = await callTool(session, "replace_text", {
                ...at,
                quote: "return humans",
                paragraphs: [{ text: "bring astronauts back" }],
            });
            assert.ok("start" in replaced);
            const { start, end } = replaced;
            // The range it wrote, without the version beside it.
            const words = { start, end };
            // A style clears the properties set on the text, so it goes first.
            await callTool(session, "apply_paragraph_style", { at: [{ body: true }], ...words, style: "heading 2" });
            await callTool(session, "patch_character_properties", { at: [{ body: true }], ...words, bold: true });
            const tabled = was.blocks.find(({ kind }) => kind === "table")!;
            await callTool(session, "replace_text", {
                at: [{ body: true }, { table: tabled.table!, row: 2, column: 4 }],
                paragraphs: [{ text: "Done" }],
            });

            const now = await read();
            const edited = now.blocks.find(({ start }) => start.offset === paragraph.start.offset)!;
            assert.match(
                edited.text!,
                /^The Artemis program represents NASA's efforts to bring astronauts back to the Moon/u,
            );
            assert.equal(edited.style, "heading 2");
            assert.equal(said(now.blocks.find(({ table }) => table === tabled.table)!.cells![1]![3]!), "Done");
            // The words replaced are bold, and those before them aren't.
            const story = session.wordprocessing.model.root.body();
            const bold = (offset: number) =>
                formatAt(story, offset).characters.props.some((property) => "bold" in property && property.bold);
            assert.deepEqual(
                [bold(words.start.offset - 1), bold(words.start.offset), bold(words.end.offset - 1)],
                [false, true, true],
            );

            for (let i = 0; i < 4; i++) await callTool(session, "undo", {});
            assert.deepEqual(await read(), was);
        });
    },
);

test(
    "live: paragraphs inserted after a heading and before it, each in its style, one deleted, then undone",
    live,
    async () => {
        await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
            const read = async () => await bodyRead(session);
            const was = await read();
            const heading = was.blocks.find(({ text }) => text === "2.1 Background")!;
            assert.equal(heading.style, "heading 2");
            const at = {
                at: [{ body: true }] as BodyTextPath,
                start: heading.start,
                end: heading.end,
                quote: heading.text!,
            };
            const after = await callTool(session, "insert_text", {
                ...at,
                paragraphs: [
                    { text: "" },
                    { text: "First new.", style: "Normal" },
                    { text: "A bullet", style: "List Bullet" },
                ],
            });
            assert.deepEqual(editOnly(after), {
                start: heading.end,
                end: { offset: heading.end.offset + "\nFirst new.\nA bullet".length },
                version: session.frontier(),
            });
            await callTool(session, "insert_text", {
                ...at,
                before: true,
                paragraphs: [{ text: "Before heading", style: "heading 3" }, { text: "" }],
            });
            const now = await read();
            const index = now.blocks.findIndex((block) => block.text === "2.1 Background");
            assert.deepEqual(
                now.blocks.slice(index - 1, index + 3).map(({ text, style }) => [text, style]),
                [
                    ["Before heading", "heading 3"],
                    ["2.1 Background", "heading 2"],
                    ["First new.", undefined],
                    ["A bullet", "List Bullet"],
                ],
            );

            // `First new.` whole: from its start to the start of the one after it.
            const [added, next] = [now.blocks[index + 1]!, now.blocks[index + 2]!];
            const { start: left } = await callTool(session, "delete_text", {
                at: [{ body: true }],
                start: added.start,
                end: next.start,
                quote: "First new.\n",
            });
            assert.deepEqual(left, added.start);
            const less = await read();
            assert.equal(less.blocks.length, was.blocks.length + 2);
            assert.deepEqual(
                less.blocks.slice(index, index + 2).map(({ text, style }) => [text, style]),
                [
                    ["2.1 Background", "heading 2"],
                    ["A bullet", "List Bullet"],
                ],
            );

            for (let i = 0; i < 3; i++) await callTool(session, "undo", {});
            assert.deepEqual(await read(), was);
        });
    },
);
