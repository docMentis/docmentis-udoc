/**
 * The table tools in a presentation, each the engine's table command it's
 * named for, run on a table shape: `set_table_cells` rewrites each cell
 * given, the last text given a cell, as one step; `add_table_rows` and
 * `add_table_columns` insert rows and columns like those beside them, ids
 * minted, nothing selected; `delete_table_rows` and `delete_table_columns`
 * delete each once, never the whole table; the cells' character and paragraph
 * properties patched, a block of cells or every one; cells, tables and
 * slides there aren't are refused before anything is edited; and, live, a
 * table inserted in the demo's sample presentation filled, grown, formatted,
 * shrunk, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocCommand } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { bodyStory } from "../../../src/text.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, executing, said, shape, slidesSession, tableFrame, textRead } from "../../model.ts";

const CELLS = [
    ["Name", "Role"],
    ["Ada", "Lead"],
];

/** A stand-in slide `s1` holding table `tbl`, rows `r0`, `r1` and columns `c0`, `c1`, beside a text box. */
function slideOf() {
    const shapes = [tableFrame("tbl", "Table 1", CELLS), shape("box", "TextBox 1", { text: ["Hi"] })];
    return executing(slidesSession([{ id: "s1", shapes }]));
}

/** The table edits `commands` asked for. */
function tableEdits(commands: UDocCommand[]): unknown[] {
    return commands.map((command) => {
        const { container, command: edit } = (
            command as { presentation: { editShape: { container: unknown; command: { editShapeTable: unknown } } } }
        ).presentation.editShape;
        assert.deepEqual(container, { slide: "s1" });
        return edit.editShapeTable;
    });
}

/** Replacing a cell's one paragraph, `length` long, with `text`. */
function rewrite(length: number, text: string) {
    const empty = { props: [] };
    return {
        replaceText: {
            range: { start: { offset: 0 }, end: { offset: length } },
            fragment: {
                blocks: [
                    {
                        paragraph: {
                            properties: empty,
                            end: { mark: { properties: empty } },
                            spans: [{ regular: { properties: empty, text } }],
                        },
                    },
                ],
            },
        },
    };
}

test("cells are each rewritten, a cell given twice to its last text, all one step", async () => {
    const { session, commands, steps } = slideOf();
    const cells = [
        { row: 2, column: 2, text: "Chair" },
        { row: 1, column: 1, text: "Who" },
        { row: 2, column: 2, text: "Host" },
    ];
    // The table after, a shape read as read_slides reads it: here a table the layout doesn't place.
    const { table, version } = await callTool(session, "set_table_cells", {
        at: [{ slide: "s1" }],
        table: "tbl",
        cells,
    });
    assert.deepEqual(
        table.cells,
        CELLS.map((row, r) =>
            row.map((text, c) =>
                textRead([{ slide: "s1" }, { table: "tbl", row: r + 1, column: c + 1 }], [text], "&slide=1"),
            ),
        ),
    );
    assert.equal(version, VERSION);
    assert.deepEqual(tableEdits(commands), [
        { id: "tbl", command: { editCellText: { cell: { row: "r1", column: "c1" }, command: rewrite(4, "Host") } } },
        { id: "tbl", command: { editCellText: { cell: { row: "r0", column: "c0" }, command: rewrite(4, "Who") } } },
    ]);
    assert.equal(steps.length, 1);
});

test("rows and columns are inserted like those beside them, ids minted, nothing selected", async () => {
    const { session, commands, selected } = slideOf();
    await callTool(session, "add_table_rows", { at: [{ slide: "s1" }], table: "tbl" });
    await callTool(session, "add_table_rows", { at: [{ slide: "s1" }], table: "tbl", row: 1, count: 2 });
    await callTool(session, "add_table_columns", { at: [{ slide: "s1" }], table: "tbl", column: 2 });
    await callTool(session, "add_table_columns", { at: [{ slide: "s1" }], table: "tbl", column: 9, count: 2 });
    const empty = (story: string) => ({
        body: {
            content: {
                story: {
                    id: story,
                    blocks: [
                        {
                            paragraph: {
                                properties: { props: [] },
                                end: { mark: { properties: { props: [] } } },
                                spans: [],
                            },
                        },
                    ],
                },
            },
        },
    });
    const row = (id: string, ...stories: string[]) => ({
        id,
        cells: stories.map((story) => ({ regular: empty(story) })),
    });
    assert.deepEqual(JSON.parse(JSON.stringify(tableEdits(commands))), [
        // After the last row, like it.
        { id: "tbl", command: { insertRows: { parent: null, index: 2, rows: [row("id1", "id2", "id3")] } } },
        // Before the first, like it.
        {
            id: "tbl",
            command: {
                insertRows: { parent: null, index: 0, rows: [row("id4", "id5", "id6"), row("id7", "id8", "id9")] },
            },
        },
        // Before the second column, as wide, a cell in each row like the second's.
        {
            id: "tbl",
            command: {
                insertColumns: {
                    index: 1,
                    columns: [{ id: "id10", width: 1 }],
                    cells: [[empty("id11")], [empty("id12")]],
                },
            },
        },
        // After the last.
        {
            id: "tbl",
            command: {
                insertColumns: {
                    index: 2,
                    columns: [
                        { id: "id13", width: 1 },
                        { id: "id14", width: 1 },
                    ],
                    cells: [
                        [empty("id15"), empty("id16")],
                        [empty("id17"), empty("id18")],
                    ],
                },
            },
        },
    ]);
    assert.deepEqual(selected, []);
});

