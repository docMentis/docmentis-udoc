import type { PageCommand, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { executeAll } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { pagesFields, pagesOf } from "./get-structure.ts";

/** The pages a tool acts on, by number. */
export const pageList = z
    .array(z.int().min(1))
    .min(1)
    .max(10_000)
    .describe("The pages, by number, counting from 1, as get_structure counts them.");

/** Where pages go, by the number the first has after. */
const to = z
    .int()
    .min(1)
    .describe("The number the first of them has after, counting from 1; past the last for the end.");

/** The ids of the pages `numbers` names in `ids`, each once. Rejects with a `no_page` `ToolError` for one there isn't. */
export function pagesNamed(ids: readonly string[], numbers: readonly number[]): string[] {
    const missing = numbers.filter((n) => n > ids.length);
    if (missing.length > 0) {
        throw new ToolError(
            "no_page",
            `There is no page ${missing.join(", ")}: the document has ${ids.length}, as get_structure says.`,
        );
    }
    return [...new Set(numbers)].map((n) => ids[n - 1]!);
}

/** `command`, on the PDF's pages. */
function onPages(command: PageCommand) {
    return { portable: { editPage: { command } } };
}

/** The PDF's page ids, in order. */
function pageIds(session: WasmSession): string[] {
    return session.portable.model.root.pageIds();
}

/** What a page tool of a PDF answers: its pages now, as get_structure gives them. */
const pagesNow = z.object(pagesFields);

/** A blank page made: the engine's `createPage`. */
export const portableCreatePage = defineTool({
    name: "create_page",
    description:
        "Adds a blank page to a PDF, as one step to undo, as a PDF editor's Insert Blank Page does: the size of " +
        "the page before it, or US Letter in a PDF with none. Returns its pages now, as get_structure gives them.",
    input: z.strictObject({
        at: z
            .int()
            .min(1)
            .optional()
            .describe("The number it has, counting from 1: the pages from there on move along. Absent for last."),
    }),
    output: pagesNow,
    errors: [],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { at } = input as { at?: number };
        const count = pageIds(session).length;
        executeAll(session, [onPages({ createPage: { index: Math.min((at ?? count + 1) - 1, count) } })]);
        return pagesOf(session);
    },
});

/** Pages deleted: the engine's `deletePages`. */
export const portableDeletePages = defineTool({
    name: "delete_pages",
    description:
        "Deletes pages of a PDF, with what's on them, as one step to undo, as a PDF editor's Delete Pages does. " +
        "Returns its pages now, as get_structure gives them.",
    input: z.strictObject({ pages: pageList }),
    output: pagesNow,
    errors: ["no_page", "every_page"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const ids = pageIds(session);
        const deleting = pagesNamed(ids, (input as { pages: number[] }).pages);
        if (deleting.length === ids.length) {
            throw new ToolError("every_page", "A PDF keeps at least one page: leave one.");
        }
        executeAll(session, [onPages({ deletePages: { ids: deleting } })]);
        return pagesOf(session);
    },
});

/** Pages moved: the engine's `reorderPages`. */
export const portableReorderPages = defineTool({
    name: "reorder_pages",
    description:
        "Moves pages of a PDF, as one step to undo, as dragging them among a PDF editor's thumbnails does: " +
        "together, in the order given, the first to `to`, the rest after it, the other pages keeping their " +
        "order around them. Returns its pages now, as get_structure gives them.",
    input: z.strictObject({ pages: pageList, to }),
    output: pagesNow,
    errors: ["no_page"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { pages, to: at } = input as { pages: number[]; to: number };
        const ids = pagesNamed(pageIds(session), pages);
        executeAll(session, [onPages({ reorderPages: { ids, to: at - 1 } })]);
        return pagesOf(session);
    },
});

/** Pages copied: the engine's `duplicatePages`. */
export const portableDuplicatePages = defineTool({
    name: "duplicate_pages",
    description:
        "Copies pages of a PDF, as one step to undo: each with what's drawn on it, in the order given, the " +
        "copies together at `to`, or after the last page copied. Its annotations, the comments and marks on it, " +
        "stay on the page copied. Returns its pages now, as get_structure gives them.",
    input: z.strictObject({ pages: pageList, to: to.optional() }),
    output: pagesNow,
    errors: ["no_page"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { pages, to: at } = input as { pages: number[]; to?: number };
        const ids = pagesNamed(pageIds(session), pages);
        executeAll(session, [onPages({ duplicatePages: { ids, to: (at ?? Math.max(...pages) + 1) - 1 } })]);
        return pagesOf(session);
    },
});

/** Pages turned a quarter: the engine's `rotatePages`. */
export const portableRotatePages = defineTool({
    name: "rotate_pages",
    description:
        "Turns pages of a PDF a quarter, as one step to undo, as a PDF editor's Rotate does: clockwise, or " +
        "counterclockwise, what's on each turning with it. Returns its pages now, as get_structure gives them.",
    input: z.strictObject({
        pages: pageList,
        clockwise: z.boolean().default(true).describe("Clockwise, or counterclockwise."),
    }),
    output: pagesNow,
    errors: ["no_page"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { pages, clockwise } = input as { pages: number[]; clockwise: boolean };
        const ids = pagesNamed(pageIds(session), pages);
        executeAll(session, [onPages({ rotatePages: { ids, clockwise } })]);
        return pagesOf(session);
    },
});

/** A page's size set: the engine's `resizePage`. */
export const portableResizePage = defineTool({
    name: "resize_page",
    description:
        "Sets the size of a page of a PDF, as one step to undo: its width and height, as it stands unturned, " +
        "grown or cut from its bottom and right, what's on it staying where it is. Returns its pages now, as " +
        "get_structure gives them.",
    input: z.strictObject({
        page: z.int().min(1).describe("The page's number, counting from 1."),
        width: z.number().min(3).max(14_400).describe("Its width, in points, 72 to the inch."),
        height: z.number().min(3).max(14_400).describe("Its height, in points."),
    }),
    output: pagesNow,
    errors: ["no_page"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { page, width, height } = input as { page: number; width: number; height: number };
        const [id] = pagesNamed(pageIds(session), [page]);
        executeAll(session, [onPages({ resizePage: { id: id!, size: { width, height } } })]);
        return pagesOf(session);
    },
});
