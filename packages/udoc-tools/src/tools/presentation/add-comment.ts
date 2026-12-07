import type { SlideCommentPlace, UDocOutcome, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { draft } from "../../comments.ts";
import { ToolError } from "../../error.ts";
import { shapesOf } from "../../shapes.ts";
import { occurrences } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { shapeOn } from "./shapes.ts";
import { slideNamed } from "./slides.ts";

/** A comment thread opened on a slide, a shape on it, or text in a shape. */
export const presentationAddComment = defineTool({
    name: "add_comment",
    description:
        "Leaves a comment on a slide, as one step to undo, signed with your name: on the slide, on a shape with " +
        "`shape`, or on text in a shape with `quote`. The people working on the presentation see it beside the " +
        "slide, and answer it there. Comment to ask or suggest where you'd rather not change it yourself. " +
        "Returns its id.",
    input: z.strictObject({
        slide: z.string().describe("The id of the slide it's on."),
        text: z.string().min(1).describe("What it says, a line per paragraph."),
        shape: z.string().optional().describe("The id of the shape it's on. Absent for the slide itself."),
        quote: z
            .string()
            .min(1)
            .optional()
            .describe(
                "Text it's on, as read_slides gives it, matched as written: where it first occurs in `shape`, or " +
                    "without `shape`, in the first of the slide's shapes that says it.",
            ),
    }),
    output: z.object({ id: z.string().describe("The comment's id.") }),
    errors: ["no_slide", "no_shape", "no_quote"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, text, shape, quote }, context) => {
        const place = placing(session, slide, shape, quote);
        const comment = draft(session, context, text);
        const outcome = session.execute({ presentation: { insertComment: { slide, place, comment } } });
        if (!inserted(outcome)) throw new Error(`The engine wrote no comment on slide ${slide}.`);
        return { id: comment.id };
    },
});

/**
 * Where on slide `slide` a thread goes: on text `quote` says, in shape `shape`
 * or the first that says it; on shape `shape`; or on the slide. Rejects with a
 * `no_slide`, `no_shape` or `no_quote` `ToolError` for what isn't there.
 */
function placing(session: WasmSession, slide: string, shape?: string, quote?: string): SlideCommentPlace {
    if (shape !== undefined) shapeOn(session, slide, shape);
    else slideNamed(session, slide);
    if (quote === undefined) return shape !== undefined ? { shape: { shape } } : { slide: {} };
    const tree = session.presentation.model.shapeTree({ slide }).dump();
    for (const { id, textBody } of tree ? shapesOf(tree) : []) {
        if ((shape !== undefined && id !== shape) || !textBody) continue;
        const [first] = occurrences(textBody.story, quote);
        if (first) {
            return { text: { shape: id, range: { start: { offset: first.start }, end: { offset: first.end } } } };
        }
    }
    const where = shape !== undefined ? `Shape ${shape}'s text doesn't say` : `No shape on slide ${slide} says`;
    throw new ToolError(
        "no_quote",
        `${where} \`${quote}\`, as written. read_slides gives text as it reads, a line per paragraph.`,
    );
}

/** Whether `outcome` says a comment was inserted. */
function inserted(outcome: UDocOutcome | undefined): boolean {
    return outcome !== undefined && "presentation" in outcome && "commentsInserted" in outcome.presentation;
}
