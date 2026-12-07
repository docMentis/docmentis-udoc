import type { TextStory } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { searchAll, searchInput } from "../../../search.ts";
import { defineTool } from "../../../tool.ts";
import { type OfficeText, type OfficeTextAt, linesOf, splice } from "./office.ts";

/**
 * Every match of a search replaced, as the editor's Replace All replaces
 * them: the engine's `replaceText` on the text of each, run where it is
 * rather than on a selection, so no one's selection moves.
 */
export function findAndReplaceText<
    Address extends z.ZodRawShape,
    Paragraph extends { text: z.ZodString },
    Code extends string,
    Properties extends z.ZodRawShape,
>(office: OfficeText<Address, Paragraph, Code, Properties>) {
    return defineTool({
        name: "find_and_replace_text",
        description:
            "Replaces text in the document, as the editor's Replace All does: every match of the query, as " +
            "find_text finds them, typed over with `replacement` in the format of the match's first character, " +
            "all as one step to undo. Returns how many it replaced.",
        input: searchInput.extend({
            replacement: z.string().describe("The text to put in place of each match. Empty deletes them."),
        }),
        output: z.object({
            replaced: z.int().min(0).describe("How many matches it replaced."),
            skipped: z
                .int()
                .min(1)
                .optional()
                .describe("How many it left as they were, where no address reaches, such as in a header."),
        }),
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, { replacement, ...search }) => {
            const lines = linesOf([{ text: replacement }]);
            // The last first, so each match before it stays where the search found
            // it, all in one undo group. A match the engine won't edit is passed
            // over; with none replaced, the first refusal is the failure.
            let [replaced, skipped] = [0, 0];
            let refused: unknown = null;
            session.beginUndoGroup();
            try {
                for (const { location } of searchAll(session, search).reverse()) {
                    const selection = session.searchMatchSelection(location);
                    const address = selection && office.addressOf(session, selection);
                    const at = address && office.textAt(session, address);
                    if (!address || !at?.story) {
                        skipped++;
                        continue;
                    }
                    const { start, end } = address;
                    const textAt = at as OfficeTextAt & { story: TextStory };
                    const { commands } = splice(session, office, textAt, { start, end }, lines);
                    try {
                        for (const command of commands) session.execute(command);
                        replaced++;
                    } catch (error) {
                        refused ??= error;
                    }
                }
            } finally {
                session.endUndoGroup();
            }
            if (replaced === 0 && refused !== null) throw refused;
            return { replaced, ...(skipped > 0 ? { skipped } : {}) };
        },
    });
}
