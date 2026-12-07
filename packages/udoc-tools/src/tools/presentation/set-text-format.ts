import type { ShapeContainerRef, UDocCommand } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { range } from "../../address.ts";
import { executeAll, formatting } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { cellsAt, cellsFormatted, gridOf } from "../../table.ts";
import { NO_FORMAT, formatProperties, givesFormat, textFormat } from "../../text-format.ts";
import { defineTool } from "../../tool.ts";
import { shapeIn, slideAddress, slideTextAt } from "./address.ts";

/** A format set on text at an address, or on a table's cells. */
export const presentationSetTextFormat = defineTool({
    name: "set_text_format",
    description:
        "Sets how text looks, as one step to undo: each of its formats that's given, and the rest as it was. It " +
        "formats a shape's text, a table cell's with `row` and `column`, or the speaker notes' with `notes`: all " +
        "of it, or the part between `start` and `end` or that `quote` says, as read_slides or find_text gives " +
        "it. A paragraph format, `align`, `list` and `level`, sets the paragraphs that text is in. A table with " +
        "`row` alone, `column` alone or neither formats each cell in it, each place `quote` says in them where " +
        "it's given. A typeface the document hasn't used shows in a stand-in until it loads. Returns how many " +
        "places it formatted. render_slides shows how it looks.",
    input: z.strictObject({ ...slideAddress, ...range, ...textFormat }).refine(givesFormat, { message: NO_FORMAT }),
    output: z.object({
        formatted: z.int().min(0).describe("How many places it formatted: one, or each cell, or each place in them."),
    }),
    errors: ["no_slide", "no_shape", "no_text", "no_table", "no_cell", "bad_range", "no_match", "ambiguous", "stale"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, input) => {
        const { slide, notes, shape, row, column, start, end, quote, ...format } = input;
        const properties = formatProperties(format);
        const address = { slide, notes, shape, row, column };
        let commands: UDocCommand[];
        let formatted = 1;
        const container: ShapeContainerRef = notes ? { notes: slide } : { slide };
        const { node } = shapeIn(session, container, shape);
        const table =
            "graphicFrame" in node && "table" in node.graphicFrame.graphic
                ? node.graphicFrame.graphic.table
                : undefined;
        if (table && (row === undefined || column === undefined)) {
            // Cells of a table, each place in them a quote says.
            if (start !== undefined || end !== undefined) {
                throw new ToolError(
                    "no_cell",
                    "`start` and `end` are in one cell's text: give its `row` and `column`.",
                );
            }
            const grid = gridOf(table, `table ${shape}`, "delete_shapes deletes the table");
            const cells = cellsFormatted(cellsAt(grid, row, column), quote, properties);
            if (quote !== undefined && cells.formatted === 0) {
                throw new ToolError("no_match", `Table ${shape}'s cells don't say \`${quote}\`, as written.`);
            }
            commands = cells.commands.map((command) => ({
                presentation: { editShape: { container, command: { editShapeTable: { id: shape, command } } } },
            }));
            formatted = cells.formatted;
        } else {
            commands = formatting(slideTextAt(session, address), { start, end, quote }, properties);
        }
        executeAll(session, commands);
        return { formatted };
    },
});
