import * as z from "zod";

import { defineTool } from "../../tool.ts";
import { columnAt, onCell, rowAt, tableNow, tableOn, textNow } from "./tables.ts";

/** Empty columns added to a table, as the editor's Insert Left and Insert Right add them. */
export const presentationAddTableColumns = defineTool({
    name: "add_table_columns",
    description:
        "Adds empty columns to a table, as one step to undo, each formatted as the column they're added beside " +
        "and as wide, and the table grows wider to hold them. Returns what every cell says after: " +
        "set_table_cells fills them.",
    input: z.strictObject({
        slide: z.string().describe("The id of the slide the table is on."),
        shape: z.string().describe("The table's id."),
        at: z
            .int()
            .min(1)
            .optional()
            .describe("The number the first of them is to have, counting from 1. Absent for after the last column."),
        count: z.int().min(1).max(100).default(1).describe("How many to add."),
    }),
    output: tableNow,
    errors: ["no_slide", "no_shape", "no_table"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, shape, at, count }) => {
        const table = tableOn(session, slide, shape);
        const index = Math.min((at ?? Infinity) - 1, table.columns.length);
        // Left of the column they're to take the place of, or right of the last.
        const before = index < table.columns.length;
        const column = columnAt(table, before ? index + 1 : table.columns.length);
        onCell(session, table, { row: rowAt(table, 1).id, column }, { createColumns: { before, count } });
        return textNow(session, table);
    },
});
