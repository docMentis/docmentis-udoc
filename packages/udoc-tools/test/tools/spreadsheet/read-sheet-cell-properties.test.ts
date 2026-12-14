/**
 * `read_sheet_cell_properties` in a workbook: a range of a sheet's cells, its used
 * range by default, as its grid draws them: each format once, with the cells
 * that draw with it as ranges; the columns' widths and the rows' heights in
 * runs; where a cell's text shows otherwise than read_sheet_cells gives it, in
 * another form, running on, cut off or wrapped; the merged areas among them;
 * stopping short of its cell limit, saying where to go on; and, live, the
 * demo's sample workbook.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type {
    Affine,
    GridCellContentPlain,
    Rect,
    ResolvedCellProperties,
    ResolvedGridFill,
    WasmSession,
} from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { areaOf, columnName, placeOf } from "../../../src/tools/spreadsheet/a1.ts";
import { live, withSample } from "../../live.ts";
import { VERSION } from "../../model.ts";

/** A stand-in cell's composed text: where it stands, the span it shows in, its lines and what it draws. */
interface Composed {
    frame: Rect;
    span?: Rect;
    lines: Rect[];
    drawn: string[];
}

/** A stand-in cell: what it displays, its fill and font, and its text as composed. */
interface Cell {
    text?: string;
    fill?: ResolvedGridFill;
    bold?: boolean;
    numberFormat?: string;
    composed?: Composed;
}

const IDENTITY: Affine = { scaleX: 1, skewY: 0, skewX: 0, scaleY: 1, translateX: 0, translateY: 0 };

/** Cell properties as the engine resolves a cell with `cell`'s fill, boldness and number format. */
function resolved({ fill = "none", bold = false, numberFormat = "General" }: Cell): ResolvedCellProperties {
    const black = { r: 0, g: 0, b: 0 };
    const none = { style: "none", color: black } as const;
    return {
        numberFormat,
        font: {
            name: "Calibri",
            size: 11,
            color: black,
            bold,
            italic: false,
            strike: false,
            underline: "none",
            verticalAlign: "baseline",
            scheme: "minor",
            family: null,
            charset: null,
        },
        fill,
        border: {
            left: none,
            right: none,
            top: none,
            bottom: bold ? { style: "medium", color: { r: 0x44, g: 0x72, b: 0xc4 } } : none,
            diagonal: none,
            diagonalUp: false,
            diagonalDown: false,
        },
        alignment: {
            horizontal: "general",
            vertical: "bottom",
            wrapText: false,
            shrinkToFit: false,
            indent: 0,
            textRotation: 0,
            readingOrder: 0,
            justifyLastLine: false,
        },
    } as unknown as ResolvedCellProperties;
}

/**
 * A stand-in workbook whose sheet `Sales` holds `cells` by A1 address, used
 * from A1 to `used`, its columns `widths` points wide and its rows 15 high
 * but those `heights` gives, with `merges` merged, and a chartsheet, `Chart`.
 * Its composes are logged.
 */
