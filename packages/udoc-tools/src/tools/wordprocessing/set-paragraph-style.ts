import * as z from "zod";

import { capital, range, rangeIn } from "../../address.ts";
import { partOf } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { sectionAddress, sectionTextAt } from "./address.ts";
import { paragraphStyle } from "./styles.ts";

/** A paragraph style set on the paragraphs at an address. */
export const wordprocessingSetParagraphStyle = defineTool({
    name: "set_paragraph_style",
    description:
        "Puts paragraphs in a paragraph style, as one step to undo, as the editor's style gallery does: each " +
        "paragraph the text between `start` and `end`, or that `quote` says, touches, as read_document or " +
        "find_text gives it, in a section's text, a table cell's or a text box's. A style makes a heading, " +
        "such as `heading 2`, a list item, such as `List Bullet`, or body text, `Normal`: read_document says " +
        "which each paragraph is in. As the gallery does, it clears formats set on their text, such as bold: " +
        "set_text_format sets them again after.",
    input: z.strictObject({
        ...sectionAddress,
        ...range,
        style: z
            .string()
            .min(1)
            .describe("The style's name, such as `heading 2`, as read_document gives it, in any case, or its id."),
    }),
    output: z.object({}),
    errors: [
        "no_section",
        "no_table",
        "no_cell",
        "no_drawing",
        "no_text",
        "no_style",
        "bad_range",
        "no_match",
        "ambiguous",
        "stale",
    ],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, { style, start, end, quote, ...address }) => {
        const id = paragraphStyle(session, style);
        const at = sectionTextAt(session, address);
        const given = { start, end, quote };
        if (address.table === undefined && address.drawing === undefined && !partOf(given)) {
            throw new ToolError("bad_range", "Give the `start` and `end` of the paragraphs to style, or a `quote`.");
        }
        if (!at.story) throw new ToolError("no_text", `${capital(at.name)} is empty.`);
        const found = rangeIn(at.story, at.name, given);
        session.execute(
            at.edit({
                applyParagraphStyle: { range: { start: found.start.offset, end: found.end.offset }, style: id },
            }),
        );
        return {};
    },
});
