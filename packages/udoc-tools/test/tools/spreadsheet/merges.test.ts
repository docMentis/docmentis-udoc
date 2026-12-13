/**
 * `merge_sheet_cells` and `unmerge_sheet_cells` in a workbook: a merge over the block, or
 * one a row with `across`, each merge the block meets taken away whole, the
 * cells but each merge's top-left one emptied, and with `center` the block
 * centered, all one undo step, the merges first; a merge the engine refuses
 * leaving every cell as it was; an unmerge taking away the merges the block
 * meets; blocks that aren't, a sheet there isn't and a chartsheet refused; and,
 * live, the demo's sample workbook.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { GridCellContentPlain, UDocCommand, WasmSession, WorksheetCommand } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { callTool } from "../../../src/call.ts";
import { areaOf, columnName, placeOf } from "../../../src/tools/spreadsheet/a1.ts";
import { live, withSample } from "../../live.ts";
import { VERSION } from "../../model.ts";

/** The engine's id for a cell, as the stand-in gives it: its A1 row number and column letters. */
function ref(address: string): { row: string; column: string } {
    const place = placeOf(address)!;
    return { row: String(place.row), column: columnName(place.column) };
}

/** A merge over `range`, as the engine names it, by its corners' ids. */
function mergeOf(range: string) {
    const [first, last = first] = range.split(":") as [string, string?];
    const [a, b] = [ref(first), ref(last)];
    return { firstRow: a.row, firstCol: a.column, lastRow: b.row, lastCol: b.column };
}

/**
 * A stand-in workbook whose sheet `Sales` holds `cells` by A1 address and the
 * merges `merged`, every cell in its one format, `f0`, with a chartsheet,
 * `Chart`; its `execute` keeping each command, carrying out its merges, and
 * refusing a merge where `refuses` says so.
 */
function workbook(
    cells: Record<string, string>,
    merged: string[],
    refuses = false,
): { session: WasmSession; executed: WorksheetCommand[]; steps: number } {
    const executed: WorksheetCommand[] = [];
    const merges = merged.map(mergeOf);
    const state = { session: undefined as unknown as WasmSession, executed, steps: 0 };
    const execute = (command: UDocCommand) => {
        const edit = (command as { spreadsheet: { editWorksheet: { command: WorksheetCommand } } }).spreadsheet
            .editWorksheet.command;
        if ("setCellMerges" in edit) {
            if (refuses) throw new UDocError("invalidRequest", "cannot merge part of an array formula");
            for (const { anchor, range } of edit.setCellMerges.merges) {
                const at = merges.findIndex(
                    ({ firstRow, firstCol }) => firstRow === anchor.row && firstCol === anchor.column,
                );
                if (at >= 0) merges.splice(at, 1);
                if (range) merges.push(range);
            }
        }
        executed.push(edit);
    };
    state.session = {
        docType: () => "spreadsheet",
        frontier: () => VERSION,
        execute,
        beginUndoGroup: () => void state.steps++,
        endUndoGroup: () => {},
        mintId: () => "m1",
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
                styles: {
                    dump: () => ({
                        numberFormats: {},
                        fonts: {},
                        fills: {},
                        borders: {},
                        cellFormats: { f0: { apply: {}, quotePrefix: false, pivotButton: false } },
                    }),
                },
                sheet: (id: string) => ({
                    cellRef: (address: string) => (id === "s1" ? ref(address) : undefined),
                    cellAddress: ({ row, column }: { row: string; column: string }) => `${column}${row}`,
                    cellFormat: () => "f0",
                    merges: () => merges.map((merge) => ({ ...merge })),
                }),
            },
            cellContent: (range: string) => {
                const area = areaOf(/!(.*)$/u.exec(range)![1]!)!;
                return Array.from({ length: area.bottom - area.top + 1 }, (_, r) =>
                    Array.from({ length: area.right - area.left + 1 }, (_, c): GridCellContentPlain => {
                        const text = cells[`${columnName(area.left + c)}${area.top + r}`] ?? "";
                        return { value: text || null, text, formula: null };
                    }),
                );
            },
        },
    } as unknown as WasmSession;
    return state;
}

