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

import type { ShapeNode, Table, UDocCommand } from "@docmentis/udoc-wasm";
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
