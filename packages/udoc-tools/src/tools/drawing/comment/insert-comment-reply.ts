import * as z from "zod";

import { draft } from "../../../comments.ts";
import { defineTool } from "../../../tool.ts";
import { commentIds, commentsIn, type OfficeComments, threadIn, whereSaid } from "./office.ts";

/** A reply to a comment thread. */
export function insertCommentReply<
    Address extends z.ZodRawShape,
    Code extends string,
    Anchor extends z.ZodRawShape,
    AnchorCode extends string,
    On extends z.ZodRawShape,
>(office: OfficeComments<Address, Code, Anchor, AnchorCode, On>) {
    return defineTool({
        name: "insert_comment_reply",
        description:
            `Replies to a comment thread${whereSaid(office)}, as one step to undo, signed with your name: ` +
            "list_comments gives the threads. A reply to a reply goes in its thread. Returns the reply's id.",
        input: z.strictObject({
            ...office.address,
            comment: z.string().describe("The id of a comment in the thread."),
            text: z.string().min(1).describe("What the reply says, a line per paragraph."),
        }),
        output: z.object({ id: z.string().describe("The reply's id.") }),
        errors: [...office.errors, "no_comment"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { comment, text } = input as { comment: string; text: string };
            const at = commentsIn(session, office, input);
            const thread = threadIn(at, comment);
            const reply = draft(session, context, text);
            const outcome = session.execute(at.reply(thread, reply));
            if (commentIds(outcome, "commentsInserted").length === 0) {
                throw new Error(`The engine wrote no reply to comment ${thread}.`);
            }
            return { id: reply.id };
        },
    });
}
