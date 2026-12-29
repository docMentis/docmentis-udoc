import type {
    ShapeGraphicFrameLocks,
    TextDrawing,
    TextDrawingPlacement,
    TextDrawingWrapDistance,
    TextFloatingHorizontalAlignment,
    TextFloatingHorizontalOrigin,
    TextFloatingPlacement,
    TextFloatingVerticalAlignment,
    TextFloatingVerticalOrigin,
    TextFloatingWrap,
    TextFloatingWrapSide,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { round } from "../../box.ts";
import { shapePropertiesRead } from "../../read-properties.ts";

/** What a floating drawing's position across the page is measured from: Word's `relativeFrom`s. */
const HORIZONTAL_ORIGINS = [
    "column",
    "margin",
    "page",
    "character",
    "leftMargin",
    "rightMargin",
    "insideMargin",
    "outsideMargin",
] as const satisfies readonly TextFloatingHorizontalOrigin[];

/** What its position down the page is measured from. */
const VERTICAL_ORIGINS = [
    "paragraph",
    "margin",
    "page",
    "line",
    "topMargin",
    "bottomMargin",
    "insideMargin",
    "outsideMargin",
] as const satisfies readonly TextFloatingVerticalOrigin[];

const HORIZONTAL_ALIGNS = ["left", "right", "center", "inside", "outside"] as const satisfies readonly Exclude<
    TextFloatingHorizontalAlignment,
    object
>[];
const VERTICAL_ALIGNS = ["top", "bottom", "center", "inside", "outside"] as const satisfies readonly Exclude<
    TextFloatingVerticalAlignment,
    object
>[];

/** How the text wraps around a floating drawing, by name. */
export const WRAPS = ["none", "square", "tight", "through", "topAndBottom"] as const;

/** Which of its sides the text wraps on. */
const SIDES = ["bothSides", "left", "right", "largest"] as const satisfies readonly TextFloatingWrapSide[];

/** The edits a drawing refuses, by the name the file gives each. */
export const LOCKS = [
    "noChangeAspect",
    "noMove",
    "noResize",
    "noSelect",
    "noGroup",
    "noDrilldown",
] as const satisfies readonly (keyof ShapeGraphicFrameLocks)[];

/** The farthest Word places a drawing from what it's measured from, either way, in points: 22 inches. */
const REACH = 1584;

/** One axis of a floating drawing's position: what it's measured from, and an alignment or an offset there. */
function axis<Origin extends string, Align extends string>(
    origins: readonly [Origin, ...Origin[]],
    aligns: readonly [Align, ...Align[]],
    said: { from: string; align: string; offset: string },
) {
    return z
        .strictObject({
            from: z.enum(origins).describe(said.from),
            align: z.enum(aligns).optional().describe(said.align),
            offset: z.number().min(-REACH).max(REACH).optional().describe(said.offset),
        })
        .refine((given) => (given.align === undefined) !== (given.offset === undefined), {
            message: "Give one of `align` and `offset`.",
        });
}

const horizontal = axis(HORIZONTAL_ORIGINS, HORIZONTAL_ALIGNS, {
    from:
        "What it's measured from: `column`, the text column its paragraph is in; `margin`, between the page's " +
        "margins; `page`; `character`, the one it's anchored at; `leftMargin`, `rightMargin`, `insideMargin` or " +
        "`outsideMargin`, the margin's strip.",
    align: "Where it stands in that: `left`, `right`, `center`, or `inside` or `outside` on facing pages.",
    offset: "Or how far its left edge stands right of that's, in points: less than 0 for left of it.",
});

const vertical = axis(VERTICAL_ORIGINS, VERTICAL_ALIGNS, {
    from:
        "What it's measured from: `paragraph`, the one it's anchored in; `line`, its anchor's; `margin`, between " +
        "the page's margins; `page`; `topMargin`, `bottomMargin`, `insideMargin` or `outsideMargin`, the " +
        "margin's strip.",
    align: "Where it stands in that: `top`, `bottom`, `center`, or `inside` or `outside` on facing pages.",
    offset: "Or how far its top edge stands below that's, in points: less than 0 for above it.",
});

/** A floating drawing's placement, as read and as set_drawing_placement takes it: each field, every one optional there. */
export const floatingPlacement = z.strictObject({
    horizontal: horizontal.optional().describe("Where it stands across the page."),
    vertical: vertical.optional().describe("Where it stands down the page."),
    position: z
        .strictObject({ x: z.number(), y: z.number() })
        .optional()
        .describe(
            "A point on its page its top-left stands at, in points from the page's, which `horizontal` and " +
                "`vertical` then don't decide. Rare: absent where they do.",
        ),
    wrap: z
        .enum(WRAPS)
        .optional()
        .describe(
            "How its text wraps around it: `none`, in front of or behind the text, `square` around its box, " +
                "`tight` or `through` around its outline, `topAndBottom` above and below it.",
        ),
    side: z
        .enum(SIDES)
        .optional()
        .describe(
            "For a `square`, `tight` or `through` wrap, the sides the text runs on: `bothSides`, `left`, `right`, " +
                "or `largest`, whichever has more room.",
        ),
    behindText: z.boolean().optional().describe("Whether it stands behind the text, not in front."),
    zOrder: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe("Where it stacks among the page's floating drawings: one with a higher one stands in front."),
    locked: z.boolean().optional().describe("Whether its anchor stays in its paragraph, as Word's Lock Anchor does."),
    allowOverlap: z
        .boolean()
        .optional()
        .describe(
            "Whether it may overlap another float its text wraps around. Where either of two may not, the later one " +
                "in the text moves off the other.",
        ),
    layoutInCell: z.boolean().optional().describe("In a table cell, whether it's placed in the cell, not on the page."),
});

export type FloatingPlacementGiven = z.output<typeof floatingPlacement>;

/** How far a drawing's text keeps clear of it on each side, as read and as set_drawing_wrap_distance takes it. */
export const WRAP_DISTANCE = {
    top: "Above it, in points.",
    bottom: "Below it.",
    left: "Left of it.",
    right: "Right of it.",
} as const satisfies Record<keyof TextDrawingWrapDistance, string>;

/** The fields a drawing in a Word document adds to read_shape_properties' read of it. */
export const drawingSettingsFields = {
    placement: z
        .union([z.literal("inline"), z.literal("rule"), floatingPlacement])
        .optional()
        .describe(
            "For a drawing in a Word document, how it stands in the text, as set_drawing_placement takes it: `inline`, in " +
                "its line as a character; a floating one's placement on its page; or `rule`, a horizontal line " +
                "across its column. Each of a floating one's flags is there where it's on.",
        ),
    wrapDistance: z
        .object(
            Object.fromEntries(Object.keys(WRAP_DISTANCE).map((side) => [side, z.number()])) as Record<
                keyof TextDrawingWrapDistance,
                z.ZodNumber
            >,
        )
        .optional()
        .describe(
            "For a drawing in a Word document, how far a floating one's text keeps clear of it on each side, in " +
                "points, as set_drawing_wrap_distance takes it.",
        ),
    locks: z
        .array(z.enum(LOCKS))
        .optional()
        .describe(
            "For a drawing in a Word document, the edits it refuses, as set_drawing_locks takes them: `noChangeAspect`, " +
                "its proportions kept as it's resized; `noMove`, `noResize`, `noSelect`, `noGroup`, `noDrilldown`, " +
                "its shapes not selected into. Absent where it refuses none.",
        ),
};

/** A drawing in a Word document, read for its properties: as every shape is, and its own settings. */
export const drawingPropertiesRead = shapePropertiesRead.extend(drawingSettingsFields);

export type DrawingPropertiesRead = z.output<typeof drawingPropertiesRead>;

/** `drawing`'s own settings, as `drawingSettingsFields` read them. */
export function drawingSettingsOf(drawing: TextDrawing): z.output<z.ZodObject<typeof drawingSettingsFields>> {
    const distance = drawing.distance ?? { top: 0, bottom: 0, left: 0, right: 0 };
    const locks = LOCKS.filter((lock) => drawing.locks?.[lock] === true);
    return {
        placement: placementRead(drawing.placement),
        wrapDistance: {
            top: round(distance.top),
            bottom: round(distance.bottom),
            left: round(distance.left),
            right: round(distance.right),
        },
        ...(locks.length > 0 ? { locks } : {}),
    };
}

/** `placement`, a drawing's, as read. */
function placementRead(placement: TextDrawingPlacement | undefined): "inline" | "rule" | FloatingPlacementGiven {
    if (placement === undefined || placement === "inline") return "inline";
    if ("rule" in placement) return "rule";
    const floating = placement.floating;
    const wrap = floating.wrap ?? "none";
    const side = typeof wrap === "object" ? Object.values(wrap)[0]!.side : undefined;
    return {
        horizontal: axisRead(floating.horizontal ?? { relativeTo: "column", alignment: { absolute: 0 } }),
        vertical: axisRead(floating.vertical ?? { relativeTo: "paragraph", alignment: { absolute: 0 } }),
        ...(floating.simplePosition
            ? { position: { x: round(floating.simplePosition.x), y: round(floating.simplePosition.y) } }
            : {}),
        wrap: typeof wrap === "string" ? wrap : (Object.keys(wrap)[0] as (typeof WRAPS)[number]),
        ...(side !== undefined ? { side } : {}),
        ...(floating.behindDocument ? { behindText: true } : {}),
        ...(floating.zOrder !== undefined ? { zOrder: floating.zOrder } : {}),
        ...(floating.locked ? { locked: true } : {}),
        ...(floating.allowOverlap ? { allowOverlap: true } : {}),
        ...(floating.layoutInCell ? { layoutInCell: true } : {}),
    } as FloatingPlacementGiven;
}

/** One axis of a floating drawing's position, as read. */
function axisRead<Origin extends string, Align extends string>({
    relativeTo,
    alignment,
}: {
    relativeTo: Origin;
    alignment: Align | { absolute: number };
}): { from: Origin; align?: Align; offset?: number } {
    return typeof alignment === "object"
        ? { from: relativeTo, offset: round(alignment.absolute) }
        : { from: relativeTo, align: alignment };
}

/**
 * The floating placement `given` makes of `was`, a drawing's: each field
 * given, the rest as `was` has them.
 */
export function floatingOf(
    given: FloatingPlacementGiven,
    was: TextFloatingPlacement | undefined,
): TextFloatingPlacement {
    const placement: TextFloatingPlacement = { ...(was ?? {}) };
    if (given.horizontal) placement.horizontal = axisOf(given.horizontal);
    if (given.vertical) placement.vertical = axisOf(given.vertical);
    // A position given on an axis is the one in force: a flat point would override it.
    if (given.horizontal || given.vertical) delete placement.simplePosition;
    if (given.position) placement.simplePosition = given.position;
    if (given.wrap !== undefined || given.side !== undefined) placement.wrap = wrapOf(given, placement.wrap);
    if (given.behindText !== undefined) placement.behindDocument = given.behindText;
    if (given.zOrder !== undefined) placement.zOrder = given.zOrder;
    if (given.locked !== undefined) placement.locked = given.locked;
    if (given.allowOverlap !== undefined) placement.allowOverlap = given.allowOverlap;
    if (given.layoutInCell !== undefined) placement.layoutInCell = given.layoutInCell;
    return placement;
}

/** One axis given, as the engine takes it. */
function axisOf<Origin extends string, Align extends string>(given: {
    from: Origin;
    align?: Align | undefined;
    offset?: number | undefined;
}): { relativeTo: Origin; alignment: Align | { absolute: number } } {
    return { relativeTo: given.from, alignment: given.align ?? { absolute: given.offset ?? 0 } };
}

/**
 * The wrap `given` makes of `was`: its kind, else `was`'s, on its side, else
 * `was`'s, else both; a tight or through one around the outline `was` has,
 * else around its box, as one with no points of its own is.
 */
function wrapOf(given: FloatingPlacementGiven, was: TextFloatingWrap | undefined): TextFloatingWrap {
    const before = was ?? "none";
    const kind =
        given.wrap ?? (typeof before === "string" ? before : (Object.keys(before)[0] as (typeof WRAPS)[number]));
    const wasSide = typeof before === "object" ? Object.values(before)[0]!.side : undefined;
    const side = given.side ?? wasSide ?? "bothSides";
    const polygon = (typeof before === "object" && "tight" in before && before.tight.polygon) ||
        (typeof before === "object" && "through" in before && before.through.polygon) || { vertices: [] };
    switch (kind) {
        case "none":
        case "topAndBottom":
            return kind;
        case "square":
            return { square: { side } };
        case "tight":
            return { tight: { side, polygon } };
        case "through":
            return { through: { side, polygon } };
    }
}
