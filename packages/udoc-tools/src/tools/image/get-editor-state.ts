import type { UDocSelection, ImageSelection, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { editorState, editorStateDescription, editorStateOutput } from "../../editor-state.ts";
import { defineTool } from "../../tool.ts";

/** What's selected, as get_editor_state tells it. */
export const selected = z.union([
    z.object({ pages: z.array(z.int().min(1)).describe("Pages, whole, by number, in order.") }),
    z.object({
        shapes: z
            .object({
                page: z.int().min(1).describe("Its page's number, counting from 1."),
                count: z
                    .int()
                    .min(1)
                    .describe("How many, or 1 for text or a table in one: the tools neither read nor edit them."),
            })
            .describe("Shapes marked up on a page, or what's selected in one."),
    }),
]);

/** The one doc type this `get_editor_state` is for. */
const TYPES = ["image"] as const;

/** What's open, the mode the agent is in, and who's in the image, where and on what. */
export const imageGetEditorState = defineTool({
    name: "get_editor_state",
    description: editorStateDescription(
        "the page they're on and what they've selected: pages, by number, or shapes marked up on a page. What " +
            'they\'ve selected is what they mean by "this" or "here".',
    ),
    input: z.strictObject({}),
    output: editorStateOutput(TYPES, "`png` or `jpeg`, say", {
        page: z
            .int()
            .min(1)
            .optional()
            .describe(
                "The page they're on, counting from 1: where their selection is, else their pointer, " +
                    "or in the editor you share, the page in view.",
            ),
        selected: selected.optional().describe("What they've selected. Absent for nothing."),
    }),
    readOnly: true,
    docTypes: TYPES,
    run: async (session, _input, context) =>
        editorState(session, TYPES, context, (selection, at) => {
            const told = selection !== undefined && "image" in selection ? tell(session, selection.image) : {};
            // An image has one plane, a page for each of its frames.
            const page = told.page ?? (at !== undefined ? at.page + 1 : told.first);
            return {
                ...(page !== undefined ? { page } : {}),
                ...(told.selected !== undefined ? { selected: told.selected } : {}),
            };
        }),
});

/**
 * A selection, told by page numbers: what's selected, the page it's on where
 * it's on one, and the first page it names otherwise. Nothing for a page gone.
 */
function tell(
    session: WasmSession,
    selection: ImageSelection,
): { selected?: z.output<typeof selected>; page?: number; first?: number } {
    if (selection === "none") return {};
    // The root alone, its pages' ids by number.
    const numbers = new Map<string, number>();
    for (let index = 0; ; index++) {
        const info = session.image.model.root.pageInfoByIndex(index);
        if (!info) break;
        numbers.set(info.id, index + 1);
    }
    if ("pages" in selection) {
        const pages = selection.pages.ids.flatMap((id) => numbers.get(id) ?? []).sort((a, b) => a - b);
        const [first] = pages;
        return first === undefined ? {} : { selected: { pages }, first };
    }
    const page = numbers.get(selection.shapes.page);
    if (page === undefined) return {};
    const inside = selection.shapes.selection;
    const count = "shapes" in inside ? inside.shapes.length : 1;
    return count === 0 ? { page } : { page, selected: { shapes: { page, count } } };
}

/** What `selection` selects, told as get_editor_state tells it. Undefined for nothing, and what's gone. */
export function selectedIn(session: WasmSession, selection: UDocSelection): z.output<typeof selected> | undefined {
    return "image" in selection ? tell(session, selection.image).selected : undefined;
}
