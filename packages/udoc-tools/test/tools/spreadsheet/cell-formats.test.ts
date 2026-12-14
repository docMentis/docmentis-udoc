/**
 * `patch_sheet_cell_properties` and `clear_sheet_cell_properties` in a workbook: each
 * cell's format laid over as one `SetCellFormats`, the format a cell names,
 * else the workbook's first; a font's and an alignment's fields one by one, a
 * fill whole, borders edge by edge; each pool entry the workbook's own where
 * it holds one equal, else minted once; a cell already in the format it'd
 * take left out; a clear taking the workbook's first format; whole rows or
 * columns, too many cells, a sheet there isn't and a chartsheet refused,
 * nothing done; and, live, the demo's sample workbook, each format a read
 * gives passing back as it is.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { GridCellFormat, GridStyles, UDocCommand, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { areaOf, columnName, placeOf } from "../../../src/tools/spreadsheet/a1.ts";
import { live, withSample } from "../../live.ts";
import { VERSION } from "../../model.ts";

/** A stand-in cell format, naming the pool entries given. */
function cellFormat(named: Partial<GridCellFormat>): GridCellFormat {
    return {
        numberFormat: { builtIn: 0 },
        font: "n0",
        fill: "l0",
        border: "b0",
        apply: {},
        quotePrefix: false,
        pivotButton: false,
        ...named,
    };
}

const BLACK = { value: { rgb: 0xff_00_00_00 }, tint: 0 };
const RED = { value: { rgb: 0xff_ff_00_00 }, tint: 0 };

/**
 * The stand-in workbook's style pools: `f0`, its first cell format, plain;
 * `f1` bold; `f2` filled gray, with an extension list; `f3` boxed on the left
 * with both diagonals.
 */
const STYLES = {
    numberFormats: { p0: { code: "0.0000" } },
    fonts: {
        n0: { name: "Calibri", size: 11, scheme: "minor" },
        n1: { name: "Calibri", size: 11, bold: true, scheme: "minor" },
    },
    fills: { l0: { pattern: { pattern: "none" } }, l1: { pattern: { pattern: "gray125" } } },
    borders: {
        b0: { diagonalUp: false, diagonalDown: false, outline: false },
        b1: {
            left: { style: "thin", color: BLACK },
            diagonal: { style: "thin", color: BLACK },
            diagonalUp: true,
            diagonalDown: true,
            outline: false,
        },
    },
    cellStyleFormats: {},
    cellFormats: {
        f0: cellFormat({}),
        f1: cellFormat({ font: "n1", apply: { font: true } }),
        f2: cellFormat({ fill: "l1", apply: { fill: true }, extensionList: { extensions: [] } as never }),
        f3: cellFormat({ border: "b1", apply: { border: true } }),
    },
} as unknown as GridStyles;

/** The engine's id for a cell, as the stand-in gives it: its A1 row number and column letters. */
function ref(address: string): { row: string; column: string } {
    const place = placeOf(address)!;
    return { row: String(place.row), column: columnName(place.column) };
}

/**
 * A stand-in workbook whose sheet `Sales` is used over A1:D4, its cells
 * naming the formats `formats` gives by A1 address, with a chartsheet,
 * `Chart`; its `execute` keeping each command, its ids minted `m1`, `m2` and
 * on. It lays out nothing but its columns and rows, so a read of its cells
 * gives no formats.
 */
function workbook(formats: Record<string, string>): { session: WasmSession; executed: UDocCommand[] } {
    const executed: UDocCommand[] = [];
    let minted = 0;
    const session = {
        docType: () => "spreadsheet",
        frontier: () => VERSION,
        fontStandIns: () => [],
        execute: (command: UDocCommand) => void executed.push(command),
        mintId: () => `m${++minted}`,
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
                styles: { dump: () => structuredClone(STYLES) },
                sheet: (id: string) => ({
                    cellRef: (address: string) => (id === "s1" ? ref(address) : undefined),
                    cellFormat: ({ row, column }: { row: string; column: string }) => formats[`${column}${row}`],
                    usedRange: () => "A1:D4",
                    merges: () => [],
                }),
            },
            layout: {
                plane: () => ({
                    update: () => {},
                    grid: {
                        columns: { offset: (index: number) => index * 64 },
                        rows: { offset: (index: number) => index * 15 },
                        resolvedCellProperties: () => undefined,
                    },
                }),
            },
            cellContent: (range: string) => {
                const area = areaOf(/!(.*)$/u.exec(range)![1]!)!;
                return Array.from({ length: area.bottom - area.top + 1 }, () =>
                    Array.from({ length: area.right - area.left + 1 }, () => ({
                        value: null,
                        text: "",
                        formula: null,
                    })),
                );
            },
        },
    } as unknown as WasmSession;
    return { session, executed };
}

