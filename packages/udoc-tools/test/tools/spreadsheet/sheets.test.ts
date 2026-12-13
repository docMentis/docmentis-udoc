/**
 * `create_worksheet`, `rename_sheet`, `reorder_sheets`, `delete_sheets` and
 * `set_sheet_state` in a workbook: each one workbook command on the sheets
 * named, by their ids, each once; an add answered with its number and name,
 * a move with their numbers; a hide changing only the sheets it changes;
 * names no sheet has refused, nothing done; and, live, the demo's sample
 * workbook: a new sheet's formulas following a rename and showing #REF! for a
 * deleted sheet, Excel's refusals, an undo.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SheetEntry, UDocCommand, WasmSession, WorkbookCommand } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { VERSION } from "../../model.ts";

/**
 * A stand-in workbook holding `sheets`, its `execute` keeping each command
 * and carrying out an add, its new sheet `new`, `SheetN` where it's given no
 * name, and a move.
 */
function workbook(sheets: SheetEntry[]): { session: WasmSession; executed: WorkbookCommand[] } {
    const executed: WorkbookCommand[] = [];
    const execute = (command: UDocCommand) => {
        const edit = (command as { spreadsheet: { editWorkbook: { command: WorkbookCommand } } }).spreadsheet
            .editWorkbook.command;
        executed.push(edit);
        if ("createWorksheet" in edit) {
            const { index, name = `Sheet${sheets.length + 1}` } = edit.createWorksheet;
            sheets.splice(index, 0, { id: "new", name, state: "visible" });
            return { spreadsheet: { workbookEdited: { outcome: { sheetsInserted: { ids: ["new"] } } } } };
        }
        if ("reorderSheets" in edit) {
            const { ids, to } = edit.reorderSheets;
            const moved = ids.map((id) => sheets.find((sheet) => sheet.id === id)!);
            const rest = sheets.filter((sheet) => !ids.includes(sheet.id));
            sheets.splice(0, sheets.length, ...rest.slice(0, to), ...moved, ...rest.slice(to));
        }
        return undefined;
    };
    const session = {
        docType: () => "spreadsheet",
        frontier: () => VERSION,
        execute,
        spreadsheet: { model: { root: { sheetList: () => ({ sheets: sheets.map((sheet) => ({ ...sheet })) }) } } },
    } as unknown as WasmSession;
    return { session, executed };
}

/** Sheets `Sales`, `Costs` and `Notes`, all shown, and `Setup`, hidden so Unhide doesn't list it. */
function sales(): SheetEntry[] {
    return [
        { id: "s1", name: "Sales", state: "visible" },
        { id: "s2", name: "Costs", state: "visible" },
        { id: "s3", name: "Notes", state: "visible" },
        { id: "s4", name: "Setup", state: "veryHidden" },
    ];
}

test("a sheet is added where it's to go, as one command, and answered with its number and name", async () => {
    const { session, executed } = workbook(sales());
    assert.deepEqual(await callTool(session, "create_worksheet", { name: "Summary", at: 2 }), {
        n: 2,
        name: "Summary",
        version: VERSION,
    });
    // After the last, past it too, the engine naming it.
    const after = workbook(sales());
    assert.deepEqual(await callTool(after.session, "create_worksheet", {}), { n: 5, name: "Sheet5", version: VERSION });
    await callTool(after.session, "create_worksheet", { at: 99, name: "End" });
    assert.deepEqual(
        [...executed, ...after.executed],
        [
            { createWorksheet: { index: 1, name: "Summary" } },
            { createWorksheet: { index: 4 } },
            { createWorksheet: { index: 5, name: "End" } },
        ],
    );
});

test("sheets are renamed, moved and deleted by id, each once, as one command", async () => {
    const { session, executed } = workbook(sales());
    assert.deepEqual(await callTool(session, "rename_sheet", { sheet: "Costs", name: "Expenses" }), {
        version: VERSION,
    });
    // Its own name again is no change.
    await callTool(session, "rename_sheet", { sheet: "Sales", name: "Sales" });
    assert.deepEqual(await callTool(session, "reorder_sheets", { sheets: ["Notes", "Sales", "Notes"], to: 1 }), {
        sheets: [
            { n: 1, name: "Notes" },
            { n: 2, name: "Sales" },
        ],
        version: VERSION,
    });
    assert.deepEqual(await callTool(session, "delete_sheets", { sheets: ["Setup", "Costs"] }), {
        deleted: 2,
        version: VERSION,
    });
    assert.deepEqual(executed, [
        { renameSheet: { id: "s2", name: "Expenses" } },
        { reorderSheets: { ids: ["s3", "s1"], to: 0 } },
        { deleteSheets: { ids: ["s4", "s2"] } },
    ]);
});

test("a hide or an unhide changes only the sheets it changes, a very hidden sheet staying so on a hide", async () => {
    const { session, executed } = workbook([...sales(), { id: "s5", name: "Old", state: "hidden" }]);
    await callTool(session, "set_sheet_state", { sheets: ["Sales", "Setup", "Old"], hidden: true });
    await callTool(session, "set_sheet_state", { sheets: ["Costs", "Setup", "Old"], hidden: false });
    // Nothing to change, nothing run.
    await callTool(session, "set_sheet_state", { sheets: ["Notes"], hidden: false });
    assert.deepEqual(executed, [
        { setSheetState: { ids: ["s1"], state: "hidden" } },
        { setSheetState: { ids: ["s4", "s5"], state: "visible" } },
    ]);
});

