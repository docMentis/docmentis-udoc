import type {
    GridCellMergeWrite,
    GridCellRef,
    GridCellWrite,
    UDocCommand,
    WasmSession,
    WorksheetCommand,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { executeAll } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { type Area, addressOf, blockOf, onSheet, placeOf, rangeOf } from "./a1.ts";
import { patching } from "./cell-formats.ts";
import { mergesIn, worksheetNamed } from "./read-sheet-cells.ts";

/** The block of cells a tool that merges or unmerges them takes. */
const block = {
    sheet: z.string().describe("The sheet's name, as get_structure gives it."),
    range: z
        .string()
        .describe("The block of cells, in A1 without the sheet: `B3:F40`, as read_sheet_cells gives them."),
};

/** What a tool that merges or unmerges cells returns. */
const mergesOutput = z.object({
    sheet: z.string().describe("The sheet's name."),
    merged: z
        .array(z.string())
        .describe("The merged areas the block meets after, such as `A1:C1`, as read_sheet_cells gives them."),
});

/** A block of cells merged into one, as Excel's Merge Cells, Merge Across and Merge & Center merge them. */
export const spreadsheetMergeSheetCells = defineTool({
    name: "merge_sheet_cells",
    description:
        "Merges a block of a sheet's cells into one, as one step to undo, as Excel's Merge Cells does: the " +
        "merged cell shows the block's top-left cell, and the block's other cells are emptied, as Excel warns. " +
        "With `across`, each row of the block is merged on its own, as Merge Across does; with `center`, the " +
        "block's cells are centered too, as Merge & Center does. Each merge the block meets is taken away " +
        "first, whole. Refused where it would leave part of an array formula, as Excel refuses. Give the sheet " +
        "by name and the block in A1. Returns the merged areas the block meets after, and how many cells it " +
        "emptied.",
    input: z.strictObject({
        ...block,
        across: z.boolean().default(false).describe("Whether to merge each of its rows on its own."),
        center: z.boolean().default(false).describe("Whether to center its cells' text across the merge too."),
    }),
    output: mergesOutput.extend({
        emptied: z.int().min(0).describe("How many cells it emptied, the content each held gone with the merge."),
    }),
    errors: ["no_sheet", "no_cells", "bad_range"],
    readOnly: false,
    docTypes: ["spreadsheet"],
    run: async (session, { sheet: name, range, across, center }) => {
        const id = worksheetNamed(session, name);
        const area = blockOf(range, { act: "merge", done: "merged" });
        const merges = takenAway(session, id, area);
        const emptied: GridCellWrite[] = [];
        const blocks = across ? rowsOf(area) : [area];
        for (const each of blocks.filter(({ top, bottom, left, right }) => top < bottom || left < right)) {
            const anchor = cellAt(session, id, name, each.top, each.left);
            const last = cellAt(session, id, name, each.bottom, each.right);
            const merge: GridCellMergeWrite = {
                anchor,
                range: { firstRow: anchor.row, firstCol: anchor.column, lastRow: last.row, lastCol: last.column },
            };
            const held = merges.findIndex((write) => sameCell(write.anchor, anchor));
            if (held >= 0) merges[held] = merge;
            else merges.push(merge);
            emptied.push(...emptiedIn(session, id, name, each));
        }
        const commands: WorksheetCommand[] = [];
        // The merges first, so a merge the engine refuses leaves every cell as it was.
        if (merges.length > 0) commands.push({ setCellMerges: { merges } });
        if (emptied.length > 0) commands.push({ setCellContent: { cells: emptied } });
        const centered = center
            ? patching(session, id, name, area, { alignment: { horizontal: "center" } })
            : undefined;
        if (centered) commands.push(centered);
        executeAll(
            session,
            commands.map((command) => onWorksheet(id, command)),
        );
        return { sheet: name, merged: mergesIn(session, id, area), emptied: emptied.length };
    },
});

/** The merges a block of cells meets taken away, as Excel's Unmerge Cells takes them away. */
export const spreadsheetUnmergeSheetCells = defineTool({
    name: "unmerge_sheet_cells",
    description:
        "Unmerges each merged area a block of a sheet's cells meets, whole, as one step to undo, as Excel's " +
        "Unmerge Cells does: each of its cells shows its own content again, the top-left one what the merge " +
        "showed. Give the sheet by name and the block in A1. Returns the merged areas the block meets after: " +
        "none.",
    input: z.strictObject(block),
    output: mergesOutput,
    errors: ["no_sheet", "no_cells", "bad_range"],
    readOnly: false,
    docTypes: ["spreadsheet"],
    run: async (session, { sheet: name, range }) => {
        const id = worksheetNamed(session, name);
        const area = blockOf(range, { act: "unmerge", done: "unmerged" });
        const merges = takenAway(session, id, area);
        if (merges.length > 0) executeAll(session, [onWorksheet(id, { setCellMerges: { merges } })]);
        return { sheet: name, merged: mergesIn(session, id, area) };
    },
});

/** Each merge on worksheet `id` that `area` meets, taken away. */
function takenAway(session: WasmSession, id: string, area: Area): GridCellMergeWrite[] {
    const sheet = session.spreadsheet.model.sheet(id);
    return sheet.merges().flatMap(({ firstRow, firstCol, lastRow, lastCol }) => {
        const first = placeOf(sheet.cellAddress({ row: firstRow, column: firstCol }));
        const last = placeOf(sheet.cellAddress({ row: lastRow, column: lastCol }));
        if (!first || !last) return [];
        const meets =
            first.row <= area.bottom && area.top <= last.row && first.column <= area.right && area.left <= last.column;
        return meets ? [{ anchor: { row: firstRow, column: firstCol }, range: null }] : [];
    });
}

/** The cells of `area` but its top-left one that hold anything, each emptied. */
function emptiedIn(session: WasmSession, id: string, name: string, area: Area): GridCellWrite[] {
    const content = session.spreadsheet.cellContent(onSheet(name, rangeOf(area)));
    const emptied: GridCellWrite[] = [];
    content.forEach((cells, r) =>
        cells.forEach(({ value, formula }, c) => {
            const [row, column] = [area.top + r, area.left + c];
            if ((r === 0 && c === 0) || (value === null && formula === null)) return;
            emptied.push({ cell: cellAt(session, id, name, row, column), content: { value: "empty" } });
        }),
    );
    return emptied;
}

/** Each row of `area`, a block of its own. */
function rowsOf(area: Area): Area[] {
    return Array.from({ length: area.bottom - area.top + 1 }, (_, index) => ({
        ...area,
        top: area.top + index,
        bottom: area.top + index,
    }));
}

/**
 * The engine's id for the cell at `row`, `column` of worksheet `id`, named
 * `name`. Rejects with a `bad_range` `ToolError` for a cell it hasn't.
 */
export function cellAt(session: WasmSession, id: string, name: string, row: number, column: number): GridCellRef {
    const address = addressOf({ row, column });
    const cell = session.spreadsheet.model.sheet(id).cellRef(address);
    if (!cell) throw new ToolError("bad_range", `Sheet \`${name}\` has no cell ${address}.`);
    return cell;
}

/** Whether `a` and `b` are one cell. */
function sameCell(a: GridCellRef, b: GridCellRef): boolean {
    return a.row === b.row && a.column === b.column;
}

/** `command` on worksheet `id`. */
function onWorksheet(id: string, command: WorksheetCommand): UDocCommand {
    return { spreadsheet: { editWorksheet: { sheet: id, command } } };
}
