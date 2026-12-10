import * as z from "zod";

import { range } from "../../../address.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import { type CharacterGiven, characterPatch, characterProperties, givesProperty } from "../../../text-properties.ts";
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

/** Character properties set on a text of an Office document, the rest kept: the engine's `patchCharacterProperties`. */
export function patchCharacterProperties<
    Address extends z.ZodRawShape,
    Paragraph extends { text: z.ZodString },
    Code extends string,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeText<Address, Paragraph, Code, z.ZodRawShape, Read>) {
    return defineTool({
        name: "patch_character_properties",
        description:
            "Sets character properties of text, as one step to undo, as the editor's Text tab does: each one " +
            `given, of ${partSaid(office)}, in ${office.where}; all of it where none of them is given. The rest ` +
            "stay as they were. clear_character_properties takes one back to what the text inherits" +
            (office.style ? ", from its paragraph's style." : ", from its placeholder.") +
            (office.docType === "presentation" ? " render_slides shows how it looks." : "") +
            ` Returns ${textSaid(office)}.`,
        input: z.strictObject({ ...office.address, ...range, ...characterProperties }).refine(givesProperty, {
            message: `Give at least one property to set: ${Object.keys(characterProperties).join(", ")}.`,
        }),
        output: z.object(textNow(office)),
        errors: [...office.errors, ...RANGE_ERRORS, "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { at, range } = propertiesAt(session, office, input);
            const props = characterPatch(input as CharacterGiven, office.docType);
            session.execute(at.edit({ patchCharacterProperties: { range, properties: { props } } }));
            return await textChanged(session, office, addressIn(office, input), [stretchOf(range)], context);
        },
    });
}
