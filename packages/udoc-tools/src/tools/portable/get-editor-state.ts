import type { UDocSelection, Annotation, PortableSelection, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { editorState, editorStateDescription, editorStateOutput } from "../../editor-state.ts";
import { EXCERPT, cut, excerpt, shapeSelection, tellShape } from "../../selection.ts";
import { defineTool } from "../../tool.ts";
import { laidOut } from "./objects.ts";
import { kindOf } from "./pages.ts";

/** The most pages laid out to read what someone has selected: those of a scan have no text, however many. */
const MOST_PAGES = 5;

const page = z.int().min(1).describe("Its page's number, counting from 1.");

const kind = z
    .string()
    .describe(
        "What it is, as the PDF says: `text` for a note, `freeText` for a text box, `highlight`, `underline`, " +
            "`strikeOut`, `link`, `ink`, `stamp` or `square`, say.",
    );

const text = z
    .string()
    .optional()
    .describe(
        `What it says, ${excerpt}. Absent for a caret, with nothing selected at it, and where the page has no ` +
            "text to read there.",
    );

/** What's selected, as get_editor_state tells it. */
export const selected = z.union([
    z.object({ pages: z.array(z.int().min(1)).describe("Pages, whole, by number, in order.") }),
    z.object({
        documentText: z
            .object({
                from: z.int().min(1).describe("The number of the page it starts on."),
                to: z.int().min(1).describe("The number of the page it ends on: `from`, for text on one."),
                text,
            })
            .describe("Text, on a page or running from one to a later one."),
    }),
    z.object({
        objectText: z.object({ page, text }).describe("Text in one of a page's text objects, as an editor edits it."),
    }),
    z.object({
        annotations: z
            .object({
                page,
                annotations: z
                    .array(
                        z.object({
                            kind,
                            contents: z
                                .string()
                                .optional()
                                .describe(`What it says, ${excerpt}: a note's text, say. Absent for none.`),
                        }),
                    )
                    .describe("Each, as the page orders them."),
            })
            .describe("Annotations on a page, whole: notes, highlights, links and the like."),
    }),
    z.object({
        annotationShape: z
            .object({
                page,
                annotation: z.object({ kind }),
                selection: shapeSelection,
            })
            .describe("An annotation drawn as shapes, a text box, say, and what's selected in it."),
    }),
    z.object({
        objects: z
            .object({ page, count: z.int().min(1).describe("How many: the tools don't edit them.") })
            .describe("What's drawn on a page, whole: text, pictures and paths."),
    }),
]);

/** The one doc type this `get_editor_state` is for. */
const TYPES = ["portable"] as const;

/** What's open, the mode the agent is in, and who's in the PDF, where and on what. */
export const portableGetEditorState = defineTool({
    name: "get_editor_state",
    description: editorStateDescription(
        "the page they're on and what they've selected: pages, text, annotations, or what's drawn on a page, " +
            "each by its page's number, and text and annotations with what they say. What they've selected is " +
            'what they mean by "this" or "here".',
    ),
    input: z.strictObject({}),
    output: editorStateOutput(TYPES, "`pdf`", {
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
        editorState(session, TYPES, context, (selection, at, own) => {
            const told =
                selection !== undefined && "portable" in selection ? tell(session, selection.portable, own) : {};
            // A PDF has one plane, a page for each of its pages.
            const page = told.page ?? (at !== undefined ? at.page + 1 : told.first);
            return {
                ...(page !== undefined ? { page } : {}),
                ...(told.selected !== undefined ? { selected: told.selected } : {}),
            };
        }),
});

/**
 * A selection, told by page numbers, and annotations by what they are and
 * say: what's selected, the page it's on where it's on one, and the first page
 * it names otherwise. Nothing for a page deleted since; the page alone for
 * annotations gone from it. With `own`, it's the session's selection, whose
 * pages are laid out, as those someone selects on are. Anyone else's text is
 * on pages this session may not have laid out, so it lays them out to read it.
 */
function tell(
    session: WasmSession,
    selection: PortableSelection,
    own = false,
): { selected?: z.output<typeof selected>; page?: number; first?: number } {
    const { model } = session.portable;
    const numberOf = (id: string): number | undefined => {
        const index = model.root.pageIndexById(id);
        return index !== undefined ? index + 1 : undefined;
    };
    /** What the text selected on the pages from `from` to `to`, counting from 1, says. */
    const saying = (from: number, to: number): { text?: string } => {
        const text = cut(own ? session.selectedText() : textIn(session, selection, from, to));
        return text ? { text } : {};
    };
    if (selection === "none") return {};
    if ("pages" in selection) {
        const pages = selection.pages.ids.flatMap((id) => numberOf(id) ?? []).sort((a, b) => a - b);
        const [first] = pages;
        return first === undefined ? {} : { selected: { pages }, first };
    }
    if ("documentText" in selection) {
        const { anchor, focus } = selection.documentText;
        const [a, b] = [numberOf(anchor.page), numberOf(focus.page)];
        if (a === undefined || b === undefined) return {};
        const [from, to] = [Math.min(a, b), Math.max(a, b)];
        return { selected: { documentText: { from, to, ...saying(from, to) } }, first: from };
    }
    // The rest are on one page.
    const id =
        "objectText" in selection
            ? selection.objectText.page
            : "objects" in selection
              ? selection.objects.page
              : "annotations" in selection
                ? selection.annotations.page
                : selection.annotationShape.page;
    const page = numberOf(id);
    if (page === undefined) return {};
    if ("objectText" in selection) return { page, selected: { objectText: { page, ...saying(page, page) } } };
    if ("objects" in selection) {
        const count = selection.objects.ids.length;
        return count === 0 ? { page } : { page, selected: { objects: { page, count } } };
    }
    const annotation = (annotationId: string): Annotation | undefined => model.page(id).annotation(annotationId).dump();
    if ("annotations" in selection) {
        const annotations = selection.annotations.ids.flatMap((annotationId) => {
            const found = annotation(annotationId);
            if (!found) return [];
            const contents = found.contents !== null ? cut(found.contents) : "";
            return [{ kind: kindOf(found), ...(contents ? { contents } : {}) }];
        });
        return annotations.length === 0 ? { page } : { page, selected: { annotations: { page, annotations } } };
    }
    const found = annotation(selection.annotationShape.id);
    const tree =
        found && typeof found.kind === "object" && "freeText" in found.kind ? found.kind.freeText.shape : undefined;
    const told = tree && tellShape(tree, selection.annotationShape.selection);
    return found && told
        ? { page, selected: { annotationShape: { page, annotation: { kind: kindOf(found) }, selection: told } } }
        : { page };
}

/**
 * The start of the text `selection` selects on the pages from `from` to `to`,
 * as a copy of it reads, which skips a page that isn't laid out: so they are,
 * one at a time, until there's as much as is told.
 */
function textIn(session: WasmSession, selection: PortableSelection, from: number, to: number): string {
    let text = "";
    for (let page = from; page <= Math.min(to, from + MOST_PAGES - 1) && text.length < EXCERPT; page++) {
        laidOut(session, page - 1);
        const fragment = session.copyOf({ portable: selection });
        text = fragment ? session.plainText(fragment) : "";
    }
    return text;
}

/** What `selection` selects, told as get_editor_state tells it. Undefined for nothing, and what's gone. */
export function selectedIn(session: WasmSession, selection: UDocSelection): z.output<typeof selected> | undefined {
    return "portable" in selection ? tell(session, selection.portable).selected : undefined;
}
