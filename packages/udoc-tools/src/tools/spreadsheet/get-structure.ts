import type {
    GridCellRef,
    GridDrawingAnchor,
    GridDrawingMarker,
    WasmSession,
    WorksheetView,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { shapeFields, shapeHead } from "../../read.ts";
import { anyShape, kindOf } from "../../shapes.ts";
import { defineTool } from "../../tool.ts";
import { addressOf, placeOf } from "./a1.ts";

/** A sheet's reads, as the engine gives them: `spreadsheet.model.sheet(id)`. */
type SheetReads = ReturnType<WasmSession["spreadsheet"]["model"]["sheet"]>;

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
                tabColor: z
                    .string()
                    .optional()
                    .describe("Its tab's color, as Excel draws it, `#RRGGBB`. Absent for a tab in no color."),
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
                            ...shapeFields,
                            name: z.string().describe("Its name, as the Selection Pane lists it."),
                            cells: z
                                .string()
                                .optional()
                                .describe(
                                    "For one that moves and sizes with its cells: the cells it stands over, from the " +
                                        "one its top-left corner is in to the one its bottom-right corner is in, " +
                                        "such as `E2:K18`.",
                                ),
                            cell: z
                                .string()
                                .optional()
                                .describe(
                                    "For one that moves with a cell but keeps its size: the cell its top-left " +
                                        "corner is in, such as `E2`.",
                                ),
                            x: z
                                .number()
                                .optional()
                                .describe(
                                    "For one that stays put as its cells move: how far its left edge is from the " +
                                        "sheet's, in points.",
                                ),
                            y: z
                                .number()
                                .optional()
                                .describe(
                                    "For one that stays put: how far its top edge is from the sheet's, in points.",
                                ),
                            width: z
                                .number()
                                .optional()
                                .describe(
                                    "For one that keeps its size, with `cell` or `x` and `y`: its width, in points.",
                                ),
                            height: z.number().optional().describe("Its height, in points, with `width`."),
                        }),
                    )
                    .optional()
                    .describe(
                        "Its charts, pictures and shapes, back to front, each where the file anchors it. One whose " +
                            "rows or columns are gone has none of `cells`, `cell` and `x`.",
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
                ...tabColorOf(session, index),
                ...told(model.sheet(id)),
            })),
            ...(names.length > 0 ? { names } : {}),
        };
    },
});

/** The color of the tab of the sheet at `index` in tab order, as Excel draws it: none for a tab in no color. */
function tabColorOf(session: WasmSession, index: number): { tabColor?: string } {
    const color = session.planeTabColor(index);
    if (!color) return {};
    const hex = (n: number) => n.toString(16).padStart(2, "0").toUpperCase();
    return { tabColor: `#${hex(color.r)}${hex(color.g)}${hex(color.b)}` };
}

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
    const told = shapeHead(id, anyShape(tree.root).nonVisual, kindOf(tree.root));
    if ("oneCell" in placement) return { ...told, ...atCell(sheet, placement.oneCell.from, placement.oneCell.extents) };
    if ("absolute" in placement) return { ...told, ...fixed(placement.absolute.position, placement.absolute.extents) };
    const { from, to, editAs } = placement.twoCell;
    // Once it keeps its size, or its place, that's what places it, not its corners.
    if (typeof editAs === "object" && "oneCell" in editAs && editAs.oneCell.kept) {
        return { ...told, ...atCell(sheet, from, editAs.oneCell.kept) };
    }
    if (typeof editAs === "object" && "absolute" in editAs && editAs.absolute.kept) {
        return { ...told, ...fixed(...editAs.absolute.kept) };
    }
    const cells = cellsBetween(sheet, from, to);
    return { ...told, ...(cells !== undefined ? { cells } : {}) };
}

/** An object at `from`'s cell on `sheet`, `extents` in size: none of the cell where its row or column is gone. */
function atCell(sheet: SheetReads, from: GridDrawingMarker, { width, height }: { width: number; height: number }) {
    const cell = sheet.cellAddress({ row: from.row, column: from.column });
    return { ...(cell !== undefined ? { cell } : {}), width, height };
}

/** An object fixed at `position` on its sheet, `extents` in size. */
function fixed({ x, y }: { x: number; y: number }, { width, height }: { width: number; height: number }) {
    return { x, y, width, height };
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
