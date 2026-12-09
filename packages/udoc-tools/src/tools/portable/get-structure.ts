import type { Destination, OutlineItem, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { defineTool } from "../../tool.ts";

/** Pages by number, as people write them: `1-3, 7`. */
const pageNumbers = (what: string) => z.string().describe(`${what}, by number, such as \`1-3, 7\`.`);

/** A bookmark, and those under it. */
export interface Bookmark {
    title: string;
    page?: number | undefined;
    bookmarks?: Bookmark[] | undefined;
}

const bookmark: z.ZodType<Bookmark> = z.lazy(() =>
    z.object({
        title: z.string(),
        page: z
            .int()
            .min(1)
            .optional()
            .describe("The page it goes to. Absent for one that goes elsewhere: a web page, another file."),
        bookmarks: z.array(bookmark).optional().describe("The bookmarks under it. Absent for none."),
    }),
);

/**
 * A PDF's structure: its pages' sizes, its bookmarks with their pages, and
 * what else it holds.
 */
export const portableGetStructure = defineTool({
    name: "get_structure",
    description:
        "Gives the PDF's structure without its content: how many pages it has and their sizes; its bookmarks, " +
        "each with the page it goes to; and whether it has an interactive form, layers, and tags that give its " +
        "text a reading order. Call it first, to find your way around and decide what to read. It reads every " +
        "page's boxes but none of its content, so it's quick however large the document is.",
    input: z.strictObject({}),
    output: z.object({
        pages: z.int().min(0).describe("How many pages it has."),
        pageSizes: z
            .array(
                z.object({
                    pages: pageNumbers("The pages of this size"),
                    width: z.number(),
                    height: z.number(),
                }),
            )
            .describe("Its pages' sizes as they show, turned as they're set to be, in points, 72 to the inch."),
        bookmarks: z
            .array(bookmark)
            .optional()
            .describe("Its bookmarks, the outline a reader shows beside its pages, as a tree. Absent for none."),
        form: z.literal(true).optional().describe("Present where it has an interactive form, of fields to fill in."),
        layers: z.literal(true).optional().describe("Present where it has layers, which a reader shows or hides."),
        tagged: z
            .literal(true)
            .optional()
            .describe(
                "Present for a tagged PDF, whose tags give its text a reading order, as assistive technology reads it.",
            ),
    }),
    readOnly: true,
    docTypes: ["portable"],
    run: async (session) => {
        const { portable } = session;
        const catalog = portable.model.root.dump();
        const ids = portable.model.root.pageIds();
        // Each page loads, its boxes and its rotation; none of its content.
        const sizes = new Map<string, { width: number; height: number; pages: number[] }>();
        for (const [index, id] of ids.entries()) {
            const page = portable.model.page(id).dump();
            if (!page) continue;
            const { x0, y0, x1, y1 } = page.mediaBox;
            const [across, down] = [Math.abs(x1 - x0), Math.abs(y1 - y0)];
            // A quarter turn either way shows the page on its side.
            const turned = page.rotation === "clockwise90" || page.rotation === "clockwise270";
            const [width, height] = turned ? [down, across] : [across, down];
            const key = `${width}x${height}`;
            const size = sizes.get(key) ?? { width, height, pages: [] };
            size.pages.push(index + 1);
            sizes.set(key, size);
        }
        const bookmarks = catalog.outline !== null ? told(session, portable.model.outline.dump().items) : [];
        return {
            pages: ids.length,
            pageSizes: [...sizes.values()].map(({ width, height, pages }) => ({
                pages: numbered(pages),
                width,
                height,
            })),
            ...(bookmarks.length > 0 ? { bookmarks } : {}),
            ...(catalog.acroForm !== null ? { form: true as const } : {}),
            ...(catalog.optionalContentProperties !== null ? { layers: true as const } : {}),
            ...(catalog.markInfo?.marked ? { tagged: true as const } : {}),
        };
    },
});

/** `pages`, rising, as people write them: runs joined, `1-3, 7`. */
export function numbered(pages: readonly number[]): string {
    const runs: string[] = [];
    for (let at = 0; at < pages.length; ) {
        let end = at;
        while (end + 1 < pages.length && pages[end + 1] === pages[end]! + 1) end++;
        runs.push(end === at ? `${pages[at]}` : `${pages[at]}-${pages[end]}`);
        at = end + 1;
    }
    return runs.join(", ");
}

/** `items` of the outline as get_structure tells them: each with the page it goes to, counting from 1. */
function told(session: WasmSession, items: readonly OutlineItem[]): Bookmark[] {
    return items.map((item) => {
        const page = pageOf(session, item);
        return {
            title: item.title,
            ...(page !== undefined ? { page: page + 1 } : {}),
            ...(item.children.length > 0 ? { bookmarks: told(session, item.children) } : {}),
        };
    });
}

/**
 * The index of the page `item` goes to, as a reader follows it: where its
 * action goes, else to its destination, a named one through the document's
 * named destinations. None where it goes elsewhere, another file, a web page
 * or a script, or to a page the document no longer holds.
 */
function pageOf(session: WasmSession, { action, destination }: OutlineItem): number | undefined {
    const goes: Destination | null =
        action === null ? destination : typeof action === "object" && "goTo" in action ? action.goTo.destination : null;
    const { portable } = session;
    const explicit = goes && "named" in goes ? portable.model.namedDestinations.get(goes.named) : goes;
    if (!explicit || !("explicit" in explicit)) return undefined;
    return portable.model.root.pageIndexById(explicit.explicit.page);
}
