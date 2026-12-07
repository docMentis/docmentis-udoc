import type { Comment, ShapeTree } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { findShape } from "../../shapes.ts";
import { commentedText, storyText } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { commentsOn } from "./comments.ts";

const said = {
    id: z.string().describe("Its id."),
    author: z.string().describe("Who wrote it, by the name they go by. Empty for a comment without one."),
    created: z
        .string()
        .optional()
        .describe("When, as ISO 8601, with their offset from UTC where it's known. Absent where it isn't."),
    text: z.string().describe("What it says, a line per paragraph."),
};

/** The comment threads on a presentation's slides, each with its replies. */
export const presentationListComments = defineTool({
    name: "list_comments",
    description:
        "Lists the comment threads on the presentation's slides, slide by slide, oldest first: those the people working on it " +
        "leave each other, and you. Each says who wrote it, when, what it says, and what it's on: the slide, a " +
        "shape, or text in a shape, quoted; with its replies, oldest first. Resolved threads are left out unless " +
        "`resolved` asks for them. add_comment_reply answers one, and set_comment_resolved resolves it.",
    input: z.strictObject({
        resolved: z.boolean().default(false).describe("List resolved threads too."),
    }),
    output: z.object({
        threads: z.array(
            z.object({
                n: z.int().min(1).describe("The number of the slide it's on, counting from 1."),
                slide: z.string().describe("The id of the slide it's on."),
                ...said,
                resolved: z.literal(true).optional().describe("Present for a resolved thread."),
                shape: z
                    .string()
                    .optional()
                    .describe("The id of the shape it's on. Absent for a thread on the slide itself."),
                quote: z.string().optional().describe("The text it's on, in that shape. Absent for one on all of it."),
                replies: z.array(z.object(said)).describe("Its replies, oldest first."),
            }),
        ),
    }),
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session, { resolved }) => {
        const { model } = session.presentation;
        const threads = [];
        for (const [index, slide] of model.root.slideIds().entries()) {
            const comments = commentsOn(session, slide);
            if (comments.length === 0) continue;
            let tree: ShapeTree | undefined;
            const opening = comments.filter(({ comment }) => comment.replyTo === undefined);
            for (const { anchor, comment } of opening.sort((a, b) => time(a.comment) - time(b.comment))) {
                const done = comment.status === "resolved" || comment.status === "closed";
                if (done && !resolved) continue;
                const shape = "shape" in anchor ? anchor.shape.shape : "text" in anchor ? anchor.text.shape : undefined;
                let quote: string | undefined;
                if ("text" in anchor) {
                    tree ??= model.shapeTree({ slide }).dump();
                    const found =
                        tree && "group" in tree.root ? findShape(tree.root.group, anchor.text.shape) : undefined;
                    const story = found && "shape" in found.node ? found.node.shape.textBody?.story : undefined;
                    quote = story && commentedText(story, comment.id);
                }
                const replies = comments
                    .filter((reply) => reply.comment.replyTo === comment.id)
                    .map((reply) => reply.comment)
                    .sort((a, b) => time(a) - time(b));
                threads.push({
                    n: index + 1,
                    slide,
                    ...read(comment),
                    ...(done ? { resolved: true as const } : {}),
                    ...(shape !== undefined ? { shape } : {}),
                    ...(quote ? { quote } : {}),
                    replies: replies.map(read),
                });
            }
        }
        return { threads };
    },
});

/** What `comment` says, by whom, and when. */
function read(comment: Comment): z.infer<z.ZodObject<typeof said>> {
    return {
        id: comment.id,
        author: comment.author.name,
        ...(comment.created !== undefined ? { created: comment.created } : {}),
        text: storyText(comment.body).trim(),
    };
}

/** When `comment` was made, to order comments by: one without a time before those with. */
function time(comment: Comment): number {
    const made = comment.created !== undefined ? Date.parse(comment.created) : Number.NaN;
    return Number.isNaN(made) ? -Infinity : made;
}
