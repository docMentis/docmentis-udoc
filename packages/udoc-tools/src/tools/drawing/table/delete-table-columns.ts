import * as z from "zod";

import { columnsDeleted } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";

/** Columns deleted from a table. */
export function deleteTableColumns<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
>(office: OfficeTable<Address, Code, Properties, Read>) {
    return defineTool({
        name: "delete_table_columns",
        description:
            "Deletes columns from a table, as one step to undo, and the table grows narrower. Columns count from " +
            `1, as ${office.reads} gives the table's cells. A table keeps at least one: ${office.deletes}. ` +
            "Returns what every cell says after.",
        input: z.strictObject({
            ...office.address,
            columns: z.array(z.int().min(1)).min(1).describe("The numbers of the columns to delete."),
        }),
        output: tableNow(office),
        errors: [...office.errors, "no_cell", "whole_table", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const table = tableIn(session, office, input);
            const { columns } = input as unknown as { columns: number[] };
            session.execute(table.edit(columnsDeleted(table, columns)));
            return await tableChanged(session, office, input, context);
        },
    });
}
