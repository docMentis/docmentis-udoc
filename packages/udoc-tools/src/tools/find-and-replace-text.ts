import type { UDocSelectionEdit, UDocType } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { VIEWER, searchAll, searchInput } from "../search.ts";
import { defineTool } from "../tool.ts";

/**
 * Replaces text in a presentation or a Word document, as the editor's Replace
 * All does: a PDF's text is drawn, edited as objects rather than as text, and a
 * workbook's is in its cells' values.
 */
export const findAndReplaceText = defineTool({
    name: "find_and_replace_text",
    description:
        "Replaces text in the document: every match of the query, as `find_text` finds them, typed over with " +
        "`replacement` in the format of the match's first character, all as one step to undo. It leaves the " +
        "selection as it was. Returns how many it replaced.",
    input: searchInput.extend({
        replacement: z.string().describe("The text to put in place of each match. Empty deletes them."),
    }),
    output: z.object({ replaced: z.int().min(0).describe("How many matches it replaced.") }),
    readOnly: false,
    docTypes: ["presentation", "wordprocessing"],
    run: async (session, { replacement, ...search }) => {
        const matches = searchAll(session, search);
        const edit = typing(session.docType(), replacement);
        // The last first, so each match before it stays where the search found
        // it, all in one undo group. A match the engine won't select or edit is
        // passed over; with none typed over, the first refusal is the failure.
        // Each match is selected only to type over it: what was selected
        // before is selected again after, as an `execute` leaves it, so the
        // person, or whoever else the session is, keeps their selection.
        const selection = session.selection();
        let replaced = 0;
        let refused: unknown = null;
        session.beginUndoGroup();
        try {
            for (let i = matches.length - 1; i >= 0; i--) {
                const match = session.searchMatchSelection(matches[i]!.location);
                if (!match) continue;
                try {
                    session.setSelection(VIEWER, match);
                    session.executeOnSelection(VIEWER, edit);
                    replaced++;
                } catch (error) {
                    refused ??= error;
                }
            }
        } finally {
            session.endUndoGroup();
            if (selection) session.setSelection(VIEWER, selection);
        }
        if (replaced === 0 && refused !== null) throw refused;
        return { replaced };
    },
});

/** Typing `text` over the selection, as the keyboard types over one: typing nothing deletes it. */
function typing(docType: UDocType | undefined, text: string): UDocSelectionEdit {
    const edit = text === "" ? { deleteText: { forward: true } } : { insertText: { text } };
    return docType === "presentation"
        ? { presentation: { common: { text: edit } } }
        : { wordprocessing: { common: { text: edit } } };
}
