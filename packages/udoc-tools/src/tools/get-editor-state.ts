import * as z from "zod";

import { editorState, editorStateDescription, editorStateOutput } from "../editor-state.ts";
import { defineTool } from "../tool.ts";

/** The doc types laid out in pages that have no `get_editor_state` of their own. */
const TYPES = ["portable", "wordprocessing", "image"] as const;

/** Who else is in a document laid out in pages, and on which page; and what's open. */
export const getEditorState = defineTool({
    name: "get_editor_state",
    description: editorStateDescription(
        'the page they\'re on. It doesn\'t say what they\'ve selected, so ask what they mean by "this" or "here".',
    ),
    input: z.strictObject({}),
    output: editorStateOutput(TYPES, "`pdf`, `docx` or `png`, say", {
        page: z.int().min(1).optional().describe("The page they're on, counting from 1: where their pointer is."),
    }),
    readOnly: true,
    docTypes: TYPES,
    run: async (session, _input, context) =>
        // A document laid out in pages has a plane of them.
        editorState(session, TYPES, context, (_selection, pointer) =>
            pointer !== undefined ? { page: pointer.page + 1 } : {},
        ),
});
