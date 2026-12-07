import * as z from "zod";

import { defineTool } from "../../tool.ts";
import { documentThread } from "./comments.ts";

/** A comment thread resolved, or opened again. */
export const wordprocessingSetCommentResolved = defineTool({
    name: "set_comment_resolved",
    description:
        "Resolves a comment thread, as one step to undo, once what it asks is done, or with `resolved` false, " +
        "opens it again. A resolved thread stays, with its replies, for whoever wants to read it.",
    input: z.strictObject({
        comment: z.string().describe("The id of a comment in the thread."),
        resolved: z.boolean().default(true).describe("Resolved, or open again."),
    }),
    output: z.object({}),
    errors: ["no_comment"],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, { comment, resolved }) => {
        const id = documentThread(session, comment);
        const status = resolved ? "resolved" : "active";
        session.execute({ wordprocessing: { editComment: { id, command: { setCommentStatus: { status } } } } });
        return {};
    },
});
