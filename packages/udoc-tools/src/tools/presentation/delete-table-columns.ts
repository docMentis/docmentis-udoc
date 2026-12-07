import * as z from "zod";

import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { columnAt, editing, tableNow, tableOn, textNow } from "./tables.ts";

/** Columns deleted from a table. */
export const presentationDeleteTableColumns = defineTool({
    name: "delete_table_columns",
    description:
        "Deletes columns from a table, as one step to undo, and the table grows narrower. Columns count from 1, " +
        "as read_slides gives the table's cells. A table keeps at least one: delete_shapes deletes a table " +
        "whole. Returns what every cell says after.",
    input: z.strictObject({
        slide: z.string().describe("The id of the slide the table is on."),
        shape: z.string().describe("The table's id."),
        columns: z.array(z.int().min(1)).min(1).describe("The numbers of the columns to delete."),
    }),
    output: tableNow,
    errors: ["no_slide", "no_shape", "no_table", "no_cell", "whole_table"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, shape, columns }) => {
        const table = tableOn(session, slide, shape);
        const ids = [...new Set(columns.map((n) => columnAt(table, n)))];
        if (ids.length === table.columns.length) {
            throw new ToolError(
                "whole_table",
                `That's every column of table ${shape}: a table keeps at least one. delete_shapes deletes the table.`,
            );
        }
        session.execute(editing(table, { deleteColumns: { columns: ids } }));
        return textNow(session, table);
    },
});
