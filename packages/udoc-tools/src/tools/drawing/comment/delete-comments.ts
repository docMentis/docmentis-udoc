import * as z from "zod";

import { defineTool } from "../../../tool.ts";
import { commentIds, commentsIn, noComment, type OfficeComments, whereSaid } from "./office.ts";

/** Comments deleted, a thread's replies with it. */
export function deleteComments<
    Address extends z.ZodRawShape,
    Code extends string,
    Anchor extends z.ZodRawShape,
    AnchorCode extends string,
    On extends z.ZodRawShape,
>(office: OfficeComments<Address, Code, Anchor, AnchorCode, On>) {
    return defineTool({
        name: "delete_comments",
        description:
            `Deletes comments${whereSaid(office)}, as one step to undo: a thread's replies go with it. Delete only ` +
            "what you've been asked to, or wrote yourself: set_comment_resolved keeps a thread that's done. " +
            "Returns how many it deleted, replies among them.",
        input: z.strictObject({
            ...office.address,
            comments: z.array(z.string()).min(1).describe("Their ids."),
        }),
        output: z.object({ deleted: z.int().min(0).describe("How many comments it deleted, replies among them.") }),
        errors: [...office.errors, "no_comment"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input) => {
            const { comments } = input as { comments: string[] };
            const at = commentsIn(session, office, input);
            const held = new Set(at.comments.map(({ id }) => id));
            const unknown = comments.filter((id) => !held.has(id));
            if (unknown.length > 0) throw noComment(at, unknown);
            const outcome = session.execute(at.delete([...new Set(comments)]));
            return { deleted: commentIds(outcome, "commentsDeleted").length };
        },
    });
}
