import type * as z from "zod";

import { addComment } from "./add-comment.ts";
import { addCommentReply } from "./add-comment-reply.ts";
import { deleteComments } from "./delete-comments.ts";
import type { OfficeComments } from "./office.ts";
import { setCommentResolved } from "./set-comment-resolved.ts";

export { listComments } from "./list-comments.ts";

/**
 * The comment tools of an Office document of `office`'s doc type that edit,
 * each defined once for every doc type and run as the doc type's command
 * it's named for: `add_comment`, `add_comment_reply`, `set_comment_resolved`,
 * `editComment`'s `setCommentStatus`, and `delete_comments`.
 * `list_comments`, a read, goes with the reads.
 */
export function commentTools<
    Address extends z.ZodRawShape,
    Code extends string,
    Anchor extends z.ZodRawShape,
    AnchorCode extends string,
    On extends z.ZodRawShape,
>(office: OfficeComments<Address, Code, Anchor, AnchorCode, On>) {
    return [addComment(office), addCommentReply(office), setCommentResolved(office), deleteComments(office)] as const;
}
