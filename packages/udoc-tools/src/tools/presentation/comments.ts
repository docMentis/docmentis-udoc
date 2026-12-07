import type { Comment, CommentAt, SlideCommentAnchor, WasmSession } from "@docmentis/udoc-wasm";

import { ToolError } from "../../error.ts";
import { slideNamed } from "./slides.ts";

/** Slide `slide`'s comments, every reply among them, each at its anchor: none for a slide without. */
export function commentsOn(session: WasmSession, slide: string): CommentAt<SlideCommentAnchor>[] {
    return session.presentation.model.slide(slide).comments.dump()?.comments ?? [];
}

/**
 * Comment `id` on slide `slide`. Rejects with a `no_slide` `ToolError` for a
 * slide there isn't, and a `no_comment` one for a comment it hasn't.
 */
export function commentOn(session: WasmSession, slide: string, id: string): Comment {
    slideNamed(session, slide);
    const found = commentsOn(session, slide).find(({ comment }) => comment.id === id);
    if (!found) throw new ToolError("no_comment", `Slide ${slide} has no comment with the id ${id}.`);
    return found.comment;
}

/**
 * The thread comment `id` on slide `slide` is in: the id of the comment that
 * opens it, `id`'s own for one that does. Rejects as `commentOn` does.
 */
export function threadOf(session: WasmSession, slide: string, id: string): string {
    return commentOn(session, slide, id).replyTo ?? id;
}
