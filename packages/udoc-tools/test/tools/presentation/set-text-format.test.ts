/**
 * `set_text_format` in a presentation: each format given set as the editor's
 * Text tab sets it, on all of a shape's text, its last paragraph's end too,
 * or the part between `start` and `end` or that `quote` says; a table's
 * cells whole, by row and column, or where `quote` says in them, and a cell's
 * text; all one step; what isn't there to format refused before anything is
 * edited; and, live, a text box of the demo's sample presentation formatted,
 * then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ShapeNode, TextSpan, UDocCommand } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { executing, shape, slidesSession, tableFrame } from "../../model.ts";

const picture = {
    picture: { id: "photo", nonVisual: { name: "Picture 1", placeholder: null } },
} as unknown as ShapeNode;

/** A stand-in slide `s1`: a text box `box`, a rectangle without text, a picture and a table, rows `r0`, `r1`. */
function slideOf() {
    const shapes = [
        shape("box", "TextBox 1", { text: ["Launch in 2021", "2021 to 2041"] }),
        shape("rect", "Rectangle 1"),
        picture,
        tableFrame("tbl", "Table 1", [
            ["Year", "Event"],
            ["2021", "Launch in 2021"],
        ]),
    ];
    return executing(slidesSession([{ id: "s1", shapes }]));
}

/** The text and table edits `commands` asked for, on shape `box` or table `tbl` of slide `s1`. */
function edits(commands: UDocCommand[]): unknown[] {
    return commands.map((command) => {
        const { container, command: edit } = (
            command as { presentation: { editShape: { container: unknown; command: Record<string, unknown> } } }
        ).presentation.editShape;
        assert.deepEqual(container, { slide: "s1" });
        return edit;
    });
}

test("each format is set over all of a shape's text, its last paragraph's end too, as one step", async () => {
    const { session, commands, steps } = slideOf();
    const format = {
        bold: true,
        italic: false,
        underline: false,
        strikethrough: true,
        size: 14,
        font: "Calibri",
        color: "#1F6FeB",
        align: "center",
        list: "bullets",
        level: 2,
    } as const;
    assert.deepEqual(await callTool(session, "set_text_format", { slide: "s1", shape: "box", ...format }), {
        formatted: 1,
    });
    // `Launch in 2021\n2021 to 2041\n`.
    const range = { start: 0, end: 28 };
    assert.deepEqual(edits(commands), [
        {
            editShapeText: {
                id: "box",
                command: {
                    patchCharacterProperties: {
                        range,
                        properties: {
                            props: [
                                { bold: true },
                                { italic: false },
                                { underline: { style: "none" } },
                                { strike: true },
                                { size: 14 },
                                { fontLatin: { named: { name: "Calibri" } } },
                                { fill: { solid: { base: { sRgb: { r: 31, g: 111, b: 235 } }, transforms: [] } } },
                            ],
                        },
                    },
                },
            },
        },
        {
            editShapeText: {
                id: "box",
                command: {
                    patchParagraphProperties: {
                        range,
                        properties: {
                            props: [
                                { align: "center" },
                                { numbering: { inline: { format: { bullet: "•" }, textPattern: "" } } },
                                { level: 1 },
                            ],
                        },
                    },
                },
            },
        },
    ]);
    assert.equal(steps.length, 1);
});

test("part of the text, by its range or its quote; a paragraph format sets the paragraphs it's in", async () => {
    const { session, commands } = slideOf();
    // `Launch in 2021\n2021 to 2041\n`: the second paragraph runs from 15.
    const set = { slide: "s1", shape: "box" } as const;
    const second = { start: { offset: 15 }, end: { offset: 27 } };
    assert.deepEqual(
        await callTool(session, "set_text_format", {
            ...set,
            ...second,
            quote: "2021",
            color: "accent2",
            underline: true,
        }),
        { formatted: 1 },
    );
    await callTool(session, "set_text_format", { ...set, quote: "in 2021\n2021", list: "numbers" });
    await callTool(session, "set_text_format", { ...set, start: { offset: 15 }, list: "none" });
    const characters = {
        props: [
            { underline: { style: "single" } },
            { fill: { solid: { base: { scheme: "accent2" }, transforms: [] } } },
        ],
    };
    const text = (command: unknown) => ({ editShapeText: { id: "box", command } });
    assert.deepEqual(edits(commands), [
        text({ patchCharacterProperties: { range: { start: 15, end: 19 }, properties: characters } }),
        text({
            patchParagraphProperties: {
                range: { start: 7, end: 19 },
                properties: { props: [{ numbering: { inline: { format: "decimal", textPattern: "%1." } } }] },
            },
        }),
        text({
            patchParagraphProperties: { range: { start: 15, end: 28 }, properties: { props: [{ numbering: "none" }] } },
        }),
    ]);
});

