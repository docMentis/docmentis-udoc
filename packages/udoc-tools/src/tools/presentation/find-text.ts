import * as z from "zod";

import { pointer, source } from "../../address.ts";
import { quotesIn, search, searchInput } from "../../search.ts";
import { sourceUri, textRangeOf } from "../../source.ts";
import { defineTool } from "../../tool.ts";
import { type SlideTextPath, slideStepsOf, slideTextAt, slideTextPath } from "./address.ts";

/** Finds text in a presentation's slides and speaker notes, each match with its address. */
export const presentationFindText = defineTool({
    name: "find_text",
    description:
        "Finds text in the presentation. Returns the matches in slide order, each with its slide's number, " +
        "where it is and the words around it, at most 100; `more` says there are others, which a narrower query " +
        "finds. A match's `at`, the path to its text, and the `start` and `end` of the text matched, are what the " +
        "editing tools take, the text matched their `quote`.",
    input: searchInput,
    output: z.object({
        matches: z.array(
            z.object({
                page: z.int().min(1).describe("The number of the slide it's on, counting from 1."),
                at: slideTextPath
                    .optional()
                    .describe("The path to its text. Absent where it's in no text a tool edits."),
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
    docTypes: ["presentation"],
    run: async (session, input) => {
        const { matches, more } = search(session, input);
        const quote = quotesIn((at: SlideTextPath) => slideTextAt(session, at).story);
        return {
            matches: matches.map(({ page, location, context: [before, matched, after] }) => {
                const selection = session.searchMatchSelection(location);
                const address = selection && slideStepsOf(session, selection);
                const text = (address && quote(address)) ?? matched;
                const range = textRangeOf(selection);
                const where = sourceUri({
                    story: range?.story,
                    start: range?.start,
                    end: range?.end,
                    slide: page + 1,
                    notes: address && "notes" in address.at[0] ? true : undefined,
                });
                return { page: page + 1, ...address, before, text, source: where, after };
            }),
            more,
        };
    },
});
