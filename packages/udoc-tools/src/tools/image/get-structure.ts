import * as z from "zod";

import { defineTool } from "../../tool.ts";

/** An image's structure, from its root alone: its pages, each one's size and resolution. */
export const imageGetStructure = defineTool({
    name: "get_structure",
    description:
        "Gives the image's structure: its pages in order, one for most images and one a frame for a multi-page " +
        "TIFF, each with its size in pixels and the resolution the file gives it. It reads the document's root " +
        "alone, no image, so it's quick.",
    input: z.strictObject({}),
    output: z.object({
        pages: z.array(
            z.object({
                n: z.int().min(1).describe("Its number, counting from 1."),
                width: z.int().min(0).describe("Its image's width, in pixels."),
                height: z.int().min(0).describe("Its image's height, in pixels."),
                dpi: z
                    .object({ x: z.number(), y: z.number() })
                    .optional()
                    .describe(
                        "Its resolution, in pixels to the inch across and down, which sizes it when it's printed " +
                            "or placed in a document. Absent where the file gives none, and 96 is taken.",
                    ),
            }),
        ),
    }),
    readOnly: true,
    docTypes: ["image"],
    run: async (session) => {
        // The root alone: no image, nor any other part.
        const { root } = session.image.model;
        const pages = [];
        for (let index = 0; ; index++) {
            const info = root.pageInfoByIndex(index);
            if (!info) break;
            const { width, height, dpi } = info;
            pages.push({ n: index + 1, width, height, ...(dpi ? { dpi: { x: dpi[0], y: dpi[1] } } : {}) });
        }
        return { pages };
    },
});
