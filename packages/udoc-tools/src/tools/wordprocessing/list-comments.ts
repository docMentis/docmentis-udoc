import type { TextStoryPointer } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { pointer } from "../../address.ts";
import { commentRead, commentSaid, madeAt } from "../../comments.ts";
import { commentedRanges, readUnits } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { type SectionAddress, sectionTexts } from "./address.ts";
import { documentComments } from "./comments.ts";

/** Where a comment's marks are: the text they're in, where that is, and what they bracket. */
interface Marked {
    address: SectionAddress;
    /** The order of the section, then of the text in it, then of the place in that. */
    order: readonly [number, number, number];
    start: TextStoryPointer;
    end: TextStoryPointer;
    quote: string;
}

/** The comment threads in a Word document, each with its replies. */
export const wordprocessingListComments = defineTool({
    name: "list_comments",
    description:
        "Lists the comment threads in the document, in the order of the text they're on: those the people " +
        "working on it leave each other, and you. Each says who wrote it, when, what it says, and the text it's " +
        "on, quoted, with its address; with its replies, oldest first. Resolved threads are left out unless " +
        "`resolved` asks for them. add_comment_reply answers one, and set_comment_resolved resolves it.",
    input: z.strictObject({
        resolved: z.boolean().default(false).describe("List resolved threads too."),
    }),
    output: z.object({
        threads: z.array(
            z.object({
                ...commentSaid,
                resolved: z.literal(true).optional().describe("Present for a resolved thread."),
                section: z
                    .string()
                    .optional()
                    .describe("The id of the section the text it's on is in. Absent for a header's or a footer's."),
                table: z.string().optional().describe("A table's id, for text in a cell of it."),
                row: z.int().min(1).optional().describe("That cell's row, counting from 1."),
                column: z.int().min(1).optional().describe("Its column, counting from 1."),
                drawing: z.string().optional().describe("A text box's id, for text in it."),
                start: pointer.optional().describe("Where the text it's on starts."),
                end: pointer.optional().describe("Where it ends."),
                quote: z.string().optional().describe("The text it's on."),
                replies: z.array(z.object(commentSaid)).describe("Its replies, oldest first."),
            }),
        ),
    }),
    readOnly: true,
    docTypes: ["wordprocessing"],
    run: async (session, { resolved }) => {
        const comments = documentComments(session);
        const marked = new Map<string, Marked>();
        const { model } = session.wordprocessing;
        for (const [index, section] of model.root.sectionIds().entries()) {
            const body = model.root.section(section).story();
            if (!body) continue;
            for (const [place, { address, story }] of sectionTexts(section, body).entries()) {
                const ranges = commentedRanges(story);
                if (ranges.size === 0) continue;
                const units = readUnits(story);
                for (const [id, { start, end }] of ranges) {
                    marked.set(id, {
                        address,
                        order: [index, place, start],
                        start: { offset: start },
                        end: { offset: end },
                        quote: units.slice(start, end).join(""),
                    });
                }
            }
        }
        const opening = comments
            .filter((comment) => comment.replyTo === undefined)
            .filter((comment) => resolved || !done(comment.status))
            .sort((a, b) => order(marked.get(a.id), marked.get(b.id)) || madeAt(a) - madeAt(b));
        return {
            threads: opening.map((comment) => {
                const at = marked.get(comment.id);
                const replies = comments
                    .filter((reply) => reply.replyTo === comment.id)
                    .sort((a, b) => madeAt(a) - madeAt(b));
                return {
                    ...commentRead(comment),
                    ...(done(comment.status) ? { resolved: true as const } : {}),
                    ...(at ? { ...at.address, start: at.start, end: at.end, quote: at.quote } : {}),
                    replies: replies.map(commentRead),
                };
            }),
        };
    },
});

/** Whether a thread of status `status` is done with. */
function done(status: string | undefined): boolean {
    return status === "resolved" || status === "closed";
}

/** The order of two threads by where their text is, those on no text a tool reads last. */
function order(a: Marked | undefined, b: Marked | undefined): number {
    if (!a || !b) return (a ? 0 : 1) - (b ? 0 : 1);
    return a.order[0] - b.order[0] || a.order[1] - b.order[1] || a.order[2] - b.order[2];
}
