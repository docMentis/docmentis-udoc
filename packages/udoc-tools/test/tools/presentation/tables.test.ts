/**
 * The table tools in a presentation, each the engine's table command it's
 * named for, run on a table shape: `insert_table` puts a table as Insert Table
 * makes on top of a slide's shapes, its box as given, its cells filled, as
 * one step; `set_table_cells` rewrites each cell
 * given, the last text given a cell, as one step; `insert_table_rows` and
 * `insert_table_columns` insert rows and columns like those beside them, ids
 * minted, nothing selected; `delete_table_rows` and `delete_table_columns`
 * delete each once, never the whole table; the cells' character and paragraph
 * properties patched, a block of cells or every one; cells, tables and
 * slides there aren't are refused before anything is edited; and, live,
 * tables inserted in the demo's sample presentation, one where Insert Table
 * puts it and one where told, and a table inserted there filled, grown,
 * formatted, shrunk, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ShapeNode, Table, TextStory, UDocCommand } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { bodyStory, storyText } from "../../../src/text.ts";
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
    await callTool(session, "insert_table_rows", { at: [{ slide: "s1" }], table: "tbl" });
    await callTool(session, "insert_table_rows", { at: [{ slide: "s1" }], table: "tbl", row: 1, count: 2 });
    await callTool(session, "insert_table_columns", { at: [{ slide: "s1" }], table: "tbl", column: 2 });
    await callTool(session, "insert_table_columns", { at: [{ slide: "s1" }], table: "tbl", column: 9, count: 2 });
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
    await callTool(session, "patch_table_cell_character_properties", {
        at: [{ slide: "s1" }],
        table: "tbl",
        rows: [1],
        bold: true,
    });
    await callTool(session, "patch_table_cell_paragraph_properties", {
        at: [{ slide: "s1" }],
        table: "tbl",
        columns: [2, 2],
        align: "right",
    });
    await callTool(session, "patch_table_cell_character_properties", { at: [{ slide: "s1" }], table: "tbl", size: 12 });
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
        callTool(session, "insert_table_rows", { at: [{ slide: "s1" }], table: "box" }),
        "no_table",
        "^Shape box isn't a table",
    );
    await refused(callTool(session, "insert_table_columns", { at: [{ slide: "s1" }], table: "x" }), "no_shape", "id x");
    await refused(
        callTool(session, "delete_table_rows", { at: [{ slide: "s9" }], table: "tbl", rows: [1] }),
        "no_slide",
        "`s9`",
    );
    await refused(
        callTool(session, "patch_table_cell_character_properties", {
            at: [{ slide: "s1" }],
            table: "tbl",
            rows: [3],
            bold: true,
        }),
        "no_cell",
        "no row 3",
    );
    await refused(
        callTool(session, "patch_table_cell_paragraph_properties", { at: [{ slide: "s1" }], table: "tbl" }),
        "invalidRequest",
        "at least one property",
    );
    assert.deepEqual(commands, []);
});

test("a table's columns, merges, cells, rows and look are set, each by the command a tool is named for", async () => {
    const { session, commands } = slideOf();
    const on = { at: [{ slide: "s1" }] as [{ slide: string }], table: "tbl" };
    await callTool(session, "set_table_column_width", { ...on, columns: [{ column: 2, width: 90 }] });
    await callTool(session, "merge_table_cells", { ...on, from: { row: 1, column: 1 }, to: { row: 1, column: 2 } });
    await callTool(session, "unmerge_table_cells", { ...on, from: { row: 2, column: 2 }, to: { row: 1, column: 1 } });
    await callTool(session, "patch_table_cell_properties", {
        ...on,
        rows: [1],
        fill: "accent1",
        margins: { left: 4 },
        anchor: "center",
    });
    await callTool(session, "patch_table_cell_properties", { ...on, columns: [2], fill: "none" });
    await callTool(session, "patch_table_cell_properties", {
        ...on,
        rows: [2],
        fill: { pattern: { pattern: "pct50", color: "#FF0000", background: "accent1" } },
    });
    await callTool(session, "patch_table_cell_borders", { ...on, edges: "outside" });
    await callTool(session, "patch_table_cell_borders", {
        ...on,
        from: { row: 2, column: 1 },
        to: { row: 2, column: 2 },
        edges: "insideVertical",
        color: "#FF0000",
        width: 2.5,
        dash: "dash",
    });
    await callTool(session, "patch_table_cell_borders", { ...on, edges: "all", color: "none" });
    await callTool(session, "patch_table_row_properties", { ...on, rows: [2, 2], height: { atLeast: 40 } });
    await callTool(session, "patch_table_row_properties", { ...on, height: { atLeast: 20 } });
    await callTool(session, "patch_table_properties", { ...on, look: { firstRow: true, rowBanding: false } });
    const cell = (row: string, column: string) => ({ row, column });
    const line = (fill: unknown, width = 1, dash = "solid") => ({
        line: {
            width,
            cap: null,
            compound: null,
            align: null,
            fill,
            dash: { preset: dash },
            join: null,
            headEnd: null,
            tailEnd: null,
        },
    });
    const black = { solid: { base: { sRgb: { r: 0, g: 0, b: 0 } }, transforms: [] } };
    const whole = { anchor: cell("r0", "c0"), focus: cell("r1", "c1") };
    assert.deepEqual(
        tableEdits(commands).map((edit) => (edit as { command: unknown }).command),
        [
            { setColumnWidth: { columns: [{ id: "c1", width: 90 }] } },
            { mergeCells: { anchor: cell("r0", "c0"), focus: cell("r0", "c1") } },
            { unmergeCells: { anchor: cell("r1", "c1"), focus: cell("r0", "c0") } },
            {
                patchCellProperties: {
                    cells: [cell("r0", "c0"), cell("r0", "c1")],
                    properties: {
                        fill: { solid: { base: { scheme: "accent1" }, transforms: [] } },
                        margins: { left: 4 },
                        anchor: "center",
                    },
                },
            },
            { patchCellProperties: { cells: [cell("r0", "c1"), cell("r1", "c1")], properties: { fill: "none" } } },
            // A slide's table's cell takes any fill a shape does.
            {
                patchCellProperties: {
                    cells: [cell("r1", "c0"), cell("r1", "c1")],
                    properties: {
                        fill: {
                            pattern: {
                                preset: "pct50",
                                foreground: { base: { sRgb: { r: 255, g: 0, b: 0 } }, transforms: [] },
                                background: { base: { scheme: "accent1" }, transforms: [] },
                            },
                        },
                    },
                },
            },
            // The whole table where no block is given, in the editor's starting pen.
            { patchCellBorders: { ...whole, edges: "outside", border: line(black) } },
            {
                patchCellBorders: {
                    anchor: cell("r1", "c0"),
                    focus: cell("r1", "c1"),
                    edges: "insideVertical",
                    border: line({ solid: { base: { sRgb: { r: 255, g: 0, b: 0 } }, transforms: [] } }, 2.5, "dash"),
                },
            },
            // No border: a line that paints nothing, as the editor's No Border lays.
            { patchCellBorders: { ...whole, edges: "all", border: line("none") } },
            { patchRowProperties: { rows: ["r1"], properties: { height: { atLeast: 40 } } } },
            { patchRowProperties: { rows: ["r0", "r1"], properties: { height: { atLeast: 20 } } } },
            // The look whole, as the engine takes it: what's not given as a table stating none has it, off.
            {
                patchTableProperties: {
                    properties: {
                        look: {
                            firstRow: true,
                            lastRow: false,
                            firstColumn: false,
                            lastColumn: false,
                            rowBanding: false,
                            columnBanding: false,
                        },
                    },
                },
            },
        ],
    );
});

test("a table's, rows' and cells' own properties are set whole, what no tool sets kept", async () => {
    const { session, commands, steps } = slideOf();
    Object.assign(session, {
        mintId: (() => {
            let minted = 0;
            return () => `id${++minted}`;
        })(),
    });
    const tree = session.presentation.model.shapeTree({ slide: "s1" }).dump()!;
    const { table } = (tree.root as { group: { children: { graphicFrame: { graphic: { table: Table } } }[] } }).group
        .children[0]!.graphicFrame.graphic;
    const [first, second] = table.rows as unknown as {
        regular: { properties?: object; cells: { regular: { properties?: object } }[] };
    }[];
    // What the tools set, and what they don't: a style, a row's own extension, a cell's own borders.
    Object.assign(table, { properties: { style: { id: "{style}" }, look: { firstRow: true, rowBanding: true } } });
    Object.assign(first!.regular, { properties: { height: { atLeast: 30 } } });
    Object.assign(second!.regular, { properties: { height: { atLeast: 40 }, exception: { alignment: "center" } } });
    Object.assign(first!.regular.cells[0]!.regular, { properties: { fill: "none", borders: { top: "x" } } });
    const on = { at: [{ slide: "s1" }] as [{ slide: string }], table: "tbl" };
    await callTool(session, "set_table_properties", { ...on, look: { firstColumn: true } });
    await callTool(session, "set_table_row_properties", { ...on });
    await callTool(session, "set_table_cell_properties", { ...on, rows: [1], anchor: "bottom" });
    await callTool(session, "clear_table_cell_text", { ...on, columns: [2] });
    await callTool(session, "replace_table_cells", {
        ...on,
        to: { row: 2, column: 2 },
        source: { ...on, from: { row: 1, column: 1 }, to: { row: 1, column: 2 } },
    });
    await callTool(session, "update_table_row", { ...on, row: 1, source: 2 });
    const cell = (row: string, column: string) => ({ row, column });
    const edits = tableEdits(commands).map((edit) => (edit as { command: unknown }).command) as Record<
        string,
        unknown
    >[];
    assert.deepEqual(edits.slice(0, 5), [
        {
            setTableProperties: {
                properties: {
                    style: { id: "{style}" },
                    look: {
                        firstRow: false,
                        lastRow: false,
                        firstColumn: true,
                        lastColumn: false,
                        rowBanding: false,
                        columnBanding: false,
                    },
                },
            },
        },
        // Each row keeps what else it states, rows alike one command.
        { setRowProperties: { rows: ["r0"], properties: {} } },
        { setRowProperties: { rows: ["r1"], properties: { exception: { alignment: "center" } } } },
        { setCellProperties: { cells: [cell("r0", "c0")], properties: { borders: { top: "x" }, anchor: "bottom" } } },
        { setCellProperties: { cells: [cell("r0", "c1")], properties: { anchor: "bottom" } } },
    ]);
    assert.deepEqual(edits[5], { clearCellText: { cells: [cell("r0", "c1"), cell("r1", "c1")] } });
    const { replaceCells } = edits[6] as {
        replaceCells: { anchor: unknown; cells: { body: { content: { story: TextStory } } }[][] };
    };
    assert.deepEqual(replaceCells.anchor, cell("r1", "c1"));
    assert.deepEqual(
        replaceCells.cells.map((row) => row.map(({ body }) => storyText(body.content.story))),
        [["Name", "Role"]],
    );
    // A copy of row 2 under row 1's id, each cell's text under an id of its own.
    const { updateRow } = edits[7] as {
        updateRow: {
            row: {
                regular: {
                    id: string;
                    properties: unknown;
                    cells: { regular: { body: { content: { story: TextStory } } } }[];
                };
            };
        };
    };
    const { id, properties, cells } = updateRow.row.regular;
    assert.deepEqual([id, properties], ["r0", { height: { atLeast: 40 }, exception: { alignment: "center" } }]);
    assert.deepEqual(
        cells.map(({ regular }) => [regular.body.content.story.id, storyText(regular.body.content.story)]),
        [
            ["id1", "Ada"],
            ["id2", "Lead"],
        ],
    );
    assert.equal(steps.length, 6);
});

test("a table's merged cells are read, and a block of one cell isn't merged", async () => {
    const frame = tableFrame("tbl", "Table 1", [
        ["Title", "", "x"],
        ["a", "b", "c"],
        ["d", "e", "f"],
    ]);
    const { rows } = (frame as unknown as { graphicFrame: { graphic: { table: Table } } }).graphicFrame.graphic.table;
    const cellAt = (r: number, c: number) =>
        (rows[r] as unknown as { regular: { cells: { regular: Record<string, unknown> }[] } }).regular.cells[c]!
            .regular;
    // Row 1's first two cells one, and column 3's last two.
    Object.assign(cellAt(0, 0), { horizontal: { origin: 2 } });
    Object.assign(cellAt(0, 1), { horizontal: "merged" });
    Object.assign(cellAt(1, 2), { vertical: { origin: 2 } });
    Object.assign(cellAt(2, 2), { vertical: "merged" });
    const { session, commands } = executing(slidesSession([{ id: "s1", shapes: [frame] }]));
    const [read] = (await callTool(session, "read_slides", {})).slides[0]!.shapes as { merges?: unknown }[];
    assert.deepEqual(read!.merges, [
        { row: 1, column: 1, rows: 1, columns: 2 },
        { row: 2, column: 3, rows: 2, columns: 1 },
    ]);
    await assert.rejects(
        callTool(session, "merge_table_cells", {
            at: [{ slide: "s1" }],
            table: "tbl",
            from: { row: 2, column: 2 },
            to: { row: 2, column: 2 },
        }),
        (error: unknown) => error instanceof ToolError && error.code === "one_cell",
    );
    const invalid = async (tool: string, input: object, message: string) =>
        await assert.rejects(
            callTool(session, tool as never, { at: [{ slide: "s1" }], table: "tbl", ...input } as never),
            (error: unknown) =>
                error instanceof UDocError &&
                error.code === "invalidRequest" &&
                new RegExp(message, "u").test(error.message),
        );
    await invalid(
        "set_table_column_width",
        {
            columns: [
                { column: 1, width: 9 },
                { column: 1, width: 8 },
            ],
        },
        "each column once",
    );
    await invalid("patch_table_cell_borders", { from: { row: 1, column: 1 }, edges: "all" }, "both `from` and `to`");
    // A slide's rows break across no pages: what does is a Word table's.
    await invalid("patch_table_row_properties", { header: true }, "header");
    await invalid("patch_table_properties", { alignment: "center" }, "alignment");
    await invalid("patch_table_cell_properties", { rows: [1] }, "at least one property");
    assert.deepEqual(commands, []);
});

/**
 * Stand-in slide `s1` of {@link slideOf}, 960 × 540 as the deck gives no
 * size, which takes the shapes inserted on it.
 */
