import type { TableRowProperties } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { execute } from "../../../edit.ts";
import { rowAt } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";

/** How tall a row is at least, in points. */
const atLeast = z.strictObject({
    atLeast: z
        .number()
        .positive()
        .max(1584)
        .describe("How tall it is at least, in points: its text makes it taller where it needs."),
});

/** The properties of a table's rows a tool sets, by doc type: a Word document's rows break across pages too. */
export function rowProperties(docType: "presentation" | "wordprocessing") {
    if (docType === "presentation") return { height: atLeast.optional().describe("How tall the rows are.") };
    return {
        height: z
            .union([
                atLeast,
                z.strictObject({
                    exact: z
                        .number()
                        .positive()
                        .max(1584)
                        .describe("How tall it is, in points, whatever its text: text past it is cut off."),
                }),
                z.literal("auto").describe("As tall as its text."),
            ])
            .optional()
            .describe("How tall the rows are."),
        header: z
            .boolean()
            .optional()
            .describe(
                "Whether they repeat at the top of each page the table goes on to, as header rows: only rows at " +
                    "the table's top do.",
            ),
        cantSplit: z.boolean().optional().describe("Whether each is kept whole on one page, not broken across two."),
    };
}

/** Properties of a table's rows set, the rest kept: the engine's `patchRowProperties`. */
export function patchTableRowProperties<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeTable<Address, Code, Properties, Read, Tracking<TrackIn, TrackOut>>) {
    const properties = rowProperties(office.docType);
    return defineTool({
        name: "patch_table_row_properties",
        description:
            "Sets properties of a table's rows, as one step to undo, as the editor's Row Height" +
            (office.docType === "wordprocessing" ? " and Repeat Header Rows do" : " does") +
            ": each one given, of the rows in `rows`, or of every row where it's not given. The rest stay as " +
            `they were. Rows count from 1, as ${office.reads} gives the table's cells.`,
        input: z
            .strictObject({
                ...office.address,
                rows: z
                    .array(z.int().min(1))
                    .min(1)
                    .optional()
                    .describe("The numbers of the rows, counting from 1. Absent for every row."),
                ...properties,
                ...office.tracking.input,
            })
            .refine((given: object) => Object.keys(properties).some((key) => key in given), {
                message: `Give at least one property to set: ${Object.keys(properties).join(", ")}.`,
            }),
        output: z.object({ ...tableNow(office).shape, ...office.tracking.output }),
        errors: [...office.errors, "no_cell", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const table = tableIn(session, office, input);
            const { rows: numbers, ...given } = input as unknown as { rows?: number[] } & TableRowProperties;
            const rows = numbers
                ? [...new Set(numbers.map((n) => rowAt(table, n).id))]
                : table.rows.map(({ id }) => id);
            const patch: TableRowProperties = {
                ...(given.height !== undefined ? { height: given.height } : {}),
                ...(given.header !== undefined ? { header: given.header } : {}),
                ...(given.cantSplit !== undefined ? { cantSplit: given.cantSplit } : {}),
            };
            execute(session, table.edit({ patchRowProperties: { rows, properties: patch } }), revision);
            return {
                ...(await tableChanged(session, office, input, context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
