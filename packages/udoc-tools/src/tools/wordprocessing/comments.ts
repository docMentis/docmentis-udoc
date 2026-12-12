import type { Comment, TextStoryPointer, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital, pointer, range, rangeIn } from "../../address.ts";
import { draft, madeAt } from "../../comments.ts";
import { partOf } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { commentedRanges, readUnits } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { commentIds, type CommentsAt, type OfficeComments } from "../drawing/comment/office.ts";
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
        "on text between `start` and `end`, or that `quote` says, in the text `at` reaches, as read_text or " +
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

/** One end of text a comment between sections is on: a section, and an offset in its body. */
const endpoint = z.strictObject({
    section: z.string().describe("The section's id, as get_structure gives it."),
    offset: z
        .int()
        .min(0)
        .describe("Where in its body text, as read_text gives offsets in `at: [{ section }]`'s text."),
});

/** A comment thread opened on body text running across sections: the engine's `insertCommentBetween`. */
export const wordprocessingInsertCommentBetween = defineTool({
    name: "insert_comment_between",
    description:
        "Leaves a comment, as one step to undo, signed with your name, on the body text from `start` to `end`, " +
        "which may stand in two sections, every section between them covered: for text in one, insert_comment " +
        "takes its range or its quote. Leave one when you're asked to comment. Returns its id.",
    input: z.strictObject({
        start: endpoint.describe("Where the text it's on starts."),
        end: endpoint.describe("Where it ends: in the same section, or one after it."),
        text: z.string().min(1).describe("What it says, a line per paragraph."),
    }),
    output: z.object({ id: z.string().describe("The comment's id.") }),
    errors: ["no_section", "bad_range"],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, input, context) => {
        const { start, end, text } = input as {
            start: { section: string; offset: number };
            end: { section: string; offset: number };
            text: string;
        };
        const { model } = session.wordprocessing;
        const sections = model.root.sectionIds();
        const ends = [start, end].map(({ section, offset }) => {
            const index = sections.indexOf(section);
            const story = index < 0 ? undefined : model.root.section(section).story();
            if (!story) {
                throw new ToolError(
                    "no_section",
                    `The document has no section with the id ${section} holding text: get_structure gives them.`,
                );
            }
            const units = readUnits(story).length;
            if (offset > units) {
                throw new ToolError(
                    "bad_range",
                    `Section ${section}'s body text ends at ${units}, before ${offset}: read_text gives its offsets.`,
                );
            }
            return { index, endpoint: { section, story: story.id, pos: offset } };
        });
        const [from, to] = ends as [(typeof ends)[number], (typeof ends)[number]];
        if (from.index > to.index || (from.index === to.index && from.endpoint.pos > to.endpoint.pos)) {
            throw new ToolError("bad_range", "`end` comes before `start`: give them in the document's order.");
        }
        const comment = draft(session, context, text);
        const outcome = session.execute({
            wordprocessing: { insertCommentBetween: { start: from.endpoint, end: to.endpoint, comment } },
        });
        if (commentIds(outcome, "commentsInserted").length === 0) throw new Error("The engine wrote no comment.");
        return { id: comment.id };
    },
});
