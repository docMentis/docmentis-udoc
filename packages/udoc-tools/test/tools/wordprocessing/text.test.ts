/**
 * The text tools in a Word document, each the engine's text command it's
 * named for, run on a section's text, a table cell's or a text box's:
 * `replace_text` replacing part of a section's text, in the format where it
 * starts, or all of a cell's; `insert_text` after the text meant, before it
 * or at the end, a paragraph of its own after an empty first, each put in
 * the style given, found by name in any case or by id; `delete_text`
 * deleting paragraphs and a table whole, short of the last paragraph's end;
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
import type { SectionTextPath } from "../../../src/tools/wordprocessing/address.ts";
import { formatAt } from "../../../src/text.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, documentSession, editOnly, executing, firstSection, said, shape, table } from "../../model.ts";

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

/** `command`, run on the text of text box `box`'s shape, in section `section1`. */
function inBox(command: unknown): UDocCommand {
    return inSection(
        { editDrawing: { offset: 0, command: { editShape: { command: { editShapeText: { id: "t", command } } } } } },
        "section1",
    );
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

test("replace_text replaces part of a section's text in the format where it starts, a paragraph in its style", async () => {
    const { session, commands, steps } = document();
    const first = { at: [{ section: "section0" }] as SectionTextPath, ...range(6, 22) };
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
        inSection({ replaceText: { range: range(12, 21), fragment: { blocks: [para("passage")] } } }),
        inSection({ replaceText: { range: range(6, 22), fragment: { blocks: [para("One"), para("Two")] } } }),
        inSection({ applyParagraphStyle: { range: { start: 10, end: 13 }, style: "Heading1" } }),
    ]);
    assert.equal(steps.length, 2);
});

test("replace_text replaces all of a table cell's text, or part of a text box's", async () => {
    const { session, commands } = document();
    const cell = { at: [{ section: "section0" }, { table: "table", row: 2, column: 1 }] } satisfies {
        at: SectionTextPath;
    };
    assert.deepEqual(editOnly(await callTool(session, "replace_text", { ...cell, paragraphs: [{ text: "Cee" }] })), {
        ...range(0, 3),
        version: VERSION,
    });
    assert.deepEqual(
        editOnly(
            await callTool(session, "replace_text", {
                at: [{ section: "section1" }, { drawing: "box", shape: "t" }],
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
                editSectionText: { command: { editTable: { command: { editCellText: { command: unknown } } } } };
            };
        }
    ).wordprocessing.editSectionText.command.editTable.command.editCellText;
    assert.deepEqual(
        (set as { replaceText: { range: unknown } }).replaceText.range,
        range(0, 1),
        "the cell's text, short of its last paragraph's end",
    );
    assert.deepEqual(whole, inCell("r1", "c0", set));
    const { command } = (box as { wordprocessing: { editSectionText: { command: unknown } } }).wordprocessing
        .editSectionText;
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
                at: [{ section: "section0" }],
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
                at: [{ section: "section0" }],
                quote: "Last",
                before: true,
                paragraphs: [{ text: "Two\n", style: "ListBullet" }],
            }),
        ),
        { ...range(24, 28), version: VERSION },
    );
    // At the end of the section's text, and of a cell's.
    assert.deepEqual(
        editOnly(
            await callTool(session, "insert_text", {
                at: [{ section: "section0" }],
                paragraphs: [{ text: "" }, { text: "End" }],
            }),
        ),
        { ...range(33, 37), version: VERSION },
    );
    await callTool(session, "insert_text", {
        at: [{ section: "section0" }, { table: "table", row: 1, column: 1 }],
        paragraphs: [{ text: "!" }],
    });
    assert.deepEqual(commands, [
        inSection({ replaceText: { range: range(22, 22), fragment: { blocks: [para(""), para("Heading")] } } }),
        inSection({ applyParagraphStyle: { range: { start: 23, end: 30 }, style: "Heading1" } }),
        inSection({ replaceText: { range: range(24, 24), fragment: { blocks: [para("Two"), para("")] } } }),
        inSection({ applyParagraphStyle: { range: { start: 24, end: 27 }, style: "ListBullet" } }),
        inSection({ applyParagraphStyle: { range: { start: 28, end: 28 }, style: "ListBullet" } }),
        inSection({ replaceText: { range: range(33, 33), fragment: { blocks: [para(""), para("End")] } } }),
        inCell("r0", "c0", {
            replaceText: {
                range: range(1, 1),
                fragment: {
                    blocks: [
                        {
                            paragraph: {
                                properties: { props: [] },
                                end: { mark: { properties: { props: [] } } },
                                spans: [{ regular: { properties: { props: [] }, text: "!" } }],
                            },
                        },
                    ],
                },
            },
        }),
    ]);
});

