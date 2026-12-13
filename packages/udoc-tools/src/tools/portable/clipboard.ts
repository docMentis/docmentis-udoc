import type { UDocSelection } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { CLIPBOARD, COPY_ERRORS, PASTE_ERRORS, copiedOutput, copyTo, oneOf, pasteFrom } from "../../clipboard.ts";
import { changedNow, substitutionsOutput } from "../../settle.ts";
import { defineTool } from "../../tool.ts";
import { annotationIds, annotationsNamed } from "./annotations.ts";
import { selected, selectedIn } from "./get-editor-state.ts";
import { objectIds, objectsNamed, pageNamed, pageNumber } from "./objects.ts";
import { pageList, pagesNamed } from "./page-edits.ts";

/** What's copied from a PDF, as the editor's Copy copies it, without selecting it. */
export const portableCopy = defineTool({
    name: "copy_of",
    description:
        "Copies part of a PDF, as the editor's Copy does with it selected: whole pages, with what they paint " +
        "and their annotations; objects on a page, as list_objects gives them; or annotations on a page, as " +
        `read_pages gives them. Give one of \`pages\`, \`objects\` or \`annotations\`. ${CLIPBOARD} Returns the ` +
        "text of what's copied.",
    input: z.strictObject({
        pages: pageList.optional(),
        objects: z
            .strictObject({ page: pageNumber, objects: objectIds })
            .optional()
            .describe("Objects on one page: the page, and the objects' ids."),
        annotations: z
            .strictObject({ page: pageNumber, annotations: annotationIds })
            .optional()
            .describe("Annotations on one page: the page, and the annotations' ids."),
    }),
    output: copiedOutput,
    errors: ["no_page", "no_object", "no_annotation", ...COPY_ERRORS],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const [name, given] = oneOf(input, ["pages", "objects", "annotations"], "what to copy");
        let selection: UDocSelection;
        if (name === "pages") {
            const ids = pagesNamed(session.portable.model.root.pageIds(), given as number[]);
            selection = { portable: { pages: { ids } } };
        } else if (name === "objects") {
            const { page, objects } = given as { page: number; objects: string[] };
            const { id } = objectsNamed(session, page, objects);
            selection = { portable: { objects: { page: id, ids: [...new Set(objects)] } } };
        } else {
            const { page, annotations } = given as { page: number; annotations: string[] };
            const ids = annotationsNamed(session, page, annotations).map(({ id }) => id!);
            selection = { portable: { annotations: { page: pageNamed(session, page).id, ids } } };
        }
        return copyTo(session, selection);
    },
});

/** What copy copied, pasted into a PDF as the editor's Paste pastes it, without selecting it. */
export const portablePaste = defineTool({
    name: "paste_at",
    description:
        "Pastes what copy_of last copied, as one step to undo, as the editor's Paste does on a page: whole pages " +
        "go right after it, and objects and annotations on it, in front of what's there, where they stood on " +
        "theirs. Neither the selection nor what was copied changes, so it pastes again. Returns what it " +
        "pasted, as get_editor_state gives a selection.",
    input: z.strictObject({ page: pageNumber }),
    output: z.object({
        pasted: selected
            .optional()
            .describe(
                "What it pasted, as get_editor_state gives a selection: the pages, the objects or the " +
                    "annotations. Absent where it isn't one a selection names.",
            ),
        substitutions: substitutionsOutput,
    }),
    errors: ["no_page", ...PASTE_ERRORS],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, { page }, context) => {
        const { id } = pageNamed(session, page);
        const pasted = pasteFrom(session, { portable: { objects: { page: id, ids: [] } } }, "paste on a page.");
        return await changedNow(session, context, "read_pages", () => ({ pasted: selectedIn(session, pasted) }));
    },
});
