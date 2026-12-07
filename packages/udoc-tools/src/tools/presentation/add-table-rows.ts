import * as z from "zod";

import { rowsAdded } from "../../table.ts";
import { defineTool } from "../../tool.ts";
import { onCell, tableNow, tableOn, textNow } from "./tables.ts";

/** Empty rows added to a table, as the editor's Insert Above and Insert Below add them. */
export const presentationAddTableRows = defineTool({
    name: "add_table_rows",
    description:
        "Adds empty rows to a table, as one step to undo, each formatted as the row they're added beside, and the " +
        "table grows taller to hold them. Returns what every cell says after: set_table_cells fills them.",
    input: z.strictObject({
        slide: z.string().describe("The id of the slide the table is on."),
        shape: z.string().describe("The table's id."),
        at: z
            .int()
            .min(1)
            .optional()
            .describe("The number the first of them is to have, counting from 1. Absent for after the last row."),
        count: z.int().min(1).max(100).default(1).describe("How many to add."),
    }),
    output: tableNow,
    errors: ["no_slide", "no_shape", "no_table"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, shape, at, count }) => {
        const table = tableOn(session, slide, shape);
        onCell(session, table, rowsAdded(table, at, count));
        return textNow(session, table);
    },
});