function insertingOn() {
    const shapes = [tableFrame("tbl", "Table 1", CELLS), shape("box", "TextBox 1", { text: ["Hi"] })];
    const { session, commands, steps } = executing(slidesSession([{ id: "s1", shapes }]), (command) => {
        const edit = (command as { presentation: { editShape: { command: object } } }).presentation.editShape.command;
        if ("insertShapes" in edit)
            shapes.push(...(edit as { insertShapes: { nodes: ShapeNode[] } }).insertShapes.nodes);
        return undefined;
    });
    return { session, commands, steps };
}

test("a table goes on top of a slide's shapes, its box as given, its cells filled, all one step", async () => {
    const { session, commands, steps } = insertingOn();
    const { table, version } = await callTool(session, "insert_table", {
        at: [{ slide: "s1" }],
        rows: [["Name", "Role"], ["Ada"]],
        y: 100,
        width: 600,
    });
    assert.equal(steps.length, 1);
    const [insert, ...fills] = commands as [UDocCommand, ...UDocCommand[]];
    const { container, command } = (
        insert as {
            presentation: {
                editShape: {
                    container: unknown;
                    command: { insertShapes: { parent: unknown; index: number; nodes: ShapeNode[] } };
                };
            };
        }
    ).presentation.editShape;
    assert.deepEqual(container, { slide: "s1" });
    // On top of the two shapes already there, still centred across the slide, its columns sharing its width.
    const { parent, index, nodes } = command.insertShapes;
    assert.deepEqual([parent, index], [null, 2]);
    const frame = (
        nodes[0] as { graphicFrame: { id: string; nonVisual: object; transform: object; graphic: { table: Table } } }
    ).graphicFrame;
    assert.deepEqual(frame.nonVisual, {
        name: "Table",
        description: null,
        title: null,
        hidden: false,
        placeholder: null,
    });
    assert.deepEqual(frame.transform, {
        offset: { x: 180, y: 100 },
        extents: { width: 600, height: 58.4 },
        rotation: 0,
        flipH: false,
        flipV: false,
    });
    // As many columns as the longest row, the row short of it leaving its last cell empty: as PowerPoint's
    // Insert Table makes one, its ids minted table first, then its columns, then each row and its cells' stories.
    const empty = (story: string) => ({
        regular: {
            properties: { margins: { top: 3.6, bottom: 3.6, left: 7.2, right: 7.2 } },
            body: {
                properties: {},
                content: { story: { id: story, blocks: [{ paragraph: { properties: { props: [] }, spans: [] } }] } },
            },
        },
    });
    const row = (id: string, stories: string[]) => ({
        regular: { id, properties: { height: { atLeast: 29.2 } }, cells: stories.map(empty) },
    });
    assert.deepEqual(frame.graphic.table, {
        id: "id1",
        properties: {
            style: { id: "{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}" },
            look: {
                firstRow: true,
                lastRow: false,
                firstColumn: false,
                lastColumn: false,
                rowBanding: true,
                columnBanding: false,
            },
        },
        columns: [
            { id: "id2", width: 300 },
            { id: "id3", width: 300 },
        ],
        rows: [row("id4", ["id5", "id6"]), row("id7", ["id8", "id9"])],
    });
    assert.equal(frame.id, "id10");
    // Then each cell given text, as set_table_cells writes it.
    const written = fills.map((fill) => {
        const { id, command: onTable } = (
            fill as { presentation: { editShape: { command: { editShapeTable: { id: string; command: object } } } } }
        ).presentation.editShape.command.editShapeTable;
        const { cell, command: text } = (onTable as { editCellText: { cell: object; command: unknown } }).editCellText;
        return [id, cell, text];
    });
    assert.deepEqual(written, [
        ["id10", { row: "id4", column: "id2" }, rewrite(0, "Name")],
        ["id10", { row: "id4", column: "id3" }, rewrite(0, "Role")],
        ["id10", { row: "id7", column: "id2" }, rewrite(0, "Ada")],
    ]);
    assert.equal((table as { id: string }).id, "id10");
    assert.equal(version, VERSION);
});

