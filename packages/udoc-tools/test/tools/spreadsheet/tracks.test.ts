/**
 * `create_sheet_rows`, `create_sheet_columns`, `delete_sheet_rows` and `delete_sheet_columns` in a
 * workbook: each one command on the rows or columns given, by their ids, an
 * insert's new rows or columns like those before them, the first's at the
 * sheet's edge; answered with the sheet's used range; rows or columns past
 * the sheet, a sheet there isn't and a chartsheet refused, nothing done; and,
 * live, the demo's sample workbook: formulas following the cells they read,
 * a deleted cell's reader showing #REF!, an undo. `resize_sheet_columns` and
 * `resize_sheet_rows`: one command on the positions given, a width in points,
 * a row's height exact or none of its own, answered with the sizes as the
 * layout gives them after; and, live, a row with none fitting its wrapped
 * text on a new sheet, and held to the default on one holding every row to it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocCommand, WasmSession, WorksheetCommand } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { columnName, placeOf } from "../../../src/tools/spreadsheet/a1.ts";
import { live, withSample } from "../../live.ts";
import { VERSION } from "../../model.ts";

/**
 * A stand-in workbook whose sheet `Sales` is used over `used`, with a
 * chartsheet, `Chart`, its `execute` keeping each command. The engine's ids
 * for a row and a column are its A1 number and letters.
 */
function workbook(used: string | undefined): { session: WasmSession; executed: UDocCommand[] } {
    const executed: UDocCommand[] = [];
    const session = {
        docType: () => "spreadsheet",
        frontier: () => VERSION,
        execute: (command: UDocCommand) => void executed.push(command),
        spreadsheet: {
            model: {
                root: {
                    sheetList: () => ({
                        sheets: [
                            { id: "s1", name: "Sales" },
                            { id: "c1", name: "Chart" },
                        ],
                    }),
                },
                sheet: (id: string) => ({
                    cellRef: (address: string) => {
                        if (id !== "s1") return undefined;
                        const place = placeOf(address)!;
                        return { row: String(place.row), column: columnName(place.column) };
                    },
                    usedRange: () => used,
                }),
            },
        },
    } as unknown as WasmSession;
    return { session, executed };
}

/** `command` on sheet `s1`, as the stand-in keeps it. */
function onSales(command: object): UDocCommand {
    return { spreadsheet: { editWorksheet: { sheet: "s1", command } } } as UDocCommand;
}

test("rows and columns are inserted like those before them, as one command, by id", async () => {
    const { session, executed } = workbook("A1:D9");
    assert.deepEqual(await callTool(session, "create_sheet_rows", { sheet: "Sales", row: 3, count: 2 }), {
        sheet: "Sales",
        usedRange: "A1:D9",
        version: VERSION,
    });
    // At the sheet's edge, like the first.
    await callTool(session, "create_sheet_rows", { sheet: "Sales", row: 1 });
    await callTool(session, "create_sheet_columns", { sheet: "Sales", column: "c", count: 3 });
    await callTool(session, "create_sheet_columns", { sheet: "Sales", column: "A" });
    assert.deepEqual(executed, [
        onSales({ createRows: { before: "3", count: 2, like: "2" } }),
        onSales({ createRows: { before: "1", count: 1, like: "1" } }),
        onSales({ createColumns: { before: "C", count: 3, like: "B" } }),
        onSales({ createColumns: { before: "A", count: 1, like: "A" } }),
    ]);
});

test("rows and columns are deleted from the one given, as one command, by id", async () => {
    const { session, executed } = workbook(undefined);
    // A sheet left with nothing in it has no used range.
    assert.deepEqual(await callTool(session, "delete_sheet_rows", { sheet: "Sales", row: 3, count: 2 }), {
        sheet: "Sales",
        version: VERSION,
    });
    await callTool(session, "delete_sheet_columns", { sheet: "Sales", column: "B" });
    assert.deepEqual(executed, [
        onSales({ deleteRows: { first: "3", last: "4" } }),
        onSales({ deleteColumns: { first: "B", last: "B" } }),
    ]);
});

