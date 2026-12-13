/**
 * `set_sheet_cell_content` in a workbook: a block of a sheet's cells written from its
 * top-left cell, each as the text typed into it, as one command, `null`
 * leaving a cell and empty text clearing it; answered with the block as
 * read_sheet_cells reads it; each entry's content as Excel parses typed text; a
 * block past the sheet, a sheet there isn't and a chartsheet refused,
 * nothing written; and, live, the demo's sample workbook: numbers, text, a
 * formula recalculated, one that doesn't parse written as typed, an undo.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { GridCellContent, GridCellContentPlain, UDocCommand, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { addressOf, areaOf, columnName, placeOf, rangeOf } from "../../../src/tools/spreadsheet/a1.ts";
import { entryContent } from "../../../src/tools/spreadsheet/entry.ts";
import { live, withSample } from "../../live.ts";
import { VERSION } from "../../model.ts";

/** A cell of the stand-in, by its engine id: its A1 number and letters. */
interface Ref {
    row: string;
    column: string;
}

/**
 * A stand-in workbook whose sheet `Sales` holds `cells`, each cell's text by
 * A1 address, and a chartsheet, `Chart`. Its `execute` writes each content's
 * value as the cell's text, a formula's as `=` and its text, shown as `0`.
 */
function workbook(cells: Record<string, string> = {}): { session: WasmSession; executed: UDocCommand[] } {
    const texts = new Map(Object.entries(cells));
    const formulas = new Map<string, string>();
    const executed: UDocCommand[] = [];
    const ref = (address: string): Ref => {
        const place = placeOf(address)!;
        return { row: String(place.row), column: columnName(place.column) };
    };
    const used = () => {
        const places = [...texts.keys()].map((address) => placeOf(address)!);
        if (places.length === 0) return undefined;
        return rangeOf({
            top: Math.min(...places.map(({ row }) => row)),
            left: Math.min(...places.map(({ column }) => column)),
            bottom: Math.max(...places.map(({ row }) => row)),
            right: Math.max(...places.map(({ column }) => column)),
        });
    };
    const session = {
        docType: () => "spreadsheet",
        frontier: () => VERSION,
        execute: (command: UDocCommand) => {
            executed.push(command);
            const { sheet, command: edit } = (
                command as unknown as {
                    spreadsheet: {
                        editWorksheet: {
                            sheet: string;
                            command: { setCellContent: { cells: { cell: Ref; content: GridCellContent }[] } };
                        };
                    };
                }
            ).spreadsheet.editWorksheet;
            assert.equal(sheet, "s1");
            for (const { cell, content } of edit.setCellContent.cells) {
                const address = `${cell.column}${cell.row}`;
                formulas.delete(address);
                if ("formula" in content) {
                    texts.set(address, "0");
                    formulas.set(address, `=${content.formula.formula.formula.text}`);
                } else if ("value" in content && content.value !== "empty") {
                    const value = content.value;
                    texts.set(address, "number" in value ? String(value.number) : "text" in value ? value.text : "?");
                } else texts.delete(address);
            }
        },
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
                    cellRef: (address: string) => (id === "s1" ? ref(address) : undefined),
                    cellAddress: ({ row, column }: Ref) => `${column}${row}`,
                    usedRange: used,
                    merges: () => [],
                    comments: { dump: () => undefined },
                }),
            },
            cellContent: (range: string) => {
                const [, name, a1] = /^'(.*)'!(.*)$/u.exec(range)!;
                assert.equal(name, "Sales");
                const area = areaOf(a1!)!;
                return Array.from({ length: area.bottom - area.top + 1 }, (_, r) =>
                    Array.from({ length: area.right - area.left + 1 }, (_, c): GridCellContentPlain => {
                        const address = addressOf({ row: area.top + r, column: area.left + c });
                        const text = texts.get(address) ?? "";
                        return { value: text || null, text, formula: formulas.get(address) ?? null };
                    }),
                );
            },
        },
    } as unknown as WasmSession;
    return { session, executed };
}

test("a block is written from its top-left cell, as one command, and read back as read_sheet_cells reads it", async () => {
    const { session, executed } = workbook({ A1: "Region", B1: "Units", A2: "North", B2: "3", C2: "old" });
    const written = await callTool(session, "set_sheet_cell_content", {
        sheet: "Sales",
        at: "b2",
        rows: [
            ["4", null, "=B2*2"],
            ["", "'007"],
        ],
    });
    // C2 is left, B3 cleared, the rest written: by id, row by row.
    assert.deepEqual(executed, [
        {
            spreadsheet: {
                editWorksheet: {
                    sheet: "s1",
                    command: {
                        setCellContent: {
                            cells: [
                                { cell: { row: "2", column: "B" }, content: entryContent("4") },
                                { cell: { row: "2", column: "D" }, content: entryContent("=B2*2") },
                                { cell: { row: "3", column: "B" }, content: entryContent("") },
                                { cell: { row: "3", column: "C" }, content: entryContent("'007") },
                            ],
                        },
                    },
                },
            },
        },
    ]);
    assert.deepEqual(written, {
        sheet: "Sales",
        range: "B2:D3",
        columns: ["B", "C", "D"],
        rows: [
            { row: 2, cells: ["4", "old", "0"], formulas: { D: "=B2*2" } },
            { row: 3, cells: ["", "007"] },
        ],
        version: VERSION,
    });
});

test("a block of nothing but nulls writes nothing", async () => {
    const { session, executed } = workbook({ A1: "Region" });
    const written = await callTool(session, "set_sheet_cell_content", { sheet: "Sales", at: "A1", rows: [[null]] });
    assert.deepEqual(executed, []);
    assert.deepEqual(written.rows, [{ row: 1, cells: ["Region"] }]);
});