/** `address` emptied, as a merge's `SetCellContent` writes it. */
function emptied(address: string) {
    return { cell: ref(address), content: { value: "empty" } };
}

test("a block is merged into one, its other cells emptied, the merges it meets taken away whole", async () => {
    const state = workbook({ B2: "Region", C2: "x", D3: "y", F1: "kept" }, ["A3:B4", "B2:C2", "F1:F3"]);
    assert.deepEqual(await callTool(state.session, "merge_sheet_cells", { sheet: "Sales", range: "b2:d3" }), {
        sheet: "Sales",
        merged: ["B2:D3"],
        emptied: 2,
        version: VERSION,
    });
    // A3:B4, meeting the block at B3, is taken away whole; B2:C2's merge, at
    // the new one's top-left cell, becomes it; F1:F3 isn't met.
    assert.deepEqual(state.executed, [
        {
            setCellMerges: {
                merges: [
                    { anchor: ref("A3"), range: null },
                    { anchor: ref("B2"), range: mergeOf("B2:D3") },
                ],
            },
        },
        { setCellContent: { cells: [emptied("C2"), emptied("D3")] } },
    ]);
    assert.equal(state.steps, 1);
});

test("with `across` each row is merged on its own, and with `center` the block is centered", async () => {
    const state = workbook({ B5: "a", C5: "b", C6: "c" }, []);
    assert.deepEqual(
        await callTool(state.session, "merge_sheet_cells", {
            sheet: "Sales",
            range: "B5:C6",
            across: true,
            center: true,
        }),
        { sheet: "Sales", merged: ["B5:C5", "B6:C6"], emptied: 2, version: VERSION },
    );
    const centered = {
        apply: { alignment: true },
        alignment: { horizontal: "center" },
        quotePrefix: false,
        pivotButton: false,
    };
    assert.deepEqual(state.executed, [
        {
            setCellMerges: {
                merges: [
                    { anchor: ref("B5"), range: mergeOf("B5:C5") },
                    { anchor: ref("B6"), range: mergeOf("B6:C6") },
                ],
            },
        },
        { setCellContent: { cells: [emptied("C5"), emptied("C6")] } },
        {
            setCellFormats: {
                styles: { cellFormats: [["m1", centered]] },
                cells: ["B5", "C5", "B6", "C6"].map((address) => ({ cell: ref(address), format: "m1" })),
            },
        },
    ]);
    // A single column across is one cell a row: nothing to merge.
    const one = workbook({}, []);
    assert.deepEqual(
        await callTool(one.session, "merge_sheet_cells", { sheet: "Sales", range: "B1:B4", across: true }),
        {
            sheet: "Sales",
            merged: [],
            emptied: 0,
            version: VERSION,
        },
    );
    assert.deepEqual(one.executed, []);
});

test("a merge the engine refuses leaves every cell as it was", async () => {
    const state = workbook({ B2: "a", C2: "b" }, [], true);
    await assert.rejects(callTool(state.session, "merge_sheet_cells", { sheet: "Sales", range: "B2:C2" }), {
        code: "invalidRequest",
        message: "cannot merge part of an array formula",
    });
    assert.deepEqual(state.executed, []);
});

test("an unmerge takes away each merge the block meets, whole, and nothing where it meets none", async () => {
    const state = workbook({}, ["A1:C1", "E1:E3", "H1:H2"]);
    assert.deepEqual(await callTool(state.session, "unmerge_sheet_cells", { sheet: "Sales", range: "B1:F1" }), {
        sheet: "Sales",
        merged: [],
        version: VERSION,
    });
    await callTool(state.session, "unmerge_sheet_cells", { sheet: "Sales", range: "J1:K9" });
    assert.deepEqual(state.executed, [
        {
            setCellMerges: {
                merges: [
                    { anchor: ref("A1"), range: null },
                    { anchor: ref("E1"), range: null },
                ],
            },
        },
    ]);
});