test("a table goes where Insert Table puts one unless told, and on a slide there is", async () => {
    const { session, commands } = insertingOn();
    await callTool(session, "insert_table", { at: [{ slide: "s1" }], rows: [["A"]], x: 20 });
    const { transform } = (
        commands[0] as {
            presentation: {
                editShape: { command: { insertShapes: { nodes: { graphicFrame: { transform: object } }[] } } };
            };
        }
    ).presentation.editShape.command.insertShapes.nodes[0]!.graphicFrame;
    // Centred down the slide, two thirds of its width: a row of one cell.
    assert.deepEqual(transform, {
        offset: { x: 20, y: 255.4 },
        extents: { width: 640, height: 29.2 },
        rotation: 0,
        flipH: false,
        flipV: false,
    });

    const before = commands.length;
    await assert.rejects(
        callTool(session, "insert_table", { at: [{ slide: "s9" }], rows: [["A"]] }),
        (error: unknown) => error instanceof ToolError && error.code === "no_slide",
    );
    await assert.rejects(
        callTool(session, "insert_table", { at: [{ slide: "s1" }], rows: [Array.from({ length: 76 }, () => "")] }),
        (error: unknown) => error instanceof UDocError && error.code === "invalidRequest",
    );
    assert.equal(commands.length, before);
});

