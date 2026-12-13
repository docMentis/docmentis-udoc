/**
 * `read_sheet_cells` in a workbook: a range of a sheet's cells, its used range by
 * default, row by row, each cell's text as it displays and beside it only
 * what differs, its formula, its value and the comment on it; the merged
 * areas among them; empty rows left out and each row's last empty cells;
 * stopping short at its size limit, saying where to go on; and, live, the
 * demo's sample workbook, a comment added among it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { GridCellContentPlain, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { areaOf, columnName, placeOf } from "../../../src/tools/spreadsheet/a1.ts";
import { live, withSample } from "../../live.ts";
import { VERSION } from "../../model.ts";

/** A cell of a stand-in sheet: its text, and its value and formula where it has them. */
type Cell = Partial<GridCellContentPlain> & { text: string };

/**
 * A stand-in workbook whose sheet `Sales` holds `cells` by A1 address, used
 * from A1 to `used`, with `merges` merged and `comments` on cells, and a
 * chartsheet, `Chart`. The engine's ids for a row and a column are its A1
 * number and letters.
 */
function workbook(
    cells: Record<string, Cell>,
    {
        used = "A1:D5",
        merges = [],
        comments = {},
    }: { used?: string; merges?: string[]; comments?: Record<string, string> } = {},
): { session: WasmSession; fetched: string[] } {
    const fetched: string[] = [];
    const ref = (address: string) => {
        const place = placeOf(address)!;
        return { row: String(place.row), column: columnName(place.column) };
    };
    const sheet = (id: string) => ({
        cellRef: (address: string) => (id === "s1" ? ref(address) : undefined),
        cellAddress: ({ row, column }: { row: string; column: string }) => `${column}${row}`,
        usedRange: () => used,
        merges: () =>
            merges.map((merge) => {
                const [first, last] = merge.split(":").map(ref) as [ReturnType<typeof ref>, ReturnType<typeof ref>];
                return { firstRow: first.row, firstCol: first.column, lastRow: last.row, lastCol: last.column };
            }),
        comments: {
            dump: () => ({
                comments: Object.entries(comments).flatMap(([address, text], index) => [
                    { anchor: ref(address), comment: comment(`c${index}`, text) },
                    // A reply isn't read: the thread's first comment is.
                    { anchor: ref(address), comment: { ...comment(`r${index}`, "A reply"), replyTo: `c${index}` } },
                ]),
            }),
        },
    });
    const session = {
        docType: () => "spreadsheet",
        frontier: () => VERSION,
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
                sheet,
            },
            cellContent: (range: string) => {
                fetched.push(range);
                const [, name, a1] = /^'(.*)'!(.*)$/u.exec(range)!;
                assert.equal(name, "Sales");
                const area = areaOf(a1!)!;
                return Array.from({ length: area.bottom - area.top + 1 }, (_, r) =>
                    Array.from({ length: area.right - area.left + 1 }, (_, c): GridCellContentPlain => {
                        const cell = cells[`${columnName(area.left + c)}${area.top + r}`];
                        return {
                            value: cell?.value ?? (cell?.text || null),
                            text: cell?.text ?? "",
                            formula: cell?.formula ?? null,
                        };
                    }),
                );
            },
        },
    } as unknown as WasmSession;
    return { session, fetched };
}

/** A comment saying `text`. */
function comment(id: string, text: string) {
    return {
        id,
        author: { name: "Ann" },
        body: {
            id: `${id}-body`,
            blocks: [{ paragraph: { properties: { props: [] }, spans: [{ regular: { text } }] } }],
        },
    };
}

const SALES: Record<string, Cell> = {
    A1: { text: "Region" },
    B1: { text: "Share" },
    C1: { text: "Units" },
    D1: { text: "Total" },
    A2: { text: "North" },
    // Shown in its number format, so its value is given.
    B2: { text: "12.5%", value: 0.125 },
    C2: { text: "3", value: 3 },
    D2: { text: "3.13", value: 3.125, formula: "=B2+C2" },
    // Row 3 is empty.
    A4: { text: "South" },
    C4: { text: "TRUE", value: true },
    // Row 5's last cells are empty.
    B5: { text: "Note" },
};