test("blocks that aren't, whole rows or columns, a sheet there isn't and a chartsheet are refused", async () => {
    const state = workbook({}, []);
    for (const [tool, range, message] of [
        [
            "merge_sheet_cells",
            "A:A",
            "`A:A` is whole rows or columns, which aren't merged yet: give the block of cells they hold, such as `C2:C40`.",
        ],
        [
            "unmerge_sheet_cells",
            "2:3",
            "`2:3` is whole rows or columns, which aren't unmerged yet: give the block of cells they hold, such as `C2:C40`.",
        ],
        ["merge_sheet_cells", "A1:Z1000", "`A1:Z1000` is 26,000 cells: merge at most 10,000 a call."],
        [
            "merge_sheet_cells",
            "Sales!A1:B2",
            "`Sales!A1:B2` isn't a block of cells in A1: give `B3:F40` or `B3`, without the sheet's name.",
        ],
    ] as const) {
        await assert.rejects(callTool(state.session, tool, { sheet: "Sales", range }), { code: "bad_range", message });
    }
    await assert.rejects(callTool(state.session, "merge_sheet_cells", { sheet: "Nope", range: "A1:B1" }), {
        code: "no_sheet",
    });
    await assert.rejects(callTool(state.session, "unmerge_sheet_cells", { sheet: "Chart", range: "A1:B1" }), {
        code: "no_cells",
    });
    assert.deepEqual(state.executed, []);
});

test("live: the sample workbook's cells merged, across and centered, unmerged, and undone", live, async () => {
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
        const sheet = "6-Month Schedule";
        // Past the used range, A1:Z27.
        await callTool(session, "set_sheet_cell_content", {
            sheet,
            at: "AB1",
            rows: [
                ["Total", "x", "y"],
                ["a", "b"],
                ["c", "d"],
            ],
        });
        const merged = await callTool(session, "merge_sheet_cells", { sheet, range: "AB1:AD1", center: true });
        assert.deepEqual(merged, { sheet, merged: ["AB1:AD1"], emptied: 2, version: session.frontier() });
        const read = await callTool(session, "read_sheet_cells", { sheet, range: "AB1:AD1" });
        // The others emptied: read_sheet_cells leaves off a row's empty cells at its end.
        assert.deepEqual(read.rows[0]?.cells, ["Total"]);
        const looks = await callTool(session, "read_sheet_cell_properties", { sheet, range: "AB1:AD1" });
        assert.deepEqual(looks.merged, ["AB1:AD1"]);
        assert.ok(looks.formats.every(({ alignment }) => alignment.horizontal === "center"));
        const across = await callTool(session, "merge_sheet_cells", { sheet, range: "AB2:AC3", across: true });
        assert.ok("merged" in across);
        assert.deepEqual(across.merged, ["AB2:AC2", "AB3:AC3"]);
        // An unmerge leaves the top-left cell what the merge showed.
        const unmerged = await callTool(session, "unmerge_sheet_cells", { sheet, range: "AC1:AC3" });
        assert.ok("merged" in unmerged);
        assert.deepEqual(unmerged.merged, []);
        assert.deepEqual(
            (await callTool(session, "read_sheet_cells", { sheet, range: "AB1:AB3" })).rows.map(({ cells }) => cells),
            [["Total"], ["a"], ["c"]],
        );
        // Each is one step to undo.
        await callTool(session, "undo", {});
        assert.deepEqual((await callTool(session, "read_sheet_cell_properties", { sheet, range: "AB1:AD3" })).merged, [
            "AB1:AD1",
            "AB2:AC2",
            "AB3:AC3",
        ]);
    });
});
