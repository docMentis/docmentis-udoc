import * as z from "zod";

import { cellsSet } from "../../table.ts";
import { defineTool } from "../../tool.ts";
import { executeAll, tableNow, tableOn, textNow } from "./tables.ts";

/** A table's cells' text, set: what each said replaced whole, in the format it had. */
export const presentationSetTableCells = defineTool({
    name: "set_table_cells",
    description:
        "Sets the text of a table's cells, as one step to undo: each cell's replaced by its `text`, a paragraph " +
        "per line, in the format of the one in its place, as set_shape_text keeps it. Rows and columns count from " +
        "1, as read_slides gives the table's cells. Returns what every cell says after. add_table_rows and " +
        "add_table_columns make room for more.",
    input: z.strictObject({
        slide: z.string().describe("The id of the slide the table is on."),
        shape: z.string().describe("The table's id."),
        cells: z
            .array(
                z.strictObject({
                    row: z.int().min(1).describe("Its row's number."),
                    column: z.int().min(1).describe("Its column's number."),
                    text: z.string().describe("Its new text, a line per paragraph. Empty clears it."),
                }),
            )
            .min(1)
            .describe("The cells to set."),
    }),
    output: tableNow,
    errors: ["no_slide", "no_shape", "no_table", "no_cell"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, shape, cells }) => {
        const table = tableOn(session, slide, shape);
        executeAll(session, table, cellsSet(table, cells));
        return textNow(session, table);
    },
});
