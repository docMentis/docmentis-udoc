import type { UDocCommand } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../error.ts";
import { cellsAt, cellsFormatted } from "../../table.ts";
import { occurrences, storyUnits } from "../../text.ts";
import { NO_FORMAT, formatProperties, givesFormat, patches, textFormat } from "../../text-format.ts";
import { defineTool } from "../../tool.ts";
import { shapeOn, textless } from "./shapes.ts";
import { editing, tableOn } from "./tables.ts";

/** Where to read text to match. */
const READ = "read_slides gives text as it reads, a line per paragraph.";

/** A format set on a shape's text, some of it, or a table's cells. */
export const presentationSetTextFormat = defineTool({
    name: "set_text_format",
    description:
        "Sets how a shape's text looks, as one step to undo: each of its formats that's given, on all of its text " +
        "or, with `text`, each place that text occurs in it, and the rest as it was. A paragraph format, `align`, " +
        "`list` and `level`, sets the paragraphs that text is in. In a table, it sets the cells in `row` and " +
        "`column`, every cell for neither. A typeface the document hasn't used shows in a stand-in until it " +
        "loads. Returns how many places it formatted. render_slides shows how it looks.",
    input: z
        .strictObject({
            slide: z.string().describe("The id of the slide the shape is on."),
            shape: z.string().describe("The shape's id."),
            text: z
                .string()
                .min(1)
                .optional()
                .describe(
                    "Only this text, each place it occurs, as read_slides gives it, a line per paragraph, matched " +
                        "as written. Absent for all of it.",
                ),
            row: z.int().min(1).optional().describe("A table's: only the cells in this row, counting from 1."),
            column: z.int().min(1).optional().describe("A table's: only the cells in this column, counting from 1."),
            ...textFormat,
        })
        .refine(givesFormat, { message: NO_FORMAT }),
    output: z.object({
        formatted: z
            .int()
            .min(0)
            .describe("How many places it formatted: each place `text` occurs, else the shape's text or each cell."),
    }),
    errors: ["no_slide", "no_shape", "no_text", "no_table", "no_cell", "no_match"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, shape, text, row, column, ...format }) => {
        const properties = formatProperties(format);
        const { node } = shapeOn(session, slide, shape);
        const commands: UDocCommand[] = [];
        let formatted = 0;
        if ("graphicFrame" in node && "table" in node.graphicFrame.graphic) {
            const table = tableOn(session, slide, shape);
            const cells = cellsFormatted(cellsAt(table, row, column), text, properties);
            if (text !== undefined && cells.formatted === 0) {
                throw new ToolError("no_match", `Table ${shape}'s cells don't say \`${text}\`, as written. ${READ}`);
            }
            commands.push(...cells.commands.map((command) => editing(table, command)));
            formatted = cells.formatted;
        } else {
            if (row !== undefined || column !== undefined) {
                throw new ToolError("no_table", `Shape ${shape} isn't a table: \`row\` and \`column\` are a table's.`);
            }
            if (!("shape" in node)) throw new ToolError("no_text", `Shape ${shape} ${textless(node)}`);
            const story = node.shape.textBody?.story;
            if (!story) {
                throw new ToolError("no_text", `Shape ${shape} has no text to format: set_shape_text gives it some.`);
            }
            // All of it, its last paragraph's end too, as all of it selected is.
            const ranges =
                text === undefined ? [{ start: 0, end: storyUnits(story).length }] : occurrences(story, text);
            if (ranges.length === 0) {
                throw new ToolError("no_match", `Shape ${shape}'s text doesn't say \`${text}\`, as written. ${READ}`);
            }
            for (const range of ranges) {
                for (const command of patches(range, properties)) {
                    commands.push({
                        presentation: {
                            editShape: { container: { slide }, command: { editShapeText: { id: shape, command } } },
                        },
                    });
                }
            }
            formatted = ranges.length;
        }
        session.beginUndoGroup();
        try {
            for (const command of commands) session.execute(command);
        } finally {
            session.endUndoGroup();
        }
        return { formatted };
    },
});
