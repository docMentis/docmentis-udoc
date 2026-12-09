import type { ShapeNode, ShapeNonVisualProperties, ShapeTree } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { source, sourcedText } from "../../address.ts";
import { anyShape, kindOf, SHAPE_KINDS, type ShapeKind, shapesOf } from "../../shapes.ts";
import { sourceUri } from "../../source.ts";
import { type CellRead, tableCells } from "../../table.ts";
import { storyText } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { type Box, type Place, placer } from "./place.ts";
import { layoutNames, slideHead } from "./slides.ts";

/** The most characters of slides one call gives back, as JSON: some 15,000 tokens. */
const LIMIT = 60_000;

/** A shape as read: what it is, where it stands and what it says. */
export interface ShapeRead extends Partial<Box> {
    id: string;
    name: string;
    kind: ShapeKind;
    placeholder?: string;
    hidden?: true;
    text?: string;
    source?: string;
    table?: CellRead[][];
    alt?: string;
    shapes?: ShapeRead[];
}

const shape = z.object({
    id: z.string().describe("Its id."),
    name: z.string().describe("Its name, such as `Title 1`. Empty for a shape without one."),
    kind: z
        .enum(SHAPE_KINDS)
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
    source: source.optional().describe("Where its text is. Absent for one without text."),
    table: z
        .array(z.array(sourcedText("Its text, a line per paragraph.")))
        .optional()
        .describe("A table's cells, row by row, each with its text and where it is."),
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
        "reading a large presentation whole takes a while: get_structure and find_text find the slides you need. " +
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
                notes: sourcedText("Their text, a line per paragraph.")
                    .extend({
                        shape: z
                            .string()
                            .optional()
                            .describe(
                                "The id of the shape their text is in: `at` `[{ notes }, { shape }]` reaches it. " +
                                    "Absent where more than one says anything.",
                            ),
                    })
                    .optional()
                    .describe("Its speaker notes. Absent for a slide without any."),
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
            const notes = notesOf(model.shapeTree({ notes: id }).dump(), n);
            const slide = {
                ...slideHead(session, id, n, layouts),
                shapes:
                    tree && "group" in tree.root ? tree.root.group.children.map((node) => read(node, place, n)) : [],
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

/**
 * `node`, on slide `slide`, read: what it is, where `place` puts it, what it
 * says and where that is, and a group's shapes.
 */
function read(node: ShapeNode, place: Place, slide: number): ShapeRead {
    const { id, nonVisual, textBody, graphic } = anyShape(node);
    const shape = head(id, nonVisual, kindOf(node), place);
    if ("group" in node) return { ...shape, shapes: node.group.children.map((child) => read(child, place, slide)) };
    if (graphic && "table" in graphic) return { ...shape, table: tableCells(graphic.table, storyText, { slide }) };
    const story = textBody?.story;
    const text = story ? storyText(story) : "";
    return story && text.trim() ? { ...shape, text, source: sourceUri({ story: story.id, slide }) } : shape;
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
 * Slide `slide`'s speaker notes, read: the text of its notes' body
 * placeholders, and where it is: the shape and the story of the one that says
 * anything, or only the slide where more than one does. None where none does.
 */
function notesOf(tree: ShapeTree | undefined, slide: number): (Required<CellRead> & { shape?: string }) | undefined {
    const bodies = [];
    for (const { id, nonVisual, textBody } of tree ? shapesOf(tree) : []) {
        if (nonVisual.placeholder?.kind === "body" && textBody) bodies.push({ id, story: textBody.story });
    }
    const text = bodies
        .map(({ story }) => storyText(story))
        .join("\n")
        .trim();
    if (!text) return undefined;
    const saying = bodies.filter(({ story }) => storyText(story).trim());
    const [one] = saying.length === 1 ? saying : [];
    return {
        text,
        source: sourceUri({ story: one?.story.id, slide, notes: true }),
        ...(one ? { shape: one.id } : {}),
    };
}
