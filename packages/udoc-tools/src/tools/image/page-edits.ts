import type { ImagePageCommand } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { executeAll } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { pageList, pagesNamed } from "../portable/page-edits.ts";
import { imagePageIds, imagePagesFields, imagePagesOf, pointsPerPixel } from "./get-structure.ts";

/** `command`, on the image's pages. */
function onPages(command: ImagePageCommand) {
    return { image: { editPage: { command } } };
}

/** What a page tool of an image answers: its pages now, as get_structure gives them. */
const pagesNow = z.object(imagePagesFields);

/** What a description says of a format that holds one page. */
const ONE_PAGE = "An image whose format holds one page, as all but a TIFF's do, keeps its one.";

/** One page, by number. */
const page = z.int().min(1).describe("The page's number, counting from 1, as get_structure counts them.");

/** Pages deleted: the engine's `deletePages`. */
export const imageDeletePages = defineTool({
    name: "delete_pages",
    description:
        "Deletes pages of a multi-page image, a TIFF's frames, as one step to undo. An image keeps at least one " +
        "page. Returns its pages now, as get_structure gives them.",
    input: z.strictObject({ pages: pageList }),
    output: pagesNow,
    errors: ["no_page", "every_page"],
    readOnly: false,
    docTypes: ["image"],
    run: async (session, input) => {
        const ids = imagePageIds(session);
        const deleting = pagesNamed(ids, (input as { pages: number[] }).pages);
        if (deleting.length === ids.length) throw new ToolError("every_page", "An image keeps at least one page.");
        executeAll(session, [onPages({ deletePages: { ids: deleting } })]);
        return imagePagesOf(session);
    },
});

/** Pages moved: the engine's `reorderPages`. */
export const imageReorderPages = defineTool({
    name: "reorder_pages",
    description:
        "Moves pages of a multi-page image, as one step to undo: together, in the order given, the first to " +
        "`to`, the rest after it, the other pages keeping their order around them. Returns its pages now, as " +
        "get_structure gives them.",
    input: z.strictObject({
        pages: pageList,
        to: z.int().min(1).describe("The number the first of them has after, counting from 1."),
    }),
    output: pagesNow,
    errors: ["no_page"],
    readOnly: false,
    docTypes: ["image"],
    run: async (session, input) => {
        const { pages, to } = input as { pages: number[]; to: number };
        const ids = pagesNamed(imagePageIds(session), pages);
        executeAll(session, [onPages({ reorderPages: { ids, to: to - 1 } })]);
        return imagePagesOf(session);
    },
});

/** Pages copied: the engine's `duplicatePages`. */
export const imageDuplicatePages = defineTool({
    name: "duplicate_pages",
    description:
        "Copies pages of a multi-page image, as one step to undo: each with its pixels, size and markup, in the " +
        `order given, the copies together at \`to\`, or after the last page copied. ${ONE_PAGE} Returns its ` +
        "pages now, as get_structure gives them.",
    input: z.strictObject({
        pages: pageList,
        to: z.int().min(1).optional().describe("The number the first copy has, counting from 1."),
    }),
    output: pagesNow,
    errors: ["no_page", "one_page"],
    readOnly: false,
    docTypes: ["image"],
    run: async (session, input) => {
        const { pages, to } = input as { pages: number[]; to?: number };
        const before = imagePageIds(session);
        const ids = pagesNamed(before, pages);
        executeAll(session, [onPages({ duplicatePages: { ids, to: (to ?? Math.max(...pages) + 1) - 1 } })]);
        if (imagePageIds(session).length === before.length) {
            throw new ToolError("one_page", `Nothing was copied: ${ONE_PAGE}`);
        }
        return imagePagesOf(session);
    },
});

