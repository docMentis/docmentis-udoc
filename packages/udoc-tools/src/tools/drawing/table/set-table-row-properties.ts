import type { TableRowProperties, UDocCommand } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { regularRowsOf, rowAt } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";
import { rowProperties } from "./patch-table-row-properties.ts";

/** The row properties the row tools set: the rest of a row's own `set_table_row_properties` keeps. */
const COVERED = ["height", "header", "cantSplit"] as const;

/** Table rows' own properties set to those given, those not taken off: the engine's `setRowProperties`. */
export function setTableRowProperties<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeTable<Address, Code, Properties, Read, Tracking<TrackIn, TrackOut>>) {
    const properties = rowProperties(office.docType);
    const names = Object.keys(properties).join(", ");
    return defineTool({
        name: "set_table_row_properties",
        description:
            `Sets properties of a table's rows to those given, as one step to undo: of ${names}, each given as ` +
            "it is, and each not given taken off the rows in `rows`, or every row where it's not given, which then " +
            "take their table's. What else they state of their own stays. patch_table_row_properties sets some and " +
            `keeps the others. Rows count from 1, as ${office.reads} gives the table's cells.`,
        input: z.strictObject({
            ...office.address,
            rows: z
                .array(z.int().min(1))
                .min(1)
                .optional()
                .describe("The numbers of the rows, counting from 1. Absent for every row."),
            ...properties,
            ...office.tracking.input,
        }),
        output: z.object({ ...tableNow(office).shape, ...office.tracking.output }),
        errors: [...office.errors, "no_cell", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const table = tableIn(session, office, input);
            const { rows: numbers, ...given } = input as unknown as { rows?: number[] } & TableRowProperties;
            const ids = new Set(numbers ? numbers.map((n) => rowAt(table, n).id) : table.rows.map(({ id }) => id));
            const set: TableRowProperties = Object.fromEntries(
                COVERED.flatMap((key) => (given[key] !== undefined ? [[key, given[key]]] : [])),
            );
            // Each row keeps what else it states, so rows stating alike take one command.
            const alike = new Map<string, { rows: string[]; properties: TableRowProperties }>();
            for (const { row } of regularRowsOf(table.table.rows)) {
                if (!ids.has(row.id)) continue;
                const kept = Object.fromEntries(
                    Object.entries(row.properties ?? {}).filter(
                        ([key]) => !(COVERED as readonly string[]).includes(key),
                    ),
                );
                const properties = { ...kept, ...set } as TableRowProperties;
                const key = JSON.stringify(properties);
                const group = alike.get(key) ?? { rows: [], properties };
                group.rows.push(row.id);
                alike.set(key, group);
            }
            const commands: UDocCommand[] = [...alike.values()].map(({ rows, properties }) =>
                table.edit({ setRowProperties: { rows, properties } }),
            );
            executeAll(session, commands, revision);
            return {
                ...(await tableChanged(session, office, input, context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
