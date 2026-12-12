import type { Comment, CommentDraft, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { storyText } from "./text.ts";
import type { ToolContext } from "./tool.ts";

/** What the agent's comments are signed with where the host gives no name for it. */
export const AGENT = "AI";

/**
 * What a comment tool says of a comment, in any document: its id, who wrote
 * it and when, and what it says.
 */
export const commentSaid = {
    id: z.string().describe("Its id."),
    author: z.string().describe("Who wrote it, by the name they go by. Empty for a comment without one."),
    created: z
        .string()
        .optional()
        .describe("When, as ISO 8601, with their offset from UTC where it's known. Absent where it isn't."),
    text: z.string().describe("What it says, a line per paragraph."),
};

/** What `comment` says, by whom, and when. */
export function commentRead(comment: Comment): z.infer<z.ZodObject<typeof commentSaid>> {
    return {
        id: comment.id,
        author: comment.author.name,
        ...(comment.created !== undefined ? { created: comment.created } : {}),
        text: storyText(comment.body).trim(),
    };
}

/** When `comment` was made, to order comments by: one without a time before those with. */
export function madeAt(comment: Comment): number {
    const made = comment.created !== undefined ? Date.parse(comment.created) : Number.NaN;
    return Number.isNaN(made) ? -Infinity : made;
}

/** A comment saying `text`, a paragraph per line, by the agent, now, its id minted. */
export function draft(session: WasmSession, { agentName }: ToolContext, text: string): CommentDraft {
    const id = session.mintId();
    if (id === undefined) throw new Error("No document is open to comment on.");
    return { id, author: { name: agentName ?? AGENT }, created: dateTime(new Date()), body: xhtml(text) };
}

/** `text`, a paragraph per line, as the XHTML a comment's body is written in. */
export function xhtml(text: string): string {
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
