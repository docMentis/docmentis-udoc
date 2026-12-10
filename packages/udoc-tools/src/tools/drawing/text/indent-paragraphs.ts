import * as z from "zod";

import { range } from "../../../address.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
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
>(office: OfficeText<Address, Paragraph, Code, z.ZodRawShape, Read>) {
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
        }),
        output: z.object(textNow(office)),
        errors: [...office.errors, ...RANGE_ERRORS, "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { at, range } = propertiesAt(session, office, input);
            session.execute(
                at.edit({ indentParagraphs: { range, delta: (input as unknown as { levels: number }).levels } }),
            );
            return await textChanged(session, office, addressIn(office, input), [stretchOf(range)], context);
        },
    });
}