test("delete_text deletes paragraphs and a table whole, short of the last paragraph's end", async () => {
    const deleting = async (given: object) => {
        const { session, commands } = document();
        const { start } = await callTool(session, "delete_text", { at: [{ section: "section0" }], ...given } as never);
        return [start, commands];
    };
    const deleted = (start: number, end: number) =>
        inSection({ replaceText: { range: range(start, end), fragment: { blocks: [] } } });
    // `First paragraph.` and the table, from its start to the start of `Last one.`.
    assert.deepEqual(await deleting(range(6, 24)), [{ offset: 6 }, [deleted(6, 24)]]);
    // A word, by its quote.
    assert.deepEqual(await deleting({ quote: "one" }), [{ offset: 29 }, [deleted(29, 32)]]);
    // To the end of all of it: the last paragraph's end stays.
    assert.deepEqual(await deleting(range(22, 34)), [{ offset: 22 }, [deleted(22, 33)]]);
    // Nothing, at a place.
    assert.deepEqual(await deleting(range(3, 3)), [{ offset: 3 }, []]);
    // A cell's text all.
    assert.deepEqual(await deleting({ at: [{ section: "section0" }, { table: "table", row: 2, column: 2 }] }), [
        { offset: 0 },
        [inCell("r1", "c1", { replaceText: { range: range(0, 1), fragment: { blocks: [] } } })],
    ]);
});

/** The levels `command` runs through, a Word document's, to the command it runs at the last, by name. */
function nesting(command: UDocCommand): string[] {
    const { story, command: first } = (
        command as { wordprocessing: { editSectionText: { story: string; command: unknown } } }
    ).wordprocessing.editSectionText;
    const levels = [story];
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
        documentSession([[{ table: { table: outer } } as unknown as TextBlock, para("After")]], STYLES),
    );
    const at = [{ section: "section0" }, { table: "table", row: 1, column: 2 }] satisfies SectionTextPath;
    const inner = { table: "inner", row: 1, column: 1 };
    await callTool(session, "replace_text", { at: [...at, inner], quote: "Deep", paragraphs: [{ text: "Deeper" }] });
    await callTool(session, "patch_character_properties", { at: [...at, { drawing: "box", shape: "t" }], bold: true });
    await callTool(session, "set_table_cells", { at, table: "inner", cells: [{ row: 1, column: 1, text: "Set" }] });
    await callTool(session, "delete_shapes", { at, shapes: ["box"] });
    const cellOf = ["section0-story", "table at 0", "cell r0 c1"];
    assert.deepEqual(commands.map(nesting), [
        [...cellOf, "table at 3", "cell r0 c0", "replaceText"],
        [...cellOf, "drawing at 4", "shape t", "patchCharacterProperties"],
        [...cellOf, "table at 3", "cell r0 c0", "replaceText"],
        [...cellOf, "replaceText"],
    ]);
    // The drawing goes with the text it's in, the cell's.
    const deleted = commands.at(-1) as unknown as {
        wordprocessing: {
            editSectionText: { command: { editTable: { command: { editCellText: { command: unknown } } } } };
        };
    };
    assert.deepEqual(deleted.wordprocessing.editSectionText.command.editTable.command.editCellText.command, {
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
        callTool(session, "delete_shapes", { at: [{ section: "section0" }], shapes: ["box"] }),
        "no_shape",
        /^Section section0's text has no drawing or shape with the id box/u,
    );
});

