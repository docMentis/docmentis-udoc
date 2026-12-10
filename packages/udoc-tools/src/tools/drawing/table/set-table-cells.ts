import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { cellsSet } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";

/** A table's cells' text, set: what each said replaced whole, in the format it had. */
export function setTableCells<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
>(office: OfficeTable<Address, Code, Properties, Read>) {
    return defineTool({
        name: "set_table_cells",
        description:
            "Sets the text of a table's cells, as one step to undo: each cell's replaced by its `text`, a " +
            "paragraph per line, in the format of the one in its place, as replace_text keeps it. Rows and columns " +
            `count from 1, as ${office.reads} gives the table's cells. Returns what every cell says after. ` +
            "add_table_rows and add_table_columns make room for more.",
        input: z.strictObject({
            ...office.address,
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
        output: tableNow(office),
        errors: [...office.errors, "no_cell", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const table = tableIn(session, office, input);
            const { cells } = input as unknown as { cells: { row: number; column: number; text: string }[] };
            executeAll(
                session,
                cellsSet(table, cells).map((command) => table.edit(command)),
            );
            return await tableChanged(session, office, input, context);
        },
    });
}
