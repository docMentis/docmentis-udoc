import * as z from "zod";

import { draft } from "../../comments.ts";
import { defineTool } from "../../tool.ts";
import { documentThread } from "./comments.ts";

/** A reply to a comment thread. */
export const wordprocessingAddCommentReply = defineTool({
    name: "add_comment_reply",
    description:
        "Replies to a comment thread, as one step to undo, signed with your name: list_comments gives the " +
        "threads. A reply to a reply goes in its thread. Returns the reply's id.",
    input: z.strictObject({
        comment: z.string().describe("The id of a comment in the thread."),
        text: z.string().min(1).describe("What the reply says, a line per paragraph."),
    }),
    output: z.object({ id: z.string().describe("The reply's id.") }),
    errors: ["no_comment"],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, { comment, text }, context) => {
        const thread = documentThread(session, comment);
        const reply = draft(session, context, text);
        const outcome = session.execute({ wordprocessing: { insertCommentReply: { thread, comment: reply } } });
        if (outcome === undefined) throw new Error(`The engine wrote no reply to comment ${thread}.`);
        return { id: reply.id };
    },
});
