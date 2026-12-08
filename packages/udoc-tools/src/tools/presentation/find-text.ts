import * as z from "zod";

import { pointer, source } from "../../address.ts";
import { search, searchInput } from "../../search.ts";
import { sourceUri, textRangeOf } from "../../source.ts";
import { defineTool } from "../../tool.ts";
import { slideAddressOf } from "./address.ts";

/** Finds text in a presentation's slides and speaker notes, each match with its address. */
export const presentationFindText = defineTool({
    name: "find_text",
    description:
        "Finds text in the presentation. Returns the matches in slide order, each with its slide's number, its " +
        "address and the words around it, at most 100; `more` says there are others, which a narrower query " +
        "finds. A match's address, its slide's and shape's ids, a table cell's row and column and the `start` " +
        "and `end` of the text matched, is what the editing tools take.",
    input: searchInput,
    output: z.object({
        matches: z.array(
            z.object({
                page: z.int().min(1).describe("The number of the slide it's on, counting from 1."),
                slide: z.string().optional().describe("The id of the slide it's on. Absent where it's in no text."),
                notes: z.literal(true).optional().describe("Present for a match in the slide's speaker notes."),
                shape: z.string().optional().describe("The id of the shape it's in: a table's, for a cell's text."),
                row: z.int().min(1).optional().describe("A table cell's row, counting from 1."),
                column: z.int().min(1).optional().describe("A table cell's column, counting from 1."),
                start: pointer.optional().describe("Where it starts in its text."),
                end: pointer.optional().describe("Where it ends in its text."),
                before: z.string().describe("The words before it."),
                text: z.string().describe("The text matched."),
                source: source.describe("Where the text matched is."),
                after: z.string().describe("The words after it."),
            }),
        ),
        more: z.boolean().describe("Whether there are more matches than these."),
    }),
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session, input) => {
        const { matches, more } = search(session, input);
        return {
            matches: matches.map(({ page, location, context: [before, text, after] }) => {
                const selection = session.searchMatchSelection(location);
                const shapes =
                    selection !== undefined &&
                    "presentation" in selection &&
                    typeof selection.presentation === "object" &&
                    "shapes" in selection.presentation
                        ? selection.presentation.shapes
                        : undefined;
                const address = shapes && slideAddressOf(session, shapes.container, shapes.selection);
                const range = textRangeOf(selection);
                const where = sourceUri({
                    story: range?.story,
                    start: range?.start,
                    end: range?.end,
                    slide: page + 1,
                    notes: address?.notes,
                });
                return { page: page + 1, ...address, before, text, source: where, after };
            }),
            more,
        };
    },
});
