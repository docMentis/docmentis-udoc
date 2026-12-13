import type { PaintLine, TableCellBorderEdge } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { execute } from "../../../edit.ts";
import { COLORS, color, paint } from "../../../paint.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { DASHES } from "../shape/set-shape-line.ts";
import { blockGiven, blockOf, type CellGiven, type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";

/** The edges of a block of cells a border goes on, by the names the engine gives them. */
const EDGES = [
    "all",
    "outside",
    "inside",
    "top",
    "bottom",
    "left",
    "right",
    "insideHorizontal",
    "insideVertical",
    "diagonalDown",
    "diagonalUp",
] as const satisfies readonly TableCellBorderEdge[];

/** A border's line, as a tool's input gives it. */
interface BorderGiven {
    readonly color?: string;
    readonly width?: number;
    readonly dash?: (typeof DASHES)[number];
}

/** A border on edges of a block of a table's cells: the engine's `patchCellBorders`. */
export function patchTableCellBorders<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeTable<Address, Code, Properties, Read, Tracking<TrackIn, TrackOut>>) {
    return defineTool({
        name: "patch_table_cell_borders",
        description:
            "Draws a border on edges of a block of a table's cells, or takes them away, as one step to undo, as " +
            "the editor's Borders does: on `edges` of the block from `from` to `to`, or of the whole table where " +
            "neither is given; the other edges keep theirs. The line is black, 1 point and solid, as the editor's " +
            "pen starts, but for what's given. Rows and columns count from 1, as " +
            `${office.reads} gives the table's cells.`,
        input: z
            .strictObject({
                ...office.address,
                from: blockGiven.from.optional(),
                to: blockGiven.to.optional(),
                edges: z
                    .enum(EDGES)
                    .describe(
                        "Which edges: `all`; `outside`, around the block; `inside`, between its cells, or " +
                            "`insideHorizontal` and `insideVertical` for one way; `top`, `bottom`, `left` or " +
                            "`right` of the block; or a diagonal across each cell, `diagonalDown` from its top left.",
                    ),
                color: z
                    .union([color, z.literal("none")])
                    .optional()
                    .describe(`The line's color: ${COLORS} Or \`none\`, for no border there.`),
                width: z.number().positive().max(1584).optional().describe("How thick it is, in points."),
                dash: z.enum(DASHES).optional().describe("Whether it's solid, dotted or dashed."),
                ...office.tracking.input,
            })
            .refine((given: object) => "from" in given === "to" in given, {
                message: "Give both `from` and `to`, or neither for the whole table.",
            }),
        output: z.object({ ...tableNow(office).shape, ...office.tracking.output }),
        errors: [...office.errors, "no_cell", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const table = tableIn(session, office, input);
            const given = input as unknown as BorderGiven & {
                from?: CellGiven;
                to?: CellGiven;
                edges: TableCellBorderEdge;
            };
            const last = { row: table.rows.length, column: table.columns.length };
            const block = blockOf(table, given.from ?? { row: 1, column: 1 }, given.to ?? last);
            const border = { line: lineOf(given) };
            execute(session, table.edit({ patchCellBorders: { ...block, edges: given.edges, border } }), revision);
            return {
                ...(await tableChanged(session, office, input, context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}

/**
 * The line `given` draws, from the editor's starting pen, black, 1 point and
 * solid: no fill for `none`, which draws nothing.
 */
function lineOf(given: BorderGiven): PaintLine {
    const none = given.color === "none";
    return {
        width: none ? 1 : (given.width ?? 1),
        cap: null,
        compound: null,
        align: null,
        fill: none ? "none" : { solid: paint(given.color ?? "#000000") },
        dash: { preset: none ? "solid" : (given.dash ?? "solid") },
        join: null,
        headEnd: null,
        tailEnd: null,
    };
}
