import type { TableCellProperties, TableCellRef, UDocCommand } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { cellRefs, regularRowsOf } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { cellsGiven, type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";
import { type CellPropertiesGiven, cellProperties, cellPropertiesOf } from "./patch-table-cell-properties.ts";

/** The cell properties the cell tools set: the rest of a cell's own `set_table_cell_properties` keeps. */
const COVERED = ["fill", "margins", "anchor"] as const;

/** Table cells' own properties set to those given, those not taken off: the engine's `setCellProperties`. */
export function setTableCellProperties<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeTable<Address, Code, Properties, Read, Tracking<TrackIn, TrackOut>>) {
    return defineTool({
        name: "set_table_cell_properties",
        description:
            "Sets how a table's cells look to what's given, as one step to undo: of their fill, margins and " +
            "anchor, each given as it is, and each not given taken off the cells in `rows` and `columns`, or every " +
            "cell where neither is given, which then take their table's and its style's. Their borders, and what " +
            "else they state of their own, stay. patch_table_cell_properties sets some and keeps the others. Rows and " +
            `columns count from 1, as ${office.reads} gives the table's cells.`,
        input: z.strictObject({
            ...office.address,
            ...cellsGiven,
            ...cellProperties(office.docType),
            ...office.tracking.input,
        }),
        output: z.object({ ...tableNow(office).shape, ...office.tracking.output }),
        errors: [...office.errors, "no_cell", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const table = tableIn(session, office, input);
            const { rows, columns } = input as unknown as { rows?: number[]; columns?: number[] };
            const set = cellPropertiesOf(input as unknown as CellPropertiesGiven);
            const own = new Map<string, TableCellProperties>();
            regularRowsOf(table.table.rows).forEach(({ row, cells }) =>
                cells.forEach((cell, c) => own.set(`${row.id} ${table.columns[c]}`, cell.properties ?? {})),
            );
            // Each cell keeps what else it states, so cells stating alike take one command.
            const alike = new Map<string, { cells: TableCellRef[]; properties: TableCellProperties }>();
            for (const ref of cellRefs(table, rows, columns)) {
                const kept = Object.fromEntries(
                    Object.entries(own.get(`${ref.row} ${ref.column}`) ?? {}).filter(
                        ([key]) => !(COVERED as readonly string[]).includes(key),
                    ),
                );
                const properties = { ...kept, ...set } as TableCellProperties;
                const key = JSON.stringify(properties);
                const group = alike.get(key) ?? { cells: [], properties };
                group.cells.push(ref);
                alike.set(key, group);
            }
            const commands: UDocCommand[] = [...alike.values()].map(({ cells, properties }) =>
                table.edit({ setCellProperties: { cells, properties } }),
            );
            executeAll(session, commands, revision);
            return {
                ...(await tableChanged(session, office, input, context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
