import type { TextStory } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { range, rangeIn } from "../../../address.ts";
import { partOf, written } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import {
    type OfficeText,
    type OfficeTextAt,
    RANGE_ERRORS,
    type Written,
    addressIn,
    keepingLast,
    linesOf,
    paragraphsIn,
    partSaid,
    rangeGivenIn,
    rewritingAll,
    splicing,
    storyOf,
    stretchOf,
    textChanged,
    textNow,
    textSaid,
} from "./office.ts";

/**
 * Text of an Office document replaced by paragraphs, writing only what
 * differs: the engine's `replaceText` on each stretch that does, the rest
 * kept as it is.
 */
export function replaceText<
    Address extends z.ZodRawShape,
    Paragraph extends { text: z.ZodString },
    Code extends string,
    Read extends TextRead<unknown, unknown>,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(
    office: OfficeText<
        Address,
        Paragraph,
        Code,
        z.ZodRawShape,
        Read,
        TextRead<unknown, unknown>,
        Tracking<TrackIn, TrackOut>
    >,
) {
    return defineTool({
        name: "replace_text",
        description:
            "Replaces text with paragraphs, as one step to undo, writing only what differs: " +
            `${partSaid(office)}, in ${office.where}. The words it keeps stay as they are, with their format, ` +
            "links and comments, and new text takes the format where it lands, as typing there does. The first " +
            "paragraph joins the text before it and the last the text after it, each between a paragraph of its " +
            `own. Given none of \`start\`, \`end\` and \`quote\`, it replaces ${office.all}.` +
            (office.style
                ? " A paragraph's `style` puts the paragraph it ends up in in that style, as the style gallery does."
                : "") +
            (office.docType === "presentation" ? " A shape without text, such as a drawn rectangle, gets it." : "") +
            " Give a whole paragraph's `start` and `end` to rewrite it, and its text as `quote`, so an edit " +
            `someone else made meanwhile isn't overwritten. Returns where the new text is, and ${textSaid(office)}.`,
        input: z.strictObject({
            ...office.address,
            ...range,
            paragraphs: paragraphsIn(office),
            ...office.tracking.input,
        }),
        output: z.object({ ...written.shape, ...textNow(office), ...office.tracking.output }),
        errors: [
            ...office.errors,
            ...RANGE_ERRORS,
            ...(office.style ? (["no_style"] as const) : []),
            "bad_equation",
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const address = addressIn(office, input);
            const at = office.textAt(session, address);
            const given = rangeGivenIn(input);
            const lines = linesOf((input as unknown as { paragraphs: Written[] }).paragraphs);
            if (!partOf(given)) {
                if (!office.whole(address)) {
                    throw new ToolError(
                        "bad_range",
                        `Give the \`start\` and \`end\` of the text to replace, or its \`quote\`, rather than all of ` +
                            `${at.name}.`,
                    );
                }
                const all = rewritingAll(session, office, at, lines, revision);
                return {
                    ...all,
                    ...(await textChanged(session, office, address, [stretchOf(all)], context)),
                    ...trackedBy(office.tracking, revision),
                } as never;
            }
            const story = storyOf(at, "replace all of it.");
            const found = keepingLast(story, rangeIn(story, at.name, given));
            const now = splicing(session, office, at as OfficeTextAt & { story: TextStory }, found, lines, revision);
            return {
                ...now,
                ...(await textChanged(session, office, address, [stretchOf(now)], context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
