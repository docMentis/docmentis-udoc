import * as z from "zod";

import { capital, range, rangeIn } from "../../address.ts";
import { draft } from "../../comments.ts";
import { partOf } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { sectionAddress, sectionTextAt } from "./address.ts";

/** A comment thread opened on text. */
export const wordprocessingAddComment = defineTool({
    name: "add_comment",
    description:
        "Leaves a comment on text, as one step to undo, signed with your name: the text between `start` and " +
        "`end`, or that `quote` says, in a section's text, as read_document or find_text gives it, a table " +
        "cell's or a text box's. The people working on the document see it beside the text, and answer it " +
        "there. Comment to ask or suggest where you'd rather not change it yourself. Returns its id.",
    input: z.strictObject({
        ...sectionAddress,
        ...range,
        text: z.string().min(1).describe("What it says, a line per paragraph."),
    }),
    output: z.object({ id: z.string().describe("The comment's id.") }),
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
    run: async (session, { text, start, end, quote, ...address }, context) => {
        const at = sectionTextAt(session, address);
        const given = { start, end, quote };
        if (address.table === undefined && address.drawing === undefined && !partOf(given)) {
            throw new ToolError("bad_range", "Give the `start` and `end` of the text it's on, or its `quote`.");
        }
        if (!at.story) throw new ToolError("no_text", `${capital(at.name)} is empty.`);
        const found = rangeIn(at.story, at.name, given);
        const comment = draft(session, context, text);
        const outcome = session.execute({
            wordprocessing: { insertComment: { story: at.story.id, range: found, comment } },
        });
        if (outcome === undefined) throw new Error(`The engine wrote no comment on ${at.name}.`);
        return { id: comment.id };
    },
});
