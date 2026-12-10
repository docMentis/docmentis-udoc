import * as z from "zod";

import { range } from "../../../address.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import { type ParagraphName, paragraphKeys } from "../../../text-properties.ts";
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

/** Paragraph properties of the paragraphs of a text of an Office document taken back to what they inherit: the engine's `clearParagraphProperties`. */
export function clearParagraphProperties<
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
    type Name = keyof Properties & string;
    const names = Object.keys(office.paragraphProperties) as [Name, ...Name[]];
    return defineTool({
        name: "clear_paragraph_properties",
        description:
            "Clears paragraph properties, as one step to undo, so each paragraph takes what it inherits again" +
            `${office.style ? ", from its style" : ", from its placeholder"}: each of \`properties\`, of ` +
            `${paragraphsSaid(office)}; all of them where none of them is given. patch_paragraph_properties sets ` +
            "them." +
            ` Returns ${textSaid(office)}.`,
        input: z.strictObject({
            ...office.address,
            ...range,
            properties: z
                .array(z.enum(names))
                .min(1)
                .describe("The properties to clear, by the names patch_paragraph_properties sets them by."),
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
                at.edit({
                    clearParagraphProperties: {
                        range,
                        keys: paragraphKeys((input as unknown as { properties: ParagraphName[] }).properties),
                    },
                }),
                revision,
            );
            return {
                ...(await textChanged(session, office, addressIn(office, input), [stretchOf(range)], context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
