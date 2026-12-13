import * as z from "zod";

import { CLIPBOARD, COPY_ERRORS, PASTE_ERRORS, copiedOutput, copyTo, pasteFrom } from "../../clipboard.ts";
import { changedNow, substitutionsOutput } from "../../settle.ts";
import { defineTool } from "../../tool.ts";
import { pageList, pagesNamed } from "../portable/page-edits.ts";
import { selected, selectedIn } from "./get-editor-state.ts";
import { imagePageIds } from "./get-structure.ts";

/** What's copied from an image, as the editor's Copy copies it, without selecting it. */
export const imageCopy = defineTool({
    name: "copy_of",
    description:
        "Copies whole pages of a multi-page image, a TIFF's frames, as the editor's Copy does with them selected: each " +
        `with its pixels and what's marked up on it. ${CLIPBOARD} Returns the text of what's copied: none.`,
    input: z.strictObject({ pages: pageList }),
    output: copiedOutput,
    errors: ["no_page", ...COPY_ERRORS],
    readOnly: false,
    docTypes: ["image"],
    run: async (session, { pages }) =>
        copyTo(session, { image: { pages: { ids: pagesNamed(imagePageIds(session), pages) } } }),
});

/** What copy copied, pasted into an image as the editor's Paste pastes it, without selecting it. */
export const imagePaste = defineTool({
    name: "paste_at",
    description:
        "Pastes the pages copy_of last copied, as one step to undo, as the editor's Paste does with a page " +
        "selected: right after it, in a multi-page image, a TIFF. An image whose format holds one page, as all " +
        "but a TIFF's do, keeps its one. Neither the selection nor what was copied changes, so it pastes again. " +
        "Returns the pages pasted, as get_editor_state gives a selection.",
    input: z.strictObject({
        page: z.int().min(1).describe("The page they go after, by number, counting from 1, as get_structure counts."),
    }),
    output: z.object({
        pasted: selected.optional().describe("The pages pasted, as get_editor_state gives a selection."),
        substitutions: substitutionsOutput,
    }),
    errors: ["no_page", ...PASTE_ERRORS],
    readOnly: false,
    docTypes: ["image"],
    run: async (session, { page }, context) => {
        const ids = pagesNamed(imagePageIds(session), [page]);
        const pasted = pasteFrom(
            session,
            { image: { pages: { ids } } },
            "an image whose format holds one page, as all but a TIFF's do, keeps its one.",
        );
        return await changedNow(session, context, "get_structure", () => ({ pasted: selectedIn(session, pasted) }));
    },
});
