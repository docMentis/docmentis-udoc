import * as z from "zod";

import { pointer, source } from "../../address.ts";
import { search, searchInput } from "../../search.ts";
import { sourceUri, textRangeOf } from "../../source.ts";
import { defineTool } from "../../tool.ts";
import { sectionAddressOf } from "./address.ts";

/** Finds text in a Word document, each match with its address. */
export const wordprocessingFindText = defineTool({
    name: "find_text",
    description:
        "Finds text in the document. Returns the matches in document order, each with its page, its address and " +
        "the words around it, at most 100; `more` says there are others, which a narrower query finds. A match's " +
        "address, its section's id, a table's id and a cell's row and column, or a text box's id, and the `start` " +
        "and `end` of the text matched, is what the editing tools take, and read_document reads `from`.",
    input: searchInput,
    output: z.object({
        matches: z.array(
            z.object({
                page: z.int().min(1).describe("The page it's on, counting from 1, as the document is laid out."),
                section: z
                    .string()
                    .optional()
                    .describe("The id of the section it's in. Absent for a header's, a footer's or a footnote's."),
                table: z.string().optional().describe("A table's id, for a match in one of its cells."),
                row: z.int().min(1).optional().describe("A table cell's row, counting from 1."),
                column: z.int().min(1).optional().describe("A table cell's column, counting from 1."),
                drawing: z.string().optional().describe("A text box's id, for a match in its text."),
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
    docTypes: ["wordprocessing"],
    run: async (session, input) => {
        const { matches, more } = search(session, input);
        return {
            matches: matches.map(({ page, location, context: [before, text, after] }) => {
                const selection = session.searchMatchSelection(location);
                const address =
                    selection !== undefined && "wordprocessing" in selection
                        ? sectionAddressOf(session, selection.wordprocessing)
                        : undefined;
                const range = textRangeOf(selection);
                const where = sourceUri({ story: range?.story, start: range?.start, end: range?.end, page: page + 1 });
                return { page: page + 1, ...address, before, text, source: where, after };
            }),
            more,
        };
    },
});
