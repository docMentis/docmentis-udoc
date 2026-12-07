/**
 * The tools editing a Word document's text at an address: `set_text`
 * replacing part of a section's text, in the format where it starts, a table
 * cell's or a text box's; `set_text_format` formatting it; and
 * `set_paragraph_style` putting the paragraphs it touches in a style, found by
 * name in any case or by id; each run on the text its container holds, what
 * isn't there refused before anything is edited; and, live, a paragraph of
 * the demo's sample document edited, formatted and restyled, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ParagraphStyleSummary, TextBlock, TextSpan, UDocCommand } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { formatAt } from "../../../src/text.ts";
import { live, withSample } from "../../live.ts";
import { documentSession, executing, shape, table } from "../../model.ts";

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

/**
 * A stand-in Word document, which executes nothing. Section `section0` holds
 * `Title`, from 0 to 5, in heading 1; `First paragraph.`, from 6 to 22; a
 * table at 23, rows `r0`, `r1` and columns `c0`, `c1`; and `Last one.`, from
 * 24 to 33. Section `section1` holds a paragraph with text box `box`, whose
 * shape is `t`, at 0, and picture `pic` at 1.
 */
function document() {
    return executing(
        documentSession(
            [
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
                    para("Last one."),
                ],
                [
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
            ],
            STYLES,
        ),
    );
}

/** `command`, run on section `section`'s text. */
function inSection(command: unknown, section = "section0"): UDocCommand {
    return { wordprocessing: { editSectionText: { story: `${section}-story`, command } } } as UDocCommand;
}

/** `command`, run on the text of cell `row`, `column` of the table at 23 in section `section0`. */
function inCell(row: string, column: string, command: unknown): UDocCommand {
    return inSection({ editTable: { offset: 23, command: { editCellText: { cell: { row, column }, command } } } });
}

/** `refused`'s rejection, as a `ToolError` of `code` whose message matches `message`. */
async function refused(call: Promise<unknown>, code: string, message: RegExp): Promise<void> {
    await assert.rejects(call, (error: unknown) => {
        assert.ok(error instanceof ToolError, String(error));
        assert.equal(error.code, code);
        assert.match(error.message, message);
        return true;
    });
}

test("set_text replaces part of a section's text in the format where it starts, a line's end splitting it", async () => {
    const { session, commands } = document();
    const first = { start: { offset: 6 }, end: { offset: 22 } };
    assert.deepEqual(
        await callTool(session, "set_text", { section: "section0", ...first, quote: "paragraph", text: "passage" }),
        { start: { offset: 12 }, end: { offset: 19 } },
    );
    assert.deepEqual(
        await callTool(session, "set_text", {
            section: "section0",
            start: { offset: 24 },
            end: { offset: 24 },
            text: "Two\n",
        }),
        { start: { offset: 24 }, end: { offset: 28 } },
    );
    const bold = (text: string) => ({
        paragraph: {
            properties: { props: [] },
            end: { mark: { properties: { props: [] } } },
            spans: text ? [{ regular: { properties: { props: [{ bold: true }] }, text } }] : [],
        },
    });
    assert.deepEqual(commands, [
        inSection({
            replaceText: {
                range: { start: { offset: 12 }, end: { offset: 21 } },
                fragment: { blocks: [bold("passage")] },
            },
        }),
        inSection({
            replaceText: {
                range: { start: { offset: 24 }, end: { offset: 24 } },
                fragment: { blocks: [bold("Two"), bold("")] },
            },
        }),
    ]);
});

test("set_text sets a table cell's text whole or in part, and a text box's", async () => {
    const { session, commands } = document();
    const cell = { section: "section0", table: "table", row: 2, column: 1 };
    assert.deepEqual(await callTool(session, "set_text", { ...cell, text: "Cee" }), {
        start: { offset: 0 },
        end: { offset: 3 },
    });
    assert.deepEqual(
        await callTool(session, "set_text", { section: "section1", drawing: "box", quote: "text", text: "words" }),
        {
            start: { offset: 4 },
            end: { offset: 9 },
        },
    );
    const [whole, box] = commands as [UDocCommand, UDocCommand];
    const { command: set } = (
        whole as {
            wordprocessing: {
                editSectionText: { command: { editTable: { command: { editCellText: { command: unknown } } } } };
            };
        }
    ).wordprocessing.editSectionText.command.editTable.command.editCellText;
    assert.deepEqual(
        (set as { replaceText: { range: unknown } }).replaceText.range,
        { start: { offset: 0 }, end: { offset: 1 } },
        "the cell's text, short of its last paragraph's end",
    );
    assert.deepEqual(whole, inCell("r1", "c0", set));
    const { editDrawing } = (box as { wordprocessing: { editSectionText: { command: { editDrawing: unknown } } } })
        .wordprocessing.editSectionText.command;
    const { offset, command } = editDrawing as {
        offset: number;
        command: {
            editShape: { command: { editShapeText: { id: string; command: { replaceText: { range: unknown } } } } };
        };
    };
    assert.equal(offset, 0);
    assert.equal(command.editShape.command.editShapeText.id, "t");
    assert.deepEqual(command.editShape.command.editShapeText.command.replaceText.range, {
        start: { offset: 4 },
        end: { offset: 8 },
    });
});

