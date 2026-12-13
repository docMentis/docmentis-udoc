import * as z from "zod";

import { range } from "../../address.ts";
import { execute, partOf } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import type { TextRead } from "../../read.ts";
import { defineTool } from "../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../track.ts";
import {
    type OfficeText,
    RANGE_ERRORS,
    addressIn,
    paragraphsSaid,
    propertiesAt,
    rangeGivenIn,
    stretchOf,
    textChanged,
    textNow,
    textSaid,
} from "../drawing/text/office.ts";
import { wordprocessingText } from "./text.ts";

/**
 * The paragraphs of a Word document's text put in a paragraph style: the
 * engine's `applyParagraphStyle`, which a Word document's text alone has.
 */
export const wordprocessingApplyParagraphStyle = applyParagraphStyle(wordprocessingText);

/** The paragraphs of a text put in a paragraph style, where `office`'s text has paragraph styles. */
function applyParagraphStyle<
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
    > &
        Required<Pick<OfficeText, "style">>,
) {
    return defineTool({
        name: "apply_paragraph_style",
        description:
            "Puts paragraphs in a paragraph style, as one step to undo, as the editor's style gallery does: " +
            `${paragraphsSaid(office)}. A style makes a heading, such as \`heading 2\`, a list item, such as ` +
            `\`List Bullet\`, or body text, \`Normal\`: ${office.reads} says which each paragraph is in. As the ` +
            "gallery does, it clears the properties set on the paragraphs and their text, such as bold: " +
            "patch_character_properties sets them again after." +
            ` Returns ${textSaid(office)}.`,
        input: z.strictObject({
            ...office.address,
            ...range,
            style: z
                .string()
                .min(1)
                .describe(
                    `The style's name, such as \`heading 2\`, as ${office.reads} gives it, in any case, or its id.`,
                ),
            ...office.tracking.input,
        }),
        output: z.object({ ...textNow(office), ...office.tracking.output }),
        errors: [...office.errors, "no_style", ...RANGE_ERRORS, "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const style = office.style(session, (input as unknown as { style: string }).style);
            if (!partOf(rangeGivenIn(input)) && !office.whole(addressIn(office, input))) {
                throw new ToolError(
                    "bad_range",
                    "Give the `start` and `end` of the paragraphs to style, or a `quote`.",
                );
            }
            const { at, range } = propertiesAt(session, office, input);
            execute(session, at.edit({ applyParagraphStyle: { range, style } }), revision);
            return {
                ...(await textChanged(session, office, addressIn(office, input), [stretchOf(range)], context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
