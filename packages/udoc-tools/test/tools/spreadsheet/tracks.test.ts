/**
 * `insert_rows`, `insert_columns`, `delete_rows` and `delete_columns` in a
 * workbook: each one command on the rows or columns given, by their ids, an
 * insert's new rows or columns like those before them, the first's at the
 * sheet's edge; answered with the sheet's used range; rows or columns past
 * the sheet, a sheet there isn't and a chartsheet refused, nothing done; and,
 * live, the demo's sample workbook: formulas following the cells they read,
 * a deleted cell's reader showing #REF!, an undo.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocCommand, WasmSession } from "@docmentis/udoc-wasm";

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
    assert.deepEqual(await callTool(session, "insert_rows", { sheet: "Sales", row: 3, count: 2 }), {
        sheet: "Sales",
        usedRange: "A1:D9",
        version: VERSION,
    });
    // At the sheet's edge, like the first.
    await callTool(session, "insert_rows", { sheet: "Sales", row: 1 });
    await callTool(session, "insert_columns", { sheet: "Sales", column: "c", count: 3 });
    await callTool(session, "insert_columns", { sheet: "Sales", column: "A" });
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
    assert.deepEqual(await callTool(session, "delete_rows", { sheet: "Sales", row: 3, count: 2 }), {
        sheet: "Sales",
        version: VERSION,
    });
    await callTool(session, "delete_columns", { sheet: "Sales", column: "B" });
    assert.deepEqual(executed, [
        onSales({ deleteRows: { first: "3", last: "4" } }),
        onSales({ deleteColumns: { first: "B", last: "B" } }),
    ]);
});

test("rows or columns past the sheet, a sheet there isn't and a chartsheet are refused", async () => {
    const { session, executed } = workbook("A1:D9");
    await assert.rejects(callTool(session, "delete_rows", { sheet: "Sales", row: 1_048_570, count: 10 }), {
        code: "bad_range",
        message: "Rows 1048570 to 1048579 run past the sheet's last row, 1048576.",
    });
    await assert.rejects(callTool(session, "insert_columns", { sheet: "Sales", column: "XFC", count: 3 }), {
        code: "bad_range",
        message: "Columns XFC to XFE run past the sheet's last column, XFD.",
    });
    await assert.rejects(callTool(session, "delete_columns", { sheet: "Sales", column: "ZZZ" }), {
        code: "bad_range",
        message: "The sheet has no column ZZZ: its last column is XFD.",
    });
    await assert.rejects(callTool(session, "insert_rows", { sheet: "Nope", row: 1 }), { code: "no_sheet" });
    await assert.rejects(callTool(session, "delete_rows", { sheet: "Chart", row: 1 }), { code: "no_cells" });
    // Not a row, a column's letters or a count the schema takes.
    for (const [tool, input] of [
        ["insert_rows", { sheet: "Sales", row: 0 }],
        ["insert_rows", { sheet: "Sales", row: 3, count: 1_001 }],
        ["insert_columns", { sheet: "Sales", column: "C3" }],
        ["delete_columns", { sheet: "Sales", column: "C", count: 0 }],
    ] as const) {
        await assert.rejects(callTool(session, tool, input), { code: "invalidRequest" }, tool);
    }
    assert.deepEqual(executed, []);
});

test("live: the sample workbook's rows and columns inserted and deleted, formulas following", live, async () => {
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
        const sheet = "6-Month Schedule";
        const read = async (range: string) =>
            (await callTool(session, "read_cells", { sheet, range })).rows.map(({ row, cells, formulas }) => [
                row,
                cells,
                formulas,
            ]);
        // Past the used range, A1:Z27, in column AB.
        await callTool(session, "set_cells", {
            sheet,
            at: "AB1",
            rows: [["1"], ["2"], ["3"], ["=SUM(AB1:AB3)"]],
        });
        const inserted = await callTool(session, "insert_rows", { sheet, row: 2 });
        assert.equal(inserted.usedRange, "A1:AB28");
        // The sum reads the cells it read, moved down.
        assert.deepEqual(await read("AB1:AB5"), [
            [1, ["1"], undefined],
            [3, ["2"], undefined],
            [4, ["3"], undefined],
            [5, ["6"], { AB: "=SUM(AB1:AB4)" }],
        ]);
        await callTool(session, "delete_rows", { sheet, row: 3 });
        assert.deepEqual(await read("AB1:AB4"), [
            [1, ["1"], undefined],
            [3, ["3"], undefined],
            [4, ["4"], { AB: "=SUM(AB1:AB3)" }],
        ]);
        await callTool(session, "insert_columns", { sheet, column: "AB", count: 2 });
        assert.deepEqual(await read("AD4"), [[4, ["4"], { AD: "=SUM(AD1:AD3)" }]]);
        // A formula reading a column deleted shows #REF!.
        await callTool(session, "set_cells", { sheet, at: "AE1", rows: [["=AD1*10"]] });
        await callTool(session, "delete_columns", { sheet, column: "AD" });
        assert.deepEqual(await read("AD1"), [[1, ["#REF!"], { AD: "=#REF!*10" }]]);
        // Each is one step to undo.
        await callTool(session, "undo", {});
        assert.deepEqual(await read("AE1"), [[1, ["10"], { AE: "=AD1*10" }]]);
    });
});