test("set_text refuses an address that isn't there, and a section's text without a range", async () => {
    const { session, commands } = document();
    const set = (address: object) => callTool(session, "set_text", { section: "section0", ...address, text: "x" });
    await refused(set({ section: "x", quote: "a" }), "no_section", /no section with the id x: read_document gives/u);
    await refused(set({ table: "x", row: 1, column: 1 }), "no_table", /^Section section0 has no table with the id x/u);
    await refused(set({ table: "table", row: 1 }), "no_cell", /both its `row` and its `column`/u);
    await refused(set({ table: "table", row: 3, column: 1 }), "no_cell", /^Table table has 2 rows: no row 3/u);
    await refused(set({ row: 1, column: 1 }), "no_table", /give the table's id as `table`/u);
    await refused(set({ section: "section1", drawing: "x" }), "no_drawing", /no drawing with the id x/u);
    await refused(set({ section: "section1", drawing: "pic" }), "no_text", /^Drawing pic has no text/u);
    await refused(set({}), "bad_range", /^Give the `start` and `end` of the text to set, or its `quote`/u);
    await refused(set({ quote: "r" }), "ambiguous", /^Section section0's text says `r` 3 times/u);
    await refused(set({ quote: "Nothing" }), "no_match", /^Section section0's text doesn't say `Nothing`/u);
    assert.deepEqual(commands, []);
});

test("set_text_format formats part of a section's text, a cell's, or all of it, as one step", async () => {
    const { session, commands, steps } = document();
    const first = { section: "section0", start: { offset: 6 }, end: { offset: 22 } };
    assert.deepEqual(await callTool(session, "set_text_format", { ...first, quote: "First", italic: true }), {});
    await callTool(session, "set_text_format", { section: "section0", table: "table", row: 1, column: 2, size: 9 });
    await callTool(session, "set_text_format", { section: "section0", align: "center", bold: false });
    assert.deepEqual(commands, [
        inSection({
            patchCharacterProperties: { range: { start: 6, end: 11 }, properties: { props: [{ italic: true }] } },
        }),
        // A cell's text all, its last paragraph's end too.
        inCell("r0", "c1", {
            patchCharacterProperties: { range: { start: 0, end: 2 }, properties: { props: [{ size: 9 }] } },
        }),
        inSection({
            patchCharacterProperties: { range: { start: 0, end: 34 }, properties: { props: [{ bold: false }] } },
        }),
        inSection({
            patchParagraphProperties: { range: { start: 0, end: 34 }, properties: { props: [{ align: "center" }] } },
        }),
    ]);
    assert.equal(steps.length, 3);
});

test("set_paragraph_style puts the paragraphs a range touches in a style, by name in any case or by id", async () => {
    const { session, commands } = document();
    const first = { section: "section0", start: { offset: 6 }, end: { offset: 22 } };
    assert.deepEqual(await callTool(session, "set_paragraph_style", { ...first, style: "HEADING 1" }), {});
    await callTool(session, "set_paragraph_style", { section: "section0", quote: "Last", style: "ListBullet" });
    await callTool(session, "set_paragraph_style", {
        section: "section0",
        table: "table",
        row: 2,
        column: 2,
        style: "normal",
    });
    assert.deepEqual(commands, [
        inSection({ applyParagraphStyle: { range: { start: 6, end: 22 }, style: "Heading1" } }),
        inSection({ applyParagraphStyle: { range: { start: 24, end: 28 }, style: "ListBullet" } }),
        inCell("r1", "c1", { applyParagraphStyle: { range: { start: 0, end: 1 }, style: "Normal" } }),
    ]);
    await refused(
        callTool(session, "set_paragraph_style", { ...first, style: "Title" }),
        "no_style",
        /^The document has no paragraph style named `Title`\. Those in its style gallery: `Normal`, `heading 1`\.$/u,
    );
    await refused(
        callTool(session, "set_paragraph_style", { section: "section0", style: "Normal" }),
        "bad_range",
        /^Give the `start` and `end` of the paragraphs to style/u,
    );
    assert.equal(commands.length, 3);
});

test("live: a paragraph's words replaced, restyled and formatted, a cell's text set, then undone", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const read = async () => {
            const { sections } = await callTool(session, "read_document", {});
            return sections[0]!;
        };
        const was = await read();
        const { section } = was;
        const paragraph = was.blocks.find(({ text }) => text?.startsWith("The Artemis program represents"))!;
        const at = { section, start: paragraph.start, end: paragraph.end };
        const words = await callTool(session, "set_text", {
            ...at,
            quote: "return humans",
            text: "bring astronauts back",
        });
        // A style clears formats set on the text, so it goes first.
        await callTool(session, "set_paragraph_style", { section, ...words, style: "heading 2" });
        await callTool(session, "set_text_format", { section, ...words, bold: true });
        const tabled = was.blocks.find(({ kind }) => kind === "table")!;
        await callTool(session, "set_text", { section, table: tabled.table!, row: 2, column: 4, text: "Done" });

        const now = await read();
        const edited = now.blocks.find(({ start }) => start.offset === paragraph.start.offset)!;
        assert.match(
            edited.text!,
            /^The Artemis program represents NASA's efforts to bring astronauts back to the Moon/u,
        );
        assert.equal(edited.style, "heading 2");
        assert.equal(now.blocks.find(({ table }) => table === tabled.table)!.cells![1]![3], "Done");
        // The words set are bold, and those before them aren't.
        const story = session.wordprocessing.model.root.section(section).story()!;
        const bold = (offset: number) =>
            formatAt(story, offset).characters.props.some((property) => "bold" in property && property.bold);
        assert.deepEqual(
            [bold(words.start.offset - 1), bold(words.start.offset), bold(words.end.offset - 1)],
            [false, true, true],
        );

        for (let i = 0; i < 4; i++) await callTool(session, "undo", {});
        assert.deepEqual(await read(), was);
    });
});
