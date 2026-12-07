import * as z from "zod";

import { range } from "../../address.ts";
import { executeAll, formatting } from "../../edit.ts";
import { NO_FORMAT, formatProperties, givesFormat, textFormat } from "../../text-format.ts";
import { defineTool } from "../../tool.ts";
import { sectionAddress, sectionTextAt } from "./address.ts";

/** A format set on text at an address. */
export const wordprocessingSetTextFormat = defineTool({
    name: "set_text_format",
    description:
        "Sets how text looks, as one step to undo: each of its formats that's given, and the rest as it was. It " +
        "formats the part of a section's text between `start` and `end`, or that `quote` says in it, as " +
        "read_document or find_text gives it, a table cell's text with `table`, `row` and `column`, or a text " +
        "box's with `drawing`: all of it where none of them is given. A paragraph format, `align`, `list` and `level`, sets the paragraphs that text " +
        "is in. A heading or a list is better a paragraph style: set_paragraph_style sets one. A typeface the " +
        "document hasn't used shows in a stand-in until it loads.",
    input: z.strictObject({ ...sectionAddress, ...range, ...textFormat }).refine(givesFormat, { message: NO_FORMAT }),
    output: z.object({}),
    errors: [
        "no_section",
        "no_table",
        "no_cell",
        "no_drawing",
        "no_text",
        "bad_range",
        "no_match",
        "ambiguous",
        "stale",
    ],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, { section, table, row, column, drawing, start, end, quote, ...format }) => {
        const at = sectionTextAt(session, { section, table, row, column, drawing });
        executeAll(session, formatting(at, { start, end, quote }, formatProperties(format)));
        return {};
    },
});
