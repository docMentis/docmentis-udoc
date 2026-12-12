import type { TableAlignment, TableLook, TableProperties } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { execute } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";
import { LOOK, NO_LOOK } from "./patch-table-properties.ts";

/** Which parts of a table its style marks out, as a tool setting them all gives them: those not given, not. */
const lookSet = z
    .strictObject(
        Object.fromEntries(
            Object.entries(LOOK).map(([key, said]) => [key, z.boolean().optional().describe(`Whether ${said}.`)]),
        ) as Record<keyof TableLook, z.ZodOptional<z.ZodBoolean>>,
    )
    .describe(
        "Which parts of the table its style formats apart, as the editor's Table Style Options do: each part " +
            "given on or off, and those not given off.",
    );

/** The table properties `set_table_properties` sets, by doc type: the rest of a table's own it keeps. */
function propertiesSet(docType: "presentation" | "wordprocessing") {
    if (docType === "presentation") return { look: lookSet.optional() };
    return {
        look: lookSet.optional(),
        alignment: z
            .enum(["start", "center", "end"])
            .optional()
            .describe("Where the table sits across the text column: at its start, centered or at its end."),
    };
}

/** A table's own properties set to those given, those not taken off: the engine's `setTableProperties`. */
export function setTableProperties<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeTable<Address, Code, Properties, Read, Tracking<TrackIn, TrackOut>>) {
    const properties = propertiesSet(office.docType);
    const names = Object.keys(properties).join(" and ");
    return defineTool({
        name: "set_table_properties",
        description:
            `Sets a table's ${names} to those given, as one step to undo: each given as it is, and each not given ` +
            "taken off the table, which then takes its style's, or none. What else the table states of its own, " +
            "its style and width among them, stays. patch_table_properties sets some and keeps the others.",
        input: z.strictObject({ ...office.address, ...properties, ...office.tracking.input }),
        output: z.object({ ...tableNow(office).shape, ...office.tracking.output }),
        errors: [...office.errors, "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const table = tableIn(session, office, input);
            const given = input as unknown as { look?: Partial<TableLook>; alignment?: TableAlignment };
            const { look: _look, alignment: _alignment, ...kept } = table.table.properties ?? {};
            const set: TableProperties = {
                ...kept,
                ...(given.look ? { look: { ...NO_LOOK, ...given.look } } : {}),
                ...(given.alignment ? { alignment: given.alignment } : {}),
            };
            execute(session, table.edit({ setTableProperties: { properties: set } }), revision);
            return {
                ...(await tableChanged(session, office, input, context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
