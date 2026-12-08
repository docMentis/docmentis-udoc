import * as z from "zod";

import { source } from "../address.ts";
import { search, searchInput } from "../search.ts";
import { sourceUri } from "../source.ts";
import { defineTool } from "../tool.ts";

/** Finds text in a PDF, by page: the doc types whose text an address doesn't name. */
export const findText = defineTool({
    name: "find_text",
    description:
        "Finds text in the document. Returns the matches in document order, each with its page and the words " +
        "around it, at most 100; `more` says there are others, which a narrower query finds.",
    input: searchInput,
    output: z.object({
        matches: z.array(
            z.object({
                page: z.int().min(1).describe("The page it's on, counting from 1."),
                before: z.string().describe("The words before it."),
                text: z.string().describe("The text matched."),
                source: source.describe("Where the text matched is: its page."),
                after: z.string().describe("The words after it."),
            }),
        ),
        more: z.boolean().describe("Whether there are more matches than these."),
    }),
    readOnly: true,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { matches, more } = search(session, input);
        return {
            matches: matches.map(({ page, context: [before, text, after] }) => ({
                page: page + 1,
                before,
                text,
                source: sourceUri({ page: page + 1 }),
                after,
            })),
            more,
        };
    },
});