test("a sheet's used range is read row by row, each cell as it displays and beside it what differs", async () => {
    const { session } = workbook(SALES, { merges: ["A4:B4", "F9:G9"], comments: { C2: "Check this\nsoon" } });
    assert.deepEqual(await callTool(session, "read_sheet_cells", { sheet: "Sales" }), {
        sheet: "Sales",
        range: "A1:D5",
        columns: ["A", "B", "C", "D"],
        rows: [
            { row: 1, cells: ["Region", "Share", "Units", "Total"] },
            {
                row: 2,
                cells: ["North", "12.5%", "3", "3.13"],
                formulas: { D: "=B2+C2" },
                values: { B: 0.125, D: 3.125 },
                comments: { C: "Check this\nsoon" },
            },
            { row: 4, cells: ["South", "", "TRUE"] },
            { row: 5, cells: ["", "Note"] },
        ],
        // A merge outside what's read isn't said.
        merged: ["A4:B4"],
        version: VERSION,
    });
});

test("a range is read as far as the used range reaches: cells, whole columns or whole rows", async () => {
    const { session } = workbook(SALES);
    const read = async (range: string) => {
        const { range: within, columns, rows } = await callTool(session, "read_sheet_cells", { sheet: "Sales", range });
        return { range: within, columns, rows: rows.map(({ row, cells }) => [row, ...cells]) };
    };
    assert.deepEqual(await read("$B$2:C4"), {
        range: "B2:C4",
        columns: ["B", "C"],
        rows: [
            [2, "12.5%", "3"],
            [4, "", "TRUE"],
        ],
    });
    assert.deepEqual(await read("C:B"), {
        range: "B1:C5",
        columns: ["B", "C"],
        rows: [
            [1, "Share", "Units"],
            [2, "12.5%", "3"],
            [4, "", "TRUE"],
            [5, "Note"],
        ],
    });
    assert.deepEqual(await read("4:9"), {
        range: "A4:D5",
        columns: ["A", "B", "C"],
        rows: [
            [4, "South", "", "TRUE"],
            [5, "", "Note"],
        ],
    });
    assert.deepEqual(await read("a1"), { range: "A1", columns: ["A"], rows: [[1, "Region"]] });
    // Past the used range there's nothing.
    assert.deepEqual(await callTool(session, "read_sheet_cells", { sheet: "Sales", range: "F1:G9" }), {
        sheet: "Sales",
        columns: [],
        rows: [],
        version: VERSION,
    });
});

test("a range that isn't one, a sheet there isn't and a chartsheet are refused", async () => {
    const { session } = workbook(SALES);
    for (const range of ["Sales!A1:B2", "A1:B2:C3", "A0", "XFE1", "B", ""]) {
        await assert.rejects(
            callTool(session, "read_sheet_cells", { sheet: "Sales", range }),
            { code: "bad_range" },
            range,
        );
    }
    await assert.rejects(callTool(session, "read_sheet_cells", { sheet: "Nope" }), {
        code: "no_sheet",
        message: "The workbook has no sheet named `Nope`: get_structure names them.",
    });
    await assert.rejects(callTool(session, "read_sheet_cells", { sheet: "Chart" }), {
        code: "no_cells",
        message: "Sheet `Chart` is a chartsheet, a chart alone: it has no cells.",
    });
});

test("a large range is read short of its size limit, saying where to go on, a fetch at a time", async () => {
    const long = "x".repeat(1_000);
    const cells = Object.fromEntries(Array.from({ length: 100 }, (_, index) => [`B${index + 1}`, { text: long }]));
    const { session, fetched } = workbook(cells, { used: "B1:B100" });
    const first = await callTool(session, "read_sheet_cells", { sheet: "Sales" });
    assert.equal(first.rows.length, 58);
    assert.equal(first.next, "B59:B100");
    const rest = await callTool(session, "read_sheet_cells", { sheet: "Sales", range: first.next! });
    assert.deepEqual(
        rest.rows.map(({ row }) => row),
        Array.from({ length: 42 }, (_, index) => index + 59),
    );
    assert.equal(rest.next, undefined);
    // A column's 200 rows at a time.
    assert.deepEqual(fetched, ["'Sales'!B1:B100", "'Sales'!B59:B100"]);
});

test("live: the sample workbook's cells, and a comment added on one", live, async () => {
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
        const sheet = "6-Month Schedule";
        const read = await callTool(session, "read_sheet_cells", { sheet });
        assert.equal(read.range, "A1:Z27");
        assert.equal(read.next, undefined);
        assert.deepEqual(read.rows[0]?.cells.slice(0, 2), [
            "",
            "NASA Airborne Science Program 6-Month Schedule starting January 2026 (generated 3/27/2026)",
        ]);
        assert.ok((read.merged ?? []).length > 0);
        await callTool(session, "insert_comment", { sheet, cell: "B1", text: "Which year?" }, { agentName: "Claude" });
        const [first] = (await callTool(session, "read_sheet_cells", { sheet, range: "B1" })).rows;
        assert.deepEqual(first?.comments, { B: "Which year?" });
    });
});
