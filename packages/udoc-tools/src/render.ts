import type { Rect, TextStory, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "./error.ts";
import { png, pngOutput } from "./image.ts";
import type { Area, LaidOutText } from "./laid-out.ts";
import { settled, substitutionsOf, substitutionsOutput } from "./settle.ts";
import { blocksOf, indexAt } from "./text.ts";
import type { ToolContext } from "./tool.ts";

/** The pixels on a whole page's picture's long side, by the size asked for. */
export const SIZES = { standard: 1024, thumbnail: 512 } as const;

/** The most whole pages one call renders. */
export const LIMIT = 10;

/** How large a whole page's picture is, as a render tool takes it. */
export const size = z
    .enum(["standard", "thumbnail"])
    .default("standard")
    .describe(
        `How large each picture is: \`standard\`, ${SIZES.standard} pixels on its long side, to read its text, or ` +
            `\`thumbnail\`, ${SIZES.thumbnail}, to see how it's laid out, at a quarter of the cost.`,
    );

/** The pixels on a picture of a rect of a page, on its long side. */
export const RECT = 1024;

/**
 * The most pixels a picture of a rect of a page gives a point of it: 576 to
 * the inch, where a 6-point footnote stands 48 pixels high, past which there's
 * nothing more to make out.
 */
export const MOST_SCALE = 8;

/**
 * A doc type's pages, as the render tools draw them: the plane they're on,
 * how they're laid out and how many there are.
 */
export interface Paged {
    /** The plane its pages are on, in the view it shows in. */
    plane(session: WasmSession): number;
    /**
     * Lays out pages `first` to `last`, counting from 0, where they aren't,
     * and says how many pages there are: undefined where the layout hasn't
     * reached the last, there being more than `last + 1`.
     */
    layOut(session: WasmSession, first: number, last: number): number | undefined;
    /**
     * Page `index`'s own pixels on its long side, an image's, past which a
     * picture of it shows nothing more. Absent for a page drawn from points.
     */
    pixels?(session: WasmSession, index: number): number;
}

/** A page's or a slide's number, as a render tool takes it. */
export const pageNumber = (what: string) => z.int().min(1).describe(`The number of the ${what}, counting from 1.`);

/** A rect on a page, as a render tool takes and gives it. */
export const rect = (unit: string) =>
    z
        .object({
            x: z.number().describe("How far its left edge is from the page's."),
            y: z.number().describe("How far its top edge is from the page's."),
            width: z.number().positive(),
            height: z.number().positive(),
        })
        .describe(`In ${unit}, from the top left corner of the page as it shows, turned as it's turned.`);

/** A rect, as {@link rect} reads it. */
export type RectGiven = z.output<ReturnType<typeof rect>>;

/** What render_rect gives back, its rect and scale in `unit`. */
export const rectOutput = (unit: string) => ({
    rect: rect(unit).describe(
        `What's rendered, in ${unit} from the page's top left corner: the rect asked for, cut to the page.`,
    ),
    scale: z
        .number()
        .describe(
            `The picture's pixels to one of the page's ${unit}: a place on the picture is \`rect\`'s corner plus ` +
                "its pixels over this.",
        ),
    image: pngOutput,
    substitutions: substitutionsOutput,
});

/** The whole pages a call renders, and where to go on. */
export interface PagesRendered {
    pages: { n: number; image: z.output<typeof pngOutput> }[];
    next?: number;
    substitutions?: z.output<typeof substitutionsOutput>;
}

/**
 * Pages `from` to `to` of `paged`, all of them by default and {@link LIMIT}
 * at most, rendered whole, `size` on their long side, once the fonts and
 * pictures they ask for are in; and the next page to render where it stopped
 * short of `to`.
 */
export async function pagesRendered(
    session: WasmSession,
    paged: Paged,
    { from, to, size: asked }: { from: number; to?: number | undefined; size: keyof typeof SIZES },
    context: ToolContext,
): Promise<PagesRendered> {
    // The last it may render, by number; and, where that doesn't say how many
    // there are, the page after it laid out too, which says whether there's
    // more.
    const stop = Math.min(to ?? Infinity, from + LIMIT - 1);
    const count = await settled(context, () => {
        const known = paged.layOut(session, from - 1, stop - 1);
        return known === undefined && stop < (to ?? Infinity) ? paged.layOut(session, from - 1, stop) : known;
    });
    const last = Math.min(stop, count ?? Infinity);
    const pages = [];
    for (let n = from; n <= last; n++) {
        const own = paged.pixels?.(session, n - 1) ?? Infinity;
        pages.push({ n, image: pagePicture(session, paged.plane(session), n - 1, Math.min(SIZES[asked], own)) });
    }
    const more = last < Math.min(to ?? Infinity, count ?? Infinity);
    return { pages, ...(more ? { next: last + 1 } : {}), ...substitutionsOf(session) };
}

/** Page `index` of `plane` rendered whole, as it shows, turned as it's turned, `long` pixels on its long side. */
export function pagePicture(session: WasmSession, plane: number, index: number, long: number) {
    const { width, height } = session.pageDisplaySize(plane, index);
    const scale = long / Math.max(width, height);
    return png(session.exportPageToBytes(plane, index, { png: { scale } }));
}

/**
 * `asked`, a rect on page `n` of `paged` as it shows, in the page's points,
 * or in its pixels for a page that has them: cut to the page and rendered to
 * fill {@link RECT} pixels on its long side, up to {@link MOST_SCALE} to a
 * point, or to a pixel of its own, once the fonts and pictures it asks for
 * are in. Rejects with `no_page`, or `missing` where given, for a page there
 * isn't, and with `bad_rect` for a rect off the page; `what` is what a page
 * is called, and `whole` what they're pages of.
 */
export async function rectRendered(
    session: WasmSession,
    paged: Paged,
    n: number,
    asked: RectGiven,
    context: ToolContext,
    {
        what = "page",
        whole = "document",
        missing = "no_page",
    }: { what?: string; whole?: string; missing?: string } = {},
) {
    const index = n - 1;
    const count = await settled(context, () => paged.layOut(session, index, index));
    if (count !== undefined && n > count) {
        // An image's page is called the image, but counted as one of its pages.
        const counted = what === whole ? "page" : what;
        throw new ToolError(missing, `The ${whole} has ${count} ${counted}${count === 1 ? "" : "s"}, not ${n}.`);
    }
    const page = session.pageDisplaySize(paged.plane(session), index);
    // A point to the rect's unit: a page's pixel, or a point.
    const own = paged.pixels?.(session, index);
    const unit = own === undefined ? 1 : Math.max(page.width, page.height) / own;
    const [x0, y0] = [Math.max(0, asked.x * unit), Math.max(0, asked.y * unit)];
    const [x1, y1] = [
        Math.min(page.width, (asked.x + asked.width) * unit),
        Math.min(page.height, (asked.y + asked.height) * unit),
    ];
    if (x1 - x0 <= 0 || y1 - y0 <= 0) {
        const [across, down] = [page.width / unit, page.height / unit].map((side) => round(side));
        throw new ToolError(
            "bad_rect",
            `The rect isn't on the ${what}, which is ${across} by ${down}: give one that overlaps it, from its top ` +
                "left corner, across and down.",
        );
    }
    return {
        ...pictureOf(session, paged.plane(session), index, { x0, y0, x1, y1 }, unit),
        ...substitutionsOf(session),
    };
}

/**
 * `bbox`, a rect on page `index` of `plane` as it shows, in its points,
 * rendered to fill {@link RECT} pixels on its long side, up to
 * {@link MOST_SCALE} to a point, or to one of the page's own pixels, `unit`
 * points each: the picture, and the rect and scale it's at in the page's
 * unit.
 */
function pictureOf(session: WasmSession, plane: number, index: number, bbox: Rect, unit = 1) {
    const { x0, y0, x1, y1 } = bbox;
    const scale = Math.min(RECT / Math.max(x1 - x0, y1 - y0), MOST_SCALE / unit);
    const image = png(session.exportPageRectToBytes(plane, index, { png: { scale } }, bbox));
    return {
        rect: {
            x: round(x0 / unit),
            y: round(y0 / unit),
            width: round((x1 - x0) / unit),
            height: round((y1 - y0) / unit),
        },
        scale: round(scale * unit, 1000),
        image,
    };
}

/**
 * The points of what's around an element its picture shows on each side, a
 * sixth of an inch: its neighbors' near edges, to see it in place.
 */
export const MARGIN = 12;

/** What an element's picture gives: the rect of its page it shows, its scale and the picture. */
export const elementOutput = (unit: string) => {
    const { scale, image } = rectOutput(unit);
    return {
        rect: rect(unit).describe(
            `What's rendered, in ${unit} from the page's top left corner: what it paints, with ${MARGIN} points ` +
                "around it, cut to the page.",
        ),
        scale,
        image,
    };
};

/**
 * `ink`, what an element paints on page `n` of `paged`, in its points, with
 * {@link MARGIN} around it, cut to the page, rendered as {@link pictureOf}
 * renders a rect. Undefined for an element off the page.
 */
export function elementPicture(session: WasmSession, paged: Paged, n: number, ink: Rect) {
    const index = n - 1;
    const page = session.pageDisplaySize(paged.plane(session), index);
    const bbox = {
        x0: Math.max(0, ink.x0 - MARGIN),
        y0: Math.max(0, ink.y0 - MARGIN),
        x1: Math.min(page.width, ink.x1 + MARGIN),
        y1: Math.min(page.height, ink.y1 + MARGIN),
    };
    if (bbox.x1 <= bbox.x0 || bbox.y1 <= bbox.y0) return undefined;
    return pictureOf(session, paged.plane(session), index, bbox);
}

/**
 * Where a text shows on one of its pages, as render_text renders it: the
 * page, a rect on it, and where the page's stretch of the text starts.
 */
export interface PageArea {
    readonly n: number;
    readonly rect: Rect;
    readonly from?: number | undefined;
}

/** `{ [key]: value }`, its key's own type kept: a field a doc type names, such as its pages' `slides`. */
export function keyed<Key extends string, Value>(key: Key, value: Value): { [K in Key]: Value } {
    return { [key]: value } as { [K in Key]: Value };
}

/**
 * Where a shape paints, as render_shapes renders it: its id, and its slide or
 * page and a rect on it where it shows.
 */
export interface ShapeArea {
    readonly id: string;
    readonly n?: number;
    readonly rect?: Rect;
}

/**
 * Where the blocks of `story` from the one `start` is in to the one `end`
 * is in show, as `laid` lays them out, on each page the text between them
 * shows on, as {@link LaidOutText.areas} has them.
 */
export function textAreas<Tag>(
    story: TextStory,
    laid: LaidOutText<Tag>,
    { start, end }: { start: number; end: number },
): Area<Tag>[] {
    const blocks = blocksOf(story);
    const through = blocks
        .slice(indexAt(blocks, start), indexAt(blocks, end) + 1)
        .map(({ block, start: from, end: to }) => ({
            start: from.offset,
            // A paragraph through its mark, which an empty one's line holds; a table its one place.
            end: to.offset + ("table" in block ? 0 : 1),
        }));
    return laid.areas(start, end, through);
}

/** `n` to a tenth, or to `per` parts of one. */
function round(n: number, per = 10): number {
    return Math.round(n * per) / per;
}

/**
 * render_rect's description, for a page called `what`, its rect in `unit`,
 * whose boxes `boxes` gives.
 */
export function rectAbout(what: string, unit: string, boxes: string): string {
    return (
        `Renders a rect of a ${what} as a picture, ${RECT} pixels on its long side, to see a part closer than ` +
        `the whole ${what} shows it: small text, where two things meet, a margin, a scan's small print. The rect is ` +
        `in ${unit} from the ${what}'s top left corner as it shows, ${boxes}, or two boxes together. It zooms in ` +
        `up to ${MOST_SCALE} pixels to a point, past which there's nothing more to make out. It gives back the ` +
        `rect it rendered, cut to the ${what}, and its scale, so a place on the picture is a place on the ` +
        `${what}. It waits for the fonts and pictures the ${what} asks for, and says which fonts aren't here.`
    );
}
