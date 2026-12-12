import * as z from "zod";

import { xhtml } from "../../../comments.ts";
import { defineTool } from "../../../tool.ts";
import { commentsIn, noComment, type OfficeComments, whereSaid } from "./office.ts";

/** A comment's text rewritten: the engine's `setCommentBody`. */
export function setCommentBody<
    Address extends z.ZodRawShape,
    Code extends string,
    Anchor extends z.ZodRawShape,
    AnchorCode extends string,
    On extends z.ZodRawShape,
>(office: OfficeComments<Address, Code, Anchor, AnchorCode, On>) {
    return defineTool({
        name: "set_comment_body",
        description:
            `Rewrites what a comment${whereSaid(office)} says, as one step to undo, as Edit Comment does: a ` +
            "thread's first comment or a reply, its author, its time and its place in the thread as they are. " +
            "list_comments gives each comment's id and text.",
        input: z.strictObject({
            ...office.address,
            comment: z.string().describe("The comment's id."),
            text: z.string().min(1).describe("What it says now, a line per paragraph."),
        }),
        output: z.object({}),
        errors: [...office.errors, "no_comment"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input) => {
            const { comment, text } = input as { comment: string; text: string };
            const at = commentsIn(session, office, input);
            if (!at.comments.some(({ id }) => id === comment)) throw noComment(at, [comment]);
            session.execute(at.edit(comment, { setCommentBody: { body: xhtml(text) } }));
            return {};
        },
    });
}