test("the cells' character and paragraph properties are patched, of a block of cells or every one", async () => {
    const { session, commands } = slideOf();
    await callTool(session, "patch_cell_character_properties", {
        at: [{ slide: "s1" }],
        table: "tbl",
        rows: [1],
        bold: true,
    });
    await callTool(session, "patch_cell_paragraph_properties", {
        at: [{ slide: "s1" }],
        table: "tbl",
        columns: [2, 2],
        align: "right",
    });
    await callTool(session, "patch_cell_character_properties", { at: [{ slide: "s1" }], table: "tbl", size: 12 });
    const cell = (row: string, column: string) => ({ row, column });
    assert.deepEqual(tableEdits(commands), [
        {
            id: "tbl",
            command: {
                patchCellCharacterProperties: {
                    cells: [cell("r0", "c0"), cell("r0", "c1")],
                    properties: { props: [{ bold: true }] },
                },
            },
        },
        {
            id: "tbl",
            command: {
                patchCellParagraphProperties: {
                    cells: [cell("r0", "c1"), cell("r1", "c1")],
                    properties: { props: [{ align: "right" }] },
                },
            },
        },
        {
            id: "tbl",
            command: {
                patchCellCharacterProperties: {
                    cells: [cell("r0", "c0"), cell("r0", "c1"), cell("r1", "c0"), cell("r1", "c1")],
                    properties: { props: [{ size: 12 }] },
                },
            },
        },
    ]);
});

test("rows and columns are deleted each once, never every one", async () => {
    const { session, commands } = slideOf();
    await callTool(session, "delete_table_rows", { at: [{ slide: "s1" }], table: "tbl", rows: [2, 2] });
    await callTool(session, "delete_table_columns", { at: [{ slide: "s1" }], table: "tbl", columns: [1] });
    assert.deepEqual(tableEdits(commands), [
        { id: "tbl", command: { deleteRows: { rows: ["r1"] } } },
        { id: "tbl", command: { deleteColumns: { columns: ["c0"] } } },
    ]);
});

test("a cell, a table or a slide there isn't is refused, and nothing is edited", async () => {
    const { session, commands } = slideOf();
    const refused = async (call: Promise<unknown>, code: string, message: string) => {
        await assert.rejects(call, (error: unknown) => {
            assert.ok(error instanceof ToolError || error instanceof UDocError, String(error));
            assert.equal(error.code, code);
            assert.match(error.message, new RegExp(message, "u"));
            return true;
        });
    };
    const cell = (row: number, column: number) => ({ row, column, text: "x" });
    await refused(
        callTool(session, "set_table_cells", { at: [{ slide: "s1" }], table: "tbl", cells: [cell(1, 1), cell(3, 1)] }),
        "no_cell",
        "^Table tbl has 2 rows: no row 3\\.$",
    );
    await refused(
        callTool(session, "set_table_cells", { at: [{ slide: "s1" }], table: "tbl", cells: [cell(1, 5)] }),
        "no_cell",
        "has 2 columns: no column 5",
    );
    await refused(
        callTool(session, "delete_table_rows", { at: [{ slide: "s1" }], table: "tbl", rows: [1, 2] }),
        "whole_table",
        "every row",
    );
    await refused(
        callTool(session, "delete_table_columns", { at: [{ slide: "s1" }], table: "tbl", columns: [2, 1, 2] }),
        "whole_table",
        "every column",
    );
    await refused(
        callTool(session, "delete_table_columns", { at: [{ slide: "s1" }], table: "tbl", columns: [4] }),
        "no_cell",
        "no column 4",
    );
    await refused(
        callTool(session, "add_table_rows", { at: [{ slide: "s1" }], table: "box" }),
        "no_table",
        "^Shape box isn't a table",
    );
    await refused(callTool(session, "add_table_columns", { at: [{ slide: "s1" }], table: "x" }), "no_shape", "id x");
    await refused(
        callTool(session, "delete_table_rows", { at: [{ slide: "s9" }], table: "tbl", rows: [1] }),
        "no_slide",
        "`s9`",
    );
    await refused(
        callTool(session, "patch_cell_character_properties", {
            at: [{ slide: "s1" }],
            table: "tbl",
            rows: [3],
            bold: true,
        }),
        "no_cell",
        "no row 3",
    );
    await refused(
        callTool(session, "patch_cell_paragraph_properties", { at: [{ slide: "s1" }], table: "tbl" }),
        "invalidRequest",
        "at least one property",
    );
    assert.deepEqual(commands, []);
});

