import * as z from "zod";

import { pngOutput } from "../../image.ts";
import { LIMIT, pagesRendered, SIZES, size } from "../../render.ts";
import { substitutionsOutput } from "../../settle.ts";
import { defineTool } from "../../tool.ts";
import { imagePages } from "./pages.ts";

/** An image, as it looks. */
export const imageRenderImage = defineTool({
    name: "render_image",
    description:
        "Renders the image's pages `from` to `to`, all of them by default, as pictures: one page for most " +
        "images, a frame each for a multi-page TIFF, each whole as it shows, with the shapes marked up on it. " +
        `A picture at the \`standard\` size is ${SIZES.standard} pixels on its long side, a \`thumbnail\` ` +
        `${SIZES.thumbnail}, and never more pixels than the image has. It renders at most ${LIMIT} a call, and ` +
        "`next` says where to go on. render_rect shows a part of a page closer, up to its own pixels and past them.",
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
    docTypes: ["image"],
    run: async (session, input, context) => await pagesRendered(session, imagePages, input, context),
});