function workbook(
    cells: Record<string, Cell>,
    {
        used = "A1:D4",
        widths = [48, 64, 0, 64],
        heights = {},
        merges = [],
    }: { used?: string; widths?: number[]; heights?: Record<number, number>; merges?: string[] } = {},
): { session: WasmSession; composed: unknown[] } {
    const composed: unknown[] = [];
    const ref = (address: string) => {
        const place = placeOf(address)!;
        return { row: String(place.row), column: columnName(place.column) };
    };
    // Where column or row `index`, from 0, starts.
    const columnStart = (index: number) =>
        Array.from({ length: index }, (_, at) => widths[at] ?? 64).reduce((sum, width) => sum + width, 0);
    const rowStart = (index: number) =>
        Array.from({ length: index }, (_, at) => heights[at + 1] ?? 15).reduce((sum, height) => sum + height, 0);
    const sheet = (id: string) => ({
        cellRef: (address: string) => (id === "s1" ? ref(address) : undefined),
        cellAddress: ({ row, column }: { row: string; column: string }) => `${column}${row}`,
        usedRange: () => used,
        merges: () =>
            merges.map((merge) => {
                const [first, last] = merge.split(":").map(ref) as [ReturnType<typeof ref>, ReturnType<typeof ref>];
                return { firstRow: first.row, firstCol: first.column, lastRow: last.row, lastCol: last.column };
            }),
    });
    const grid = {
        columns: { offset: columnStart },
        rows: { offset: rowStart },
        resolvedCellProperties: (address: string) => resolved(cells[address] ?? {}),
        cell: (address: string) => {
            const laid = cells[address]?.composed;
            return {
                frame: () => laid?.frame,
                span: () => laid && [laid.span ?? laid.frame, 0, 0],
                textPlacement: () => laid && { ...IDENTITY, translateX: laid.frame.x0, translateY: laid.frame.y0 },
                text: {
                    frame: {
                        transform: () => laid && IDENTITY,
                        selectionRectsOnLines: () => (laid?.lines ?? []).map((rect, line) => [line, rect]),
                        glyphRunTexts: () => laid?.drawn ?? [],
                    },
                },
            };
        },
    };
    const session = {
        docType: () => "spreadsheet",
        frontier: () => VERSION,
        fontStandIns: () => [],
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
            layout: {
                plane: (plane: number) => {
                    assert.equal(plane, 0);
                    return {
                        update: (scope: unknown) => composed.push(scope),
                        grid,
                    };
                },
            },
            cellContent: (range: string) => {
                const [, name, a1] = /^'(.*)'!(.*)$/u.exec(range)!;
                assert.equal(name, "Sales");
                const area = areaOf(a1!)!;
                return Array.from({ length: area.bottom - area.top + 1 }, (_, r) =>
                    Array.from({ length: area.right - area.left + 1 }, (_, c): GridCellContentPlain => {
                        const text = cells[`${columnName(area.left + c)}${area.top + r}`]?.text ?? "";
                        return { value: text || null, text, formula: null };
                    }),
                );
            },
        },
    } as unknown as WasmSession;
    return { session, composed };
}

/** A rect from its corners. */
function rect(x0: number, y0: number, x1: number, y1: number): Rect {
    return { x0, y0, x1, y1 };
}

const HEADER: Cell = { fill: { solid: { r: 0x44, g: 0x72, b: 0xc4 } }, bold: true };

/** What a read gives of a format, but its cells, as `resolved` builds it. */
function formatOf({
    fill = "none",
    bold = false,
    numberFormat = "General",
}: {
    fill?: unknown;
    bold?: boolean;
    numberFormat?: string;
}) {
    return {
        numberFormat,
        font: {
            name: "Calibri",
            size: 11,
            bold,
            italic: false,
            strike: false,
            underline: "none",
            verticalAlign: "baseline",
            color: "#000000",
        },
        fill,
        ...(bold ? { borders: { bottom: { style: "medium", color: "#4472C4" } } } : {}),
        alignment: {
            horizontal: "general",
            vertical: "bottom",
            wrapText: false,
            shrinkToFit: false,
            indent: 0,
            textRotation: 0,
        },
    };
}

