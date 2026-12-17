import * as z from "zod";

import { pngOutput } from "../../image.ts";
import { LIMIT, pagesRendered, SIZES, size } from "../../render.ts";
import { substitutionsOutput } from "../../settle.ts";
import { defineTool } from "../../tool.ts";
import { wordprocessingPages } from "./pages.ts";

/** A Word document's pages, as they look. */
export const wordprocessingRenderPages = defineTool({
    name: "render_pages",
    description:
        "Renders pages `from` to `to` of the document as pictures, each whole as it shows, to see " +
        "what read_text can't say: how its pages look, where they break, its pictures and charts, its headers and " +
        `footers as they show. It renders at most ${LIMIT} a call, and \`next\` says where to go on. A picture at ` +
        `the \`standard\` size, ${SIZES.standard} pixels on its long side, costs as much as some 1,000 tokens of ` +
        "text, and a `thumbnail` a quarter of that, so render the pages you need to see; render_rect shows a part " +
        "of one closer. In Pageless view, which a Markdown file opens in, the document is one page as tall as its " +
        "text: see it in parts with render_rect. It lays the document out as far as the pages it renders, waits for the fonts and pictures " +
        "they ask for, and says which fonts aren't here and what stood in for them. Others may be editing as you " +
        "look, which can move text from one page to another.",
    input: z.strictObject({
        from: z.int().min(1).default(1).describe("The number of the first page to render."),
        to: z.int().min(1).optional().describe("The number of the last page to render. Absent for the last of all."),
        size,
    }),
    output: z.object({
        pages: z.array(
            z.object({
                n: z.int().min(1).describe("Its number, counting from 1, in the view it shows in."),
                image: pngOutput,
            }),
        ),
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
    docTypes: ["wordprocessing"],
    run: async (session, input, context) => await pagesRendered(session, wordprocessingPages, input, context),
});
