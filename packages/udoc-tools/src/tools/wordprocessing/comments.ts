import type { Comment, TextStoryPointer, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital, pointer, range, rangeIn } from "../../address.ts";
import { madeAt } from "../../comments.ts";
import { partOf } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { commentedRanges, readUnits } from "../../text.ts";
import type { CommentsAt, OfficeComments } from "../drawing/comment/office.ts";
import { addressIn, RANGE_ERRORS, rangeGivenIn } from "../drawing/text/office.ts";
import { type SectionAddress, sectionAddress, sectionTexts, sectionTextAt } from "./address.ts";

/** The document's comments, every reply among them: none for a document without. */
function documentComments(session: WasmSession): Comment[] {
    return session.wordprocessing.model.comments.dump()?.comments ?? [];
}

/** Where a comment's marks are: the text they're in, where that is, and what they bracket. */
interface Marked {
    address: SectionAddress;
    /** The order of the section, then of the text in it, then of the place in that. */
    order: readonly [number, number, number];
    start: TextStoryPointer;
    end: TextStoryPointer;
    quote: string;
}

/** What a thread `list_comments` lists is on: text, by its address. */
const on = {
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
};

/** What a comment is on: text at an address. */
const anchor = { ...sectionAddress, ...range };

/**
 * A Word document's comments, as the comment tools act on them: the
 * document's, every one on text.
 */
export const wordprocessingComments = {
    docType: "wordprocessing",
    address: {},
    where: "",
    errors: [],
    commentsAt: (session): CommentsAt => ({
        comments: documentComments(session),
        name: "The document",
        reply: (thread, comment) => ({ wordprocessing: { insertCommentReply: { thread, comment } } }),
        edit: (id, command) => ({ wordprocessing: { editComment: { id, command } } }),
        delete: (ids) => ({ wordprocessing: { deleteComments: { ids: [...ids] } } }),
    }),

    anchor,
    anchorErrors: ["no_section", "no_table", "no_cell", "no_drawing", "no_text", ...RANGE_ERRORS],
    commenting:
        "on text between `start` and `end`, or that `quote` says, in a section's text, as read_document or " +
        "find_text gives it, a table cell's or a text box's.",
    inserting: (session, input) => {
        const address: SectionAddress = addressIn({ address: sectionAddress }, input);
        const at = sectionTextAt(session, address);
        const given = rangeGivenIn(input);
        if (address.table === undefined && address.drawing === undefined && !partOf(given)) {
            throw new ToolError("bad_range", "Give the `start` and `end` of the text it's on, or its `quote`.");
        }
        if (!at.story) throw new ToolError("no_text", `${capital(at.name)} is empty.`);
        const story = at.story.id;
        const found = rangeIn(at.story, at.name, given);
        return (comment) => ({ wordprocessing: { insertComment: { story, range: found, comment } } });
    },

    listed: "in the document, in the order of the text they're on",
    said: "the text it's on, quoted, with its address",
    on,
    threads: (session) => {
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
            .sort((a, b) => order(marked.get(a.id), marked.get(b.id)) || madeAt(a) - madeAt(b))
            .map((comment) => {
                const at = marked.get(comment.id);
                return {
                    comment,
                    on: () => (at ? { ...at.address, start: at.start, end: at.end, quote: at.quote } : {}),
                };
            });
        return { opening, comments };
    },
} as const satisfies OfficeComments<
    Record<never, never>,
    never,
    typeof anchor,
    "no_section" | "no_table" | "no_cell" | "no_drawing" | "no_text" | (typeof RANGE_ERRORS)[number],
    typeof on
>;

/** The order of two threads by where their text is, those on no text a tool reads last. */
function order(a: Marked | undefined, b: Marked | undefined): number {
    if (!a || !b) return (a ? 0 : 1) - (b ? 0 : 1);
    return a.order[0] - b.order[0] || a.order[1] - b.order[1] || a.order[2] - b.order[2];
}
