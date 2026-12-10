import * as z from "zod";

import { range } from "../../../address.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import { CHARACTER_NAMES, characterKeys } from "../../../text-properties.ts";
import { execute } from "../../../edit.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import {
    type OfficeText,
    RANGE_ERRORS,
    partSaid,
    propertiesAt,
    addressIn,
    stretchOf,
    textChanged,
    textNow,
    textSaid,
} from "./office.ts";

/** Character properties of a text of an Office document taken back to what it inherits: the engine's `clearCharacterProperties`. */
export function clearCharacterProperties<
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
        name: "clear_character_properties",
        description:
            "Clears character properties of text, as one step to undo, so it takes what it inherits again" +
            `${office.style ? ", from its paragraph's style" : ", from its placeholder"}: each of \`properties\`, ` +
            `of ${partSaid(office)}, in ${office.where}; all of it where none of them is given. ` +
            "patch_character_properties sets them." +
            ` Returns ${textSaid(office)}.`,
        input: z.strictObject({
            ...office.address,
            ...range,
            properties: z
                .array(z.enum(CHARACTER_NAMES))
                .min(1)
                .describe("The properties to clear, by the names patch_character_properties sets them by."),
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
                    clearCharacterProperties: {
                        range,
                        keys: characterKeys((input as unknown as { properties: typeof CHARACTER_NAMES }).properties),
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
