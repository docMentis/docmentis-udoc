/**
 * The text tools in a presentation, each the engine's text command it's named
 * for, run on a shape's text, a table cell's or the speaker notes':
 * `replace_text` rewriting all of a shape's text, each paragraph in the
 * format of the one in its place, or part of it in the format where it
 * starts, a quote moved since found again; `insert_text` after the text
 * meant or before it, a paragraph of its own after an empty first, and a
 * shape without text given some; `delete_text` short of the last
 * paragraph's end; the character and paragraph properties patched, as the
 * Text tab sets each, a superscript raised by a share of the size, and
 * cleared; the paragraphs indented; what isn't there refused before anything
 * is edited; and, live, the demo's sample presentation edited, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ShapeNode, TextBlock } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import type { ParagraphPropertiesRead } from "../../../src/read-properties.ts";
import { bodyStory } from "../../../src/text.ts";
import type { SlideTextPath } from "../../../src/tools/presentation/address.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, editOnly, executing, group, said, shape, slidesSession, tableFrame } from "../../model.ts";

/** A paragraph of `text` aligned `align`, its characters and its end `size` points and its characters bold. */
function paragraph(text: string, align: string, size: number): TextBlock {
    return {
        paragraph: {
            properties: { props: [{ align }] },
            end: { mark: { properties: { props: [{ size }] } } },
            spans: text ? [{ regular: { properties: { props: [{ size }, { bold: true }] }, text } }] : [],
        },
    } as unknown as TextBlock;
}

/** A text box `id` of `blocks`. */
function textBox(id: string, ...blocks: TextBlock[]): ShapeNode {
    return {
        shape: {
            id,
            nonVisual: { name: id, placeholder: null, hidden: false },
            textBody: { content: { story: { id: "story", blocks } } },
        },
    } as unknown as ShapeNode;
}

const picture = {
    picture: { id: "photo", nonVisual: { name: "Picture 1", placeholder: null } },
} as unknown as ShapeNode;

/** A stand-in presentation whose slide `s1` holds `shapes`, which executes nothing. */
function slideOf(...shapes: ShapeNode[]) {
    return executing(slidesSession([{ id: "s1", shapes }]));
}

const alpha = paragraph("Alpha", "left", 10);
const beta = paragraph("Beta", "center", 20);
const gamma = paragraph("Gamma", "right", 30);

/** Where each test's text is: shape `box` on slide `s1`. */
const box = { at: [{ slide: "s1" }, { shape: "box" }] } satisfies { at: SlideTextPath };

/** The text command each of `commands` runs on a shape's text, a cell's or the notes'. */
function textCommands(commands: unknown[]): unknown[] {
    return commands.map((command) => {
        const shape = (command as { presentation: { editShape: { command: Record<string, unknown> } } }).presentation
            .editShape.command;
        const edit = (shape["editShapeText"] ?? shape["createShapeText"] ?? shape["editShapeTable"]) as {
            command: unknown;
        };
        const inner = edit.command as { editCellText?: { command: unknown } };
        return inner.editCellText ? inner.editCellText.command : edit.command;
    });
}

/** `call`'s rejection, as an error of `code` whose message matches `message`. */
async function refused(call: Promise<unknown>, code: string, message: RegExp): Promise<void> {
    await assert.rejects(call, (error: unknown) => {
        assert.ok(error instanceof ToolError || error instanceof UDocError, String(error));
        assert.equal(error.code, code);
        assert.match(error.message, message);
        return true;
    });
}

