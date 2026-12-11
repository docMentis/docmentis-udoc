import type { GridCellWrite } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";
import * as z from "zod";

import { execute } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { LAST_COLUMN, LAST_ROW, addressOf, placeOf } from "./a1.ts";
import { cellsOutput, cellsRead, worksheetNamed } from "./read-cells.ts";

/** A cell's A1 address on its sheet, such as `B3`. */
const A1 = /^\$?([A-Za-z]{1,3})\$?([1-9]\d*)$/u;

/** Writes a block of a sheet's cells, each as the text typed into it. */
export const spreadsheetSetCells = defineTool({
    name: "set_cells",
    description:
        "Writes a block of a sheet's cells, as one step to undo, each as if its text were typed into it in " +
        "Excel: `=` starts a formula, `=SUM(B2:B9)`; `'` keeps what follows as text, `'00123`; `TRUE`, `FALSE` " +
        "and an error code such as `#N/A` are themselves; a number is a number, `1,234`, `$5` and `50%` " +
        "(0.5) among them, shown in the cell's own number format; anything else is text. A date or a time " +
        "typed is text too: `=DATE(2026,1,2)` gives a date's serial number, which a cell in a date format " +
        "shows as the date. Empty text clears a cell and `null` leaves it as it is. Each cell keeps its " +
        "format, and the formulas reading the cells are calculated again. Give the sheet by name and the " +
        "block by its top-left cell, the rows going down from it, each its cells across. Returns the cells " +
        "written as read_cells reads them after; read_cells reads what the formulas elsewhere came to.",
    input: z.strictObject({
        sheet: z.string().describe("The sheet's name, as get_structure gives it."),
        at: z.string().regex(A1).describe("The block's top-left cell, such as `B3`, without the sheet."),
        rows: z
            .array(
                z
                    .array(z.string().nullable())
                    .min(1)
                    .describe("A row's cells, from `at`'s column across: each one's text, or `null` to leave it."),
            )
            .min(1)
            .describe("The rows, from `at`'s row down."),
    }),
    output: cellsOutput,
    errors: ["no_sheet", "no_cells", "bad_range", "bad_formula"],
    readOnly: false,
    docTypes: ["spreadsheet"],
    run: async (session, { sheet: name, at, rows }) => {
        const id = worksheetNamed(session, name);
        const first = placeOf(at)!;
        const area = {
            top: first.row,
            left: first.column,
            bottom: first.row + rows.length - 1,
            right: first.column + Math.max(...rows.map((row) => row.length)) - 1,
        };
        if (area.bottom > LAST_ROW || area.right > LAST_COLUMN) {
            throw new ToolError(
                "bad_range",
                `The block from ${addressOf(first)}, ${rows.length} rows down and ${area.right - area.left + 1} ` +
                    `columns across, runs past the sheet's last row or column, ` +
                    `${addressOf({ row: LAST_ROW, column: LAST_COLUMN })}.`,
            );
        }
        const sheet = session.spreadsheet.model.sheet(id);
        // Every cell's content first, so a formula refused leaves nothing written.
        const cells: GridCellWrite[] = [];
        for (const [down, row] of rows.entries()) {
            for (const [across, text] of row.entries()) {
                if (text === null) continue;
                const address = addressOf({ row: first.row + down, column: first.column + across });
                const cell = sheet.cellRef(address);
                if (!cell) throw new ToolError("bad_range", `Sheet \`${name}\` has no cell ${address}.`);
                let content;
                try {
                    content = session.spreadsheet.entryContent(id, cell, text);
                } catch (error) {
                    if (UDocError.from(error).code !== "invalidRequest") throw error;
                    throw new ToolError(
                        "bad_formula",
                        `${address}'s \`${text}\` isn't a formula Excel takes, so nothing was written. Correct ` +
                            "it, or start it with `'` to write it as text.",
                    );
                }
                if (content) cells.push({ cell, content });
            }
        }
        if (cells.length > 0) {
            execute(session, { spreadsheet: { editWorksheet: { sheet: id, command: { setCells: { cells } } } } });
        }
        return cellsRead(session, name, id, area);
    },
});
