import * as z from "zod";

import { CLIPBOARD, COPY_ERRORS, PASTE_ERRORS, copiedOutput, copyTo, oneOf, pasteFrom } from "../../clipboard.ts";
import { ToolError } from "../../error.ts";
import { changedNow, substitutionsOutput } from "../../settle.ts";
import { defineTool } from "../../tool.ts";
import {
    type OfficeClipboard,
    cellsGiven,
    cellsSelected,
    officeErrors,
    shapesGiven,
    shapesSelected,
    textGiven,
    textSelected,
} from "../drawing/clipboard.ts";
import type { EditTextPath } from "./address.ts";
import { selected, selectedIn } from "./get-editor-state.ts";
import { wordprocessingShapes } from "./shapes.ts";
import { wordprocessingTable } from "./table.ts";
import { wordprocessingText } from "./text.ts";

/** How a Word document names what copy and paste take: as its text, table and shape tools do. */
const office = {
    text: wordprocessingText,
    table: wordprocessingTable,
    shapes: wordprocessingShapes,
} satisfies OfficeClipboard;

/** Where what was copied pastes in a Word document, as a refusal says it. */
const FITS = "paste in a text, or over a block of a table's cells.";

/** What's copied from a Word document, as the editor's Copy copies it, without selecting it. */
export const wordprocessingCopy = defineTool({
    name: "copy_of",
    description:
        "Copies part of the document, as the editor's Copy does with it selected: a range of a text, with its " +
        "formatting, its paragraphs' styles and what's in it, such as tables and pictures; a block of a " +
        "table's cells, with their text and look; or shapes of one drawing. Give one of `text`, `cells` or " +
        `\`shapes\`, as read_text gives them. ${CLIPBOARD} Returns the text of what's copied.`,
    input: z.strictObject({
        text: textGiven(office)
            .optional()
            .describe(
                "A range of a text: `at`, and the text between `start` and `end`, or that `quote` says in it. " +
                    "All of it where none of them is given.",
            ),
        cells: cellsGiven(office)
            .optional()
            .describe("A block of a table's cells: `at` and `table`, and the cells at its corners."),
        shapes: shapesGiven(office).optional().describe("Shapes of one drawing: `at`, and the shapes' ids."),
    }),
    output: copiedOutput,
    errors: [...officeErrors(office), ...COPY_ERRORS],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, input) => {
        const [name, given] = oneOf(input, ["text", "cells", "shapes"], "what to copy");
        const selection =
            name === "text"
                ? textSelected(session, office, given as object, false)
                : name === "cells"
                  ? cellsSelected(session, office, given as object)
                  : shapesSelected(session, office, given as object);
        return copyTo(session, selection);
    },
});

/** What copy copied, pasted into a Word document as the editor's Paste pastes it, without selecting it. */
export const wordprocessingPaste = defineTool({
    name: "paste_at",
    description:
        "Pastes what copy_of last copied, as one step to undo, as the editor's Paste does with the place " +
        "selected: in place of a range of a text, or at a place in it, or over a block of a table's cells, " +
        "in the body, not a header or a footer. " +
        "Give one of `text` or `cells`, as read_text gives them. What's pasted keeps its formatting; shapes go " +
        "in the text as a drawing, cells in a text as a table of their own, and cells over cells fill them from " +
        "the block's top left. Neither the selection nor what was copied changes, so it pastes again. While the " +
        "editor tracks revisions, as get_editor_state says, the paste is a revision, a tracked change, recorded " +
        "under the editor's name, as its own Paste records it: not yours. Returns where it pasted, as " +
        "get_editor_state gives a selection: the place after the text pasted, or what else it pasted.",
    input: z.strictObject({
        text: textGiven(office)
            .optional()
            .describe(
                "Where in a text: `at`, and the text between `start` and `end`, or that `quote` says in it, " +
                    "which the paste takes the place of; `start` and `end` alike for a place. At the end of all " +
                    "of it where none of them is given.",
            ),
        cells: cellsGiven(office)
            .optional()
            .describe("A block of a table's cells: `at` and `table`, and the cells at its corners."),
    }),
    output: z.object({
        pasted: selected
            .optional()
            .describe(
                "Where it pasted, as get_editor_state gives a selection: the place after the text pasted, or " +
                    "the cells. Absent where it isn't one a selection names.",
            ),
        tracked: z
            .literal(true)
            .optional()
            .describe(
                "Present where the paste is a revision, a tracked change, under the editor's name, as the editor " +
                    "tracks revisions.",
            ),
        substitutions: substitutionsOutput,
    }),
    errors: [...officeErrors(office), ...PASTE_ERRORS],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, input, context) => {
        const [name, given] = oneOf(input, ["text", "cells"], "where to paste");
        const [first] = (given as { at: EditTextPath }).at;
        if (!("section" in first)) {
            throw new ToolError(
                "not_pasted",
                "paste_at doesn't paste in a header or a footer yet: insert_text and replace_text write in its " +
                    "text, and the table tools edit a table in it.",
            );
        }
        const target =
            name === "text"
                ? textSelected(session, office, given as object, true)
                : cellsSelected(session, office, given as object);
        const tracked = session.wordprocessing.trackRevisions();
        const pasted = pasteFrom(session, target, FITS);
        return await changedNow(session, context, "read_text", () => ({
            pasted: selectedIn(session, pasted),
            ...(tracked ? { tracked: true as const } : {}),
        }));
    },
});