test("replace_text rewrites all of a shape's text, each paragraph in the format of the one in its place", async () => {
    const { session, commands } = slideOf(textBox("box", alpha, beta, gamma));
    const written = await callTool(session, "replace_text", { ...box, paragraphs: [{ text: "One\r\nTwo" }] });
    assert.deepEqual(editOnly(written), { start: { offset: 0 }, end: { offset: 7 }, version: VERSION });
    // A paragraph past those there were takes the last's format.
    await callTool(session, "replace_text", { ...box, paragraphs: [{ text: "1" }, { text: "2\n" }, { text: "4" }] });
    assert.deepEqual(commands[0], {
        presentation: {
            editShape: {
                container: { slide: "s1" },
                command: {
                    editShapeText: {
                        id: "box",
                        // `Alpha\nBeta\nGamma`, short of its last paragraph's end.
                        command: {
                            replaceText: {
                                range: { start: { offset: 0 }, end: { offset: 16 } },
                                fragment: { blocks: [paragraph("One", "left", 10), paragraph("Two", "right", 30)] },
                            },
                        },
                    },
                },
            },
        },
    });
    assert.deepEqual(textCommands(commands.slice(1)), [
        {
            replaceText: {
                range: { start: { offset: 0 }, end: { offset: 16 } },
                fragment: {
                    blocks: [
                        paragraph("1", "left", 10),
                        paragraph("2", "center", 20),
                        paragraph("", "right", 30),
                        paragraph("4", "right", 30),
                    ],
                },
            },
        },
    ]);
});

