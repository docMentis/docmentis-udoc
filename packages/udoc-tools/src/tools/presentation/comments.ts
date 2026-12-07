import type { CommentAt, ShapeTree, SlideCommentAnchor, SlideCommentPlace, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { pointer, type RangeGiven, range, rangeIn } from "../../address.ts";
import { madeAt } from "../../comments.ts";
import { partOf } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { findShape, shapesOf } from "../../shapes.ts";
import { commentedRange, commentedText, occurrences } from "../../text.ts";
import type { CommentsAt, OfficeComments } from "../drawing/comment/office.ts";
import { RANGE_ERRORS, rangeGivenIn } from "../drawing/text/office.ts";
import { shapeIn, slideTextAt } from "./address.ts";
import { slideNamed } from "./slides.ts";

/** Slide `slide`'s comments, every reply among them, each at its anchor: none for a slide without. */
function commentsOn(session: WasmSession, slide: string): CommentAt<SlideCommentAnchor>[] {
    return session.presentation.model.slide(slide).comments.dump()?.comments ?? [];
}

/** Where comments are in a presentation: the slide they're on. */
const address = { slide: z.string().describe("The id of the slide they're on.") };

/** What a comment is on, past its slide: the slide itself, a shape, or text in one. */
const anchor = {
    shape: z.string().optional().describe("The id of the shape it's on. Absent for the slide itself."),
    ...range,
};

/** What a thread `list_comments` lists is on. */
const on = {
    n: z.int().min(1).describe("The number of the slide it's on, counting from 1."),
    slide: z.string().describe("The id of the slide it's on."),
    shape: z.string().optional().describe("The id of the shape it's on. Absent for a thread on the slide itself."),
    quote: z.string().optional().describe("The text it's on, in that shape. Absent for one on all of it."),
    start: pointer.optional().describe("Where the text it's on starts in the shape's text."),
    end: pointer.optional().describe("Where it ends."),
};

/**
 * A presentation's comments, as the comment tools act on them: each slide's
 * its own, on the slide, a shape on it, or text in a shape.
 */
export const presentationComments = {
    docType: "presentation",
    address,
    where: "on a slide",
    errors: ["no_slide"],
    commentsAt: (session, { slide }): CommentsAt => {
        slideNamed(session, slide);
        return {
            comments: commentsOn(session, slide).map(({ comment }) => comment),
            name: `Slide ${slide}`,
            reply: (thread, comment) => ({ presentation: { insertCommentReply: { slide, thread, comment } } }),
            edit: (id, command) => ({ presentation: { editComment: { slide, id, command } } }),
            delete: (ids) => ({ presentation: { deleteComments: { slide, ids: [...ids] } } }),
        };
    },

    anchor,
    anchorErrors: ["no_shape", "no_text", ...RANGE_ERRORS],
    commenting:
        "on a slide, on a shape on it with `shape`, or on text in a shape, between `start` and `end` or that " +
        "`quote` says, as read_slides or find_text gives it; `quote` alone finds the first shape that says it.",
    inserting: (session, input) => {
        const { slide, shape } = input as { slide: string; shape?: string };
        const place = placing(session, slide, shape, rangeGivenIn(input));
        return (comment) => ({ presentation: { insertComment: { slide, place, comment } } });
    },

    listed: "on the presentation's slides, slide by slide, oldest first",
    said: "what it's on: the slide, a shape, or text in a shape, quoted, with where it is",
    on,
    threads: (session) => {
        const { model } = session.presentation;
        const opening = [];
        const comments = [];
        for (const [index, slide] of model.root.slideIds().entries()) {
            const held = commentsOn(session, slide);
            comments.push(...held.map(({ comment }) => comment));
            let tree: ShapeTree | undefined;
            const read = () => (tree ??= model.shapeTree({ slide }).dump());
            const threads = held
                .filter(({ comment }) => comment.replyTo === undefined)
                .sort((a, b) => madeAt(a.comment) - madeAt(b.comment));
            for (const { anchor, comment } of threads) {
                opening.push({ comment, on: () => ({ n: index + 1, slide, ...anchored(anchor, comment.id, read) }) });
            }
        }
        return { opening, comments };
    },
} as const satisfies OfficeComments<
    typeof address,
    "no_slide",
    typeof anchor,
    "no_shape" | "no_text" | (typeof RANGE_ERRORS)[number],
    typeof on
>;

/**
 * What `anchor`, comment `id`'s, is on, as `list_comments` says it: a shape,
 * or text in one, quoted with where it is, `read` giving the slide's shapes.
 */
function anchored(anchor: SlideCommentAnchor, id: string, read: () => ShapeTree | undefined) {
    if ("shape" in anchor) return { shape: anchor.shape.shape };
    if (!("text" in anchor)) return {};
    const { shape } = anchor.text;
    const tree = read();
    const found = tree && "group" in tree.root ? findShape(tree.root.group, shape) : undefined;
    const story = found && "shape" in found.node ? found.node.shape.textBody?.story : undefined;
    const quote = story && commentedText(story, id);
    const at = story && commentedRange(story, id);
    return {
        shape,
        ...(quote ? { quote } : {}),
        ...(at ? { start: { offset: at.start }, end: { offset: at.end } } : {}),
    };
}

/**
 * Where on slide `slide` a thread goes: on the text `given` means in shape
 * `shape`, or without one, in the first shape that says its quote; on shape
 * `shape`; or on the slide. Rejects as `slideTextAt` and `rangeIn` do.
 */
function placing(session: WasmSession, slide: string, shape: string | undefined, given: RangeGiven): SlideCommentPlace {
    if (shape === undefined) {
        slideNamed(session, slide);
        if (given.start !== undefined || given.end !== undefined) {
            throw new ToolError("no_shape", "`start` and `end` are in a shape's text: give the shape's id as `shape`.");
        }
        if (given.quote === undefined) return { slide: {} };
        const tree = session.presentation.model.shapeTree({ slide }).dump();
        const saying = [...(tree ? shapesOf(tree) : [])].find(
            ({ textBody }) => textBody && occurrences(textBody.story, given.quote!).length > 0,
        );
        if (!saying) {
            throw new ToolError(
                "no_match",
                `No shape on slide ${slide} says \`${given.quote}\`, as written. Quote it as read_slides gives it.`,
            );
        }
        shape = saying.id;
    }
    if (!partOf(given)) {
        shapeIn(session, { slide }, shape);
        return { shape: { shape } };
    }
    const at = slideTextAt(session, { slide, shape });
    if (!at.story) throw new ToolError("no_text", `Shape ${shape} has no text to comment on.`);
    return { text: { shape, range: rangeIn(at.story, at.name, given) } };
}
