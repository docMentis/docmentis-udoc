import type { TableCellProperties } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { execute } from "../../../edit.ts";
import { COLORS, color, paint } from "../../../paint.ts";
import { cellRefs } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { cellsGiven, type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";

/** How far a cell's text stands in from each of its sides, in points. */
const margin = z.number().min(0).max(1584);

/** The properties of a table's cells a tool sets. */
export const cellProperties = {
    fill: z
        .union([color, z.literal("none")])
        .optional()
        .describe(`The color to fill them with: ${COLORS} Or \`none\`, for no fill of their own.`),
    margins: z
        .strictObject({
            top: margin.optional().describe("Above the text, in points."),
            bottom: margin.optional().describe("Below it."),
            left: margin.optional().describe("To its left."),
            right: margin.optional().describe("To its right."),
        })
        .refine((given) => Object.keys(given).length > 0, { message: "Give at least one side's margin." })
        .optional()
        .describe("How far their text stands in from each side, in points: each side given, the others kept."),
    anchor: z
        .enum(["top", "center", "bottom"])
        .optional()
        .describe("Where their text sits up and down: at the top, in the middle or at the bottom."),
};

export type CellPropertiesGiven = {
    fill?: string;
    margins?: TableCellProperties["margins"];
    anchor?: "top" | "center" | "bottom";
};

/** Properties of a table's cells set, the rest kept: the engine's `patchCellProperties`. */
export function patchTableCellProperties<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeTable<Address, Code, Properties, Read, Tracking<TrackIn, TrackOut>>) {
    return defineTool({
        name: "patch_table_cell_properties",
        description:
            "Sets how a table's cells look, as one step to undo, as the editor's Shading and Cell Margins do: " +
            "each property given, of the cells in `rows` and `columns`, such as a header row filled, or every " +
            "cell where neither is given. The rest stay as they were, their borders too: patch_table_cell_borders sets " +
            `those. Rows and columns count from 1, as ${office.reads} gives the table's cells.`,
        input: z
            .strictObject({ ...office.address, ...cellsGiven, ...cellProperties, ...office.tracking.input })
            .refine((given: object) => Object.keys(cellProperties).some((key) => key in given), {
                message: `Give at least one property to set: ${Object.keys(cellProperties).join(", ")}.`,
            }),
        output: z.object({ ...tableNow(office).shape, ...office.tracking.output }),
        errors: [...office.errors, "no_cell", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const table = tableIn(session, office, input);
            const { rows, columns } = input as unknown as { rows?: number[]; columns?: number[] };
            const given = input as unknown as CellPropertiesGiven;
            const properties = cellPropertiesOf(given);
            const cells = cellRefs(table, rows, columns);
            execute(session, table.edit({ patchCellProperties: { cells, properties } }), revision);
            return {
                ...(await tableChanged(session, office, input, context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}

/** The cell properties `given` states, as the engine takes them. */
export function cellPropertiesOf(given: CellPropertiesGiven): TableCellProperties {
    return {
        ...(given.fill !== undefined ? { fill: given.fill === "none" ? "none" : { solid: paint(given.fill) } } : {}),
        ...(given.margins ? { margins: given.margins } : {}),
        ...(given.anchor ? { anchor: given.anchor } : {}),
    };
}
