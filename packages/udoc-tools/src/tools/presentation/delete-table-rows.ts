import * as z from "zod";

import { rowsDeleted } from "../../table.ts";
import { defineTool } from "../../tool.ts";
import { executeAll, tableNow, tableOn, textNow } from "./tables.ts";

/** Rows deleted from a table. */
export const presentationDeleteTableRows = defineTool({
    name: "delete_table_rows",
    description:
        "Deletes rows from a table, as one step to undo, and the table grows shorter. Rows count from 1, as " +
        "read_slides gives the table's cells. A table keeps at least one: delete_shapes deletes a table whole. " +
        "Returns what every cell says after.",
    input: z.strictObject({
        slide: z.string().describe("The id of the slide the table is on."),
        shape: z.string().describe("The table's id."),
        rows: z.array(z.int().min(1)).min(1).describe("The numbers of the rows to delete."),
    }),
    output: tableNow,
    errors: ["no_slide", "no_shape", "no_table", "no_cell", "whole_table"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, shape, rows }) => {
        const table = tableOn(session, slide, shape);
        executeAll(session, table, [rowsDeleted(table, rows)]);
        return textNow(session, table);
    },
});
