import * as z from "zod";

import { execute } from "../../../edit.ts";
import { rowsDeleted } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";

/** Rows deleted from a table. */
export function deleteTableRows<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeTable<Address, Code, Properties, Read, Tracking<TrackIn, TrackOut>>) {
    return defineTool({
        name: "delete_table_rows",
        description:
            "Deletes rows from a table, as one step to undo, and the table grows shorter. Rows count from 1, as " +
            `${office.reads} gives the table's cells. A table keeps at least one: ${office.deletes}. Returns ` +
            "what every cell says after.",
        input: z.strictObject({
            ...office.address,
            rows: z.array(z.int().min(1)).min(1).describe("The numbers of the rows to delete."),
            ...office.tracking.input,
        }),
        output: z.object({ ...tableNow(office).shape, ...office.tracking.output }),
        errors: [...office.errors, "no_cell", "whole_table", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const table = tableIn(session, office, input);
            const { rows } = input as unknown as { rows: number[] };
            execute(session, table.edit(rowsDeleted(table, rows)), revision);
            return {
                ...(await tableChanged(session, office, input, context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
