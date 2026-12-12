import type { ImagePageInfo, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { defineTool } from "../../tool.ts";

/** The fields of an answer that gives an image's pages: each one's size and resolution. */
export const imagePagesFields = {
    pages: z.array(
        z.object({
            n: z.int().min(1).describe("Its number, counting from 1."),
            width: z.int().min(0).describe("Its width, in pixels, as it shows: turned and cropped as it's set to be."),
            height: z.int().min(0).describe("Its height, in pixels, as it shows."),
            dpi: z
                .object({ x: z.number(), y: z.number() })
                .optional()
                .describe(
                    "Its resolution, in pixels to the inch across and down, which sizes it when it's printed " +
                        "or placed in a document. Absent where the file gives none, and 96 is taken.",
                ),
        }),
    ),
};

/** `session`'s image's pages, from its root alone, as `imagePagesFields` give them. */
export function imagePagesOf(session: WasmSession): z.output<z.ZodObject<typeof imagePagesFields>> {
    // The root alone: no image, nor any other part.
    const { root } = session.image.model;
    const pages = [];
    for (let index = 0; ; index++) {
        const info = root.pageInfoByIndex(index);
        if (!info) break;
        const { dpi } = info;
        const { x, y } = pointsPerPixel(info);
        const [width, height] = [Math.round(info.size.width / x), Math.round(info.size.height / y)];
        pages.push({ n: index + 1, width, height, ...(dpi ? { dpi: { x: dpi[0], y: dpi[1] } } : {}) });
    }
    return { pages };
}

/**
 * How many of a page's points a pixel covers, across and down as it shows: at
 * the resolution of its image, turned as it's turned, 96 to the inch where
 * the file gives none. A resize keeps it, its image covering more or fewer.
 */
export function pointsPerPixel(info: ImagePageInfo): { x: number; y: number } {
    const quarter = info.imageRotation === "clockwise90" || info.imageRotation === "clockwise270";
    const [x, y] = info.dpi ?? [96, 96];
    const [across, down] = quarter ? [y, x] : [x, y];
    return { x: 72 / across, y: 72 / down };
}

/** The ids of `session`'s image's pages, in order. */
export function imagePageIds(session: WasmSession): string[] {
    const { root } = session.image.model;
    const ids: string[] = [];
    for (let index = 0; ; index++) {
        const info = root.pageInfoByIndex(index);
        if (!info) return ids;
        ids.push(info.id);
    }
}

/** An image's structure, from its root alone: its pages, each one's size and resolution. */
export const imageGetStructure = defineTool({
    name: "get_structure",
    description:
        "Gives the image's structure: its pages in order, one for most images and one a frame for a multi-page " +
        "TIFF, each with its size in pixels as it shows and the resolution the file gives it. It reads the " +
        "document's root alone, no image, so it's quick.",
    input: z.strictObject({}),
    output: z.object({
        ...imagePagesFields,
    }),
    readOnly: true,
    docTypes: ["image"],
    run: async (session) => {
        return imagePagesOf(session);
    },
});
