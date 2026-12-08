import * as z from "zod";

import { draft } from "../../../comments.ts";
import { defineTool } from "../../../tool.ts";
import { commentIds, type OfficeComments } from "./office.ts";

/** A comment thread opened on what the input says it's on. */
export function addComment<
    Address extends z.ZodRawShape,
    Code extends string,
    Anchor extends z.ZodRawShape,
    AnchorCode extends string,
    On extends z.ZodRawShape,
>(office: OfficeComments<Address, Code, Anchor, AnchorCode, On>) {
    return defineTool({
        name: "add_comment",
        description:
            `Leaves a comment, as one step to undo, signed with your name: ${office.commenting} The people ` +
            "working on the document see it beside what it's on, and answer it there. Leave one when you're asked " +
            "to comment; otherwise ask or suggest in your reply. Returns its id.",
        input: z.strictObject({
            ...office.address,
            ...office.anchor,
            text: z.string().min(1).describe("What it says, a line per paragraph."),
        }),
        output: z.object({ id: z.string().describe("The comment's id.") }),
        errors: [...office.errors, ...office.anchorErrors],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const insert = office.inserting(session, input);
            const comment = draft(session, context, (input as { text: string }).text);
            const outcome = session.execute(insert(comment));
            if (commentIds(outcome, "commentsInserted").length === 0) throw new Error("The engine wrote no comment.");
            return { id: comment.id };
        },
    });
}
