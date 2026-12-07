import * as z from "zod";

import { range, rangeIn } from "../../address.ts";
import { partOf } from "../../edit.ts";
import { blocksOf, type PlacedBlock } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { sectionEdit, sectionStory } from "./address.ts";

/** Paragraphs and tables deleted whole from a section's text. */
export const wordprocessingDeleteParagraphs = defineTool({
    name: "delete_paragraphs",
    description:
        "Deletes paragraphs and tables from a section's text whole, as one step to undo: each one the text " +
        "between `start` and `end`, or that `quote` says, touches, as read_document or find_text gives it. " +
        "Give the first's `start` and the last's `end`, and `quote` one's text, so an edit someone else made " +
        "meanwhile isn't lost. set_text deletes part of a paragraph. A section keeps its last paragraph, " +
        "emptied. Returns how many it deleted.",
    input: z
        .strictObject({
            section: z.string().describe("The id of the section, as read_document gives it."),
            ...range,
        })
        .refine(partOf, { message: "Give the `start` and `end` of what to delete, or a `quote` of it." }),
    output: z.object({ deleted: z.int().min(0).describe("How many paragraphs and tables it deleted.") }),
    errors: ["no_section", "bad_range", "no_match", "ambiguous", "stale"],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, { section, start, end, quote }) => {
        const body = sectionStory(session, section);
        const found = rangeIn(body, `section ${section}'s text`, { start, end, quote });
        const blocks = blocksOf(body);
        const touched = blocks.filter((placed) => touches(placed, found.start.offset, found.end.offset));
        const first = touched[0];
        const last = touched.at(-1);
        if (!first || !last) return { deleted: 0 };
        // Through the last one's end, which the next block starts after.
        let from = first.start.offset;
        let to = "table" in last.block ? last.end.offset : last.end.offset + 1;
        if (last === blocks.at(-1)) {
            // A section keeps its last paragraph: the end before it goes instead, or its text, emptied.
            const before = blocks[blocks.indexOf(first) - 1];
            to = last.end.offset;
            if (before && "paragraph" in before.block) from = before.end.offset;
        }
        session.execute(
            sectionEdit(body, {
                replaceText: { range: { start: { offset: from }, end: { offset: to } }, fragment: { blocks: [] } },
            }),
        );
        return { deleted: touched.length };
    },
});

/**
 * Whether `placed` is in the range from `start` to `end`, or at it for an
 * empty one: a paragraph through its end, a table its one offset.
 */
function touches({ block, start: from, end: to }: PlacedBlock, start: number, end: number): boolean {
    if ("table" in block) return from.offset < Math.max(end, start + 1) && to.offset > start;
    return start === end ? from.offset <= start && start <= to.offset : from.offset < end && to.offset >= start;
}
