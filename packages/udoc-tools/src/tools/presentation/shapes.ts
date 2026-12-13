import type { ShapeGroup, ShapeNode, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital } from "../../address.ts";
import { execute } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { findShape } from "../../shapes.ts";
import type { NotesStep, SlideStep } from "../../steps.ts";
import { NO_TRACKING } from "../../track.ts";
import type { OfficeShapes, Placing, ShapesAt } from "../drawing/shape/office.ts";
import { type SlideShapesPath, slideShapesPath, treeAt } from "./address.ts";
import { type ShapePropertiesRead, shapePropertiesRead } from "../../read-properties.ts";
import { SLIDES, presentationSlides } from "./place.ts";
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
    siblings: "side by side in one group, or all on the slide outside any",
    placing: (session, { at: [first] }, id) => slidePlacing(session, first, id),
    aligning: {
        input: {
            toSlide: z
                .boolean()
                .optional()
                .describe(
                    "Whether to line them up on the slide's own edges: one shape alone too. Otherwise each other.",
                ),
        },
        least: (input) => ((input as { toSlide?: boolean }).toSlide ? 1 : 2),
        frame: (session, input, parent) => {
            const { at, toSlide } = input as { at: SlideShapesPath; toSlide?: boolean };
            if (!toSlide) return undefined;
            const [first] = at;
            const root = treeAt(session, first).tree?.root;
            if (!("slide" in first) || !root || !("group" in root) || root.group.id !== parent) {
                throw new ToolError(
                    "not_on_slide",
                    "Only shapes on a slide outside any group line up on its edges: line their group up instead.",
                );
            }
            const { width, height } = slideSizeOf(session);
            return { x0: 0, y0: 0, x1: width, y1: height };
        },
        said: ", or with `toSlide` of the slide",
    },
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
        trees: [
            {
                shapes: found as { id: string; node: ShapeNode; name: string; parent?: string }[],
                edit: tree.edit,
                select: tree.select,
            },
        ],
    };
}

/**
 * Shape `id` on the slide or the notes page `step` names, as the tools
 * arranging shapes place it: the groups it's in on the page, the slide's own
 * shape tree, which stands on the slide itself, left out; and how the slide's
 * layout places it and its group. A notes page isn't laid out. Rejects with a
 * `no_slide` `ToolError` for a slide there isn't, and a `no_shape` one for a
 * shape it hasn't.
 */
function slidePlacing(session: WasmSession, step: SlideStep | NotesStep, id: string): Placing {
    const tree = treeAt(session, step);
    const root = tree.tree && "group" in tree.tree.root ? tree.tree.root.group : undefined;
    const found = root && findShape(root, id);
    if (!found) throw new ToolError("no_shape", `${capital(tree.name)} has no shape with the id ${id}.`);
    const groups = found.groups.slice(1);
    if (!("slide" in step)) {
        return { node: found.node, groups, page: "its notes page", nowhere: "a slide's speaker notes aren't laid out" };
    }
    const n = session.presentation.model.root.slideIds().indexOf(step.slide) + 1;
    const plane = session.presentation.layout.plane(SLIDES);
    plane.update({ pages: { start: n - 1, limit: n - 1 } });
    const page = plane.page(n - 1);
    return {
        node: found.node,
        groups,
        laid: { shape: page.nodePlacement(id), frame: page.nodePlacement(found.groups.at(-1)!.id)?.[1] },
        page: "the slide",
        nowhere: "it's hidden, or a placeholder its slide layout has no place for",
    };
}