test("live: tables inserted where Insert Table puts one and where told, each one step, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const slide = session.presentation.model.root.slideIds()[1]!;
        const { width: slideWidth } = session.presentation.model.root.slideSize()!;
        const read = async () => (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!.shapes;
        const was = await read();
        const texts = (cells: { blocks: object[] }[][]) => cells.map((row) => row.map(said));

        const inserted = await callTool(session, "insert_table", {
            at: [{ slide }],
            rows: [["Instrument", "Band"], ["NIRCam", "0.6–5 µm\nnear infrared"], ["MIRI"]],
        });
        const first = inserted.table as unknown as {
            id: string;
            x: number;
            width: number;
            cells: { blocks: object[] }[][];
        };
        assert.deepEqual(texts(first.cells), [
            ["Instrument", "Band"],
            ["NIRCam", "0.6–5 µm\nnear infrared"],
            ["MIRI", ""],
        ]);
        // Two thirds of the slide's width, centred across it, as PowerPoint's Insert Table puts one.
        assert.ok(Math.abs(first.width - (slideWidth * 2) / 3) < 0.01, String(first.width));
        assert.ok(Math.abs(first.x - (slideWidth - first.width) / 2) < 0.01, String(first.x));
        assert.equal(inserted.version, session.frontier());
        const shapes = await read();
        assert.equal(shapes.at(-1)!.id, first.id);

        const placed = await callTool(session, "insert_table", {
            at: [{ slide }],
            rows: [["A", "B", "C"]],
            x: 40,
            y: 300,
            width: 600,
        });
        const second = placed.table as unknown as { x: number; y: number; width: number };
        assert.deepEqual([second.x, second.y, second.width], [40, 300, 600]);

        for (let i = 0; i < 2; i++) await callTool(session, "undo", {});
        assert.deepEqual(await read(), was);
    });
});

