import * as z from "zod";

import { defineTool } from "../../tool.ts";
import { threadOf } from "./comments.ts";

/** A comment thread on a slide resolved, or opened again. */
export const presentationSetCommentResolved = defineTool({
    name: "set_comment_resolved",
    description:
        "Resolves a comment thread on a slide, as one step to undo, once what it asks is done, or with `resolved` " +
        "false, opens it again. A resolved thread stays, with its replies, for whoever wants to read it.",
    input: z.strictObject({
        slide: z.string().describe("The id of the slide the thread is on."),
        comment: z.string().describe("The id of a comment in the thread."),
        resolved: z.boolean().default(true).describe("Resolved, or open again."),
    }),
    output: z.object({}),
    errors: ["no_slide", "no_comment"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, comment, resolved }) => {
        const id = threadOf(session, slide, comment);
        const status = resolved ? "resolved" : "active";
        session.execute({ presentation: { editComment: { slide, id, command: { setCommentStatus: { status } } } } });
        return {};
    },
});
