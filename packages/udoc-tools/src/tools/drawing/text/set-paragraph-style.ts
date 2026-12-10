import * as z from "zod";

import { range } from "../../../address.ts";
import { partOf } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import {
    type OfficeText,
    RANGE_ERRORS,
    addressIn,
    paragraphsSaid,
    propertiesAt,
    rangeGivenIn,
    stretchOf,
    textChanged,
    textNow,
    textSaid,
} from "./office.ts";

/** The paragraphs of a text of an Office document put in a paragraph style: the engine's `applyParagraphStyle`. */
export function setParagraphStyle<
    Address extends z.ZodRawShape,
    Paragraph extends { text: z.ZodString },
    Code extends string,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeText<Address, Paragraph, Code, z.ZodRawShape, Read> & Required<Pick<OfficeText, "style">>) {
    return defineTool({
        name: "set_paragraph_style",
        description:
            "Puts paragraphs in a paragraph style, as one step to undo, as the editor's style gallery does: " +
            `${paragraphsSaid(office)}. A style makes a heading, such as \`heading 2\`, a list item, such as ` +
            `\`List Bullet\`, or body text, \`Normal\`: ${office.reads} says which each paragraph is in. As the ` +
            "gallery does, it clears the properties set on the paragraphs and their text, such as bold: " +
            "patch_character_properties sets them again after." +
            ` Returns ${textSaid(office)}.`,
        input: z.strictObject({
            ...office.address,
            ...range,
            style: z
                .string()
                .min(1)
                .describe(
                    `The style's name, such as \`heading 2\`, as ${office.reads} gives it, in any case, or its id.`,
                ),
        }),
        output: z.object(textNow(office)),
        errors: [...office.errors, "no_style", ...RANGE_ERRORS, "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const style = office.style(session, (input as unknown as { style: string }).style);
            if (!partOf(rangeGivenIn(input)) && !office.whole(addressIn(office, input))) {
                throw new ToolError(
                    "bad_range",
                    "Give the `start` and `end` of the paragraphs to style, or a `quote`.",
                );
            }
            const { at, range } = propertiesAt(session, office, input);
            session.execute(at.edit({ applyParagraphStyle: { range, style } }));
            return await textChanged(session, office, addressIn(office, input), [stretchOf(range)], context);
        },
    });
}
