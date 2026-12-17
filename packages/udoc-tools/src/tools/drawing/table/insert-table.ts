import type { RevisionContext, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { execute, inOneStep } from "../../../edit.ts";
import { EQUATION_WRITTEN, unitsWritten } from "../../../equation.ts";
import { changedNow } from "../../../settle.ts";
import { cellsSet } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { type OfficeTable, tableNow } from "./office.ts";

/**
 * How a doc type puts a new table where a tool's input says, as its own
 * Insert Table makes one: the engine builds the table, and this places it.
 */
export interface TableInserting<
    Place extends z.ZodRawShape = z.ZodRawShape,
    Code extends string = string,
    Address extends z.ZodRawShape = z.ZodRawShape,
> {
    /** The fields of a tool's input that say where the table goes. */
    readonly place: Place;
    /** Where it goes and how it looks, as a description says it: `on a slide, as …`. */
    readonly where: string;
    /** The most rows and columns a table takes, and the sentence that says so: `At most 75 rows and …`. */
    readonly most: { readonly rows: number; readonly columns: number; readonly said: string };
    /** The codes of the `ToolError`s finding the place rejects with. */
    readonly errors: readonly Code[];
    /**
     * A table of `rows` × `columns` empty cells, as Insert Table makes one,
     * put where `input` says, recorded in `revision` where it's given; and
     * where it is, as the table tools' address names it.
     */
    insert(
        session: WasmSession,
        input: z.output<z.ZodObject<Place>>,
        rows: number,
        columns: number,
        revision?: RevisionContext,
    ): z.output<z.ZodObject<Address>>;
}

/**
 * A table put where the input says, as the doc type's Insert Table makes one,
 * its cells holding the text given, as one step to undo.
 */
export function insertTable<
    Address extends z.ZodRawShape,
    Code extends string,
    Place extends z.ZodRawShape,
    PlaceCode extends string,
    Properties extends z.ZodRawShape,
    Read,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(
    office: OfficeTable<Address, Code, Properties, Read, Tracking<TrackIn, TrackOut>>,
    inserting: TableInserting<Place, PlaceCode, Address>,
) {
    const { most } = inserting;
    return defineTool({
        name: "insert_table",
        description:
            `Inserts a table ${inserting.where} Its cells hold the text \`rows\` gives, a paragraph per line, ` +
            "as set_table_cells writes it, all one step to undo. Returns the table as " +
            `${office.reads} gives it, laid out. set_table_cells, insert_table_rows, insert_table_columns and the ` +
            `cell properties tools change it after, and ${office.deletes}.`,
        input: z.strictObject({
            ...inserting.place,
            rows: z
                .array(
                    z
                        .array(
                            z
                                .string()
                                .describe(
                                    "A cell's text, a line per paragraph. Empty for an empty cell. " + EQUATION_WRITTEN,
                                ),
                        )
                        .min(1)
                        .max(most.columns),
                )
                .min(1)
                .max(most.rows)
                .describe(
                    "The table's rows, top to bottom, each its cells' text, left to right. The table has as many " +
                        `columns as its longest row, a shorter row's last cells left empty. ${most.said}`,
                ),
            ...office.tracking.input,
        }),
        output: z.object({ ...tableNow(office).shape, ...office.tracking.output }),
        errors: [...inserting.errors, "bad_equation", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const { rows } = input as unknown as { rows: string[][] };
            const columns = Math.max(...rows.map((row) => row.length));
            // Any equation that doesn't read rejects before there's a table.
            for (const text of rows.flat()) unitsWritten(text);
            const address = inOneStep(session, () => {
                const placed = inserting.insert(
                    session,
                    input as z.output<z.ZodObject<Place>>,
                    rows.length,
                    columns,
                    revision,
                );
                const table = office.tableAt(session, placed);
                const cells = rows.flatMap((row, r) => row.map((text, c) => ({ row: r + 1, column: c + 1, text })));
                for (const command of cellsSet(table, cells)) execute(session, table.edit(command), revision);
                return placed;
            });
            return {
                ...(await changedNow(session, context, office.reads, () => ({
                    table: office.readTable(session, address),
                }))),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