test("a sheet's used range reads each format once, with the cells that draw with it, and the tracks' sizes", async () => {
    const { session, composed } = workbook(
        {
            A1: { ...HEADER, text: "Region" },
            B1: { ...HEADER, text: "Share" },
            C1: HEADER,
            D1: HEADER,
            B2: { numberFormat: "0.0%", text: "12.5%" },
            B3: { numberFormat: "0.0%", text: "8.0%" },
            D4: {
                fill: {
                    pattern: {
                        pattern: "gray125",
                        foreground: { r: 0, g: 0, b: 0 },
                        background: { r: 255, g: 255, b: 255 },
                    },
                },
            },
        },
        { heights: { 1: 20 }, merges: ["C1:D1"] },
    );
    assert.deepEqual(await callTool(session, "read_sheet_cell_properties", { sheet: "Sales" }), {
        sheet: "Sales",
        range: "A1:D4",
        // Column C is hidden.
        columns: [
            { columns: "A:A", width: 48 },
            { columns: "B:B", width: 64 },
            { columns: "C:C", width: 0 },
            { columns: "D:D", width: 64 },
        ],
        rows: [
            { rows: "1:1", height: 20 },
            { rows: "2:4", height: 15 },
        ],
        // A run of a row's cells alike, and the rows below it alike over the same columns, read as one block.
        formats: [
            { cells: ["A1:D1"], ...formatOf({ fill: "#4472C4", bold: true }) },
            { cells: ["A2:A3", "C2:D3", "A4:C4"], ...formatOf({}) },
            { cells: ["B2:B3"], ...formatOf({ numberFormat: "0.0%" }) },
            {
                cells: ["D4"],
                ...formatOf({ fill: { pattern: { pattern: "pct20", color: "#000000", background: "#FFFFFF" } } }),
            },
        ],
        merged: ["C1:D1"],
        version: VERSION,
    });
    // The rows read are composed first, counting from 0.
    assert.deepEqual(composed, [{ rows: { start: 0, limit: 3 } }]);
});

test("a cell's gradient reads as a patch takes it, and one spreading from no center or corner as its kind", async () => {
    const white = { r: 255, g: 255, b: 255 };
    const blue = { r: 0x44, g: 0x72, b: 0xc4 };
    const gradient = (kind: "linear" | "path", edge: number, degree = 0): ResolvedGridFill => ({
        gradient: {
            kind,
            degree,
            left: edge,
            top: edge,
            right: edge,
            bottom: edge,
            stops: [
                [0, white],
                [0.25, blue],
            ],
        },
    });
    const { session } = workbook(
        {
            A1: { fill: gradient("linear", 0, 90) },
            B1: { fill: gradient("path", 1) },
            C1: { fill: gradient("path", 0.2) },
        },
        { used: "A1:C1" },
    );
    const { formats } = await callTool(session, "read_sheet_cell_properties", { sheet: "Sales" });
    const stops = [
        { color: "#FFFFFF", position: 0 },
        { color: "#4472C4", position: 25 },
    ];
    assert.deepEqual(
        formats.map(({ cells, fill }) => [cells, fill]),
        [
            [["A1"], { gradient: { type: "linear", angle: 90, stops } }],
            // Excel's edges all at 1 close on the bottom right corner.
            [["B1"], { gradient: { type: "rectangular", from: "bottomRight", stops } }],
            [["C1"], "gradient"],
        ],
    );
});

test("a cell's text says where it shows otherwise than as displayed: another form, running on, cut off, wrapped", async () => {
    const { session } = workbook(
        {
            // Too wide a number for its column: Excel's ####.
            A1: {
                text: "1234567",
                composed: { frame: rect(0, 0, 48, 15), lines: [rect(3, 0, 39, 15)], drawn: ["####"] },
            },
            // Running on over the empty B2 and C2, into D2.
            A2: {
                text: "A long heading",
                composed: {
                    frame: rect(0, 15, 48, 30),
                    span: rect(0, 15, 140, 30),
                    lines: [rect(3, 0, 130, 15)],
                    drawn: ["A", "long", "heading"],
                },
            },
            // B3 is taken, so A3 stops at its side.
            A3: {
                text: "Clipped text",
                composed: { frame: rect(0, 30, 48, 45), lines: [rect(3, 0, 70, 15)], drawn: ["Clipped", "text"] },
            },
            B3: { text: "x", composed: { frame: rect(48, 30, 112, 45), lines: [rect(3, 0, 9, 15)], drawn: ["x"] } },
            // Wrapped onto two lines: as wide as it shows.
            A4: {
                text: "Two lines",
                composed: {
                    frame: rect(0, 45, 48, 60),
                    lines: [rect(3, -7, 40, 8), rect(3, 8, 30, 23)],
                    drawn: ["Two", "lines"],
                },
            },
        },
        { widths: [48, 64, 0, 64] },
    );
    const read = await callTool(session, "read_sheet_cell_properties", { sheet: "Sales" });
    assert.deepEqual(read.text, {
        A1: { shown: "####" },
        A2: { spills: "A2:D2" },
        A3: { cut: true },
        A4: { lines: 2 },
    });
});