/** Pages turned a quarter: the engine's `rotatePages`. */
export const imageRotatePages = defineTool({
    name: "rotate_pages",
    description:
        "Turns pages of an image a quarter, as one step to undo, as an image editor's Rotate does: clockwise, " +
        "or counterclockwise, each page's width and height swapping, its markup turning with it. Returns its " +
        "pages now, as get_structure gives them.",
    input: z.strictObject({
        pages: pageList,
        clockwise: z.boolean().default(true).describe("Clockwise, or counterclockwise."),
    }),
    output: pagesNow,
    errors: ["no_page"],
    readOnly: false,
    docTypes: ["image"],
    run: async (session, input) => {
        const { pages, clockwise } = input as { pages: number[]; clockwise: boolean };
        const ids = pagesNamed(imagePageIds(session), pages);
        executeAll(session, [onPages({ rotatePages: { ids, clockwise } })]);
        return imagePagesOf(session);
    },
});

/** Pages mirrored: the engine's `flipPages`. */
export const imageFlipPages = defineTool({
    name: "flip_pages",
    description:
        "Flips pages of an image, as one step to undo, as an image editor's Flip does: left to right, or top to " +
        "bottom, each page's size kept, its markup mirrored with it, its text still reading forwards. Returns " +
        "its pages now, as get_structure gives them.",
    input: z.strictObject({
        pages: pageList,
        axis: z.enum(["horizontal", "vertical"]).describe("`horizontal`, left to right, or `vertical`, top to bottom."),
    }),
    output: pagesNow,
    errors: ["no_page"],
    readOnly: false,
    docTypes: ["image"],
    run: async (session, input) => {
        const { pages, axis } = input as { pages: number[]; axis: "horizontal" | "vertical" };
        const ids = pagesNamed(imagePageIds(session), pages);
        executeAll(session, [onPages({ flipPages: { ids, horizontal: axis === "horizontal" } })]);
        return imagePagesOf(session);
    },
});

/** A page cropped: the engine's `cropPage`. */
export const imageCropPage = defineTool({
    name: "crop_page",
    description:
        "Crops a page of an image, as one step to undo, as an image editor's Crop does: to a box of it, in " +
        "pixels from its top left as it shows, kept to the image and to whole pixels, its markup moving with the pixels it " +
        "was drawn on; or, with no box, back to the whole image. Returns its pages now, as get_structure gives " +
        "them.",
    input: z.strictObject({
        page,
        box: z
            .strictObject({
                x: z.number().min(0).describe("Its left edge, in pixels from the page's."),
                y: z.number().min(0).describe("Its top edge, in pixels from the page's."),
                width: z.number().gt(0).describe("Its width, in pixels."),
                height: z.number().gt(0).describe("Its height, in pixels."),
            })
            .optional()
            .describe("The box to keep. Absent for the whole image again."),
    }),
    output: pagesNow,
    errors: ["no_page"],
    readOnly: false,
    docTypes: ["image"],
    run: async (session, input) => {
        const { page: n, box } = input as {
            page: number;
            box?: { x: number; y: number; width: number; height: number };
        };
        const [id] = pagesNamed(imagePageIds(session), [n]);
        const { x: sx, y: sy } = pointsPerPixel(session.image.model.root.pageInfoByIndex(n - 1)!);
        const rect = box && {
            x0: box.x * sx,
            y0: box.y * sy,
            x1: (box.x + box.width) * sx,
            y1: (box.y + box.height) * sy,
        };
        executeAll(session, [onPages({ cropPage: { id: id!, rect: rect ?? null } })]);
        return imagePagesOf(session);
    },
});

/** A page's pixels resized: the engine's `resizePage`. */
export const imageResizePage = defineTool({
    name: "resize_page",
    description:
        "Resizes a page of an image, as one step to undo, as an image editor's Resize does: its image scaled to " +
        "a width and height in pixels, its markup with it, its resolution kept. Returns its pages now, as " +
        "get_structure gives them.",
    input: z.strictObject({
        page,
        width: z.int().min(1).max(65_535).describe("Its width, in pixels."),
        height: z.int().min(1).max(65_535).describe("Its height, in pixels."),
    }),
    output: pagesNow,
    errors: ["no_page"],
    readOnly: false,
    docTypes: ["image"],
    run: async (session, input) => {
        const { page: n, width, height } = input as { page: number; width: number; height: number };
        const [id] = pagesNamed(imagePageIds(session), [n]);
        executeAll(session, [onPages({ resizePage: { id: id!, width, height } })]);
        return imagePagesOf(session);
    },
});