test("rows or columns past the sheet, a sheet there isn't and a chartsheet are refused", async () => {
    const { session, executed } = workbook("A1:D9");
    await assert.rejects(callTool(session, "delete_sheet_rows", { sheet: "Sales", row: 1_048_570, count: 10 }), {
        code: "bad_range",
        message: "Rows 1048570 to 1048579 run past the sheet's last row, 1048576.",
    });
    await assert.rejects(callTool(session, "create_sheet_columns", { sheet: "Sales", column: "XFC", count: 3 }), {
        code: "bad_range",
        message: "Columns XFC to XFE run past the sheet's last column, XFD.",
    });
    await assert.rejects(callTool(session, "delete_sheet_columns", { sheet: "Sales", column: "ZZZ" }), {
        code: "bad_range",
        message: "The sheet has no column ZZZ: its last column is XFD.",
    });
    await assert.rejects(callTool(session, "create_sheet_rows", { sheet: "Nope", row: 1 }), { code: "no_sheet" });
    await assert.rejects(callTool(session, "delete_sheet_rows", { sheet: "Chart", row: 1 }), { code: "no_cells" });
    // Not a row, a column's letters or a count the schema takes.
    for (const [tool, input] of [
        ["create_sheet_rows", { sheet: "Sales", row: 0 }],
        ["create_sheet_rows", { sheet: "Sales", row: 3, count: 1_001 }],
        ["create_sheet_columns", { sheet: "Sales", column: "C3" }],
        ["delete_sheet_columns", { sheet: "Sales", column: "C", count: 0 }],
    ] as const) {
        await assert.rejects(callTool(session, tool, input), { code: "invalidRequest" }, tool);
    }
    assert.deepEqual(executed, []);
});

test("live: the sample workbook's rows and columns inserted and deleted, formulas following", live, async () => {
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
        const sheet = "6-Month Schedule";
        const read = async (range: string) =>
            (await callTool(session, "read_sheet_cells", { sheet, range })).rows.map(({ row, cells, formulas }) => [
                row,
                cells,
                formulas,
            ]);
        // Past the used range, A1:Z27, in column AB.
        await callTool(session, "set_sheet_cell_content", {
            sheet,
            at: "AB1",
            rows: [["1"], ["2"], ["3"], ["=SUM(AB1:AB3)"]],
        });
        const inserted = await callTool(session, "create_sheet_rows", { sheet, row: 2 });
        assert.equal(inserted.usedRange, "A1:AB28");
        // The sum reads the cells it read, moved down.
        assert.deepEqual(await read("AB1:AB5"), [
            [1, ["1"], undefined],
            [3, ["2"], undefined],
            [4, ["3"], undefined],
            [5, ["6"], { AB: "=SUM(AB1:AB4)" }],
        ]);
        await callTool(session, "delete_sheet_rows", { sheet, row: 3 });
        assert.deepEqual(await read("AB1:AB4"), [
            [1, ["1"], undefined],
            [3, ["3"], undefined],
            [4, ["4"], { AB: "=SUM(AB1:AB3)" }],
        ]);
        await callTool(session, "create_sheet_columns", { sheet, column: "AB", count: 2 });
        assert.deepEqual(await read("AD4"), [[4, ["4"], { AD: "=SUM(AD1:AD3)" }]]);
        // A formula reading a column deleted shows #REF!.
        await callTool(session, "set_sheet_cell_content", { sheet, at: "AE1", rows: [["=AD1*10"]] });
        await callTool(session, "delete_sheet_columns", { sheet, column: "AD" });
        assert.deepEqual(await read("AD1"), [[1, ["#REF!"], { AD: "=#REF!*10" }]]);
        // Each is one step to undo.
        await callTool(session, "undo", {});
        assert.deepEqual(await read("AE1"), [[1, ["10"], { AE: "=AD1*10" }]]);
    });
});

/**
 * A stand-in sheet `Sales` whose columns lay out 64 points wide and rows 15
 * tall but those a resize sets, laid out where `laidOut` says so, and a
 * chartsheet, `Chart`; its `execute` keeping each command.
 */
