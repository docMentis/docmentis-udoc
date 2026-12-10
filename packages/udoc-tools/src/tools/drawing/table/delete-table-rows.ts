import * as z from "zod";

import { rowsDeleted } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { cellsNow, type OfficeTable, tableIn, tableNow } from "./office.ts";

/** Rows deleted from a table. */
export function deleteTableRows<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Cell,
>(office: OfficeTable<Address, Code, Properties, Cell>) {
    return defineTool({
        name: "delete_table_rows",
        description:
            "Deletes rows from a table, as one step to undo, and the table grows shorter. Rows count from 1, as " +
            `${office.reads} gives the table's cells. A table keeps at least one: ${office.deletes}. Returns ` +
            "what every cell says after.",
        input: z.strictObject({
            ...office.address,
            rows: z.array(z.int().min(1)).min(1).describe("The numbers of the rows to delete."),
        }),
        output: tableNow(office),
        errors: [...office.errors, "no_cell", "whole_table"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input) => {
            const table = tableIn(session, office, input);
            const { rows } = input as unknown as { rows: number[] };
            session.execute(table.edit(rowsDeleted(table, rows)));
            return cellsNow(session, office, input);
        },
    });
}
