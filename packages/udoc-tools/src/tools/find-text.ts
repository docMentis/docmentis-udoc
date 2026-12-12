import type { SearchMatch, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { source } from "../address.ts";
import { search, searchInput } from "../search.ts";
import { sourceUri } from "../source.ts";
import { defineTool } from "../tool.ts";
import { type Box, box, boxOn } from "./portable/pages.ts";

/** Finds text in a PDF, by page: the doc types whose text an address doesn't name. */
export const findText = defineTool({
    name: "find_text",
    description:
        "Finds text in the document. Returns the matches in document order, each with its page and the words " +
        "around it, at most 100; `more` says there are others, which a narrower query finds.",
    input: searchInput,
    output: z.object({
        matches: z.array(
            z.object({
                page: z.int().min(1).describe("The page it's on, counting from 1."),
                before: z.string().describe("The words before it."),
                text: z.string().describe("The text matched."),
                source: source.describe("Where the text matched is: its page."),
                after: z.string().describe("The words after it."),
                boxes: z
                    .array(box)
                    .describe(
                        "Where it's drawn on its page, a box a line or a run of text it spans, in reading order.",
                    ),
            }),
        ),
        more: z.boolean().describe("Whether there are more matches than these."),
    }),
    readOnly: true,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { matches, more } = search(session, input);
        return {
            matches: matches.map((match) => {
                const {
                    page,
                    context: [before, text, after],
                } = match;
                return {
                    page: page + 1,
                    before,
                    text,
                    source: sourceUri({ page: page + 1 }),
                    after,
                    boxes: boxesOf(session, match),
                };
            }),
            more,
        };
    },
});

/** Where `match` is drawn on the page it starts on, a box around each of its quads there, as the page shows. */
function boxesOf(session: WasmSession, { page, quads }: SearchMatch): Box[] {
    const id = session.portable.model.root.pageIds()[page];
    const model = id !== undefined ? session.portable.model.page(id).dump() : undefined;
    if (!model) return [];
    return quads
        .filter((quad) => quad.page === page)
        .map(({ points }) => {
            const xs = points.map((p) => p.x);
            const ys = points.map((p) => p.y);
            return boxOn(model, { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
        });
}
