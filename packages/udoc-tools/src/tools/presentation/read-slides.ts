import type {
    Affine,
    Rect,
    ShapeGraphicData,
    ShapeNode,
    ShapeNonVisualProperties,
    ShapeTree,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { shapesOf } from "../../shapes.ts";
import { tableText } from "../../table.ts";
import { storyText } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { layoutNames, slideHead } from "./slides.ts";

/** The most characters of slides one call gives back, as JSON: some 15,000 tokens. */
const LIMIT = 60_000;

/** The plane of a presentation's slides: a page per slide, in slide order. */
const SLIDES = 0;

const kinds = [
    "shape",
    "picture",
    "media",
    "table",
    "chart",
    "diagram",
    "object",
    "model",
    "group",
    "connector",
    "other",
] as const;

/** Where a shape stands on its slide, in points: its box as it would stand unturned, and how far it's turned. */
interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
    rotation?: number;
}

/** A shape as read: what it is, where it stands and what it says. */
export interface ShapeRead extends Partial<Box> {
    id: string;
    name: string;
    kind: (typeof kinds)[number];
    placeholder?: string;
    hidden?: true;
    text?: string;
    table?: string[][];
    alt?: string;
    shapes?: ShapeRead[];
}

const shape = z.object({
    id: z.string().describe("Its id."),
    name: z.string().describe("Its name, such as `Title 1`. Empty for a shape without one."),
    kind: z
        .enum(kinds)
        .describe(
            "What it is: `shape` for a text box, a placeholder or a drawn shape; `media` for a video or a sound; " +
                "`diagram` for a SmartArt graphic; `object` for an embedded one; `model` for a 3D model.",
        ),
    placeholder: z
        .string()
        .optional()
        .describe(
            "The placeholder it fills, such as `title`, `body` or `slideNumber`. Absent for one that fills none.",
        ),
    hidden: z.literal(true).optional().describe("Present for a shape hidden on the slide."),
    x: z
        .number()
        .optional()
        .describe(
            "How far its left edge is from the slide's, in points, as it would stand unturned. Absent, with `y`, " +
                "`width` and `height`, for a hidden shape, and one with nowhere to stand: a placeholder its slide " +
                "layout has no place for, or a shape without a position.",
        ),
    y: z
        .number()
        .optional()
        .describe("How far its top edge is from the slide's, in points, as it would stand unturned."),
    width: z.number().optional().describe("Its width, in points."),
    height: z.number().optional().describe("Its height, in points."),
    rotation: z
        .number()
        .optional()
        .describe("How far it's turned clockwise about its center, in degrees. Absent for one that isn't."),
    text: z.string().optional().describe("Its text, a line per paragraph. Absent for one without text."),
    table: z.array(z.array(z.string())).optional().describe("A table's cells' text, row by row."),
    alt: z.string().optional().describe("Its alternative text, which describes a picture to who can't see it."),
    get shapes(): z.ZodOptional<z.ZodArray<z.ZodType<ShapeRead>>> {
        return z
            .array(shape as z.ZodType<ShapeRead>)
            .optional()
            .describe("A group's shapes, back to front.");
    },
});

/** What slides hold: their shapes, back to front, and their speaker notes. */
export const presentationReadSlides = defineTool({
    name: "read_slides",
    description:
        "Reads the content of slides `from` to `to`, all of them by default: each slide's shapes in stacking " +
        "order, back to front, each with its id, name and kind, the placeholder it fills, its position, size and " +
        "rotation on the slide, its text, a table's cells, a picture's alternative text and a group's shapes; and " +
        "the slide's speaker notes. Positions are in points from the slide's upper left, a group's shapes' too, " +
        "and `slideSize` gives the slide's size. It doesn't say how shapes look. On a large presentation it stops " +
        "short to keep its answer short, and `next` says where to go on. It lays out each slide it gives, so " +
        "reading a large presentation whole takes a while: list_slides and find_text find the slides you need. " +
        "Others may be editing as you read, which can change what a slide holds, and its number, but never its id.",
    input: z.strictObject({
        from: z.int().min(1).default(1).describe("The number of the first slide to read."),
        to: z.int().min(1).optional().describe("The number of the last slide to read. Absent for the last of all."),
    }),
    output: z.object({
        slideSize: z
            .object({ width: z.number(), height: z.number() })
            .optional()
            .describe("Every slide's size, in points, 72 to the inch. Absent where the file gives none."),
        slides: z.array(
            z.object({
                n: z.int().min(1).describe("Its number, counting from 1, as people see it."),
                id: z.string().describe("Its id, which stays the same as slides are added, moved and deleted."),
                layout: z
                    .string()
                    .optional()
                    .describe("The name of the slide layout it's built on, such as `Title and Content`."),
                hidden: z.literal(true).optional().describe("Present for a slide the slide show skips."),
                shapes: z.array(shape).describe("Its shapes, back to front."),
                notes: z.string().optional().describe("Its speaker notes. Absent for a slide without any."),
            }),
        ),
        next: z
            .int()
            .min(1)
            .optional()
            .describe(
                "The number of the next slide to read, where this stopped short of `to` to keep its answer " +
                    "short: read again from it. Absent where it read through `to`.",
            ),
    }),
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session, { from, to }) => {
        const { model } = session.presentation;
        const ids = model.root.slideIds();
        const last = Math.min(to ?? ids.length, ids.length);
        const slideSize = model.root.slideSize();
        const sized =
            slideSize !== undefined ? { slideSize: { width: slideSize.width, height: slideSize.height } } : {};
        const layouts = layoutNames(session);
        const slides = [];
        let size = 0;
        for (let n = from; n <= last; n++) {
            const id = ids[n - 1]!;
            const tree = model.shapeTree({ slide: id }).dump();
            const place = placer(session, n);
            const notes = notesOf(model.shapeTree({ notes: id }).dump());
            const slide = {
                ...slideHead(session, id, n, layouts),
                shapes: tree && "group" in tree.root ? tree.root.group.children.map((node) => read(node, place)) : [],
                ...(notes ? { notes } : {}),
            };
            size += JSON.stringify(slide).length;
            // Always at least one slide, however much it holds.
            if (size > LIMIT && slides.length > 0) return { ...sized, slides, next: n };
            slides.push(slide);
        }
        return { ...sized, slides };
    },
});

