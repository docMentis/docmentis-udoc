import * as z from "zod";

import { defineTool } from "../tool.ts";

/** Redoes the editor's last undone edit, as its Redo does. */
export const redo = defineTool({
    name: "redo",
    description:
        "Redoes the last step `undo` undid, as the editor's Redo does. Once the editor your tools work in makes " +
        "a new edit, what was undone before it can't be redone. Returns whether there was a step to redo; call " +
        "it again to redo the one after.",
    input: z.strictObject({}),
    output: z.object({
        redone: z.boolean().describe("Whether it redid a step. False where there was none to redo."),
    }),
    readOnly: false,
    // Where the tools edit.
    docTypes: ["presentation", "wordprocessing", "spreadsheet", "portable", "image"],
    run: async (session) => {
        if (!session.canRedo()) return { redone: false };
        session.redo();
        return { redone: true };
    },
});