/** `SetCellFormats` on sheet `s1`, as the stand-in keeps it, each cell by its A1 address. */
function formatted(styles: object, cells: [string, string][]): UDocCommand {
    return {
        spreadsheet: {
            editWorksheet: {
                sheet: "s1",
                command: {
                    setCellFormats: {
                        styles,
                        cells: cells.map(([address, format]) => ({ cell: ref(address), format })),
                    },
                },
            },
        },
    } as UDocCommand;
}

test("each cell's format is laid over as one command, a format the workbook holds equal reused", async () => {
    // B1 names none, so draws with f0, the workbook's first.
    const { session, executed } = workbook({ A1: "f1", A2: "f0", B2: "f2" });
    assert.deepEqual(
        await callTool(session, "patch_sheet_cell_properties", {
            sheet: "Sales",
            range: "a1:b2",
            font: { bold: true },
        }),
        {
            sheet: "Sales",
            range: "A1:B2",
            columns: [{ columns: "A:B", width: 64 }],
            rows: [{ rows: "1:2", height: 15 }],
            formats: [],
            version: VERSION,
        },
    );
    // A1 is bold already; B1 and A2 take f1, the bold one the workbook holds;
    // B2's gray, bold, is a format made once, without f2's extension list.
    assert.deepEqual(executed, [
        formatted(
            { cellFormats: [["m1", cellFormat({ font: "n1", fill: "l1", apply: { fill: true, font: true } })]] },
            [
                ["B1", "f1"],
                ["A2", "f1"],
                ["B2", "m1"],
            ],
        ),
    ]);
});

test("a font's fields are laid one by one and a fill whole, each new pool entry minted once", async () => {
    const { session, executed } = workbook({ A1: "f1", A2: "f1" });
    await callTool(session, "patch_sheet_cell_properties", {
        sheet: "Sales",
        range: "A1:A2",
        numberFormat: "0.0000",
        font: { name: "Arial", color: "#ff0000" },
        fill: "#00FF00",
    });
    // A name set drops the theme font it follows; the bold is kept. The
    // number format is the workbook's own.
    const font = { name: "Arial", size: 11, bold: true, color: RED };
    const fill = { pattern: { pattern: "solid", foreground: { value: { rgb: 0xff_00_ff_00 }, tint: 0 } } };
    const format = cellFormat({
        numberFormat: { custom: "p0" },
        font: "m1",
        fill: "m2",
        apply: { font: true, numberFormat: true, fill: true },
    });
    assert.deepEqual(executed, [
        formatted({ fonts: [["m1", font]], fills: [["m2", fill]], cellFormats: [["m3", format]] }, [
            ["A1", "m3"],
            ["A2", "m3"],
        ]),
    ]);
    // A built-in number format is named by its id, another code added; a
    // pattern fills with its ink over its background, and none is none.
    executed.length = 0;
    await callTool(session, "patch_sheet_cell_properties", {
        sheet: "Sales",
        range: "C1",
        numberFormat: "0.00%",
        fill: "none",
    });
    await callTool(session, "patch_sheet_cell_properties", {
        sheet: "Sales",
        range: "C2",
        numberFormat: "0.000",
        fill: { pattern: { pattern: "smallCheckerBoard", color: "#000000", background: "#FF0000" } },
    });
    assert.deepEqual(executed, [
        formatted(
            {
                cellFormats: [
                    ["m4", cellFormat({ numberFormat: { builtIn: 10 }, apply: { numberFormat: true, fill: true } })],
                ],
            },
            [["C1", "m4"]],
        ),
        formatted(
            {
                numberFormats: [["m5", { code: "0.000" }]],
                fills: [["m6", { pattern: { pattern: "darkGrid", foreground: BLACK, background: RED } }]],
                cellFormats: [
                    [
                        "m7",
                        cellFormat({
                            numberFormat: { custom: "m5" },
                            fill: "m6",
                            apply: { numberFormat: true, fill: true },
                        }),
                    ],
                ],
            },
            [["C2", "m7"]],
        ),
    ]);
});

