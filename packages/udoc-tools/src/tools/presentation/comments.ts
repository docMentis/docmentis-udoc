import type { Comment, CommentAt, CommentDraft, SlideCommentAnchor, WasmSession } from "@docmentis/udoc-wasm";

import { ToolError } from "../../error.ts";
import type { ToolContext } from "../../tool.ts";
import { slideNamed } from "./slides.ts";

/** What the agent's comments are signed with where the host gives no name for it. */
const AGENT = "AI";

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

/** A comment saying `text`, a paragraph per line, by the agent, now, its id minted. */
export function draft(session: WasmSession, { agentName }: ToolContext, text: string): CommentDraft {
    const id = session.mintId();
    if (id === undefined) throw new Error("No document is open to comment on.");
    return { id, author: { name: agentName ?? AGENT }, created: dateTime(new Date()), body: xhtml(text) };
}

/** `text`, a paragraph per line, as the XHTML a comment's body is written in. */
function xhtml(text: string): string {
    const escape = (line: string) =>
        line.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;").replace(/"/gu, "&quot;");
    const paragraphs = text
        .replace(/\r\n?/gu, "\n")
        .split("\n")
        .map((line) => `<p>${escape(line)}</p>`);
    return `<body xmlns="http://www.w3.org/1999/xhtml">${paragraphs.join("")}</body>`;
}

/** `now` as the engine's `DateTime`: ISO 8601's `YYYY-MM-DDThh:mm:ss` in local time, with its offset from UTC. */
export function dateTime(now: Date): string {
    const two = (n: number) => String(n).padStart(2, "0");
    const offset = -now.getTimezoneOffset();
    const minutes = Math.abs(offset);
    const zone = offset === 0 ? "Z" : `${offset < 0 ? "-" : "+"}${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
    return (
        `${String(now.getFullYear()).padStart(4, "0")}-${two(now.getMonth() + 1)}-${two(now.getDate())}` +
        `T${two(now.getHours())}:${two(now.getMinutes())}:${two(now.getSeconds())}${zone}`
    );
}
