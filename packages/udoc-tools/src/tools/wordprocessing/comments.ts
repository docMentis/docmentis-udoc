import type { Comment, TextStoryPointer, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital, pointer, range, rangeIn } from "../../address.ts";
import { madeAt } from "../../comments.ts";
import { partOf } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { commentedRanges, readUnits } from "../../text.ts";
import type { CommentsAt, OfficeComments } from "../drawing/comment/office.ts";
import { RANGE_ERRORS, rangeGivenIn } from "../drawing/text/office.ts";
import { SECTION_TEXT_ERRORS, type SectionTextPath, sectionTextAt, sectionTextPath, textsIn } from "./address.ts";

/** The document's comments, every reply among them: none for a document without. */
function documentComments(session: WasmSession): Comment[] {
    return session.wordprocessing.model.comments.dump()?.comments ?? [];
}

/** Where a comment's marks are: the path to the text they're in, where that is, and what they bracket. */
interface Marked {
    at: SectionTextPath;
    /** The order of the section, then of the text in it, a level each, then of the place in that. */
    order: readonly number[];
    start: TextStoryPointer;
    end: TextStoryPointer;
    quote: string;
}

/** What a thread `list_comments` lists is on: text, by the path to it. */
const on = {
    at: sectionTextPath
        .optional()
        .describe("The path to the text it's on, as the editing tools take it. Absent for a header's or a footer's."),
    start: pointer.optional().describe("Where the text it's on starts."),
    end: pointer.optional().describe("Where it ends."),
    quote: z.string().optional().describe("The text it's on."),
};

/** What a comment is on: text, by the path to it. */
const anchor = { at: sectionTextPath, ...range };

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
    anchorErrors: [...SECTION_TEXT_ERRORS, ...RANGE_ERRORS],
    commenting:
        "on text between `start` and `end`, or that `quote` says, in the text `at` reaches, as read_document or " +
        "find_text gives it.",
    inserting: (session, input) => {
        const { at } = input as { at: SectionTextPath };
        const text = sectionTextAt(session, at);
        const given = rangeGivenIn(input);
        if (at.length === 1 && !partOf(given)) {
            throw new ToolError("bad_range", "Give the `start` and `end` of the text it's on, or its `quote`.");
        }
        if (!text.story) throw new ToolError("no_text", `${capital(text.name)} is empty.`);
        const story = text.story.id;
        const found = rangeIn(text.story, text.name, given);
        return (comment) => ({ wordprocessing: { insertComment: { story, range: found, comment } } });
    },

    listed: "in the document, in the order of the text they're on",
    said: "the text it's on, quoted, with the path to it and where it is",
    on,
    threads: (session) => {
        const comments = documentComments(session);
        const marked = new Map<string, Marked>();
        const { model } = session.wordprocessing;
        for (const [index, section] of model.root.sectionIds().entries()) {
            const body = model.root.section(section).story();
            if (!body) continue;
            for (const { at, story, order: place } of textsIn(body, [{ section }])) {
                const ranges = commentedRanges(story);
                if (ranges.size === 0) continue;
                const units = readUnits(story);
                for (const [id, { start, end }] of ranges) {
                    marked.set(id, {
                        at,
                        order: [index, ...place, start],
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
                    on: () => (at ? { at: at.at, start: at.start, end: at.end, quote: at.quote } : {}),
                };
            });
        return { opening, comments };
    },
} as const satisfies OfficeComments<
    Record<never, never>,
    never,
    typeof anchor,
    (typeof SECTION_TEXT_ERRORS)[number] | (typeof RANGE_ERRORS)[number],
    typeof on
>;

/**
 * The order of two threads by where their text is, those on no text a tool
 * reads last: a text a cell or a drawing holds where it is in the text that
 * holds it, before what follows it there.
 */
function order(a: Marked | undefined, b: Marked | undefined): number {
    if (!a || !b) return (a ? 0 : 1) - (b ? 0 : 1);
    for (let i = 0; i < Math.min(a.order.length, b.order.length); i++) {
        const by = a.order[i]! - b.order[i]!;
        if (by !== 0) return by;
    }
    return a.order.length - b.order.length;
}
