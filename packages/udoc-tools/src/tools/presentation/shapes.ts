import type { ShapeGroup, ShapeNode, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital } from "../../address.ts";
import { execute } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { findShape } from "../../shapes.ts";
import type { SlideStep } from "../../steps.ts";
import { NO_TRACKING } from "../../track.ts";
import type { OfficeShapes, ShapesAt } from "../drawing/shape/office.ts";
import { type SlideShapesPath, slideShapesPath, treeAt } from "./address.ts";
import { type ShapePropertiesRead, shapePropertiesRead } from "../../read-properties.ts";
import { presentationSlides } from "./place.ts";
import {
    type ShapeRead,
    slideShape,
    slideShapesAreas,
    slideShapesPropertiesRead,
    slideShapesRead,
} from "./read-slides.ts";
import { slideNamed } from "./slides.ts";

/**
 * The shape `id` on slide `slide`, with the groups it's in, outermost first:
 * the slide's shape tree's root, then any it's in on the slide. Rejects with a
 * `no_slide` `ToolError` for a slide there isn't, and a `no_shape` one for a
 * shape it hasn't.
 */
export function shapeOn(session: WasmSession, slide: string, id: string): { node: ShapeNode; groups: ShapeGroup[] } {
    slideNamed(session, slide);
    const tree = session.presentation.model.shapeTree({ slide }).dump();
    const found = tree && "group" in tree.root ? findShape(tree.root.group, id) : undefined;
    if (!found) throw new ToolError("no_shape", `Slide ${slide} has no shape with the id ${id}.`);
    return found;
}

/** A slide's size where its deck gives none: PowerPoint's 16:9, in points. */
const DEFAULT_SLIDE_SIZE = { width: 960, height: 540 };

/** How big the deck's slides are, in points: its own size, or PowerPoint's 16:9 where it gives none. */
export function slideSizeOf(session: WasmSession): { width: number; height: number } {
    const size = session.presentation.model.root.slideSize();
    return size ? { width: size.width, height: size.height } : DEFAULT_SLIDE_SIZE;
}

/**
 * Puts `node` on the slide `step` names, on top of its shapes, as the editor's
 * Insert puts a shape, a text box or a table. Rejects with a `no_slide`
 * `ToolError` for a slide there isn't.
 */
export function insertOnTop(session: WasmSession, step: SlideStep, node: ShapeNode): void {
    const tree = treeAt(session, step);
    const root = tree.tree?.root;
    const index = root && "group" in root ? root.group.children.length : 0;
    execute(session, tree.edit({ insertShapes: { parent: null, index, nodes: [node] } }));
}

/** Where shapes are in a presentation: the slide they're on, or its speaker notes, and their ids. */
const address = {
    at: slideShapesPath,
    shapes: z.array(z.string()).min(1).describe("The shapes' ids, as read_slides gives them."),
};

/** What a shape tool answers with in a presentation: the shapes, as read_slides gives them now. */
const now = {
    shapes: z
        .array(slideShape as z.ZodType<ShapeRead>)
        .describe(
            "The shapes now, as read_slides gives them, laid out: where each stands on the slide, but a hidden " +
                "one, and how its text fits it.",
        ),
};

/** What read_shape_properties answers with in a presentation: the shapes, read for their properties. */
const properties = {
    shapes: z
        .array(shapePropertiesRead as z.ZodType<ShapePropertiesRead>)
        .describe("The shapes, in the order given, each read for its properties."),
};

/** How a presentation names its shapes for the shape tools: by id, on a slide or in its notes, a group's too. */
export const presentationShapes = {
    docType: "presentation",
    tracking: NO_TRACKING,
    address,
    what: "shapes on a slide or in its speaker notes",
    hidden: "where read_slides marks it hidden, and the slide show included",
    errors: ["no_slide", "no_shape"],
    reads: "read_slides",
    nowSaid: "the shapes, as read_slides gives them now, laid out: where each stands and how its text fits it",
    now,
    shapesAt,
    readShapes: (session, { at: [first], shapes }) => ({
        shapes: slideShapesRead(session, first, [...new Set(shapes)]),
    }),
    properties,
    readProperties: (session, { at: [first], shapes }) => ({
        shapes: slideShapesPropertiesRead(session, first, [...new Set(shapes)]),
    }),
    named: "shapes",
    pages: { ...presentationSlides, noun: "slide" },
    areas: (session, { at: [first], shapes }) => slideShapesAreas(session, first, [...new Set(shapes)]),
    unlaid: "A slide's speaker notes aren't laid out on it: render_slides renders the slide.",
} as const satisfies OfficeShapes<
    typeof address,
    "no_slide" | "no_shape",
    typeof now,
    typeof properties,
    typeof NO_TRACKING
>;

/**
 * Shapes `shapes` where `at` reaches, a group's included, each once, in the
 * order given. Rejects with a `no_slide` `ToolError` for a slide there isn't,
 * and a `no_shape` one naming every shape it hasn't.
 */
function shapesAt(
    session: WasmSession,
    { at: [first], shapes }: { at: SlideShapesPath; shapes: readonly string[] },
): ShapesAt {
    const tree = treeAt(session, first);
    const root = tree.tree && "group" in tree.tree.root ? tree.tree.root.group : undefined;
    const found = [...new Set(shapes)].map((id) => {
        const placed = root && findShape(root, id);
        return { id, node: placed?.node, name: `shape ${id}`, parent: placed?.groups.at(-1)?.id };
    });
    const unknown = found.filter(({ node }) => !node).map(({ id }) => id);
    if (unknown.length > 0) {
        throw new ToolError("no_shape", `${capital(tree.name)} has no shape with the id ${unknown.join(", ")}.`);
    }
    return {
        trees: [{ shapes: found as { id: string; node: ShapeNode; name: string; parent?: string }[], edit: tree.edit }],
    };
}
