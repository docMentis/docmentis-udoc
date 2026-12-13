import * as z from "zod";

import { execute } from "../../../edit.ts";
import { cellRefs } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { cellsGiven, type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";

/** Table cells emptied of their text, the cells kept: the engine's `clearCellText`. */
export function clearTableCellText<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeTable<Address, Code, Properties, Read, Tracking<TrackIn, TrackOut>>) {
    return defineTool({
        name: "clear_table_cell_text",
        description:
            "Empties a table's cells of their text, as one step to undo, as pressing Delete on a block of cells " +
            "does: the cells in `rows` and `columns`, or every cell where neither is given, each left one empty " +
            "paragraph, formatted as its last was, for text typed later. The cells, their merges and how they " +
            `look stay. Rows and columns count from 1, as ${office.reads} gives the table's cells.`,
        input: z.strictObject({ ...office.address, ...cellsGiven, ...office.tracking.input }),
        output: z.object({ ...tableNow(office).shape, ...office.tracking.output }),
        errors: [...office.errors, "no_cell", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const table = tableIn(session, office, input);
            const { rows, columns } = input as unknown as { rows?: number[]; columns?: number[] };
            execute(session, table.edit({ clearCellText: { cells: cellRefs(table, rows, columns) } }), revision);
            return {
                ...(await tableChanged(session, office, input, context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
