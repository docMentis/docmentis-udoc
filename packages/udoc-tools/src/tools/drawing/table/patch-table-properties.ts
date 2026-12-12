import type { Table, TableAlignment, TableLook, TableProperties, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { execute } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";

/** The parts of a table its style marks out, as the engine names them, each said for a description. */
export const LOOK = {
    firstRow: "its first row, as a header",
    lastRow: "its last row, as a total",
    firstColumn: "its first column",
    lastColumn: "its last column",
    rowBanding: "every other row, banded",
    columnBanding: "every other column, banded",
} as const satisfies Record<keyof TableLook, string>;

/** Which parts of a table its style marks out, as a tool's input gives them. */
const look = z
    .strictObject(
        Object.fromEntries(
            Object.entries(LOOK).map(([key, said]) => [key, z.boolean().optional().describe(`Whether ${said}.`)]),
        ) as Record<keyof TableLook, z.ZodOptional<z.ZodBoolean>>,
    )
    .refine((given) => Object.keys(given).length > 0, { message: "Give at least one part." })
    .describe(
        "Which parts of the table its style formats apart, as the editor's Table Style Options do: each part " +
            "given turned on or off, the others as they were.",
    );

/** The properties of a table a tool sets, by doc type: a Word document's table sits across its text column too. */
export function tableProperties(docType: "presentation" | "wordprocessing") {
    if (docType === "presentation") return { look: look.optional() };
    return {
        look: look.optional(),
        alignment: z
            .enum(["start", "center", "end"])
            .optional()
            .describe("Where the table sits across the text column: at its start, centered or at its end."),
    };
}

/** Properties of a table set, the rest kept: the engine's `patchTableProperties`. */
export function patchTableProperties<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeTable<Address, Code, Properties, Read, Tracking<TrackIn, TrackOut>>) {
    const properties = tableProperties(office.docType);
    return defineTool({
        name: "patch_table_properties",
        description:
            "Sets properties of a table as a whole, as one step to undo, as the editor's Table Style Options" +
            (office.docType === "wordprocessing" ? " and Table Alignment do" : " do") +
            ": each one given; the rest stay as they were.",
        input: z
            .strictObject({ ...office.address, ...properties, ...office.tracking.input })
            .refine((given: object) => Object.keys(properties).some((key) => key in given), {
                message: `Give at least one property to set: ${Object.keys(properties).join(", ")}.`,
            }),
        output: z.object({ ...tableNow(office).shape, ...office.tracking.output }),
        errors: [...office.errors, "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const table = tableIn(session, office, input);
            const given = input as unknown as { look?: Partial<TableLook>; alignment?: TableAlignment };
            // The engine takes the look whole, as a Style Options toggle sends it: what's not given, as it shows.
            const was = lookOf(session, table.table, office.docType);
            const patch: TableProperties = {
                ...(given.look ? { look: { ...was, ...given.look } } : {}),
                ...(given.alignment ? { alignment: given.alignment } : {}),
            };
            execute(session, table.edit({ patchTableProperties: { properties: patch } }), revision);
            return {
                ...(await tableChanged(session, office, input, context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}

/** What a slide's table that states no look marks out: nothing, as the flags' own defaults say. */
export const NO_LOOK: TableLook = {
    firstRow: false,
    lastRow: false,
    firstColumn: false,
    lastColumn: false,
    rowBanding: false,
    columnBanding: false,
};

/** What a Word table that states no look, nor its style, marks out: Word's 04A0, its first row and column and row bands. */
const WORD_LOOK: TableLook = { ...NO_LOOK, firstRow: true, firstColumn: true, rowBanding: true };

/**
 * The parts `table` marks out, as the engine lays it out: its own look; in a
 * Word document, else its style's, the default table style where it names
 * none, or one that's based on; else its format's.
 */
function lookOf(session: WasmSession, table: Table, docType: "presentation" | "wordprocessing"): TableLook {
    const own = table.properties?.look;
    if (own) return own;
    // A slide's table style, `a:tblStyle`, states no look: only its table does.
    if (docType === "presentation") return NO_LOOK;
    const dumped = session.wordprocessing.model.styles.dump();
    const styles = new Map(dumped.table.map((style) => [style.id, style]));
    const ref = table.properties?.style;
    const seen = new Set<string>();
    // A table naming no style is in the document's default table style.
    let id = ref ? ("id" in ref ? ref.id : undefined) : (dumped.defaultTable ?? undefined);
    while (id !== undefined && !seen.has(id)) {
        seen.add(id);
        const style = styles.get(id);
        const look = style?.base?.table?.look;
        if (look) return look;
        id = style?.basedOn;
    }
    return WORD_LOOK;
}