test("the text tools refuse an address that isn't there, a section's text whole, and a style it hasn't", async () => {
    const { session, commands } = document();
    const replace = (given: object) =>
        callTool(session, "replace_text", {
            at: [{ section: "section0" }],
            ...given,
            paragraphs: [{ text: "x" }],
        } as never);
    const cell = (step: object) => ({ at: [{ section: "section0" }, step] });
    await refused(
        replace({ at: [{ section: "x" }], quote: "a" }),
        "no_section",
        /no section with the id x: get_structure gives/u,
    );
    await refused(
        replace(cell({ table: "x", row: 1, column: 1 })),
        "no_table",
        /^Section section0's text has no table with the id x/u,
    );
    await refused(
        replace(cell({ table: "table", row: 3, column: 1 })),
        "no_cell",
        /^Table table has 2 rows: no row 3/u,
    );
    await refused(
        replace({
            at: [{ section: "section0" }, { table: "table", row: 1, column: 1 }, { table: "x", row: 1, column: 1 }],
        }),
        "no_table",
        /^Cell 1, 1 of table table has no table with the id x/u,
    );
    await refused(
        replace({ at: [{ section: "section1" }, { drawing: "x", shape: "t" }] }),
        "no_drawing",
        /^Section section1's text has no drawing with the id x/u,
    );
    await refused(
        replace({ at: [{ section: "section1" }, { drawing: "box", shape: "x" }] }),
        "no_shape",
        /^Drawing box has no shape with the id x/u,
    );
    await refused(
        replace({ at: [{ section: "section1" }, { drawing: "pic", shape: "p" }] }),
        "no_text",
        /^Shape p is a picture, which has no text/u,
    );
    // A step short of what it takes, or a first step that isn't a section, is refused before the tool runs.
    for (const at of [
        [{ section: "section0" }, { table: "table", row: 1 }],
        [{ section: "section0" }, { row: 1, column: 1 }],
        [{ section: "section1" }, { drawing: "box" }],
        [{ table: "table", row: 1, column: 1 }],
        [],
    ]) {
        await assert.rejects(replace({ at }), (error) => error instanceof UDocError && error.code === "invalidRequest");
    }
    await refused(
        replace({}),
        "bad_range",
        /^Give the `start` and `end` of the text to replace, or its `quote`: section section0's text is all of its body\.$/u,
    );
    await refused(replace({ quote: "r" }), "ambiguous", /^Section section0's text says `r` 3 times/u);
    await refused(replace({ quote: "Nothing" }), "no_match", /^Section section0's text doesn't say `Nothing`/u);
    await refused(
        callTool(session, "delete_text", { at: [{ section: "section0" }] }),
        "bad_range",
        /^Give the `start` and `end` of the text to delete, or its `quote`/u,
    );
    await refused(
        callTool(session, "insert_text", {
            at: [{ section: "section0" }],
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
    const first = { at: [{ section: "section0" }] as SectionTextPath, ...range(6, 22) };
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
        at: [{ section: "section0" }, { table: "table", row: 1, column: 2 }],
        size: 9,
    });
    await callTool(session, "patch_character_properties", { at: [{ section: "section0" }], bold: false });
    await callTool(session, "patch_paragraph_properties", {
        at: [{ section: "section0" }],
        quote: "Title",
        align: "center",
        keepWithNext: true,
        keepLinesTogether: true,
        pageBreakBefore: false,
    });
    await callTool(session, "clear_character_properties", { ...first, properties: ["baseline", "link"] });
    await callTool(session, "clear_paragraph_properties", {
        at: [{ section: "section0" }],
        properties: ["align", "keepWithNext"],
    });
    assert.deepEqual(commands, [
        inSection({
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
        inSection({
            patchCharacterProperties: { range: { start: 0, end: 34 }, properties: { props: [{ bold: false }] } },
        }),
        inSection({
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
        inSection({ clearCharacterProperties: { range: { start: 6, end: 22 }, keys: ["baselineAlign", "hyperlink"] } }),
        inSection({ clearParagraphProperties: { range: { start: 0, end: 34 }, keys: ["align", "keepWithNext"] } }),
    ]);
    assert.equal(steps.length, 6);
});

test("indent_paragraphs and apply_paragraph_style act on the paragraphs a range touches, a style by name or id", async () => {
    const { session, commands } = document();
    const first = { at: [{ section: "section0" }] as SectionTextPath, ...range(6, 22) };
    assert.deepEqual(editOnly(await callTool(session, "indent_paragraphs", { ...first, levels: 2 })), {
        version: VERSION,
    });
    assert.deepEqual(editOnly(await callTool(session, "apply_paragraph_style", { ...first, style: "HEADING 1" })), {
        version: VERSION,
    });
    await callTool(session, "apply_paragraph_style", {
        at: [{ section: "section0" }],
        quote: "Last",
        style: "ListBullet",
    });
    await callTool(session, "apply_paragraph_style", {
        at: [{ section: "section0" }, { table: "table", row: 2, column: 2 }],
        style: "normal",
    });
    assert.deepEqual(commands, [
        inSection({ indentParagraphs: { range: { start: 6, end: 22 }, delta: 2 } }),
        inSection({ applyParagraphStyle: { range: { start: 6, end: 22 }, style: "Heading1" } }),
        inSection({ applyParagraphStyle: { range: { start: 24, end: 28 }, style: "ListBullet" } }),
        // A cell's text all, its last paragraph's end too.
        inCell("r1", "c1", { applyParagraphStyle: { range: { start: 0, end: 2 }, style: "Normal" } }),
    ]);
    await refused(
        callTool(session, "apply_paragraph_style", { ...first, style: "Title" }),
        "no_style",
        /^The document has no paragraph style named `Title`\. Those in its style gallery: `Normal`, `heading 1`\.$/u,
    );
    await refused(
        callTool(session, "apply_paragraph_style", { at: [{ section: "section0" }], style: "Normal" }),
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
            const read = async () => await firstSection(session);
            const was = await read();
            const { section } = was;
            const paragraph = was.blocks.find(({ text }) => text?.startsWith("The Artemis program represents"))!;
            const at = { at: [{ section }] as SectionTextPath, start: paragraph.start, end: paragraph.end };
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
            await callTool(session, "apply_paragraph_style", { at: [{ section }], ...words, style: "heading 2" });
            await callTool(session, "patch_character_properties", { at: [{ section }], ...words, bold: true });
            const tabled = was.blocks.find(({ kind }) => kind === "table")!;
            await callTool(session, "replace_text", {
                at: [{ section }, { table: tabled.table!, row: 2, column: 4 }],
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
    },
);

test(
    "live: paragraphs inserted after a heading and before it, each in its style, one deleted, then undone",
    live,
    async () => {
        await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
            const read = async () => await firstSection(session);
            const was = await read();
            const { section } = was;
            const heading = was.blocks.find(({ text }) => text === "2.1 Background")!;
            assert.equal(heading.style, "heading 2");
            const at = {
                at: [{ section }] as SectionTextPath,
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
                at: [{ section }],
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
