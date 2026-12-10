import * as z from "zod";

import { range } from "../../../address.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import { execute } from "../../../edit.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import {
    type OfficeText,
    RANGE_ERRORS,
    paragraphsSaid,
    propertiesAt,
    addressIn,
    stretchOf,
    textChanged,
    textNow,
    textSaid,
} from "./office.ts";

/** The paragraphs of a text of an Office document indented or outdented by levels: the engine's `indentParagraphs`. */
export function indentParagraphs<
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
        name: "indent_paragraphs",
        description:
            "Indents paragraphs by `levels`, or outdents them by a negative, as one step to undo, as the Increase " +
            `and Decrease Indent buttons do: ${paragraphsSaid(office)}; all of them where none of them is given. ` +
            "A bulleted or numbered paragraph moves a list level for each, and any other its left indent half an " +
            "inch, each from where it shows: paragraphs at two levels stay a level apart." +
            ` Returns ${textSaid(office)}.`,
        input: z.strictObject({
            ...office.address,
            ...range,
            levels: z
                .int()
                .min(-8)
                .max(8)
                .refine((levels) => levels !== 0, {
                    message: "`levels` indents by a positive, or outdents by a negative.",
                })
                .describe("How many levels to indent them, or to outdent them for a negative."),
            ...office.tracking.input,
        }),
        output: z.object({ ...textNow(office), ...office.tracking.output }),
        errors: [...office.errors, ...RANGE_ERRORS, "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const { at, range } = propertiesAt(session, office, input);
            execute(
                session,
                at.edit({ indentParagraphs: { range, delta: (input as unknown as { levels: number }).levels } }),
                revision,
            );
            return {
                ...(await textChanged(session, office, addressIn(office, input), [stretchOf(range)], context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
