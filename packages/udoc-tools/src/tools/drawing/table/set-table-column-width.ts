import * as z from "zod";

import { execute } from "../../../edit.ts";
import { columnAt } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";

/** The widths of a table's columns set: the engine's `setColumnWidth`. */
export function setTableColumnWidth<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeTable<Address, Code, Properties, Read, Tracking<TrackIn, TrackOut>>) {
    return defineTool({
        name: "set_table_column_width",
        description:
            "Sets how wide columns of a table are, in points, as one step to undo, as the editor's Column Width " +
            "does: each column given at its own width, the others as they were, so the table grows or shrinks by " +
            `what they do. Columns count from 1, as ${office.reads} gives the table's cells.`,
        input: z.strictObject({
            ...office.address,
            columns: z
                .array(
                    z.strictObject({
                        column: z.int().min(1).describe("Its number, counting from 1."),
                        width: z.number().positive().max(1584).describe("How wide it is to be, in points."),
                    }),
                )
                .min(1)
                .refine((given) => new Set(given.map(({ column }) => column)).size === given.length, {
                    message: "Give each column once.",
                })
                .describe("The columns, each with its width."),
            ...office.tracking.input,
        }),
        output: z.object({ ...tableNow(office).shape, ...office.tracking.output }),
        errors: [...office.errors, "no_cell", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const table = tableIn(session, office, input);
            const { columns } = input as unknown as { columns: { column: number; width: number }[] };
            const widths = columns.map(({ column, width }) => ({ id: columnAt(table, column), width }));
            execute(session, table.edit({ setColumnWidth: { columns: widths } }), revision);
            return {
                ...(await tableChanged(session, office, input, context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
