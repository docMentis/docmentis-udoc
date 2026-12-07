import * as z from "zod";

import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { commentsOn } from "./comments.ts";
import { slideNamed } from "./slides.ts";

/** Comments deleted from a slide, a thread's replies with it. */
export const presentationDeleteComments = defineTool({
    name: "delete_comments",
    description:
        "Deletes comments from a slide, as one step to undo: a thread's replies go with it. Delete only what " +
        "you've been asked to, or wrote yourself: set_comment_resolved keeps a thread that's done. Returns how " +
        "many it deleted, replies among them.",
    input: z.strictObject({
        slide: z.string().describe("The id of the slide they're on."),
        comments: z.array(z.string()).min(1).describe("Their ids."),
    }),
    output: z.object({ deleted: z.int().min(0).describe("How many comments it deleted, replies among them.") }),
    errors: ["no_slide", "no_comment"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, comments }) => {
        slideNamed(session, slide);
        const held = new Set(commentsOn(session, slide).map(({ comment }) => comment.id));
        const unknown = comments.filter((id) => !held.has(id));
        if (unknown.length > 0) {
            throw new ToolError("no_comment", `Slide ${slide} has no comment with the id ${unknown.join(", ")}.`);
        }
        const ids = [...new Set(comments)];
        const outcome = session.execute({ presentation: { deleteComments: { slide, ids } } });
        const deleted =
            outcome && "presentation" in outcome && "commentsDeleted" in outcome.presentation
                ? outcome.presentation.commentsDeleted.ids.length
                : 0;
        return { deleted };
    },
});
