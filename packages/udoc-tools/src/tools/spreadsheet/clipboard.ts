import type { UDocSelection, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { CLIPBOARD, COPY_ERRORS, PASTE_ERRORS, copiedOutput, copyTo, pasteFrom } from "../../clipboard.ts";
import { changedNow, substitutionsOutput } from "../../settle.ts";
import { defineTool } from "../../tool.ts";
import { blockOf } from "./a1.ts";
import { selected, selectedIn } from "./get-editor-state.ts";
import { cellAt } from "./merges.ts";
import { worksheetNamed } from "./read-sheet-cells.ts";

/** A block of a worksheet's cells, as copy and paste take it. */
const block = {
    sheet: z.string().describe("The sheet's name, as get_structure gives it."),
    range: z.string().describe("The block, in A1 without the sheet's name, such as `B3:F40`, or `B3` for one cell."),
};

/** The codes of the `ToolError`s finding a block of a worksheet's cells rejects with. */
const BLOCK_ERRORS = ["no_sheet", "no_cells", "bad_range"] as const;

/** What's copied from a workbook, as the editor's Copy copies it, without selecting it. */
export const spreadsheetCopy = defineTool({
    name: "copy_of",
    description:
        "Copies a block of a worksheet's cells, as the editor's Copy does with it selected: what each cell " +
        `holds, its formula too, its format, and the merges inside the block. ${CLIPBOARD} Returns the text of ` +
        "what's copied, a row a line and its cells' values apart by tabs.",
    input: z.strictObject(block),
    output: copiedOutput,
    errors: [...BLOCK_ERRORS, ...COPY_ERRORS],
    readOnly: false,
    docTypes: ["spreadsheet"],
    run: async (session, { sheet, range }) => copyTo(session, cellsOn(session, sheet, range, "copy", "copied")),
});

/** What copy copied, pasted into a workbook as the editor's Paste pastes it, without selecting it. */
export const spreadsheetPaste = defineTool({
    name: "paste_at",
    description:
        "Pastes the cells copy_of last copied, as one step to undo, as Excel's Paste does with a block selected: " +
        "from the block's top-left cell, and repeated over a block that holds them a whole number of times each " +
        "way. Each cell gets what the copied one held, its format and the merges inside what was copied; a " +
        "formula's references move as far as its cell did, as a fill moves them, and an array formula's cells " +
        "paste their values. What was in the cells, and the merges they meet, go. Neither the selection nor " +
        "what was copied changes, so it pastes again. Returns the cells pasted, as get_editor_state gives a " +
        "selection.",
    input: z.strictObject(block),
    output: z.object({
        pasted: selected
            .optional()
            .describe("The cells pasted, as get_editor_state gives a selection. Absent where none was."),
        substitutions: substitutionsOutput,
    }),
    errors: [...BLOCK_ERRORS, ...PASTE_ERRORS],
    readOnly: false,
    docTypes: ["spreadsheet"],
    run: async (session, { sheet, range }, context) => {
        const target = cellsOn(session, sheet, range, "paste over", "pasted over");
        const pasted = pasteFrom(session, target, "copied cells paste over a worksheet's cells.");
        return await changedNow(session, context, "read_sheet_cells", () => ({
            pasted: selectedIn(session, pasted),
        }));
    },
});

/**
 * The block `range` of the worksheet named `name` selected, as the editor
 * holds a block of cells selected: its top-left cell the active one. Rejects
 * with a `no_sheet` `ToolError` for a sheet there isn't, `no_cells` for a
 * chartsheet, and `bad_range` for a range that isn't a block of cells, saying
 * it isn't `done` and what to `act` on.
 */
function cellsOn(session: WasmSession, name: string, range: string, act: string, done: string): UDocSelection {
    const id = worksheetNamed(session, name);
    const area = blockOf(range, { act, done });
    const first = cellAt(session, id, name, area.top, area.left);
    const last = cellAt(session, id, name, area.bottom, area.right);
    const ranges = [{ firstRow: first.row, firstCol: first.column, lastRow: last.row, lastCol: last.column }];
    return { spreadsheet: { cells: { sheet: id, ranges, activeRange: 0, activeCell: first, entry: null } } };
}
