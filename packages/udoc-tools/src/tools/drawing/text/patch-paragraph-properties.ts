import * as z from "zod";

import { range } from "../../../address.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import { type ParagraphGiven, givesProperty, paragraphPatch } from "../../../text-properties.ts";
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
>(office: OfficeText<Address, Paragraph, Code, Properties, Read>) {
    const properties = office.paragraphProperties;
    return defineTool({
        name: "patch_paragraph_properties",
        description:
            "Sets paragraph properties, as one step to undo, as the editor's Paragraph controls do: each one " +
            `given, of ${paragraphsSaid(office)}; all of them where none of them is given. The rest stay as they ` +
            "were. clear_paragraph_properties takes one back to what the paragraph inherits" +
            (office.style
                ? ", from its style. A heading or a list is better a paragraph style: set_paragraph_style sets one."
                : ", from its placeholder.") +
            ` Returns ${textSaid(office)}.`,
        input: z.strictObject({ ...office.address, ...range, ...properties }).refine(givesProperty, {
            message: `Give at least one property to set: ${Object.keys(properties).join(", ")}.`,
        }),
        output: z.object(textNow(office)),
        errors: [...office.errors, ...RANGE_ERRORS, "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { at, range } = propertiesAt(session, office, input);
            const props = paragraphPatch(input as ParagraphGiven);
            session.execute(at.edit({ patchParagraphProperties: { range, properties: { props } } }));
            return await textChanged(session, office, addressIn(office, input), [stretchOf(range)], context);
        },
    });
}
