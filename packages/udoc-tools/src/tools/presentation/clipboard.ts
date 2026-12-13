import type { UDocSelection, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { CLIPBOARD, COPY_ERRORS, PASTE_ERRORS, copiedOutput, copyTo, oneOf, pasteFrom } from "../../clipboard.ts";
import { changedNow, substitutionsOutput } from "../../settle.ts";
import { shapeIdOf } from "../../shapes.ts";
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
import { treeAt } from "./address.ts";
import { selected, selectedIn } from "./get-editor-state.ts";
import { presentationShapes } from "./shapes.ts";
import { slidesNamed } from "./slides.ts";
import { presentationTable } from "./table.ts";
import { presentationText } from "./text.ts";

/** How a presentation names what copy and paste take: as its text, table and shape tools do, and its slides. */
const office = {
    text: presentationText,
    table: presentationTable,
    shapes: presentationShapes,
} satisfies OfficeClipboard;

/** Where what was copied pastes in a presentation, as a refusal says it. */
const FITS = "paste on a slide, in a text, or over a block of a table's cells.";

/** What's copied from a presentation, as the editor's Copy copies it, without selecting it. */
export const presentationCopy = defineTool({
    name: "copy",
    description:
        "Copies part of the deck, as the editor's Copy does with it selected: a range of a text, with its " +
        "formatting; a block of a table's cells, with their text and look; shapes on one slide or its notes, " +
        "whole; or slides, each with its layout, background and shapes. Give one of `text`, `cells`, `shapes` " +
        `or \`slides\`, as read_slides gives them. ${CLIPBOARD} Returns the text of what's copied.`,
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
        shapes: shapesGiven(office).optional().describe("Shapes on one slide or its notes: `at`, and the shapes' ids."),
        slides: z.array(z.string()).min(1).optional().describe("Slides, by their ids, in the order they go."),
    }),
    output: copiedOutput,
    errors: [...officeErrors(office), ...COPY_ERRORS],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, input) => {
        const [name, given] = oneOf(input, ["text", "cells", "shapes", "slides"], "what to copy");
        const selection: UDocSelection =
            name === "text"
                ? textSelected(session, office, given as object, false)
                : name === "cells"
                  ? cellsSelected(session, office, given as object)
                  : name === "shapes"
                    ? shapesSelected(session, office, given as object)
                    : { presentation: { slides: { ids: slidesNamed(session, given as string[]) } } };
        return copyTo(session, selection);
    },
});

/** What copy copied, pasted into a presentation as the editor's Paste pastes it, without selecting it. */
export const presentationPaste = defineTool({
    name: "paste",
    description:
        "Pastes what copy last copied, as one step to undo, as the editor's Paste does with the place " +
        "selected: on a slide, in place of a range of a text or at a place in it, or over a block of a table's " +
        "cells. Give one of `slide`, `text` or `cells`, as read_slides gives them. On a slide, slides go right " +
        "after it and shapes on it where they stood on theirs, a table in a shape of its own and text in a text " +
        "box of its own; in a text, text keeps its formatting; cells over cells fill them from the block's top " +
        "left. Neither the selection nor what was copied changes, so it pastes again. Returns where it pasted, " +
        "as get_editor_state gives a selection: what it pasted, or the place after the text pasted.",
    input: z.strictObject({
        slide: z.string().optional().describe("A slide, by its id."),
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
                "Where it pasted, as get_editor_state gives a selection: the slides, the shapes or the cells " +
                    "pasted, or the place after the text pasted. Absent where it isn't one a selection names.",
            ),
        substitutions: substitutionsOutput,
    }),
    errors: [...officeErrors(office), ...PASTE_ERRORS],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, input, context) => {
        const [name, given] = oneOf(input, ["slide", "text", "cells"], "where to paste");
        const target =
            name === "slide"
                ? onSlide(session, given as string)
                : name === "text"
                  ? textSelected(session, office, given as object, true)
                  : cellsSelected(session, office, given as object);
        const pasted = pasteFrom(session, target, FITS);
        return await changedNow(session, context, "read_slides", () => ({ pasted: selectedIn(session, pasted) }));
    },
});

/**
 * Slide `id` as a paste's place, as the editor holds a slide its Paste pastes
 * on: its shapes' root group selected. Rejects with a `no_slide` `ToolError`
 * for a slide there isn't.
 */
function onSlide(session: WasmSession, id: string): UDocSelection {
    const tree = treeAt(session, { slide: id });
    const root = tree.tree?.root;
    return tree.select({ shapes: root ? [shapeIdOf(root)] : [] });
}
