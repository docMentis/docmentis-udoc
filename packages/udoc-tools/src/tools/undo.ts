import * as z from "zod";

import { defineTool } from "../tool.ts";

/** Undoes the editor's last edit, as its Undo does: only its own, never another collaborator's. */
export const undo = defineTool({
    name: "undo",
    description:
        "Undoes the last edit made in the editor your tools work in, as its Undo does: one step, such as all of " +
        "one find_and_replace_text's replacements. It never undoes another collaborator's edits, even one made " +
        "since. Returns whether there was a step to undo; call it again to undo the one before.",
    input: z.strictObject({}),
    output: z.object({
        undone: z.boolean().describe("Whether it undid a step. False where there was none to undo."),
    }),
    readOnly: false,
    // Where the tools edit.
    docTypes: ["presentation", "wordprocessing", "spreadsheet", "portable", "image"],
    run: async (session) => {
        if (!session.canUndo()) return { undone: false };
        session.undo();
        return { undone: true };
    },
});
