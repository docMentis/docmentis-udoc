/**
 * The table tools: `set_table_cells` rewrites each cell given, the last text
 * given a cell, as one step; `add_table_rows` and `add_table_columns` select
 * the cell beside where they go and add them as the editor's buttons do, what
 * was selected selected again after; `delete_table_rows` and
 * `delete_table_columns` delete each once, never the whole table; cells,
 * tables and slides there aren't are refused before anything is edited; and,
 * live, a table inserted in the demo's sample presentation filled, grown,
 * shrunk, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocCommand, UDocSelection } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { executing, shape, slidesSession, tableFrame } from "../../model.ts";

const CELLS = [
    ["Name", "Role"],
    ["Ada", "Lead"],
];

/** A stand-in slide `s1` holding table `tbl`, rows `r0`, `r1` and columns `c0`, `c1`, beside a text box. */
function slideOf(selection?: UDocSelection) {
    const shapes = [tableFrame("tbl", "Table 1", CELLS), shape("box", "TextBox 1", { text: ["Hi"] })];
    return executing(slidesSession([{ id: "s1", shapes }]), undefined, selection);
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
    assert.deepEqual(await callTool(session, "set_table_cells", { slide: "s1", shape: "tbl", cells }), {
        table: CELLS,
    });
    assert.deepEqual(tableEdits(commands), [
        { id: "tbl", command: { editCellText: { cell: { row: "r1", column: "c1" }, command: rewrite(4, "Host") } } },
        { id: "tbl", command: { editCellText: { cell: { row: "r0", column: "c0" }, command: rewrite(4, "Who") } } },
    ]);
    assert.equal(steps.length, 1);
});

test("rows and columns are added beside the cell where they go, selected, and the selection kept", async () => {
    const before: UDocSelection = { presentation: { slides: { ids: ["s1"] } } };
    const { session, selected } = slideOf(before);
    await callTool(session, "add_table_rows", { slide: "s1", shape: "tbl" });
    await callTool(session, "add_table_rows", { slide: "s1", shape: "tbl", at: 1, count: 2 });
    await callTool(session, "add_table_rows", { slide: "s1", shape: "tbl", at: 9 });
    await callTool(session, "add_table_columns", { slide: "s1", shape: "tbl", at: 2 });
    await callTool(session, "add_table_columns", { slide: "s1", shape: "tbl", at: 3, count: 3 });
    const cell = (row: string, column: string) => ({
        presentation: {
            shapes: {
                container: { slide: "s1" },
                selection: {
                    shapeTable: ["tbl", { cells: { table: "table", anchor: { row, column }, focus: { row, column } } }],
                },
            },
        },
    });
    const on = (edit: unknown) => ({ presentation: { common: { table: edit } } });
    assert.deepEqual(selected, [
        { selection: cell("r1", "c0"), edit: on({ createRows: { before: false, count: 1 } }) },
        { selection: cell("r0", "c0"), edit: on({ createRows: { before: true, count: 2 } }) },
        { selection: cell("r1", "c0"), edit: on({ createRows: { before: false, count: 1 } }) },
        { selection: cell("r0", "c1"), edit: on({ createColumns: { before: true, count: 1 } }) },
        { selection: cell("r0", "c1"), edit: on({ createColumns: { before: false, count: 3 } }) },
    ]);
    assert.deepEqual(session.selection(), before);

    // With nothing selected before, nothing is after.
    const none = slideOf();
    await callTool(none.session, "add_table_rows", { slide: "s1", shape: "tbl" });
    assert.equal(none.session.selection(), undefined);
});

test("rows and columns are deleted each once, never every one", async () => {
    const { session, commands } = slideOf();
    await callTool(session, "delete_table_rows", { slide: "s1", shape: "tbl", rows: [2, 2] });
    await callTool(session, "delete_table_columns", { slide: "s1", shape: "tbl", columns: [1] });
    assert.deepEqual(tableEdits(commands), [
        { id: "tbl", command: { deleteRows: { rows: ["r1"] } } },
        { id: "tbl", command: { deleteColumns: { columns: ["c0"] } } },
    ]);
});

