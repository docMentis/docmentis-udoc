import type * as z from "zod";

import { insertComment } from "./insert-comment.ts";
import { insertCommentReply } from "./insert-comment-reply.ts";
import { deleteComments } from "./delete-comments.ts";
import type { OfficeComments } from "./office.ts";
import { setCommentBody } from "./set-comment-body.ts";
import { setCommentStatus } from "./set-comment-status.ts";

export { listComments } from "./list-comments.ts";

/**
 * The comment tools of an Office document of `office`'s doc type that edit,
 * each defined once for every doc type and run as the doc type's command
 * it's named for: `insert_comment`, `insert_comment_reply`, `set_comment_body`
 * and `set_comment_status`, `editComment`'s `setCommentBody` and
 * `setCommentStatus`, and `delete_comments`.
 * `list_comments`, a read, goes with the reads.
 */
export function commentTools<
    Address extends z.ZodRawShape,
    Code extends string,
    Anchor extends z.ZodRawShape,
    AnchorCode extends string,
    On extends z.ZodRawShape,
>(office: OfficeComments<Address, Code, Anchor, AnchorCode, On>) {
    return [
        insertComment(office),
        insertCommentReply(office),
        setCommentBody(office),
        setCommentStatus(office),
        deleteComments(office),
    ] as const;
}
