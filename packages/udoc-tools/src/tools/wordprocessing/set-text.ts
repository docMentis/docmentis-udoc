import * as z from "zod";

import { range } from "../../address.ts";
import { partOf, settingText, written } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { sectionAddress, sectionTextAt } from "./address.ts";

/** Text set at an address: a section's, a table cell's or a text box's, all of it or part. */
export const wordprocessingSetText = defineTool({
    name: "set_text",
    description:
        "Sets text, as one step to undo: the part of a section's text between `start` and `end`, or that " +
        "`quote` says in it, as read_document or find_text gives it, a table cell's with `table`, `row` and " +
        "`column`, or a text box's with `drawing`, replaced by `text`, a paragraph per line. It takes the format " +
        "where it starts; a line's end splits the paragraph, and the last line joins what follows. Give a whole " +
        "paragraph's `start` and `end` to rewrite it, and its text as `quote`, so an edit someone else made " +
        "meanwhile isn't overwritten. add_paragraphs adds paragraphs, and delete_paragraphs deletes them. " +
        "Returns where the new text is.",
    input: z.strictObject({
        ...sectionAddress,
        ...range,
        text: z.string().describe("The new text, a line per paragraph. Empty deletes what it replaces."),
    }),
    output: written,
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
    run: async (session, { text, start, end, quote, ...address }) => {
        const at = sectionTextAt(session, address);
        const given = { start, end, quote };
        // A section's text is all of its body, which this never replaces whole.
        if (address.table === undefined && address.drawing === undefined && !partOf(given)) {
            throw new ToolError(
                "bad_range",
                "Give the `start` and `end` of the text to set, or its `quote`: a section's text is all of its body.",
            );
        }
        return settingText(session, at, given, text);
    },
});
