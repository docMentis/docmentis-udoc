import * as z from "zod";

import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { documentComments } from "./comments.ts";

/** Comments deleted, a thread's replies with it. */
export const wordprocessingDeleteComments = defineTool({
    name: "delete_comments",
    description:
        "Deletes comments, as one step to undo: a thread's replies go with it. Delete only what you've been " +
        "asked to, or wrote yourself: set_comment_resolved keeps a thread that's done. Returns how many it " +
        "deleted, replies among them.",
    input: z.strictObject({ comments: z.array(z.string()).min(1).describe("Their ids.") }),
    output: z.object({ deleted: z.int().min(0).describe("How many comments it deleted, replies among them.") }),
    errors: ["no_comment"],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, { comments }) => {
        const held = new Set(documentComments(session).map(({ id }) => id));
        const unknown = comments.filter((id) => !held.has(id));
        if (unknown.length > 0) {
            throw new ToolError("no_comment", `The document has no comment with the id ${unknown.join(", ")}.`);
        }
        const outcome = session.execute({ wordprocessing: { deleteComments: { ids: [...new Set(comments)] } } });
        const result = outcome && "wordprocessing" in outcome ? outcome.wordprocessing : undefined;
        const deleted =
            typeof result === "object" && "commentsDeleted" in result ? result.commentsDeleted.ids.length : 0;
        return { deleted };
    },
});