test("a gradient is stretched over each cell, linear or from a corner, and a theme's color follows its theme", async () => {
    const { session, executed } = workbook({});
    const given = [
        { color: "accent1", position: 0 },
        { color: "#FF0000", position: 100 },
    ];
    await callTool(session, "patch_sheet_cell_properties", {
        sheet: "Sales",
        range: "A1",
        fill: { gradient: { type: "linear", angle: 45, stops: given } },
    });
    await callTool(session, "patch_sheet_cell_properties", {
        sheet: "Sales",
        range: "B1",
        fill: { gradient: { type: "rectangular", from: "topLeft", stops: given } },
    });
    const stops = [
        { position: 0, color: { value: { theme: 4 }, tint: 0 } },
        { position: 1, color: RED },
    ];
    const edges = { left: 0, top: 0, right: 0, bottom: 0 };
    assert.deepEqual(executed, [
        formatted(
            {
                fills: [["m1", { gradient: { kind: "linear", degree: 45, ...edges, stops } }]],
                cellFormats: [["m2", cellFormat({ fill: "m1", apply: { fill: true } })]],
            },
            [["A1", "m2"]],
        ),
        formatted(
            {
                fills: [["m3", { gradient: { kind: "path", degree: 0, ...edges, stops } }]],
                cellFormats: [["m4", cellFormat({ fill: "m3", apply: { fill: true } })]],
            },
            [["B1", "m4"]],
        ),
    ]);
    // A cell's gradient spreads in rectangles, not circles.
    await assert.rejects(
        callTool(session, "patch_sheet_cell_properties", {
            sheet: "Sales",
            range: "C1",
            fill: { gradient: { type: "radial", stops: given } },
        } as never),
        { code: "invalidRequest" },
    );
});

test("borders are laid edge by edge on each cell, the two diagonals sharing one line", async () => {
    const { session, executed } = workbook({ A3: "f3" });
    await callTool(session, "patch_sheet_cell_properties", {
        sheet: "Sales",
        range: "A1:B1",
        borders: { bottom: { style: "medium", color: "#FF0000" } },
        alignment: { horizontal: "center", wrapText: true },
    });
    // The left edge taken away, the one diagonal taken away leaving the
    // other's line, and the other restyled with the line laid.
    await callTool(session, "patch_sheet_cell_properties", {
        sheet: "Sales",
        range: "A3",
        borders: { left: null, diagonalUp: null, top: { style: "thin", color: "#000000" } },
    });
    await callTool(session, "patch_sheet_cell_properties", {
        sheet: "Sales",
        range: "A4",
        borders: { diagonalDown: { style: "double", color: "#FF0000" } },
    });
    const bottom = { bottom: { style: "medium", color: RED }, diagonalUp: false, diagonalDown: false, outline: false };
    const kept = {
        top: { style: "thin", color: BLACK },
        diagonal: { style: "thin", color: BLACK },
        diagonalUp: false,
        diagonalDown: true,
        outline: false,
    };
    const crossed = {
        diagonal: { style: "double", color: RED },
        diagonalUp: false,
        diagonalDown: true,
        outline: false,
    };
    assert.deepEqual(executed, [
        formatted(
            {
                borders: [["m1", bottom]],
                cellFormats: [
                    [
                        "m2",
                        cellFormat({
                            border: "m1",
                            alignment: { horizontal: "center", wrapText: true },
                            apply: { border: true, alignment: true },
                        }),
                    ],
                ],
            },
            [
                ["A1", "m2"],
                ["B1", "m2"],
            ],
        ),
        formatted(
            { borders: [["m3", kept]], cellFormats: [["m4", cellFormat({ border: "m3", apply: { border: true } })]] },
            [["A3", "m4"]],
        ),
        formatted(
            {
                borders: [["m5", crossed]],
                cellFormats: [["m6", cellFormat({ border: "m5", apply: { border: true } })]],
            },
            [["A4", "m6"]],
        ),
    ]);
});

test("a clear takes each cell back to the workbook's first format, and a block in it already is left", async () => {
    const { session, executed } = workbook({ A1: "f1", A2: "f0", B2: "f2" });
    await callTool(session, "clear_sheet_cell_properties", { sheet: "Sales", range: "A1:B2" });
    await callTool(session, "clear_sheet_cell_properties", { sheet: "Sales", range: "C1:D4" });
    // Nor does a patch that changes nothing.
    await callTool(session, "patch_sheet_cell_properties", { sheet: "Sales", range: "A1", font: { bold: true } });
    assert.deepEqual(executed, [
        formatted({}, [
            ["A1", "f0"],
            ["B2", "f0"],
        ]),
    ]);
});