test("each entry is the content Excel gives the text typed", () => {
    const formula = (text: string): GridCellContent => ({
        formula: {
            formula: { formula: { text, grammar: "cell", cellRefMode: "a1", bindings: null }, kind: "normal" },
            cachedValue: "empty",
        },
    });
    for (const [typed, content] of [
        ["", { value: "empty" }],
        ["=SUM(B2:B9)  ", formula("SUM(B2:B9)")],
        ["=SUM(", formula("SUM(")],
        ["=", { value: { text: "=" } }],
        ["'007", { value: { text: "007" } }],
        ["'=1", { value: { text: "=1" } }],
        ["true", { value: { bool: true } }],
        ["False", { value: { bool: false } }],
        ["#n/a", { value: { error: "#N/A" } }],
        ["#div/0!", { value: { error: "#DIV/0!" } }],
        ["42", { value: { number: 42 } }],
        [" 1,234.5 ", { value: { number: 1234.5 } }],
        ["1,23", { value: { text: "1,23" } }],
        ["50%", { value: { number: 0.5 } }],
        ["%50", { value: { number: 0.5 } }],
        ["-$5", { value: { number: -5 } }],
        ["$-5", { value: { number: -5 } }],
        ["5€", { value: { number: 5 } }],
        ["(1,000)", { value: { number: -1000 } }],
        ["(-5)", { value: { text: "(-5)" } }],
        [".5", { value: { number: 0.5 } }],
        ["5.", { value: { number: 5 } }],
        [".", { value: { text: "." } }],
        ["1e3", { value: { number: 1000 } }],
        ["1e", { value: { text: "1e" } }],
        ["1 1/2", { value: { number: 1.5 } }],
        ["1 1/0", { value: { text: "1 1/0" } }],
        ["1/2", { value: { text: "1/2" } }],
        ["-0", { value: { number: 0 } }],
        ["1234567890123456789", { value: { number: 1234567890123450000 } }],
        ["1e999", { value: { text: "1e999" } }],
        ["Plain text", { value: { text: "Plain text" } }],
    ] as const) {
        assert.deepEqual(entryContent(typed), content, typed);
    }
    assert.ok(Object.is((entryContent("-0") as { value: { number: number } }).value.number, 0));
});

test("a block past the sheet, a sheet there isn't and a chartsheet are refused", async () => {
    const { session, executed } = workbook();
    await assert.rejects(
        callTool(session, "set_sheet_cell_content", { sheet: "Sales", at: "XFD1", rows: [["1", "2"]] }),
        {
            code: "bad_range",
            message:
                "The block from XFD1, 1 rows down and 2 columns across, runs past the sheet's last row or column, " +
                "XFD1048576.",
        },
    );
    await assert.rejects(callTool(session, "set_sheet_cell_content", { sheet: "Nope", at: "A1", rows: [["1"]] }), {
        code: "no_sheet",
    });
    await assert.rejects(callTool(session, "set_sheet_cell_content", { sheet: "Chart", at: "A1", rows: [["1"]] }), {
        code: "no_cells",
    });
    // Not a cell, or no rows to write, isn't a call the schema takes.
    for (const input of [
        { sheet: "Sales", at: "A1:B2", rows: [["1"]] },
        { sheet: "Sales", at: "A1", rows: [] },
        { sheet: "Sales", at: "A1", rows: [[]] },
    ]) {
        await assert.rejects(callTool(session, "set_sheet_cell_content", input), { code: "invalidRequest" });
    }
    assert.deepEqual(executed, []);
});

test("live: the sample workbook's cells written, a formula recalculated, and undone", live, async () => {
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
        const sheet = "6-Month Schedule";
        // Past the used range, A1:Z27, so nothing there is overwritten.
        const written = await callTool(session, "set_sheet_cell_content", {
            sheet,
            at: "AB1",
            rows: [
                ["1,234", "50%", "=AB1*2"],
                ["TRUE", "'007", "Plain text"],
            ],
        });
        assert.equal(written.range, "AB1:AD2");
        assert.deepEqual(
            written.rows.map(({ row, formulas }) => [row, formulas]),
            [
                [1, { AD: "=AB1*2" }],
                [2, undefined],
            ],
        );
        const [first, second] = written.rows;
        assert.equal(first?.cells[0], "1234");
        assert.equal(first?.cells[1], "0.5");
        assert.equal(first?.cells[2], "2468");
        assert.deepEqual(second?.cells, ["TRUE", "007", "Plain text"]);
        // What reads a cell is calculated again as it changes: the answer is the block written, read_sheet_cells
        // reads the rest.
        const again = await callTool(session, "set_sheet_cell_content", { sheet, at: "AB1", rows: [["10"]] });
        assert.deepEqual(again.rows, [{ row: 1, cells: ["10"] }]);
        assert.equal((await callTool(session, "read_sheet_cells", { sheet, range: "AD1" })).rows[0]?.cells[0], "20");
        // A formula Excel wouldn't take is written as typed, and shows no value.
        const unparsed = await callTool(session, "set_sheet_cell_content", { sheet, at: "AB3", rows: [["=SUM("]] });
        assert.deepEqual(unparsed.rows, [{ row: 3, cells: [""], formulas: { AB: "=SUM(" } }]);
        await callTool(session, "undo", {});
        // Each write is one step to undo.
        await callTool(session, "undo", {});
        assert.equal(
            (await callTool(session, "read_sheet_cells", { sheet, range: "AB1:AD1" })).rows[0]?.cells[2],
            "2468",
        );
        await callTool(session, "undo", {});
        assert.deepEqual((await callTool(session, "read_sheet_cells", { sheet, range: "AB1:AD2" })).rows, []);
    });
});