test("tabs are colored, or their color taken off, each sheet once", async () => {
    const { session, executed } = workbook(sales());
    await callTool(session, "set_sheet_tab_color", { sheets: ["Sales", "Notes", "Sales"], color: "#C00000" });
    await callTool(session, "set_sheet_tab_color", { sheets: ["Notes"], color: "none" });
    assert.deepEqual(executed, [
        { setSheetTabColor: { ids: ["s1", "s3"], color: { value: { rgb: 0xff_c0_00_00 }, tint: 0 } } },
        { setSheetTabColor: { ids: ["s3"], color: null } },
    ]);
});

test("names no sheet has are refused, each named, nothing done", async () => {
    const { session, executed } = workbook(sales());
    await assert.rejects(callTool(session, "delete_sheets", { sheets: ["Sales", "Q1", "Q2"] }), {
        code: "no_sheet",
        message: "The workbook has no sheet named `Q1`, `Q2`: get_structure names them.",
    });
    await assert.rejects(callTool(session, "rename_sheet", { sheet: "sales", name: "Revenue" }), { code: "no_sheet" });
    await assert.rejects(callTool(session, "reorder_sheets", { sheets: ["Nope"], to: 1 }), { code: "no_sheet" });
    await assert.rejects(callTool(session, "set_sheet_state", { sheets: ["Nope"], hidden: true }), {
        code: "no_sheet",
    });
    // Not a list, a number or a name the schema takes.
    for (const [tool, input] of [
        ["delete_sheets", { sheets: [] }],
        ["reorder_sheets", { sheets: ["Sales"], to: 0 }],
        ["create_worksheet", { at: 0 }],
        ["rename_sheet", { sheet: "Sales" }],
    ] as const) {
        await assert.rejects(callTool(session, tool, input as never), { code: "invalidRequest" }, tool);
    }
    assert.deepEqual(executed, []);
});

test(
    "live: the sample workbook's sheets added, renamed, moved, hidden and deleted, formulas following",
    live,
    async () => {
        await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
            const tabs = async () =>
                (
                    (await callTool(session, "get_structure", {})) as { sheets: { name: string; hidden?: true }[] }
                ).sheets.map(({ name, hidden }) => (hidden ? `(${name})` : name));
            const summary = async () =>
                (await callTool(session, "read_sheet_cells", { sheet: "Summary" })).rows.map(({ cells, formulas }) => [
                    cells,
                    formulas,
                ]);
            assert.deepEqual(await tabs(), ["6-Month Schedule"]);
            assert.deepEqual(await callTool(session, "create_worksheet", { name: "Summary" }), {
                n: 2,
                name: "Summary",
                version: session.frontier(),
            });
            assert.equal((await callTool(session, "create_worksheet", { at: 1 })).name, "Sheet1");
            await callTool(session, "set_sheet_cell_content", {
                sheet: "Summary",
                at: "A1",
                rows: [["=COUNTA('6-Month Schedule'!A1:Z27)", "=SUM('6-Month Schedule'!A1:Z27)"]],
            });
            const [[read]] = (await summary()) as [[[string, string]]];
            assert.ok(Number(read[0]) > 0);
            // A formula naming a sheet renamed names it by its new name.
            await callTool(session, "rename_sheet", { sheet: "6-Month Schedule", name: "Schedule" });
            const renamed = { A: "=COUNTA(Schedule!A1:Z27)", B: "=SUM(Schedule!A1:Z27)" };
            assert.deepEqual(await summary(), [[read, renamed]]);
            await callTool(session, "reorder_sheets", { sheets: ["Summary"], to: 1 });
            await callTool(session, "set_sheet_state", { sheets: ["Sheet1"], hidden: true });
            assert.deepEqual(await tabs(), ["Summary", "(Sheet1)", "Schedule"]);
            // Excel's refusals, from the engine: a name breaking its rules, one
            // taken in another case, and no sheet left to show.
            for (const [tool, input, message] of [
                ["rename_sheet", { sheet: "Summary", name: "Q1/Q2" }, /can't hold/u],
                ["create_worksheet", { name: "schedule" }, /already named/u],
                ["set_sheet_state", { sheets: ["Summary", "Schedule"], hidden: true }, /at least one visible/u],
                ["delete_sheets", { sheets: ["Summary", "Schedule"] }, /at least one visible/u],
            ] as const) {
                await assert.rejects(
                    callTool(session, tool, input as never),
                    { code: "invalidRequest", message },
                    tool,
                );
            }
            // A formula reading a deleted sheet shows #REF!.
            assert.deepEqual((await callTool(session, "delete_sheets", { sheets: ["Schedule"] })).deleted, 1);
            // COUNTA counts the error itself, as Excel's does.
            assert.deepEqual(await summary(), [
                [["1", "#REF!"], { A: "=COUNTA(#REF!A1:Z27)", B: "=SUM(#REF!A1:Z27)" }],
            ]);
            // Each is one step to undo.
            await callTool(session, "undo", {});
            assert.deepEqual(await tabs(), ["Summary", "(Sheet1)", "Schedule"]);
            assert.deepEqual(await summary(), [[read, renamed]]);
        });
    },
);

test("live: a sheet's tab colored, read back as Excel draws it, then undone", live, async () => {
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
        const first = async () => {
            const answer = await callTool(session, "get_structure", {});
            assert.ok("sheets" in answer);
            return answer.sheets[0]!;
        };
        const { name, tabColor } = await first();
        assert.equal(tabColor, undefined);
        await callTool(session, "set_sheet_tab_color", { sheets: [name], color: "#C00000" });
        assert.equal((await first()).tabColor, "#C00000");
        await callTool(session, "undo", {});
        assert.equal((await first()).tabColor, undefined);
    });
});