test("a large range is read a part at a time, saying where to go on", async () => {
    const { session, composed } = workbook({}, { used: "A1:CV120", widths: Array.from({ length: 100 }, () => 64) });
    const first = await callTool(session, "read_sheet_cell_properties", { sheet: "Sales" });
    // 5,000 cells: 50 rows of 100.
    assert.equal(first.range, "A1:CV50");
    assert.equal(first.next, "A51:CV120");
    assert.deepEqual(
        first.formats.map(({ cells }) => cells),
        [["A1:CV50"]],
    );
    assert.deepEqual(composed, [{ rows: { start: 0, limit: 49 } }]);
    const last = await callTool(session, "read_sheet_cell_properties", { sheet: "Sales", range: "A101:CV120" });
    assert.equal(last.range, "A101:CV120");
    assert.equal(last.next, undefined);
});

test("whole columns read as far as the used range reaches; a range that isn't one, a missing sheet and a chartsheet are refused", async () => {
    const { session } = workbook({});
    const columns = await callTool(session, "read_sheet_cell_properties", { sheet: "Sales", range: "B:C" });
    assert.equal(columns.range, "B1:C4");
    await assert.rejects(callTool(session, "read_sheet_cell_properties", { sheet: "Sales", range: "B3:" }), {
        code: "bad_range",
    });
    await assert.rejects(callTool(session, "read_sheet_cell_properties", { sheet: "Costs" }), { code: "no_sheet" });
    await assert.rejects(callTool(session, "read_sheet_cell_properties", { sheet: "Chart" }), { code: "no_cells" });
});

test("live: the sample workbook's formats, tracks and text as it shows", live, async () => {
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
        const sheet = "6-Month Schedule";
        const read = await callTool(session, "read_sheet_cell_properties", { sheet });
        assert.equal(read.range, "A1:Z27");
        assert.deepEqual(read.columns, [
            { columns: "A:A", width: 108 },
            { columns: "B:Z", width: 29 },
        ]);
        assert.deepEqual(read.rows, [{ rows: "1:27", height: 20 }]);
        // Every cell read draws with one of the formats, once.
        const cells = read.formats.flatMap((format) => format.cells.flatMap((range) => cellsIn(range)));
        assert.equal(cells.length, 26 * 27);
        assert.equal(new Set(cells).size, cells.length);
        // A scheduled flight: a green fill, in 10-point Arial, boxed.
        const flight = read.formats.find((format) => format.cells.includes("B6:D6"));
        assert.equal(flight?.fill, "#00FF00");
        assert.equal(flight?.font.size, 10);
        assert.equal(flight?.borders?.left?.style, "thin");
        // The title runs on across the empty cells beside it; a flight's name too long for its cells is cut off.
        assert.deepEqual(read.text?.["B1"], { spills: "B1:Y1" });
        assert.deepEqual(read.text?.["E6"], { cut: true });
        assert.equal(read.text?.["A6"], undefined);
        assert.ok(read.merged?.includes("B6:D6"));
    });
});

/** The A1 addresses of the cells A1 range `range` holds. */
function cellsIn(range: string): string[] {
    const area = areaOf(range)!;
    const addresses: string[] = [];
    for (let row = area.top; row <= area.bottom; row++)
        for (let column = area.left; column <= area.right; column++) addresses.push(`${columnName(column)}${row}`);
    return addresses;
}