test("live: a table filled, grown and shrunk, each one step, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const slide = session.presentation.model.root.slideIds()[1]!;
        // Insert Table puts a table on the slide shown, and its caret in it.
        session.goToPage(0, 1);
        session.insertTable(0, 2, 3);
        session.clearSelection(0);
        const unselected = session.selection();
        const table = async () => {
            const read = (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!;
            return read.shapes.find((one) => one.kind === "table");
        };
        const texts = (cells: { blocks: object[] }[][]) => cells.map((row) => row.map(said));
        const inserted = (await table())!;
        const shape = inserted.id;

        const cells = [
            { row: 1, column: 1, text: "Instrument" },
            { row: 1, column: 2, text: "Band" },
            { row: 2, column: 1, text: "NIRCam" },
            { row: 2, column: 2, text: "0.6–5 µm\nnear infrared" },
        ];
        const set = await callTool(session, "set_table_cells", { at: [{ slide }], table: shape, cells });
        assert.deepEqual(texts(set.table.cells!), [
            ["Instrument", "Band", ""],
            ["NIRCam", "0.6–5 µm\nnear infrared", ""],
        ]);
        assert.deepEqual(set.table.cells![1]![1]!.at, [{ slide }, { table: shape, row: 2, column: 2 }]);
        assert.equal(set.version, session.frontier());
        await callTool(session, "add_table_rows", { at: [{ slide }], table: shape, row: 2, count: 2 });
        assert.deepEqual(
            texts(
                (await callTool(session, "add_table_columns", { at: [{ slide }], table: shape, column: 1 })).table
                    .cells!,
            ),
            [
                ["", "Instrument", "Band", ""],
                ["", "", "", ""],
                ["", "", "", ""],
                ["", "NIRCam", "0.6–5 µm\nnear infrared", ""],
            ],
        );
        const grown = (await table())!;
        assert.ok(grown.width! > inserted.width! && grown.height! > inserted.height!);
        assert.deepEqual(session.selection(), unselected, "nothing selected, as before");
        await callTool(session, "patch_cell_character_properties", {
            at: [{ slide }],
            table: shape,
            rows: [1],
            bold: true,
        });
        const header = () => {
            const tree = session.presentation.model.shapeTree({ slide }).dump()!;
            const frame =
                "group" in tree.root &&
                tree.root.group.children.find((node) => "graphicFrame" in node && node.graphicFrame.id === shape);
            assert.ok(frame && "graphicFrame" in frame && "table" in frame.graphicFrame.graphic);
            const [first] = frame.graphicFrame.graphic.table.rows;
            assert.ok(first && "regular" in first);
            return first.regular.cells.map((cell) => {
                assert.ok("regular" in cell);
                const [block] = bodyStory(cell.regular.body)!.blocks;
                assert.ok(block && "paragraph" in block);
                const [span] = block.paragraph.spans;
                return span && "regular" in span ? span.regular.properties.props : undefined;
            });
        };
        assert.deepEqual(header()[1], [{ bold: true }], "`Instrument` made bold");

        await callTool(session, "delete_table_rows", { at: [{ slide }], table: shape, rows: [2, 3] });
        assert.deepEqual(
            texts(
                (await callTool(session, "delete_table_columns", { at: [{ slide }], table: shape, columns: [1, 4] }))
                    .table.cells!,
            ),
            [
                ["Instrument", "Band"],
                ["NIRCam", "0.6–5 µm\nnear infrared"],
            ],
        );

        // One step each, back to the table as inserted.
        for (let i = 0; i < 6; i++) await callTool(session, "undo", {});
        // Empty, each cell's text an empty paragraph.
        assert.deepEqual(texts((await table())!.cells!), [
            ["", "", ""],
            ["", "", ""],
        ]);
    });
});
