import * as z from "zod";

import { range } from "../../../address.ts";
import { defineTool } from "../../../tool.ts";
import { CHARACTER_NAMES, characterKeys } from "../../../text-properties.ts";
import { type OfficeText, RANGE_ERRORS, partSaid, propertiesAt } from "./office.ts";

/** Character properties of a text of an Office document taken back to what it inherits: the engine's `clearCharacterProperties`. */
export function clearCharacterProperties<
    Address extends z.ZodRawShape,
    Paragraph extends { text: z.ZodString },
    Code extends string,
>(office: OfficeText<Address, Paragraph, Code>) {
    return defineTool({
        name: "clear_character_properties",
        description:
            "Clears character properties of text, as one step to undo, so it takes what it inherits again" +
            `${office.style ? ", from its paragraph's style" : ", from its placeholder"}: each of \`properties\`, ` +
            `of ${partSaid(office)}, in ${office.where}; all of it where none of them is given. ` +
            "patch_character_properties sets them.",
        input: z.strictObject({
            ...office.address,
            ...range,
            properties: z
                .array(z.enum(CHARACTER_NAMES))
                .min(1)
                .describe("The properties to clear, by the names patch_character_properties sets them by."),
        }),
        output: z.object({}),
        errors: [...office.errors, ...RANGE_ERRORS],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input) => {
            const { at, range } = propertiesAt(session, office, input);
            session.execute(
                at.edit({
                    clearCharacterProperties: {
                        range,
                        keys: characterKeys((input as unknown as { properties: typeof CHARACTER_NAMES }).properties),
                    },
                }),
            );
            return {};
        },
    });
}
