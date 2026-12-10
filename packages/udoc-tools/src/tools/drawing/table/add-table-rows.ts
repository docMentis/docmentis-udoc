import * as z from "zod";

import { rowsInserted } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { type OfficeTable, tableChanged, minting, tableIn, tableNow } from "./office.ts";

/** Empty rows added to a table, as the editor's Insert Above and Insert Below add them. */
export function addTableRows<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
>(office: OfficeTable<Address, Code, Properties, Read>) {
    return defineTool({
        name: "add_table_rows",
        description:
            "Adds empty rows to a table, as one step to undo, as the editor's Insert Above and Insert Below do: " +
            "each like the row they're added beside, as tall and its cells formatted as that row's, and the table " +
            "grows taller to hold them. Returns what every cell says after: set_table_cells fills them.",
        input: z.strictObject({
            ...office.address,
            row: z
                .int()
                .min(1)
                .optional()
                .describe("The number the first of them is to have, counting from 1. Absent for after the last row."),
            count: z.int().min(1).max(100).default(1).describe("How many to add."),
        }),
        output: tableNow(office),
        errors: [...office.errors, "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const table = tableIn(session, office, input);
            const { row, count } = input as unknown as { row?: number; count: number };
            session.execute(table.edit(rowsInserted(table, row, count, minting(session))));
            return await tableChanged(session, office, input, context);
        },
    });
}
