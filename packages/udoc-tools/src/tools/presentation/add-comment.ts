import type { SlideCommentPlace, UDocOutcome, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type RangeGiven, range, rangeIn } from "../../address.ts";
import { draft } from "../../comments.ts";
import { partOf } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { shapesOf } from "../../shapes.ts";
import { occurrences } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { shapeIn, slideTextAt } from "./address.ts";
import { slideNamed } from "./slides.ts";

/** A comment thread opened on a slide, a shape on it, or text in a shape. */
export const presentationAddComment = defineTool({
    name: "add_comment",
    description:
        "Leaves a comment on a slide, as one step to undo, signed with your name: on the slide, on a shape with " +
        "`shape`, or on text in a shape, between `start` and `end` or that `quote` says, as read_slides or " +
        "find_text gives it; `quote` alone finds the first shape that says it. The people working on the " +
        "presentation see it beside the slide, and answer it there. Comment to ask or suggest where you'd " +
        "rather not change it yourself. Returns its id.",
    input: z.strictObject({
        slide: z.string().describe("The id of the slide it's on."),
        text: z.string().min(1).describe("What it says, a line per paragraph."),
        shape: z.string().optional().describe("The id of the shape it's on. Absent for the slide itself."),
        ...range,
    }),
    output: z.object({ id: z.string().describe("The comment's id.") }),
    errors: ["no_slide", "no_shape", "no_text", "bad_range", "no_match", "ambiguous", "stale"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, text, shape, start, end, quote }, context) => {
        const place = placing(session, slide, shape, { start, end, quote });
        const comment = draft(session, context, text);
        const outcome = session.execute({ presentation: { insertComment: { slide, place, comment } } });
        if (!inserted(outcome)) throw new Error(`The engine wrote no comment on slide ${slide}.`);
        return { id: comment.id };
    },
});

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

/** Whether `outcome` says a comment was inserted. */
function inserted(outcome: UDocOutcome | undefined): boolean {
    return outcome !== undefined && "presentation" in outcome && "commentsInserted" in outcome.presentation;
}
