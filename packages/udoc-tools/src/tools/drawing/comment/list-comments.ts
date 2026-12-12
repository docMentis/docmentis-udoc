import type { Comment } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { commentRead, commentSaid, madeAt } from "../../../comments.ts";
import { defineTool } from "../../../tool.ts";
import type { OfficeComments } from "./office.ts";

/** The comment threads in a document, each with its replies and what it's on. */
export function listComments<
    Address extends z.ZodRawShape,
    Code extends string,
    Anchor extends z.ZodRawShape,
    AnchorCode extends string,
    On extends z.ZodRawShape,
>(office: OfficeComments<Address, Code, Anchor, AnchorCode, On>) {
    return defineTool({
        name: "list_comments",
        description:
            `Lists the comment threads ${office.listed}: those the people working on it leave each other, and ` +
            `you. Each says who wrote it, when, what it says, and ${office.said}; with its replies, oldest ` +
            "first. Resolved threads are left out unless `resolved` asks for them. insert_comment_reply answers one, " +
            "and set_comment_status resolves it.",
        input: z.strictObject({
            resolved: z.boolean().default(false).describe("List resolved threads too."),
        }),
        output: z.object({
            threads: z.array(
                z.object({
                    ...commentSaid,
                    resolved: z.literal(true).optional().describe("Present for a resolved thread."),
                    ...office.on,
                    replies: z.array(z.object(commentSaid)).describe("Its replies, oldest first."),
                }),
            ),
        }),
        readOnly: true,
        docTypes: [office.docType],
        run: async (session, { resolved }) => {
            const { opening, comments } = office.threads(session);
            const threads = opening
                .filter(({ comment }) => resolved || !done(comment))
                .map(({ comment, on }) => ({
                    ...commentRead(comment),
                    ...(done(comment) ? { resolved: true as const } : {}),
                    ...on(),
                    replies: comments
                        .filter((reply) => reply.replyTo === comment.id)
                        .sort((a, b) => madeAt(a) - madeAt(b))
                        .map(commentRead),
                }));
            return { threads } as never;
        },
    });
}

/** Whether `comment`'s thread is done with. */
function done(comment: Comment): boolean {
    return comment.status === "resolved" || comment.status === "closed";
}
