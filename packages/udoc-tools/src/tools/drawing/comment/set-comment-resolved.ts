import * as z from "zod";

import { defineTool } from "../../../tool.ts";
import { commentsIn, type OfficeComments, threadIn, whereSaid } from "./office.ts";

/** A comment thread resolved, or opened again. */
export function setCommentResolved<
    Address extends z.ZodRawShape,
    Code extends string,
    Anchor extends z.ZodRawShape,
    AnchorCode extends string,
    On extends z.ZodRawShape,
>(office: OfficeComments<Address, Code, Anchor, AnchorCode, On>) {
    return defineTool({
        name: "set_comment_resolved",
        description:
            `Resolves a comment thread${whereSaid(office)}, as one step to undo, once what it asks is done, or ` +
            "with `resolved` false, opens it again. A resolved thread stays, with its replies, for whoever wants " +
            "to read it.",
        input: z.strictObject({
            ...office.address,
            comment: z.string().describe("The id of a comment in the thread."),
            resolved: z.boolean().default(true).describe("Resolved, or open again."),
        }),
        output: z.object({}),
        errors: [...office.errors, "no_comment"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input) => {
            const { comment, resolved } = input as { comment: string; resolved: boolean };
            const at = commentsIn(session, office, input);
            const status = resolved ? "resolved" : "active";
            session.execute(at.edit(threadIn(at, comment), { setCommentStatus: { status } }));
            return {};
        },
    });
}