test("whole rows or columns, too many cells, a sheet there isn't and a chartsheet are refused", async () => {
    const { session, executed } = workbook({});
    const bold = { font: { bold: true } };
    for (const [range, message] of [
        [
            "C:C",
            "`C:C` is whole rows or columns, which aren't formatted yet: give the block of cells they hold, such as `C2:C40`.",
        ],
        [
            "3:5",
            "`3:5` is whole rows or columns, which aren't formatted yet: give the block of cells they hold, such as `C2:C40`.",
        ],
        ["A1:Z1000", "`A1:Z1000` is 26,000 cells: format at most 10,000 a call."],
        ["Sales!A1", "`Sales!A1` isn't a block of cells in A1: give `B3:F40` or `B3`, without the sheet's name."],
    ] as const) {
        await assert.rejects(callTool(session, "patch_sheet_cell_properties", { sheet: "Sales", range, ...bold }), {
            code: "bad_range",
            message,
        });
    }
    await assert.rejects(callTool(session, "clear_sheet_cell_properties", { sheet: "Sales", range: "B:B" }), {
        code: "bad_range",
    });
    await assert.rejects(callTool(session, "patch_sheet_cell_properties", { sheet: "Nope", range: "A1", ...bold }), {
        code: "no_sheet",
    });
    await assert.rejects(callTool(session, "clear_sheet_cell_properties", { sheet: "Chart", range: "A1" }), {
        code: "no_cells",
    });
    // Nothing to set, or a value the schema doesn't take.
    for (const patch of [
        {},
        { font: { color: "red" } },
        { fill: "gradient" },
        { alignment: { textRotation: 200 } },
        { borders: { top: { style: "none", color: "#000000" } } },
    ] as object[]) {
        await assert.rejects(
            callTool(session, "patch_sheet_cell_properties", { sheet: "Sales", range: "A1", ...patch } as never),
            { code: "invalidRequest" },
            JSON.stringify(patch),
        );
    }
    assert.deepEqual(executed, []);
});

test("live: the sample workbook's cells formatted, patched again, cleared and undone", live, async () => {
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
        const sheet = "6-Month Schedule";
        // Past the used range, A1:Z27, in columns AB and AC.
        await callTool(session, "set_sheet_cell_content", { sheet, at: "AB1", rows: [["0.5"]] });
        const patched = await callTool(session, "patch_sheet_cell_properties", {
            sheet,
            range: "AB1:AC2",
            numberFormat: "0.00%",
            font: { bold: true, color: "#1F4E79" },
            fill: "#FFFF00",
            borders: { bottom: { style: "thin", color: "#000000" } },
            alignment: { horizontal: "center" },
        });
        assert.ok("formats" in patched);
        assert.equal(patched.range, "AB1:AC2");
        assert.equal(patched.formats.length, 1);
        const [format] = patched.formats;
        assert.deepEqual(format!.cells, ["AB1:AC2"]);
        assert.equal(format!.numberFormat, "0.00%");
        assert.equal(format!.font.bold, true);
        assert.equal(format!.font.color, "#1F4E79");
        assert.equal(format!.fill, "#FFFF00");
        assert.deepEqual(format!.borders, { bottom: { style: "thin", color: "#000000" } });
        assert.equal(format!.alignment.horizontal, "center");
        const shown = async () =>
            (await callTool(session, "read_sheet_cells", { sheet, range: "AB1" })).rows[0]!.cells[0];
        assert.equal(await shown(), "50.00%");
        // A font's field laid on its own keeps the rest.
        const italic = await callTool(session, "patch_sheet_cell_properties", {
            sheet,
            range: "AB1",
            font: { italic: true },
        });
        assert.ok("formats" in italic);
        assert.deepEqual(
            italic.formats.map(({ font: { bold, italic } }) => ({ bold, italic })),
            [{ bold: true, italic: true }],
        );
        const cleared = await callTool(session, "clear_sheet_cell_properties", { sheet, range: "AB1:AC2" });
        assert.ok(
            cleared.formats.every(
                ({ numberFormat, fill, borders, font }) =>
                    numberFormat === "General" && fill === "none" && !borders && !font.bold,
            ),
        );
        assert.equal(await shown(), "0.5");
        // Each is one step to undo.
        await callTool(session, "undo", {});
        const again = await callTool(session, "read_sheet_cell_properties", { sheet, range: "AB1" });
        assert.deepEqual(
            again.formats.map(({ numberFormat, font: { bold, italic } }) => ({ numberFormat, bold, italic })),
            [{ numberFormat: "0.00%", bold: true, italic: true }],
        );
        // Each format a read gives passes back as it is, and reads the same.
        const { formats } = await callTool(session, "read_sheet_cell_properties", { sheet, range: "A1:Z6" });
        assert.ok(formats.length > 1);
        for (const [index, { cells, ...format }] of formats.entries()) {
            const range = `AE${index + 1}`;
            const back = await callTool(session, "patch_sheet_cell_properties", { sheet, range, ...format } as never);
            assert.ok("formats" in back);
            assert.deepEqual(back.formats, [{ cells: [range], ...format }], cells[0]);
        }
    });
});