function sheetSized(laidOut = true): { session: WasmSession; executed: UDocCommand[] } {
    const executed: UDocCommand[] = [];
    const widths = new Map<number, number>();
    const heights = new Map<number, number>();
    const offset = (sizes: Map<number, number>, size: number) => (index: number) =>
        laidOut
            ? Array.from({ length: index }, (_, at) => sizes.get(at) ?? size).reduce((sum, it) => sum + it, 0)
            : undefined;
    const execute = (command: UDocCommand) => {
        executed.push(command);
        const edit = (command as { spreadsheet: { editWorksheet: { command: WorksheetCommand } } }).spreadsheet
            .editWorksheet.command;
        const lay = (sizes: Map<number, number>, first: number, last: number, size: number | undefined) => {
            for (let at = first; at <= last; at++) {
                if (size === undefined) sizes.delete(at);
                else sizes.set(at, size);
            }
        };
        if ("resizeColumns" in edit) {
            const { first, last, width } = edit.resizeColumns;
            lay(widths, first, last, width && "points" in width ? width.points : undefined);
        }
        if ("resizeRows" in edit) {
            const { first, last, height } = edit.resizeRows;
            lay(heights, first, last, height && "exact" in height ? height.exact : undefined);
        }
    };
    const session = {
        docType: () => "spreadsheet",
        frontier: () => VERSION,
        execute,
        spreadsheet: {
            model: {
                root: {
                    sheetList: () => ({
                        sheets: [
                            { id: "s1", name: "Sales" },
                            { id: "c1", name: "Chart" },
                        ],
                    }),
                },
                sheet: (id: string) => ({ cellRef: (address: string) => (id === "s1" ? placeOf(address) : undefined) }),
            },
            layout: {
                plane: (plane: number) => {
                    assert.equal(plane, 0);
                    return {
                        update: () => {},
                        grid: { columns: { offset: offset(widths, 64) }, rows: { offset: offset(heights, 15) } },
                    };
                },
            },
        },
    } as unknown as WasmSession;
    return { session, executed };
}

test("columns' width and rows' height are set at their positions, as one command, answered as laid out", async () => {
    const { session, executed } = sheetSized();
    assert.deepEqual(
        await callTool(session, "resize_sheet_columns", { sheet: "Sales", column: "b", count: 2, width: 100 }),
        {
            sheet: "Sales",
            columns: [{ columns: "B:C", width: 100 }],
            version: VERSION,
        },
    );
    assert.deepEqual(await callTool(session, "resize_sheet_columns", { sheet: "Sales", column: "B", width: null }), {
        sheet: "Sales",
        columns: [{ columns: "B:B", width: 64 }],
        version: VERSION,
    });
    assert.deepEqual(await callTool(session, "resize_sheet_rows", { sheet: "Sales", row: 3, count: 2, height: 40 }), {
        sheet: "Sales",
        rows: [{ rows: "3:4", height: 40 }],
        version: VERSION,
    });
    await callTool(session, "resize_sheet_rows", { sheet: "Sales", row: 4, height: null });
    assert.deepEqual(executed, [
        onSales({ resizeColumns: { first: 1, last: 2, width: { points: 100 } } }),
        onSales({ resizeColumns: { first: 1, last: 1, width: null } }),
        onSales({ resizeRows: { first: 2, last: 3, height: { exact: 40 } } }),
        onSales({ resizeRows: { first: 3, last: 3, height: null } }),
    ]);
});

test("sizes past the sheet, out of Excel's bounds, a sheet there isn't and a chartsheet are refused", async () => {
    const { session, executed } = sheetSized();
    await assert.rejects(
        callTool(session, "resize_sheet_columns", { sheet: "Sales", column: "XFD", count: 2, width: 9 }),
        {
            code: "bad_range",
            message: "Columns XFD to XFE run past the sheet's last column, XFD.",
        },
    );
    await assert.rejects(callTool(session, "resize_sheet_rows", { sheet: "Nope", row: 1, height: 9 }), {
        code: "no_sheet",
    });
    await assert.rejects(callTool(session, "resize_sheet_rows", { sheet: "Chart", row: 1, height: 9 }), {
        code: "no_cells",
    });
    for (const [tool, input] of [
        ["resize_sheet_columns", { sheet: "Sales", column: "C", width: 0 }],
        ["resize_sheet_columns", { sheet: "Sales", column: "C", count: 1_001, width: 9 }],
        ["resize_sheet_columns", { sheet: "Sales", column: "C" }],
        ["resize_sheet_rows", { sheet: "Sales", row: 1, height: 410 }],
        ["resize_sheet_rows", { sheet: "Sales", row: 0, height: 9 }],
    ] as const) {
        await assert.rejects(
            callTool(session, tool, input as never),
            { code: "invalidRequest" },
            JSON.stringify(input),
        );
    }
    assert.deepEqual(executed, []);
});

