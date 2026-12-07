import * as z from "zod";

import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { editing, rowAt, tableNow, tableOn, textNow } from "./tables.ts";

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
        const ids = [...new Set(rows.map((n) => rowAt(table, n).id))];
        if (ids.length === table.rows.length) {
            throw new ToolError(
                "whole_table",
                `That's every row of table ${shape}: a table keeps at least one. delete_shapes deletes the table.`,
            );
        }
        session.execute(editing(table, { deleteRows: { rows: ids } }));
        return textNow(session, table);
    },
});
