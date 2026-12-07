import * as z from "zod";

import { range } from "../../../address.ts";
import { defineTool } from "../../../tool.ts";
import { type ParagraphGiven, givesProperty, paragraphPatch } from "../../../text-properties.ts";
import { type OfficeText, RANGE_ERRORS, paragraphsSaid, propertiesAt } from "./office.ts";

/** Paragraph properties set on the paragraphs of a text of an Office document, the rest kept: the engine's `patchParagraphProperties`. */
export function patchParagraphProperties<
    Address extends z.ZodRawShape,
    Paragraph extends { text: z.ZodString },
    Code extends string,
    Properties extends z.ZodRawShape,
>(office: OfficeText<Address, Paragraph, Code, Properties>) {
    const properties = office.paragraphProperties;
    return defineTool({
        name: "patch_paragraph_properties",
        description:
            "Sets paragraph properties, as one step to undo, as the editor's Paragraph controls do: each one " +
            `given, of ${paragraphsSaid(office)}; all of them where none of them is given. The rest stay as they ` +
            "were. clear_paragraph_properties takes one back to what the paragraph inherits" +
            (office.style
                ? ", from its style. A heading or a list is better a paragraph style: set_paragraph_style sets one."
                : ", from its placeholder."),
        input: z.strictObject({ ...office.address, ...range, ...properties }).refine(givesProperty, {
            message: `Give at least one property to set: ${Object.keys(properties).join(", ")}.`,
        }),
        output: z.object({}),
        errors: [...office.errors, ...RANGE_ERRORS],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input) => {
            const { at, range } = propertiesAt(session, office, input);
            const props = paragraphPatch(input as ParagraphGiven);
            session.execute(at.edit({ patchParagraphProperties: { range, properties: { props } } }));
            return {};
        },
    });
}
