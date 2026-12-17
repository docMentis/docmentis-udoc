import * as z from "zod";

import { pointer, source } from "../../address.ts";
import { quotesIn, search, searchInput } from "../../search.ts";
import { sourceUri, textRangeOf } from "../../source.ts";
import { defineTool } from "../../tool.ts";
import { type ReadTextPath, readTextAt, readTextPath, textStepsOf } from "./address.ts";

/** Finds text in a Word document, each match with its address. */
export const wordprocessingFindText = defineTool({
    name: "find_text",
    description:
        "Finds text in the document. Returns the matches in document order, each with its page, where it is and " +
        "the words around it, at most 100; `more` says there are others, which a narrower query finds. A match's " +
        "`at`, the path to its text, and the `start` and `end` of the text matched, are what the editing tools " +
        "take, the text matched their `quote`; read_text reads around it, from its `at` and `start`. Headers' " +
        "and footers' text is found too, but not footnotes' or text boxes'.",
    input: searchInput,
    output: z.object({
        matches: z.array(
            z.object({
                page: z.int().min(1).describe("The page it's on, counting from 1, as the document is laid out."),
                at: readTextPath
                    .optional()
                    .describe(
                        "The path to its text: in a header or a footer, by its id, which read_text takes but the " +
                            "editing tools don't yet.",
                    ),
                start: pointer.optional().describe("Where it starts in its text."),
                end: pointer.optional().describe("Where it ends in its text."),
                before: z.string().describe("The words before it."),
                text: z
                    .string()
                    .describe("The text matched, as a read gives it: all of an equation it's in a part of."),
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
        const quote = quotesIn((at: ReadTextPath) => readTextAt(session, at).story);
        return {
            matches: matches.map(({ page, location, context: [before, matched, after] }) => {
                const selection = session.searchMatchSelection(location);
                const address = selection && textStepsOf(session, selection);
                const text = (address && quote(address)) ?? matched;
                const range = textRangeOf(selection);
                const where = sourceUri({ story: range?.story, start: range?.start, end: range?.end, page: page + 1 });
                return { page: page + 1, ...address, before, text, source: where, after };
            }),
            more,
        };
    },
});
