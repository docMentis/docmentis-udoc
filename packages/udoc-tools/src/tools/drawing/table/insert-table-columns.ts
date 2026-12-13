import * as z from "zod";

import { execute } from "../../../edit.ts";
import { columnsInserted } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { recording, UNTRACKED } from "../../../track.ts";
import { type OfficeTable, tableChanged, minting, tableIn, tableNow } from "./office.ts";

/** Empty columns inserted into a table, as the editor's Insert Left and Insert Right insert them. */
export function insertTableColumns<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
>(office: OfficeTable<Address, Code, Properties, Read>) {
    return defineTool({
        name: "insert_table_columns",
        description:
            "Inserts empty columns into a table, as one step to undo, as the editor's Insert Left and Insert " +
            "Right do: the columns from where they go on move right, each new one like the column it's inserted " +
            "beside, as wide and its cells formatted as that column's, and the table grows wider to hold them. " +
            "Returns what every cell says after: set_table_cells fills them." +
            (office.docType === "wordprocessing" ? UNTRACKED : ""),
        input: z.strictObject({
            ...office.address,
            column: z
                .int()
                .min(1)
                .optional()
                .describe(
                    "The number the first of them is to have, counting from 1. Absent for after the last column.",
                ),
            count: z.int().min(1).max(100).default(1).describe("How many to insert."),
        }),
        output: tableNow(office),
        errors: [
            ...office.errors,
            ...(office.docType === "wordprocessing" ? (["untrackable"] as const) : []),
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const table = tableIn(session, office, input);
            const { column, count } = input as unknown as { column?: number; count: number };
            execute(
                session,
                table.edit(columnsInserted(table, column, count, minting(session))),
                recording(session, context),
            );
            return await tableChanged(session, office, input, context);
        },
    });
}