test("replace_text and insert_text give a shape without text some, and leave it without for none", async () => {
    const { session, commands } = slideOf(shape("rect", "Rectangle 1"));
    const rect = { at: [{ slide: "s1" }, { shape: "rect" }] } satisfies { at: SlideTextPath };
    await callTool(session, "replace_text", { ...rect, paragraphs: [{ text: "" }] });
    assert.deepEqual(commands, [], "no text for none");
    assert.deepEqual(editOnly(await callTool(session, "insert_text", { ...rect, paragraphs: [{ text: "Hi" }] })), {
        start: { offset: 0 },
        end: { offset: 2 },
        version: VERSION,
    });
    const empty = { props: [] };
    assert.deepEqual(commands, [
        {
            presentation: {
                editShape: {
                    container: { slide: "s1" },
                    command: {
                        createShapeText: {
                            id: "rect",
                            command: {
                                replaceText: {
                                    range: { start: { offset: 0 }, end: { offset: 0 } },
                                    fragment: {
                                        blocks: [
                                            {
                                                paragraph: {
                                                    properties: empty,
                                                    end: { mark: { properties: empty } },
                                                    spans: [{ regular: { properties: empty, text: "Hi" } }],
                                                },
                                            },
                                        ],
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },
    ]);
    await refused(
        callTool(session, "insert_text", { ...rect, quote: "Hi", paragraphs: [{ text: "x" }] }),
        "no_text",
        /is empty: insert into all of it/u,
    );
    await refused(
        callTool(session, "patch_character_properties", { ...rect, bold: true }),
        "no_text",
        /is empty: insert_text gives it text first/u,
    );
});

test("replace_text replaces part of a text, by its range or its quote, in the format where it starts", async () => {
    const { session, commands } = slideOf(textBox("box", alpha, beta, gamma));
    // `Alpha\nBeta\nGamma`: Beta runs from 6 to 10.
    const quoted = await callTool(session, "replace_text", { ...box, quote: "Beta", paragraphs: [{ text: "Better" }] });
    assert.deepEqual(editOnly(quoted), { start: { offset: 6 }, end: { offset: 12 }, version: VERSION });
    const ranged = await callTool(session, "replace_text", {
        ...box,
        start: { offset: 11 },
        end: { offset: 13 },
        paragraphs: [{ text: "Two" }, { text: "lines" }],
    });
    assert.deepEqual(editOnly(ranged), { start: { offset: 11 }, end: { offset: 20 }, version: VERSION });
    assert.deepEqual(textCommands(commands), [
        {
            replaceText: {
                range: { start: { offset: 6 }, end: { offset: 10 } },
                fragment: { blocks: [paragraph("Better", "center", 20)] },
            },
        },
        {
            replaceText: {
                range: { start: { offset: 11 }, end: { offset: 13 } },
                fragment: { blocks: [paragraph("Two", "right", 30), paragraph("lines", "right", 30)] },
            },
        },
    ]);
});

test("insert_text goes in after the text meant, or before it, a paragraph of its own after an empty first", async () => {
    const { session, commands } = slideOf(textBox("box", alpha, beta, gamma));
    // After Beta, which ends at 10: an empty first closes its paragraph, the second taking its format.
    const after = await callTool(session, "insert_text", {
        ...box,
        quote: "Beta",
        paragraphs: [{ text: "" }, { text: "Beta and a half" }],
    });
    assert.deepEqual(editOnly(after), { start: { offset: 10 }, end: { offset: 26 }, version: VERSION });
    await callTool(session, "insert_text", { ...box, quote: "Gamma", before: true, paragraphs: [{ text: "Not " }] });
    // At the end of all of it, where nothing says where.
    await callTool(session, "insert_text", { ...box, paragraphs: [{ text: "!" }] });
    const at = (offset: number) => ({ start: { offset }, end: { offset } });
    assert.deepEqual(textCommands(commands), [
        {
            replaceText: {
                range: at(10),
                fragment: { blocks: [paragraph("", "center", 20), paragraph("Beta and a half", "center", 20)] },
            },
        },
        { replaceText: { range: at(11), fragment: { blocks: [paragraph("Not ", "right", 30)] } } },
        { replaceText: { range: at(16), fragment: { blocks: [paragraph("!", "right", 30)] } } },
    ]);
});

test("delete_text deletes the text meant, or all of it, a text keeping its last paragraph's end", async () => {
    const { session, commands } = slideOf(textBox("box", alpha, beta, gamma));
    assert.deepEqual(editOnly(await callTool(session, "delete_text", { ...box, quote: "Beta\n" })), {
        start: { offset: 6 },
        version: VERSION,
    });
    // Through the last paragraph's end, which stays.
    await callTool(session, "delete_text", { ...box, start: { offset: 11 }, end: { offset: 17 } });
    await callTool(session, "delete_text", box);
    const deleting = (start: number, end: number) => ({
        replaceText: { range: { start: { offset: start }, end: { offset: end } }, fragment: { blocks: [] } },
    });
    assert.deepEqual(textCommands(commands), [deleting(6, 11), deleting(11, 16), deleting(0, 16)]);
});

test("a quote in its range narrows it; one moved since is found again where it's said once", async () => {
    const { session, commands } = slideOf(textBox("box", alpha, beta, gamma));
    await callTool(session, "delete_text", { ...box, start: { offset: 0 }, end: { offset: 16 }, quote: "amm" });
    // Others typed above it: Beta's no longer between 0 and 5, and is found where it is.
    await callTool(session, "replace_text", {
        ...box,
        start: { offset: 0 },
        end: { offset: 5 },
        quote: "Beta",
        paragraphs: [{ text: "B" }],
    });
    assert.deepEqual(
        textCommands(commands).map((command) => (command as { replaceText: { range: unknown } }).replaceText.range),
        [
            { start: { offset: 12 }, end: { offset: 15 } },
            { start: { offset: 6 }, end: { offset: 10 } },
        ],
    );
});

test("ranges that aren't in the text, and quotes it doesn't say once there, are refused", async () => {
    const { session, commands } = slideOf(textBox("box", alpha, beta, gamma));
    const refusal = (given: object, code: string, message: RegExp) =>
        refused(callTool(session, "replace_text", { ...box, ...given, paragraphs: [{ text: "x" }] }), code, message);
    await refusal({ start: { offset: 12 }, end: { offset: 5 } }, "bad_range", /runs from 0 to 17: 12 to 5/u);
    await refusal({ end: { offset: 99 } }, "bad_range", /0 to 99 isn't in it/u);
    await refusal({ quote: "a" }, "ambiguous", /says `a` 4 times\. Give `start` and `end`/u);
    await refusal({ start: { offset: 6 }, end: { offset: 16 }, quote: "a" }, "ambiguous", /3 times between 6/u);
    await refusal({ quote: "Delta" }, "no_match", /doesn't say `Delta`, as written/u);
    await refusal(
        { start: { offset: 0 }, end: { offset: 5 }, quote: "Delta" },
        "stale",
        /between 0 and 5 or anywhere else: it has changed/u,
    );
    await refusal(
        { start: { offset: 0 }, end: { offset: 5 }, quote: "m" },
        "stale",
        /says it 2 times elsewhere: it has changed/u,
    );
    assert.deepEqual(commands, [], "nothing refused was executed");
});

test("a table cell's text, and a shape's in the speaker notes", async () => {
    const { session, commands } = executing(
        slidesSession([
            {
                id: "s1",
                shapes: [
                    tableFrame("table", "Table 1", [
                        ["a", "b"],
                        ["c", "Delta"],
                    ]),
                ],
                notes: [textBox("notes", alpha)],
            },
        ]),
    );
    const cell = { at: [{ slide: "s1" }, { table: "table", row: 2, column: 2 }] } satisfies { at: SlideTextPath };
    const written = await callTool(session, "replace_text", { ...cell, quote: "elt", paragraphs: [{ text: "ELT" }] });
    assert.deepEqual(editOnly(written), { start: { offset: 1 }, end: { offset: 4 }, version: VERSION });
    await callTool(session, "patch_character_properties", { ...cell, italic: true });
    await callTool(session, "replace_text", {
        at: [{ notes: "s1" }, { shape: "notes" }],
        paragraphs: [{ text: "Say" }],
    });
    const [table, , notes] = commands as [
        { presentation: { editShape: { container: unknown; command: { editShapeTable: unknown } } } },
        unknown,
        { presentation: { editShape: { container: unknown; command: { editShapeText: { id: string } } } } },
    ];
    assert.deepEqual(table.presentation.editShape.container, { slide: "s1" });
    const { editShapeTable } = table.presentation.editShape.command as {
        editShapeTable: { id: string; command: { editCellText: { cell: unknown } } };
    };
    assert.equal(editShapeTable.id, "table");
    assert.deepEqual(editShapeTable.command.editCellText.cell, { row: "r1", column: "c1" });
    assert.deepEqual(textCommands(commands.slice(1, 2)), [
        { patchCharacterProperties: { range: { start: 0, end: 6 }, properties: { props: [{ italic: true }] } } },
    ]);
    assert.deepEqual(notes.presentation.editShape.container, { notes: "s1" });
    assert.equal(notes.presentation.editShape.command.editShapeText.id, "notes");
});

test("a shape in a group is found; ids nothing has and shapes without text are refused", async () => {
    const { session, commands } = slideOf(
        group("g", "Group 1", textBox("inner", alpha)),
        picture,
        tableFrame("table", "Table 1", [["a"]]),
    );
    await callTool(session, "replace_text", {
        at: [{ slide: "s1" }, { shape: "inner" }],
        paragraphs: [{ text: "In" }],
    });
    assert.equal(commands.length, 1);
    const refusal = (at: SlideTextPath, code: string, message: RegExp) =>
        refused(callTool(session, "delete_text", { at }), code, message);
    await refusal([{ slide: "s9" }, { shape: "inner" }], "no_slide", /`s9`/u);
    await refusal([{ slide: "s1" }, { shape: "nothing" }], "no_shape", /^Slide s1 has no shape with the id nothing/u);
    await refusal([{ slide: "s1" }, { shape: "g" }], "no_text", /is a group/u);
    await refusal([{ slide: "s1" }, { shape: "photo" }], "no_text", /is a picture/u);
    await refusal([{ slide: "s1" }, { shape: "table" }], "no_text", /is a table, whose text is in its cells/u);
    await refusal([{ slide: "s1" }, { table: "inner", row: 1, column: 1 }], "no_table", /isn't a table/u);
    await refusal([{ slide: "s1" }, { table: "table", row: 2, column: 1 }], "no_cell", /has 1 row: no row 2/u);
    await refusal([{ notes: "s1" }, { shape: "inner" }], "no_shape", /^Slide s1's notes page has no shape/u);
    // A step short of what it takes, or past the path's end, is refused before the tool runs.
    for (const at of [
        [{ slide: "s1" }, { table: "table", row: 1 }],
        [{ slide: "s1" }, { shape: "inner", row: 1, column: 1 }],
        [{ slide: "s1" }],
        [{ slide: "s1" }, { shape: "inner" }, { shape: "inner" }],
        [{ shape: "inner" }, { slide: "s1" }],
    ]) {
        await assert.rejects(
            callTool(session, "delete_text", { at } as never),
            (error) => error instanceof UDocError && error.code === "invalidRequest",
        );
    }
    assert.equal(commands.length, 1, "nothing refused was executed");
});

test("patch_character_properties sets each one given over all of the text, its last paragraph's end too", async () => {
    const { session, commands } = slideOf(shape("box", "TextBox 1", { text: ["Launch in 2021", "2021 to 2041"] }));
    const properties = {
        bold: true,
        italic: false,
        underline: false,
        strikethrough: true,
        size: 14,
        font: "Calibri",
        color: "#1F6FeB",
        highlight: "accent2",
        caps: true,
        smallCaps: false,
        baseline: "superscript",
        letterSpacing: -0.5,
        link: "https://example.com/",
    } as const;
    assert.deepEqual(editOnly(await callTool(session, "patch_character_properties", { ...box, ...properties })), {
        version: VERSION,
    });
    // A presentation's subscript is lowered by a share of the size, as PowerPoint writes it.
    await callTool(session, "patch_character_properties", { ...box, quote: "2041", baseline: "subscript" });
    // `Launch in 2021\n2021 to 2041\n`.
    assert.deepEqual(textCommands(commands), [
        {
            patchCharacterProperties: {
                range: { start: 0, end: 28 },
                properties: {
                    props: [
                        { bold: true },
                        { italic: false },
                        { underline: { style: "none" } },
                        { strike: true },
                        { size: 14 },
                        { fontLatin: { named: { name: "Calibri" } } },
                        { fill: { solid: { base: { sRgb: { r: 31, g: 111, b: 235 } }, transforms: [] } } },
                        { highlight: { base: { scheme: "accent2" }, transforms: [] } },
                        { caps: true },
                        { smallCaps: false },
                        { baselineAlign: { percent: 0.3 } },
                        { letterSpacing: -0.5 },
                        { hyperlink: { target: { url: "https://example.com/" } } },
                    ],
                },
            },
        },
        {
            patchCharacterProperties: {
                range: { start: 23, end: 27 },
                properties: { props: [{ baselineAlign: { percent: -0.25 } }] },
            },
        },
    ]);
});

test("patch_paragraph_properties sets the paragraphs the text touches; the clears take each back by name", async () => {
    const { session, commands } = slideOf(shape("box", "TextBox 1", { text: ["Launch in 2021", "2021 to 2041"] }));
    // `Launch in 2021\n2021 to 2041\n`: the second paragraph runs from 15.
    await callTool(session, "patch_paragraph_properties", {
        ...box,
        quote: "in 2021\n2021",
        align: "center",
        list: "numbers",
        level: 2,
        indentLeft: 36,
        indentRight: 0,
        indentFirstLine: -18,
        spaceBefore: 6,
        spaceAfter: 12,
        lineSpacing: 1.5,
    });
    await callTool(session, "patch_paragraph_properties", { ...box, start: { offset: 15 }, list: "bullets" });
    await callTool(session, "clear_character_properties", { ...box, properties: ["color", "font", "baseline"] });
    await callTool(session, "clear_paragraph_properties", {
        ...box,
        quote: "2041",
        properties: ["list", "spaceAfter"],
    });
    await callTool(session, "indent_paragraphs", { ...box, quote: "Launch", levels: -1 });
    assert.deepEqual(textCommands(commands), [
        {
            patchParagraphProperties: {
                range: { start: 7, end: 19 },
                properties: {
                    props: [
                        { align: "center" },
                        { numbering: { inline: { format: "decimal", textPattern: "%1." } } },
                        { level: 1 },
                        { indentLeft: 36 },
                        { indentRight: 0 },
                        { indentFirstLine: -18 },
                        { spacingBefore: { points: 6 } },
                        { spacingAfter: { points: 12 } },
                        { lineSpacing: { percent: 1.5 } },
                    ],
                },
            },
        },
        {
            patchParagraphProperties: {
                range: { start: 15, end: 28 },
                properties: { props: [{ numbering: { inline: { format: { bullet: "•" }, textPattern: "" } } }] },
            },
        },
        { clearCharacterProperties: { range: { start: 0, end: 28 }, keys: ["fill", "fontLatin", "baselineAlign"] } },
        { clearParagraphProperties: { range: { start: 23, end: 27 }, keys: ["numbering", "spacingAfter"] } },
        { indentParagraphs: { range: { start: 0, end: 6 }, delta: -1 } },
    ]);
});

test("step_font_size steps the text one size up or down, as the editor's buttons do", async () => {
    const { session, commands } = slideOf(shape("box", "TextBox 1", { text: ["Launch in 2021"] }));
    await callTool(session, "step_font_size", { ...box, increase: true });
    await callTool(session, "step_font_size", { ...box, quote: "Launch", increase: false });
    assert.deepEqual(textCommands(commands), [
        { stepFontSize: { range: { start: 0, end: 15 }, increase: true } },
        { stepFontSize: { range: { start: 0, end: 6 }, increase: false } },
    ]);
});

test("the property tools refuse what isn't there, no property, and a Word document's own, editing nothing", async () => {
    const { session, commands } = slideOf(
        shape("box", "TextBox 1", { text: ["Launch in 2021", "2021 to 2041"] }),
        picture,
    );
    await refused(
        callTool(session, "patch_character_properties", { ...box, quote: "2022", bold: true }),
        "no_match",
        /^Shape box's text doesn't say `2022`, as written/u,
    );
    await refused(
        callTool(session, "patch_character_properties", { ...box, quote: "2021", bold: true }),
        "ambiguous",
        /says `2021` 2 times/u,
    );
    await refused(
        callTool(session, "patch_paragraph_properties", { at: [{ slide: "s1" }, { shape: "photo" }], align: "left" }),
        "no_text",
        /is a picture/u,
    );
    await refused(callTool(session, "patch_character_properties", box), "invalidRequest", /at least one property/u);
    await refused(
        callTool(session, "patch_character_properties", { ...box, color: "red" }),
        "invalidRequest",
        /`#RRGGBB` or a theme's/u,
    );
    await refused(
        // A Word document's: a presentation's paragraphs aren't laid out in pages.
        callTool(session, "patch_paragraph_properties", { ...box, keepWithNext: true }),
        "invalidRequest",
        /keepWithNext/u,
    );
    await refused(
        callTool(session, "indent_paragraphs", { ...box, levels: 0 }),
        "invalidRequest",
        /indents by a positive/u,
    );
    await refused(
        callTool(session, "clear_character_properties", { ...box, properties: [] }),
        "invalidRequest",
        /properties/u,
    );
    assert.deepEqual(commands, []);
});

test("each edit is one step to undo, its style changes and all", async () => {
    const { session, steps } = slideOf(textBox("box", alpha, beta, gamma));
    await callTool(session, "replace_text", { ...box, quote: "Beta", paragraphs: [{ text: "B" }, { text: "C" }] });
    await callTool(session, "patch_character_properties", { ...box, bold: false });
    await callTool(session, "delete_text", { ...box, quote: "Gamma" });
    assert.equal(steps.length, 3);
});

test(
    "live: a text box rewritten, a phrase replaced, paragraphs added and deleted, formatted, all undone",
    live,
    async () => {
        await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
            const read = async () => (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!;
            const slide = await read();
            const named = (name: string) => slide.shapes.find((candidate) => candidate.name === name)!;
            const [text, rectangle] = [named("TextBox 18"), named("Rounded Rectangle 14")];
            assert.equal(
                said(text.text!),
                "Observe the first galaxies\nthat formed after the Big Bang,\nover 13.5 billion years ago",
            );
            assert.equal(rectangle.text, undefined);
            const story = () => {
                const tree = session.presentation.model.shapeTree({ slide: slide.id }).dump()!;
                const node =
                    "group" in tree.root &&
                    tree.root.group.children.find((child) => "shape" in child && child.shape.id === text.id);
                const story = node && "shape" in node ? bodyStory(node.shape.textBody) : undefined;
                assert.ok(story);
                return story;
            };
            const spans = () => story().blocks.flatMap((block) => ("paragraph" in block ? block.paragraph.spans : []));
            const was = story();
            const [format] = spans().map((span) => ("regular" in span ? span.regular.properties : undefined));
            const at = { at: [{ slide: slide.id }, { shape: text.id }] } satisfies { at: SlideTextPath };

            await callTool(session, "replace_text", {
                ...at,
                paragraphs: [{ text: "Light from" }, { text: "the first galaxies" }],
            });
            // A phrase, where find_text says it is.
            const { matches } = await callTool(session, "find_text", { query: "the first galaxies" });
            const match = matches.find(
                (candidate) =>
                    "at" in candidate && JSON.stringify(candidate.at?.[1]) === JSON.stringify({ shape: text.id }),
            );
            assert.ok(match && "start" in match);
            assert.deepEqual([match.start, match.end], [{ offset: 11 }, { offset: 29 }]);
            const phrase = await callTool(session, "replace_text", {
                ...at,
                start: match.start,
                end: match.end,
                quote: "first",
                paragraphs: [{ text: "earliest" }],
            });
            assert.deepEqual(editOnly(phrase), {
                start: { offset: 15 },
                end: { offset: 23 },
                version: session.frontier(),
            });
            // The paragraph it changed, as read_slides reads it now, laid out, and how the box holds it.
            assert.ok(typeof phrase.text !== "string");
            assert.deepEqual(phrase.text.at, at.at);
            assert.deepEqual(
                phrase.text.blocks.map((block) => (block as { text: string }).text),
                ["the earliest galaxies"],
            );
            const { fit } = phrase.text;
            assert.ok(fit && fit.height > 0 && fit.room! > 0);
            await callTool(session, "insert_text", {
                ...at,
                quote: "Light from",
                paragraphs: [{ text: "" }, { text: "all" }],
            });
            await callTool(session, "insert_text", {
                at: [{ slide: slide.id }, { shape: rectangle.id }],
                paragraphs: [{ text: "Inside" }],
            });
            let after = await read();
            assert.equal(
                said(after.shapes.find(({ id }) => id === text.id)!.text!),
                "Light from\nall\nthe earliest galaxies",
            );
            assert.equal(said(after.shapes.find(({ id }) => id === rectangle.id)!.text!), "Inside");
            for (const span of spans()) assert.deepEqual("regular" in span && span.regular.properties, format);

            // `all` and its paragraph's end, whole.
            await callTool(session, "delete_text", {
                ...at,
                start: { offset: 11 },
                end: { offset: 15 },
                quote: "all\n",
            });
            await callTool(session, "patch_character_properties", { ...at, quote: "earliest", bold: true, size: 30 });
            await callTool(session, "patch_paragraph_properties", { ...at, align: "center" });
            after = await read();
            assert.equal(
                said(after.shapes.find(({ id }) => id === text.id)!.text!),
                "Light from\nthe earliest galaxies",
            );
            const bold = spans().find((span) => "regular" in span && span.regular.text === "earliest");
            assert.ok(bold && "regular" in bold);
            assert.ok(bold.regular.properties.props.some((prop) => "bold" in prop && prop.bold));
            assert.ok(
                story().blocks.every(
                    (block) =>
                        "paragraph" in block &&
                        block.paragraph.properties.props.some((prop) => "align" in prop && prop.align === "center"),
                ),
            );

            for (let i = 0; i < 7; i++) await callTool(session, "undo", {});
            assert.deepEqual(story(), was);
            assert.equal((await read()).shapes.find(({ id }) => id === rectangle.id)!.text, undefined);
        });
    },
);

test("live: a title stepped up a font size and down two, each from the size it shows, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const slide = (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!;
        const { text } = slide.shapes.find((one) => one.name === "TextBox 12")!;
        const at = text!.at as SlideTextPath;
        const size = async () => {
            const { blocks } = (await callTool(session, "read_text_properties", { at })).text;
            // A slide's text is paragraphs.
            return (blocks as ParagraphPropertiesRead[])[0]!.runs[0]!.size!;
        };
        const was = await size();
        await callTool(session, "step_font_size", { at, increase: true });
        assert.ok((await size()) > was);
        await callTool(session, "step_font_size", { at, increase: false });
        await callTool(session, "step_font_size", { at, increase: false });
        assert.ok((await size()) < was);
        for (let i = 0; i < 3; i++) await callTool(session, "undo", {});
        assert.equal(await size(), was);
    });
});
