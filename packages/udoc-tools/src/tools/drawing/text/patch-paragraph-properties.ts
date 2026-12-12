import * as z from "zod";

import { range } from "../../../address.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import { type ParagraphGiven, givesProperty, paragraphPatch } from "../../../text-properties.ts";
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

/** Paragraph properties set on the paragraphs of a text of an Office document, the rest kept: the engine's `patchParagraphProperties`. */
export function patchParagraphProperties<
    Address extends z.ZodRawShape,
    Paragraph extends { text: z.ZodString },
    Code extends string,
    Properties extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(
    office: OfficeText<
        Address,
        Paragraph,
        Code,
        Properties,
        Read,
        TextRead<unknown, unknown>,
        Tracking<TrackIn, TrackOut>
    >,
) {
    const properties = office.paragraphProperties;
    return defineTool({
        name: "patch_paragraph_properties",
        description:
            "Sets paragraph properties, as one step to undo, as the editor's Paragraph controls do: each one " +
            `given, of ${paragraphsSaid(office)}; all of them where none of them is given. The rest stay as they ` +
            "were. clear_paragraph_properties takes one back to what the paragraph inherits" +
            (office.style
                ? ", from its style. A heading or a list is better a paragraph style: apply_paragraph_style sets one."
                : ", from its placeholder.") +
            ` Returns ${textSaid(office)}.`,
        input: z
            .strictObject({ ...office.address, ...range, ...properties, ...office.tracking.input })
            .refine(givesProperty, {
                message: `Give at least one property to set: ${Object.keys(properties).join(", ")}.`,
            }),
        output: z.object({ ...textNow(office), ...office.tracking.output }),
        errors: [...office.errors, ...RANGE_ERRORS, "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const { at, range } = propertiesAt(session, office, input);
            const props = paragraphPatch(input as ParagraphGiven);
            execute(session, at.edit({ patchParagraphProperties: { range, properties: { props } } }), revision);
            return {
                ...(await textChanged(session, office, addressIn(office, input), [stretchOf(range)], context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
