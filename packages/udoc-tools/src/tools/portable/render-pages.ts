import * as z from "zod";

import { pngOutput } from "../../image.ts";
import { LIMIT, pagesRendered, SIZES, size } from "../../render.ts";
import { substitutionsOutput } from "../../settle.ts";
import { defineTool } from "../../tool.ts";
import { portablePages } from "./pages.ts";

/** A PDF's pages, as they look. */
export const portableRenderPages = defineTool({
    name: "render_pages",
    description:
        "Renders pages `from` to `to` of the PDF as pictures, each whole as it shows, turned as it's turned, to see " +
        "what read_pages can't say: a scan's text, its pictures and charts, a form, how a page is laid out. It " +
        `renders at most ${LIMIT} a call, and \`next\` says where to go on. A picture at the \`standard\` size, ` +
        `${SIZES.standard} pixels on its long side, costs as much as some 1,000 tokens of text, and a ` +
        "`thumbnail` a quarter of that, so render the pages you need to see; render_rect shows a part of one " +
        "closer. It waits for the fonts the pages ask for, and says which fonts aren't here and what stood in " +
        "for them.",
    input: z.strictObject({
        from: z.int().min(1).default(1).describe("The number of the first page to render."),
        to: z.int().min(1).optional().describe("The number of the last page to render. Absent for the last of all."),
        size,
    }),
    output: z.object({
        pages: z.array(z.object({ n: z.int().min(1).describe("Its number, counting from 1."), image: pngOutput })),
        next: z
            .int()
            .min(1)
            .optional()
            .describe(
                `The number of the next page to render, where this stopped short of \`to\` at ${LIMIT}: render ` +
                    "again from it. Absent where it rendered through `to`.",
            ),
        substitutions: substitutionsOutput,
    }),
    errors: ["layout_not_ready"],
    readOnly: true,
    docTypes: ["portable"],
    run: async (session, input, context) => await pagesRendered(session, portablePages, input, context),
});
