import * as z from "zod";

import { pointer, range, rangeIn } from "../../../address.ts";
import { partOf } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import {
    type OfficeText,
    RANGE_ERRORS,
    addressIn,
    keepingLast,
    partSaid,
    rangeGivenIn,
    storyOf,
    stretchOf,
    textChanged,
    textNow,
    textSaid,
} from "./office.ts";

/** Text deleted from a text of an Office document: the engine's `replaceText` with nothing. */
export function deleteText<
    Address extends z.ZodRawShape,
    Paragraph extends { text: z.ZodString },
    Code extends string,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeText<Address, Paragraph, Code, z.ZodRawShape, Read>) {
    return defineTool({
        name: "delete_text",
        description:
            `Deletes text, as one step to undo: ${partSaid(office)}, in ${office.where}; ${office.all} where ` +
            "none of them is given. A paragraph's `end` is before the end that closes it, so to delete paragraphs " +
            "whole, run from the first's `start` to the `start` of the one after the last: what's left on both " +
            "sides of a range joins into one paragraph. A table or a picture in the range goes with it. A text " +
            "keeps its last paragraph, so to delete the paragraphs it ends with, start at the `end` of the one " +
            "before them. Give `quote` the text deleted, so an edit someone else made meanwhile isn't lost. " +
            `Returns where what followed it now starts, and ${textSaid(office)}.`,
        input: z.strictObject({ ...office.address, ...range }),
        output: z.object({
            start: pointer.describe("Where it deleted the text, and what followed it now starts."),
            ...textNow(office),
        }),
        errors: [...office.errors, ...RANGE_ERRORS, "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const address = addressIn(office, input);
            const at = office.textAt(session, address);
            const given = rangeGivenIn(input);
            if (!partOf(given) && !office.whole(address)) {
                throw new ToolError(
                    "bad_range",
                    `Give the \`start\` and \`end\` of the text to delete, or its \`quote\`: ${at.name} is all of its body.`,
                );
            }
            const story = storyOf(at, "there's nothing to delete.");
            const { start, end } = keepingLast(story, rangeIn(story, at.name, given));
            if (start.offset < end.offset) {
                session.execute(at.edit({ replaceText: { range: { start, end }, fragment: { blocks: [] } } }));
            }
            return {
                start,
                ...(await textChanged(session, office, address, [stretchOf({ start, end: start })], context)),
            };
        },
    });
}