test("a size set on a sheet not yet laid out says the edit is made", async () => {
    const { session, executed } = sheetSized(false);
    await assert.rejects(callTool(session, "resize_sheet_rows", { sheet: "Sales", row: 2, height: 30 }), {
        code: "layout_not_ready",
        message:
            "The edit is made, but the sheet isn't laid out yet. Don't make it again: read what it changed with " +
            "read_sheet_cell_properties in a moment.",
    });
    assert.equal(executed.length, 1);
});

test("live: the sample workbook's columns widened and rows sized, one fitting its wrapped text", live, async () => {
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
        const sheet = "6-Month Schedule";
        const tracks = async (range: string) => {
            const { columns, rows } = await callTool(session, "read_sheet_cell_properties", { sheet, range });
            return { columns, rows };
        };
        const widened = await callTool(session, "resize_sheet_columns", { sheet, column: "B", count: 2, width: 100 });
        assert.deepEqual(widened.columns, [{ columns: "B:C", width: 100 }]);
        // Within a point, as the sheet stores widths.
        const [{ width: near }] = (await callTool(session, "resize_sheet_columns", { sheet, column: "D", width: 37.5 }))
            .columns as unknown as [{ width: number }];
        assert.ok(Math.abs(near - 37.5) <= 1, String(near));
        assert.deepEqual((await tracks("B1:D1")).columns, [
            { columns: "B:C", width: 100 },
            { columns: "D:D", width: near },
        ]);
        // A row of its own height keeps it. With none, on this sheet, which
        // holds every row to one default height while none has its own, a
        // row takes that height, its wrapped text cut short.
        const wrapped = async (on: string, at: string) => {
            await callTool(session, "set_sheet_cell_content", {
                sheet: on,
                at,
                rows: [["one two three four five six seven eight"]],
            });
            await callTool(session, "patch_sheet_cell_properties", {
                sheet: on,
                range: at,
                alignment: { wrapText: true },
            });
        };
        await wrapped(sheet, "AB30");
        assert.deepEqual((await callTool(session, "resize_sheet_rows", { sheet, row: 30, height: 18 })).rows, [
            { rows: "30:30", height: 18 },
        ]);
        assert.deepEqual((await callTool(session, "resize_sheet_rows", { sheet, row: 30, height: null })).rows, [
            { rows: "30:30", height: 20 },
        ]);
        // On a new sheet, a row with none of its own fits its wrapped lines.
        await callTool(session, "create_worksheet", { name: "Notes" });
        await wrapped("Notes", "A1");
        const { text } = await callTool(session, "read_sheet_cell_properties", { sheet: "Notes", range: "A1" });
        const lines = text?.["A1"]?.lines ?? 1;
        await callTool(session, "resize_sheet_rows", { sheet: "Notes", row: 1, height: 18 });
        const [{ height: fitted }] = (
            await callTool(session, "resize_sheet_rows", { sheet: "Notes", row: 1, height: null })
        ).rows as unknown as [{ height: number }];
        const [{ height: line }] = (
            await callTool(session, "read_sheet_cell_properties", { sheet: "Notes", range: "A2" })
        ).rows as unknown as [{ height: number }];
        assert.ok(lines > 1 && fitted >= line * lines, `${lines} lines in ${fitted}pt, a line ${line}pt`);
        // Each is one step to undo.
        await callTool(session, "undo", {});
        const { rows: undone } = await callTool(session, "read_sheet_cell_properties", { sheet: "Notes", range: "A1" });
        assert.deepEqual(undone, [{ rows: "1:1", height: 18 }]);
    });
});