test("a table's cells are set whole by row and column, or where `quote` says in them, and a cell's text", async () => {
    const { session, commands } = slideOf();
    const set = { slide: "s1", shape: "tbl" } as const;
    assert.deepEqual(await callTool(session, "set_text_format", { ...set, row: 1, bold: true, align: "right" }), {
        formatted: 2,
    });
    assert.deepEqual(await callTool(session, "set_text_format", { ...set, column: 2, italic: true }), { formatted: 2 });
    assert.deepEqual(await callTool(session, "set_text_format", { ...set, align: "left" }), { formatted: 4 });
    assert.deepEqual(await callTool(session, "set_text_format", { ...set, quote: "2021", size: 9 }), { formatted: 2 });
    assert.deepEqual(
        await callTool(session, "set_text_format", { ...set, row: 2, column: 2, quote: "Launch", underline: true }),
        { formatted: 1 },
    );
    const cell = (row: number, column: number) => ({ row: `r${row}`, column: `c${column}` });
    const table = (command: unknown) => ({ editShapeTable: { id: "tbl", command } });
    const all = [cell(0, 0), cell(0, 1), cell(1, 0), cell(1, 1)];
    const size = { props: [{ size: 9 }] };
    assert.deepEqual(edits(commands), [
        table({
            patchCellCharacterProperties: { cells: [cell(0, 0), cell(0, 1)], properties: { props: [{ bold: true }] } },
        }),
        table({
            patchCellParagraphProperties: {
                cells: [cell(0, 0), cell(0, 1)],
                properties: { props: [{ align: "right" }] },
            },
        }),
        table({
            patchCellCharacterProperties: {
                cells: [cell(0, 1), cell(1, 1)],
                properties: { props: [{ italic: true }] },
            },
        }),
        table({ patchCellParagraphProperties: { cells: all, properties: { props: [{ align: "left" }] } } }),
        table({
            editCellText: {
                cell: cell(1, 0),
                command: { patchCharacterProperties: { range: { start: 0, end: 4 }, properties: size } },
            },
        }),
        table({
            editCellText: {
                cell: cell(1, 1),
                command: { patchCharacterProperties: { range: { start: 10, end: 14 }, properties: size } },
            },
        }),
        table({
            editCellText: {
                cell: cell(1, 1),
                command: {
                    patchCharacterProperties: {
                        range: { start: 0, end: 6 },
                        properties: { props: [{ underline: { style: "single" } }] },
                    },
                },
            },
        }),
    ]);
});

test("what isn't there to format, or no format, is refused, and nothing is edited", async () => {
    const { session, commands } = slideOf();
    const refused = async (call: Promise<unknown>, code: string, message: string) => {
        await assert.rejects(call, (error: unknown) => {
            assert.ok(error instanceof ToolError || error instanceof UDocError);
            assert.equal(error.code, code);
            assert.match(error.message, new RegExp(message, "u"));
            return true;
        });
    };
    const set = { slide: "s1", bold: true } as const;
    await refused(
        callTool(session, "set_text_format", { ...set, shape: "box", quote: "2022" }),
        "no_match",
        "^Shape box's text doesn't say `2022`, as written",
    );
    await refused(
        callTool(session, "set_text_format", { ...set, shape: "tbl", quote: "launch" }),
        "no_match",
        "^Table tbl's cells don't say `launch`",
    );
    await refused(callTool(session, "set_text_format", { ...set, shape: "tbl", column: 3 }), "no_cell", "no column 3");
    await refused(callTool(session, "set_text_format", { ...set, shape: "box", row: 1 }), "no_table", "isn't a table");
    await refused(callTool(session, "set_text_format", { ...set, shape: "photo" }), "no_text", "is a picture");
    await refused(
        callTool(session, "set_text_format", { ...set, shape: "box", quote: "2021" }),
        "ambiguous",
        "says `2021` 2 times",
    );
    await refused(
        callTool(session, "set_text_format", { ...set, shape: "tbl", start: { offset: 0 } }),
        "no_cell",
        "give its `row` and `column`",
    );
    await refused(callTool(session, "set_text_format", { ...set, shape: "rect" }), "no_text", "set_text gives");
    await refused(callTool(session, "set_text_format", { ...set, shape: "x" }), "no_shape", "id x");
    await refused(
        callTool(session, "set_text_format", { slide: "s1", shape: "box" }),
        "invalidRequest",
        "at least one",
    );
    await refused(
        callTool(session, "set_text_format", { slide: "s1", shape: "box", color: "red" }),
        "invalidRequest",
        "`#RRGGBB` or a theme's",
    );
    assert.deepEqual(commands, []);
});

test("live: a text box's text formatted, some of it, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const slide = (await callTool(session, "read_slides", { from: 3, to: 3 })).slides[0]!;
        const box = slide.shapes.find((one) => one.text?.startsWith("18 gold-coated beryllium"))!;
        const story = () => {
            const tree = session.presentation.model.shapeTree({ slide: slide.id }).dump()!;
            const node = ("group" in tree.root ? tree.root.group.children : []).find(
                (one) => "shape" in one && one.shape.id === box.id,
            );
            assert.ok(node && "shape" in node && node.shape.textBody);
            return node.shape.textBody.story;
        };
        const was = story();
        const set = { slide: slide.id, shape: box.id };
        await callTool(session, "set_text_format", { ...set, size: 14, color: "accent2", align: "center" });
        assert.deepEqual(await callTool(session, "set_text_format", { ...set, quote: "beryllium", bold: true }), {
            formatted: 1,
        });

        const [first, second] = story().blocks.map((block) => {
            assert.ok("paragraph" in block);
            return block.paragraph;
        });
        const props = (span: TextSpan | undefined) => {
            assert.ok(span && "regular" in span);
            return [span.regular.text, span.regular.properties.props];
        };
        const accent2 = { fill: { solid: { base: { scheme: "accent2" }, transforms: [] } } };
        assert.ok(first!.properties.props.some((prop) => "align" in prop && prop.align === "center"));
        const [, bold] = first!.spans.map(props).find(([text]) => text === "beryllium")!;
        assert.ok((bold as object[]).some((prop) => "bold" in prop && prop.bold));
        assert.ok((bold as object[]).some((prop) => JSON.stringify(prop) === JSON.stringify(accent2)));
        // The last paragraph's end takes the format, so text typed after it does.
        assert.ok(
            second!.end !== "none" &&
                second!.end?.mark.properties.props.some((prop) => "size" in prop && prop.size === 14),
        );

        for (let i = 0; i < 2; i++) await callTool(session, "undo", {});
        assert.deepEqual(story(), was);
    });
});