test("a cell, a table or a slide there isn't is refused, and nothing is edited", async () => {
    const { session, commands, selected } = slideOf();
    const refused = async (call: Promise<unknown>, code: string, message: string) => {
        await assert.rejects(call, (error: unknown) => {
            assert.ok(error instanceof ToolError);
            assert.equal(error.code, code);
            assert.match(error.message, new RegExp(message, "u"));
            return true;
        });
    };
    const cell = (row: number, column: number) => ({ row, column, text: "x" });
    await refused(
        callTool(session, "set_table_cells", { slide: "s1", shape: "tbl", cells: [cell(1, 1), cell(3, 1)] }),
        "no_cell",
        "^Table tbl has 2 rows: no row 3\\.$",
    );
    await refused(
        callTool(session, "set_table_cells", { slide: "s1", shape: "tbl", cells: [cell(1, 5)] }),
        "no_cell",
        "has 2 columns: no column 5",
    );
    await refused(
        callTool(session, "delete_table_rows", { slide: "s1", shape: "tbl", rows: [1, 2] }),
        "whole_table",
        "every row",
    );
    await refused(
        callTool(session, "delete_table_columns", { slide: "s1", shape: "tbl", columns: [2, 1, 2] }),
        "whole_table",
        "every column",
    );
    await refused(
        callTool(session, "delete_table_columns", { slide: "s1", shape: "tbl", columns: [4] }),
        "no_cell",
        "no column 4",
    );
    await refused(
        callTool(session, "add_table_rows", { slide: "s1", shape: "box" }),
        "no_table",
        "^Shape box isn't a table",
    );
    await refused(callTool(session, "add_table_columns", { slide: "s1", shape: "x" }), "no_shape", "id x");
    await refused(callTool(session, "delete_table_rows", { slide: "s9", shape: "tbl", rows: [1] }), "no_slide", "`s9`");
    assert.deepEqual(commands, []);
    assert.deepEqual(selected, []);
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
        const inserted = (await table())!;
        const shape = inserted.id;

        const cells = [
            { row: 1, column: 1, text: "Instrument" },
            { row: 1, column: 2, text: "Band" },
            { row: 2, column: 1, text: "NIRCam" },
            { row: 2, column: 2, text: "0.6–5 µm\nnear infrared" },
        ];
        assert.deepEqual(await callTool(session, "set_table_cells", { slide, shape, cells }), {
            table: [
                ["Instrument", "Band", ""],
                ["NIRCam", "0.6–5 µm\nnear infrared", ""],
            ],
        });
        await callTool(session, "add_table_rows", { slide, shape, at: 2, count: 2 });
        assert.deepEqual((await callTool(session, "add_table_columns", { slide, shape, at: 1 })).table, [
            ["", "Instrument", "Band", ""],
            ["", "", "", ""],
            ["", "", "", ""],
            ["", "NIRCam", "0.6–5 µm\nnear infrared", ""],
        ]);
        const grown = (await table())!;
        assert.ok(grown.width! > inserted.width! && grown.height! > inserted.height!);
        assert.deepEqual(session.selection(), unselected, "nothing selected, as before");

        await callTool(session, "delete_table_rows", { slide, shape, rows: [2, 3] });
        assert.deepEqual((await callTool(session, "delete_table_columns", { slide, shape, columns: [1, 4] })).table, [
            ["Instrument", "Band"],
            ["NIRCam", "0.6–5 µm\nnear infrared"],
        ]);

        // One step each, back to the table as inserted.
        for (let i = 0; i < 5; i++) await callTool(session, "undo", {});
        assert.deepEqual((await table())!.table, [
            ["", "", ""],
            ["", "", ""],
        ]);
    });
});
