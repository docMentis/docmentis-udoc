import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { EQUATION_WRITTEN } from "../../../equation.ts";
import { cellsSet } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";

/** A table's cells' text, set: only what differs in each written, as replace_text writes it. */
export function setTableCells<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeTable<Address, Code, Properties, Read, Tracking<TrackIn, TrackOut>>) {
    return defineTool({
        name: "set_table_cells",
        description:
            "Sets the text of a table's cells, as one step to undo: each cell's made its `text`, a paragraph per " +
            "line, as replace_text writes it, only what differs, the rest kept as it is. Rows and columns " +
            `count from 1, as ${office.reads} gives the table's cells. Returns what every cell says after. ` +
            "insert_table_rows and insert_table_columns make room for more.",
        input: z.strictObject({
            ...office.address,
            cells: z
                .array(
                    z.strictObject({
                        row: z.int().min(1).describe("Its row's number."),
                        column: z.int().min(1).describe("Its column's number."),
                        text: z
                            .string()
                            .describe(`Its new text, a line per paragraph. Empty clears it. ${EQUATION_WRITTEN}`),
                    }),
                )
                .min(1)
                .describe("The cells to set."),
            ...office.tracking.input,
        }),
        output: z.object({ ...tableNow(office).shape, ...office.tracking.output }),
        errors: [...office.errors, "no_cell", "bad_equation", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const table = tableIn(session, office, input);
            const { cells } = input as unknown as { cells: { row: number; column: number; text: string }[] };
            executeAll(
                session,
                cellsSet(table, cells).map((command) => table.edit(command)),
                revision,
            );
            return {
                ...(await tableChanged(session, office, input, context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
