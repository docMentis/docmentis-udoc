import * as z from "zod";

import { execute } from "../../../edit.ts";
import { rowsInserted } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { type OfficeTable, tableChanged, minting, tableIn, tableNow } from "./office.ts";

/** Empty rows inserted into a table, as the editor's Insert Above and Insert Below insert them. */
export function insertTableRows<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeTable<Address, Code, Properties, Read, Tracking<TrackIn, TrackOut>>) {
    return defineTool({
        name: "insert_table_rows",
        description:
            "Inserts empty rows into a table, as one step to undo, as the editor's Insert Above and Insert Below " +
            "do: the rows from where they go on move down, each new one like the row it's inserted beside, as tall " +
            "and its cells formatted as that row's, and the table grows taller to hold them. Returns what every " +
            "cell says after: set_table_cells fills them.",
        input: z.strictObject({
            ...office.address,
            row: z
                .int()
                .min(1)
                .optional()
                .describe("The number the first of them is to have, counting from 1. Absent for after the last row."),
            count: z.int().min(1).max(100).default(1).describe("How many to insert."),
            ...office.tracking.input,
        }),
        output: z.object({ ...tableNow(office).shape, ...office.tracking.output }),
        errors: [...office.errors, "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const table = tableIn(session, office, input);
            const { row, count } = input as unknown as { row?: number; count: number };
            execute(session, table.edit(rowsInserted(table, row, count, minting(session))), revision);
            return {
                ...(await tableChanged(session, office, input, context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
