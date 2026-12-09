import type {
    GridCellRef,
    GridDrawingAnchor,
    GridDrawingMarker,
    WasmSession,
    WorksheetView,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { anyShape, kindOf, SHAPE_KINDS } from "../../shapes.ts";
import { defineTool } from "../../tool.ts";

/** A sheet's reads, as the engine gives them: `spreadsheet.model.sheet(id)`. */
type SheetReads = ReturnType<WasmSession["spreadsheet"]["model"]["sheet"]>;

/** A size, in points. */
const size = z.object({ width: z.number(), height: z.number() });

/**
 * A workbook's structure: its sheets in order, each with where its cells
 * hold anything, its frozen panes, its tables and the drawings over its
 * cells; and its defined names.
 */
export const spreadsheetGetStructure = defineTool({
    name: "get_structure",
    description:
        "Gives the workbook's structure without its cells' content: every sheet in tab order, by number and " +
        "name, whether it's hidden, its used range, the rows and columns its frozen panes keep in view, its " +
        "tables with their header rows, whether it has pivot tables, and its charts, pictures and shapes, each " +
        "with where the file anchors it; and the names defined in it, each with the range or formula it stands " +
        "for. Call it first, to find your way around and decide what to read. It reads every sheet, so on a " +
        "large workbook it takes a moment.",
    input: z.strictObject({}),
    output: z.object({
        sheets: z.array(
            z.object({
                n: z.int().min(1).describe("Its number, counting from 1, in tab order."),
                name: z.string().describe("Its name, as its tab shows it."),
                hidden: z.literal(true).optional().describe("Present for a sheet hidden from the tabs."),
                chartsheet: z
                    .literal(true)
                    .optional()
                    .describe("Present for a chartsheet, a chart on a sheet of its own, with no cells."),
                usedRange: z
                    .string()
                    .optional()
                    .describe(
                        "Its used range, as Excel's UsedRange has it, such as `A1:F120`: from the first row and " +
                            "column holding a value, a formula, a format, a row height or a merge to the last. " +
                            "Formatted cells can take it past the last value. Absent for a sheet with nothing in it.",
                    ),
                frozen: z
                    .object({
                        rows: z.int().min(1).optional().describe("How many rows stay in view at the top."),
                        columns: z.int().min(1).optional().describe("How many columns stay in view at the left."),
                    })
                    .optional()
                    .describe("What its frozen panes keep in view as it scrolls. Absent where none are frozen."),
                tables: z
                    .array(
                        z.object({
                            name: z.string().describe("Its name, as a formula names it, such as `Sales`."),
                            range: z
                                .string()
                                .describe("Its cells, its header and totals rows among them, such as `A1:D40`."),
                            headers: z
                                .array(z.string())
                                .optional()
                                .describe("Its header row's column names, in order. Absent for a table without one."),
                            totalsRow: z
                                .literal(true)
                                .optional()
                                .describe("Present where its last row is a totals row."),
                        }),
                    )
                    .optional()
                    .describe("Its tables, Excel's Format as Table ranges. Absent for none."),
                pivotTables: z
                    .literal(true)
                    .optional()
                    .describe("Present where it has a pivot table, which the tools don't read further."),
                drawings: z
                    .array(
                        z.object({
                            id: z.string().describe("Its id."),
                            kind: z
                                .enum(SHAPE_KINDS)
                                .describe(
                                    "What it is: `shape` for a text box or a drawn shape, `diagram` for a SmartArt " +
                                        "graphic, `object` for an embedded one.",
                                ),
                            name: z.string().describe("Its name, as the Selection Pane lists it."),
                            cells: z
                                .string()
                                .optional()
                                .describe(
                                    "For one that moves and sizes with its cells: the cells it stands over, from the " +
                                        "one its top-left corner is in to the one its bottom-right corner is in, " +
                                        "such as `E2:K18`.",
                                ),
                            at: z
                                .string()
                                .optional()
                                .describe(
                                    "For one that moves with a cell but keeps its size: the cell its top-left " +
                                        "corner is in, such as `E2`.",
                                ),
                            position: z
                                .object({ x: z.number(), y: z.number() })
                                .optional()
                                .describe(
                                    "For one that stays put as its cells move: its top-left corner, in points " +
                                        "from the sheet's top-left corner.",
                                ),
                            size: size
                                .optional()
                                .describe("For one that keeps its size, with `at` or `position`: its size, in points."),
                        }),
                    )
                    .optional()
                    .describe(
                        "Its charts, pictures and shapes, back to front, each where the file anchors it. One whose " +
                            "rows or columns are gone has none of `cells`, `at` and `position`.",
                    ),
            }),
        ),
        names: z
            .array(
                z.object({
                    name: z
                        .string()
                        .describe(
                            "The name, which a formula can use in place of what it stands for: one Excel defines, " +
                                "such as `Print_Area`, among them.",
                        ),
                    sheet: z
                        .string()
                        .optional()
                        .describe("The name of the sheet it belongs to. Absent for one every sheet sees."),
                    formula: z
                        .string()
                        .describe("What it stands for, a formula without its `=`, such as `Sheet1!$A$1:$F$20`."),
                }),
            )
            .optional()
            .describe("The names defined in it, as the Name Manager lists them. Absent for none."),
    }),
    readOnly: true,
    docTypes: ["spreadsheet"],
    run: async (session) => {
        const { model } = session.spreadsheet;
        const { root } = model;
        const { sheets } = root.sheetList();
        const named = new Map(sheets.map(({ id, name }) => [id, name]));
        const names = root
            .definedNames()
            // The Name Manager doesn't list a hidden name.
            .filter(({ hidden }) => !hidden)
            .map(({ name, sheet, formula }) => {
                const owner = sheet !== null ? named.get(sheet) : undefined;
                // A name Excel defines is stored with a prefix the Name Manager doesn't show.
                const shown = name.replace(/^_xlnm\./u, "");
                return { name: shown, ...(owner !== undefined ? { sheet: owner } : {}), formula: formula.text };
            });
        return {
            sheets: sheets.map(({ id, name, state }, index) => ({
                n: index + 1,
                name,
                ...(state !== "visible" ? { hidden: true as const } : {}),
                ...told(model.sheet(id)),
            })),
            ...(names.length > 0 ? { names } : {}),
        };
    },
});

/** What get_structure tells of a sheet's make-up: nothing it lacks. */
function told(sheet: SheetReads) {
    const drawings = (sheet.drawing.dump()?.anchors ?? []).map((anchor) => drawingOf(sheet, anchor));
    // A1 is on every worksheet, and on no chartsheet, which has no cells.
    const a1 = sheet.cellRef("A1");
    if (!a1) return { chartsheet: true as const, ...(drawings.length > 0 ? { drawings } : {}) };
    const usedRange = sheet.usedRange();
    const frozen = frozenOf(sheet, sheet.views()[0], a1);
    const tables = sheet.tables.dump().flatMap(({ displayName, range, headerRowCount, totalsRowCount, columns }) => {
        const first = sheet.cellAddress({ row: range.firstRow, column: range.firstCol });
        const last = sheet.cellAddress({ row: range.lastRow, column: range.lastCol });
        if (first === undefined || last === undefined) return [];
        return [
            {
                name: displayName,
                range: `${first}:${last}`,
                ...(headerRowCount > 0 ? { headers: columns.map((column) => column.name) } : {}),
                ...(totalsRowCount > 0 ? { totalsRow: true as const } : {}),
            },
        ];
    });
    return {
        ...(usedRange !== undefined ? { usedRange } : {}),
        ...(frozen ? { frozen } : {}),
        ...(tables.length > 0 ? { tables } : {}),
        ...(sheet.fixedContent().includes("pivotTable") ? { pivotTables: true as const } : {}),
        ...(drawings.length > 0 ? { drawings } : {}),
    };
}

/**
 * How many rows and columns `view`'s frozen panes keep in view: those from
 * its top left cell to the first that scrolls. None where it freezes none.
 */
function frozenOf(sheet: SheetReads, view: WorksheetView | undefined, a1: GridCellRef) {
    const state = view?.pane?.state;
    if (!state || "split" in state) return undefined;
    const { row, column } = "frozen" in state ? state.frozen : state.frozenSplit;
    const top = placeOf(sheet.cellAddress(view.topLeftCell ?? a1));
    const scrolls = {
        row: row !== null ? placeOf(sheet.cellAddress({ row, column: a1.column }))?.row : undefined,
        column: column !== null ? placeOf(sheet.cellAddress({ row: a1.row, column }))?.column : undefined,
    };
    if (!top) return undefined;
    const rows = scrolls.row !== undefined ? scrolls.row - top.row : 0;
    const columns = scrolls.column !== undefined ? scrolls.column - top.column : 0;
    if (rows <= 0 && columns <= 0) return undefined;
    return { ...(rows > 0 ? { rows } : {}), ...(columns > 0 ? { columns } : {}) };
}

/** `anchor`'s object, what it is, and where the file anchors it on `sheet`. */
function drawingOf(sheet: SheetReads, { id, placement, tree }: GridDrawingAnchor) {
    const told = { id, kind: kindOf(tree.root), name: anyShape(tree.root).nonVisual.name };
    if ("oneCell" in placement) return { ...told, ...atCell(sheet, placement.oneCell.from, placement.oneCell.extents) };
    if ("absolute" in placement) {
        const { position, extents } = placement.absolute;
        return { ...told, position: { x: position.x, y: position.y }, size: sized(extents) };
    }
    const { from, to, editAs } = placement.twoCell;
    // Once it keeps its size, or its place, that's what places it, not its corners.
    if (typeof editAs === "object" && "oneCell" in editAs && editAs.oneCell.kept) {
        return { ...told, ...atCell(sheet, from, editAs.oneCell.kept) };
    }
    if (typeof editAs === "object" && "absolute" in editAs && editAs.absolute.kept) {
        const [position, extents] = editAs.absolute.kept;
        return { ...told, position: { x: position.x, y: position.y }, size: sized(extents) };
    }
    const cells = cellsBetween(sheet, from, to);
    return { ...told, ...(cells !== undefined ? { cells } : {}) };
}

/** An object at `from`'s cell on `sheet`, `extents` in size: none of the cell where its row or column is gone. */
function atCell(sheet: SheetReads, from: GridDrawingMarker, extents: { width: number; height: number }) {
    const at = sheet.cellAddress({ row: from.row, column: from.column });
    return { ...(at !== undefined ? { at } : {}), size: sized(extents) };
}

function sized({ width, height }: { width: number; height: number }) {
    return { width, height };
}

/**
 * The cells of `sheet` from the one corner `from` is in to the one corner
 * `to` is in, `to` on a cell's top or left edge standing in the cell before,
 * the box ending there. None where a corner's row or column is gone.
 */
function cellsBetween(sheet: SheetReads, from: GridDrawingMarker, to: GridDrawingMarker): string | undefined {
    const first = placeOf(sheet.cellAddress({ row: from.row, column: from.column }));
    const corner = placeOf(sheet.cellAddress({ row: to.row, column: to.column }));
    if (!first || !corner) return undefined;
    const end = (start: number, at: number, offset: number) =>
        offset <= 0 && at > start ? at - 1 : Math.max(at, start);
    const last = {
        row: end(first.row, corner.row, to.rowOffset),
        column: end(first.column, corner.column, to.columnOffset),
    };
    const [a, b] = [addressOf(first), addressOf(last)];
    return a === b ? a : `${a}:${b}`;
}

/** The row and column of A1 address `address`, counting from 0: `B3` is row 2, column 1. None for none. */
function placeOf(address: string | undefined): { row: number; column: number } | undefined {
    const parts = address !== undefined ? /^\$?([A-Z]+)\$?(\d+)$/u.exec(address) : null;
    if (!parts) return undefined;
    let column = 0;
    for (const letter of parts[1]!) column = column * 26 + letter.charCodeAt(0) - 64;
    return { row: Number(parts[2]) - 1, column: column - 1 };
}

/** The A1 address of the cell at `row` and `column`, counting from 0. */
function addressOf({ row, column }: { row: number; column: number }): string {
    let letters = "";
    for (let n = column + 1; n > 0; n = Math.floor((n - 1) / 26))
        letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
    return `${letters}${row + 1}`;
}
