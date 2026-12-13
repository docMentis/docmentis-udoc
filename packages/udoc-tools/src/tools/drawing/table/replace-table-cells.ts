import type { TableRegularCell } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { execute } from "../../../edit.ts";
import { columnAt, regularRowsOf, rowAt } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { addressIn } from "../text/office.ts";
import { blockGiven, type CellGiven, type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";

/** A block of a table's cells copied over another's: the engine's `replaceCells`. */
export function replaceTableCells<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeTable<Address, Code, Properties, Read, Tracking<TrackIn, TrackOut>>) {
    return defineTool({
        name: "replace_table_cells",
        description:
            "Copies a block of a table's cells over cells of a table, as one step to undo, as pasting copied " +
            "cells does: each cell from `source`, its text and how it looks, in place of the one as far from `to`, " +
            "the block's top left, as it is from the source block's. What runs past the table's last row or " +
            "column is left out: the table doesn't grow. The source can be the same table, or another in the " +
            `document. Rows and columns count from 1, as ${office.reads} gives the table's cells.`,
        input: z.strictObject({
            ...office.address,
            to: blockGiven.from.describe("The cell the copied block's top left goes in place of."),
            source: z
                .strictObject({ ...office.address, ...blockGiven })
                .describe("The cells to copy: their table, by where it is and its id, and the block's corner cells."),
            ...office.tracking.input,
        }),
        output: z.object({ ...tableNow(office).shape, ...office.tracking.output }),
        errors: [...office.errors, "no_cell", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const table = tableIn(session, office, input);
            const { to, source } = input as unknown as { to: CellGiven; source: { from: CellGiven; to: CellGiven } };
            const from = office.tableAt(session, addressIn(office, source));
            const [top, bottom] = [source.from.row, source.to.row].sort((a, b) => a - b) as [number, number];
            const [left, right] = [source.from.column, source.to.column].sort((a, b) => a - b) as [number, number];
            // Each corner names a cell the source has.
            rowAt(from, bottom);
            columnAt(from, right);
            const rows = regularRowsOf(from.table.rows).slice(top - 1, bottom);
            const cells: TableRegularCell[][] = rows.map(({ cells: row }) => row.slice(left - 1, right));
            const anchor = { row: rowAt(table, to.row).id, column: columnAt(table, to.column) };
            execute(session, table.edit({ replaceCells: { anchor, cells } }), revision);
            return {
                ...(await tableChanged(session, office, input, context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