/** Where a shape stands, by its id: undefined for one with nowhere to stand. */
type Place = (id: string) => Box | undefined;

/** `node`, read: what it is, where `place` puts it, what it says, and a group's shapes. */
function read(node: ShapeNode, place: Place): ShapeRead {
    if ("group" in node) {
        const { id, nonVisual, children } = node.group;
        return { ...head(id, nonVisual, "group", place), shapes: children.map((child) => read(child, place)) };
    }
    if ("shape" in node) {
        const { id, nonVisual, textBody } = node.shape;
        const text = textBody ? storyText(textBody.story) : "";
        return { ...head(id, nonVisual, "shape", place), ...(text.trim() ? { text } : {}) };
    }
    if ("picture" in node) {
        const { id, nonVisual } = node.picture;
        return head(id, nonVisual, nonVisual.media ? "media" : "picture", place);
    }
    if ("connector" in node) return head(node.connector.id, node.connector.nonVisual, "connector", place);
    const { id, nonVisual, graphic } = node.graphicFrame;
    if ("table" in graphic) return { ...head(id, nonVisual, "table", place), table: tableText(graphic.table) };
    return head(id, nonVisual, graphicKind(graphic), place);
}

/**
 * What every shape says of itself: its id, name, kind, the placeholder it
 * fills, whether it's hidden, where `place` puts it, its alt text.
 */
function head(id: string, nonVisual: ShapeNonVisualProperties, kind: ShapeRead["kind"], place: Place): ShapeRead {
    const alt = nonVisual.description?.trim();
    return {
        id,
        name: nonVisual.name,
        kind,
        ...(nonVisual.placeholder ? { placeholder: nonVisual.placeholder.kind } : {}),
        ...(nonVisual.hidden ? { hidden: true as const } : {}),
        ...(nonVisual.hidden ? {} : place(id)),
        ...(alt ? { alt } : {}),
    };
}

/**
 * Where each shape on slide `n` stands, the slide laid out where it isn't
 * current. Nowhere on a slide that fails to lay out, which still reads.
 */
function placer(session: WasmSession, n: number): Place {
    const { layout } = session.presentation;
    try {
        layout.plane(SLIDES).update({ pages: { start: n - 1, limit: n - 1 } });
    } catch {
        return () => undefined;
    }
    return (id) => {
        const placement = layout
            .plane(SLIDES)
            .page(n - 1)
            .nodePlacement(id);
        return placement && boxOf(...placement);
    };
}

/**
 * `bounds`, lifted onto the slide by `transform`, as a presentation gives a
 * shape's box: where it would stand unturned, its size, and how far it's
 * turned clockwise about its center. A mirrored shape reads as one turned the
 * other way up, as it looks.
 */
function boxOf(bounds: Rect, transform: Affine): Box {
    const at = (x: number, y: number) => ({
        x: transform.scaleX * x + transform.skewX * y + transform.translateX,
        y: transform.skewY * x + transform.scaleY * y + transform.translateY,
    });
    // Its upper left, upper right and lower left corners.
    const [a, b, d] = [at(bounds.x0, bounds.y0), at(bounds.x1, bounds.y0), at(bounds.x0, bounds.y1)];
    const width = Math.hypot(b.x - a.x, b.y - a.y);
    const height = Math.hypot(d.x - a.x, d.y - a.y);
    // The middle of a diagonal is the middle of the box.
    const [x, y] = [(b.x + d.x) / 2 - width / 2, (b.y + d.y) / 2 - height / 2];
    // Its left edge runs down when it's unturned, mirrored left to right or
    // not; a box without one, a level line's, turns as its top edge does.
    const degrees =
        height > 0
            ? (Math.atan2(d.y - a.y, d.x - a.x) * 180) / Math.PI - 90
            : (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    // Rounded after it's brought into a turn, so 359.96° reads as none.
    const rotation = round(((degrees % 360) + 360) % 360) % 360;
    return {
        x: round(x),
        y: round(y),
        width: round(width),
        height: round(height),
        ...(rotation ? { rotation } : {}),
    };
}

/** `value` to a tenth, closer than anyone places a shape by hand. */
function round(value: number): number {
    return Math.round(value * 10) / 10 || 0;
}

/** What a graphic frame holds, other than a table. */
function graphicKind(graphic: ShapeGraphicData): ShapeRead["kind"] {
    if ("chart" in graphic || "chartEx" in graphic) return "chart";
    if ("diagram" in graphic) return "diagram";
    if ("oleObject" in graphic) return "object";
    if ("model3d" in graphic) return "model";
    return "other";
}

/** A slide's speaker notes: the text of its notes' body placeholders. */
function notesOf(tree: ShapeTree | undefined): string {
    const texts = [];
    for (const { nonVisual, textBody } of tree ? shapesOf(tree) : []) {
        if (nonVisual.placeholder?.kind === "body" && textBody) texts.push(storyText(textBody.story));
    }
    return texts.join("\n").trim();
}