test("live: a table filled, grown and shrunk, each one step, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const slide = session.presentation.model.root.slideIds()[1]!;
        await callTool(session, "insert_table", {
            at: [{ slide }],
            rows: [
                ["", "", ""],
                ["", "", ""],
            ],
        });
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
        await callTool(session, "insert_table_rows", { at: [{ slide }], table: shape, row: 2, count: 2 });
        assert.deepEqual(
            texts(
                (await callTool(session, "insert_table_columns", { at: [{ slide }], table: shape, column: 1 })).table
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
        await callTool(session, "patch_table_cell_character_properties", {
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
        const deleted = await callTool(session, "delete_table_columns", {
            at: [{ slide }],
            table: shape,
            columns: [1, 4],
        });
        assert.ok("table" in deleted);
        assert.deepEqual(texts(deleted.table.cells!), [
            ["Instrument", "Band"],
            ["NIRCam", "0.6–5 µm\nnear infrared"],
        ]);

        // One step each, back to the table as inserted.
        for (let i = 0; i < 6; i++) await callTool(session, "undo", {});
        // Empty, each cell's text an empty paragraph.
        assert.deepEqual(texts((await table())!.cells!), [
            ["", "", ""],
            ["", "", ""],
        ]);
    });
});

test("live: a table's columns, merges, cells, rows and look set, each one step, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const slide = session.presentation.model.root.slideIds()[1]!;
        const read = async () => (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!.shapes;
        const was = await read();
        type Read = { id: string; x: number; width: number; height: number; merges?: unknown };
        const inserted = await callTool(session, "insert_table", {
            at: [{ slide }],
            rows: [
                ["Instrument", "Band", "Notes"],
                ["NIRCam", "near infrared", ""],
                ["MIRI", "mid infrared", ""],
            ],
        });
        const first = inserted.table as unknown as Read;
        const on = { at: [{ slide }] as [{ slide: string }], table: first.id };
        const tableOf = (answer: object) => {
            assert.ok("table" in answer);
            return answer.table as Read;
        };

        const widened = tableOf(
            await callTool(session, "set_table_column_width", { ...on, columns: [{ column: 1, width: 250 }] }),
        );
        // The table grows by what the column gains, its left edge where it stood, as the read rounds them.
        assert.ok(Math.abs(widened.width - (first.width + 250 - first.width / 3)) < 0.05, String(widened.width));
        assert.equal(widened.x, first.x);
        const header = { from: { row: 1, column: 1 }, to: { row: 1, column: 2 } };
        assert.deepEqual(tableOf(await callTool(session, "merge_table_cells", { ...on, ...header })).merges, [
            { row: 1, column: 1, rows: 1, columns: 2 },
        ]);
        // A block cutting into a merged cell takes it whole.
        const across = { from: { row: 1, column: 3 }, to: { row: 1, column: 2 } };
        assert.deepEqual(tableOf(await callTool(session, "merge_table_cells", { ...on, ...across })).merges, [
            { row: 1, column: 1, rows: 1, columns: 3 },
        ]);
        const corner = { from: { row: 1, column: 3 }, to: { row: 1, column: 3 } };
        assert.equal(tableOf(await callTool(session, "unmerge_table_cells", { ...on, ...corner })).merges, undefined);
        await callTool(session, "patch_table_cell_properties", { ...on, rows: [1], fill: "accent2", anchor: "center" });
        await callTool(session, "patch_table_cell_borders", { ...on, edges: "outside", color: "#FF0000", width: 3 });
        const tall = tableOf(
            await callTool(session, "patch_table_row_properties", { ...on, rows: [3], height: { atLeast: 80 } }),
        );
        assert.ok(tall.height > widened.height + 40, `${tall.height} after ${widened.height}`);
        await callTool(session, "patch_table_properties", { ...on, look: { firstColumn: true } });

        // Set whole: the row's height taken off, the header row's fill too.
        const fitted = tableOf(await callTool(session, "set_table_row_properties", { ...on, rows: [3] }));
        assert.ok(fitted.height < tall.height - 40, `${fitted.height} after ${tall.height}`);
        await callTool(session, "set_table_cell_properties", { ...on, rows: [1] });
        await callTool(session, "set_table_properties", { ...on, look: { firstRow: true } });
        const texts = (answer: object) =>
            (tableOf(answer) as unknown as { cells: { blocks: { text: string }[] }[][] }).cells.map((row) =>
                row.map(({ blocks }) => blocks.map(({ text }) => text).join("\n")),
            );
        const filled = texts({ table: tall });
        const cleared = texts(await callTool(session, "clear_table_cell_text", { ...on, rows: [1] }));
        assert.deepEqual(
            cleared[0],
            filled[0]!.map(() => ""),
        );
        const copied = texts(
            await callTool(session, "replace_table_cells", {
                ...on,
                to: { row: 1, column: 1 },
                source: { ...on, from: { row: 2, column: 1 }, to: { row: 2, column: 2 } },
            }),
        );
        assert.deepEqual(copied[0]!.slice(0, 2), filled[1]!.slice(0, 2));
        const replaced = texts(await callTool(session, "update_table_row", { ...on, row: 3, source: 2 }));
        assert.deepEqual(replaced[2], filled[1]);

        for (let i = 0; i < 16; i++) await callTool(session, "undo", {});
        assert.deepEqual(await read(), was);
    });
});
