import * as z from "zod";

import { search, searchInput } from "../search.ts";
import { defineTool } from "../tool.ts";

/** Finds text in a document laid out in pages: a PDF, a presentation's slides, a Word document. */
export const findText = defineTool({
    name: "find_text",
    description:
        "Finds text in the document. Returns the matches in document order, each with its page and the words " +
        "around it, at most 100; `more` says there are others, which a narrower query finds.",
    input: searchInput,
    output: z.object({
        matches: z.array(
            z.object({
                page: z.int().min(1).describe("The page it's on, counting from 1: its slide, in a presentation."),
                before: z.string().describe("The words before it."),
                text: z.string().describe("The text matched."),
                after: z.string().describe("The words after it."),
            }),
        ),
        more: z.boolean().describe("Whether there are more matches than these."),
    }),
    readOnly: true,
    docTypes: ["portable", "presentation", "wordprocessing"],
    run: async (session, input) => {
        const { matches, more } = search(session, input);
        return {
            matches: matches.map(({ page, context: [before, text, after] }) => ({
                page: page + 1,
                before,
                text,
                after,
            })),
            more,
        };
    },
});
