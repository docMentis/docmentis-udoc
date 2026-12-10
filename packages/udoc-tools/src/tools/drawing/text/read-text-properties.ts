import * as z from "zod";

import { pointer, range } from "../../../address.ts";
import type { TextRead } from "../../../read.ts";
import { settled, substitutionsOf, substitutionsOutput } from "../../../settle.ts";
import { defineTool } from "../../../tool.ts";
import { type OfficeText, RANGE_ERRORS, addressIn, partSaid, propertiesAt, shortened, stretchOf } from "./office.ts";

/** The most characters of a text's properties one call gives back, as JSON: some 15,000 tokens. */
const LIMIT = 60_000;

/**
 * The properties of a text of an Office document, as the patch tools take
 * them: each paragraph's and each run's in effect, as the layout composes
 * them, and those set on it.
 */
export function readTextProperties<
    Address extends z.ZodRawShape,
    Paragraph extends { text: z.ZodString },
    Code extends string,
    Read extends TextRead<unknown, unknown>,
    PropertiesRead extends TextRead<unknown, unknown>,
>(office: OfficeText<Address, Paragraph, Code, z.ZodRawShape, Read, PropertiesRead>) {
    return defineTool({
        name: "read_text_properties",
        description:
            `Reads the properties of each paragraph touched by ${partSaid(office)}, in ${office.where}; all of ` +
            "it where neither is given. Each paragraph comes with its paragraph properties and its text in runs, " +
            "a stretch of like character properties each, by the names and in the vocabulary " +
            "patch_paragraph_properties and patch_character_properties take them, so a value read passes to a " +
            "patch as it is, and each range to a patch or a clear as it is. Each value is the one in effect, as " +
            "the text is laid out: its own, else what it inherits" +
            `${office.style ? ", from its style or the document's defaults" : ", from its placeholder, its slide layout or its master"}` +
            "; `set` names those set on the text itself, which the `clear_` tools take back. Where it inherits " +
            `the rest from isn't given${office.style ? ": a paragraph's `style` is" : ""}. A text the layout ` +
            "doesn't lay out comes with `set` alone. For these it lays the document out first, waiting for the " +
            "fonts and pictures it asks for. On a long text it stops short to keep its answer short, and `next` " +
            "says where to go on.",
        input: z.strictObject({ ...office.address, ...range }),
        output: z.object({
            text: office.properties.describe(
                "The text, read for its properties: its `at`, and its blocks from the one the range starts in to " +
                    "the one it ends in.",
            ),
            next: pointer
                .optional()
                .describe(
                    "Where its blocks go on, where this stopped short to keep its answer short: read again with " +
                        "`start` at it. Absent where it gave them all.",
                ),
            substitutions: substitutionsOutput,
        }),
        errors: [...office.errors, ...RANGE_ERRORS, "layout_not_ready"],
        readOnly: true,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { range: given } = propertiesAt(session, office, input);
            const address = addressIn(office, input);
            const read = () => shortened(office.readProperties(session, address, stretchOf(given)), LIMIT);
            return { ...(await settled(context, read)), ...substitutionsOf(session) };
        },
    });
}
