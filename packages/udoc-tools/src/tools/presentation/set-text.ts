import * as z from "zod";

import { range } from "../../address.ts";
import { settingText, written } from "../../edit.ts";
import { defineTool } from "../../tool.ts";
import { slideAddress, slideTextAt } from "./address.ts";

/** Text set at an address: a shape's, a table cell's or the speaker notes', all of it or part. */
export const presentationSetText = defineTool({
    name: "set_text",
    description:
        "Sets text, as one step to undo: a shape's, a table cell's with `row` and `column`, or a shape's in the " +
        "speaker notes with `notes`, all of it, or the part between `start` and `end` or that `quote` says, as " +
        "read_slides or find_text gives it, replaced by `text`, a paragraph per line. All of a shape's text keeps " +
        "each paragraph's format, in order, the last taking the last's: its bullet, level and alignment, and its " +
        "first character's font, size and color. Part of it takes the format where it starts. A shape without " +
        "text, such as a drawn rectangle, gets it. Returns where the new text is. Text longer than what it " +
        "replaces can overflow its shape: render_slides shows whether it fits.",
    input: z.strictObject({
        ...slideAddress,
        ...range,
        text: z.string().describe("The new text, a line per paragraph. Empty deletes what it replaces."),
    }),
    output: written,
    errors: ["no_slide", "no_shape", "no_text", "no_table", "no_cell", "bad_range", "no_match", "ambiguous", "stale"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { text, start, end, quote, ...address }) =>
        settingText(session, slideTextAt(session, address), { start, end, quote }, text),
});
