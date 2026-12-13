import type { Affine, ShapeGroup, ShapeNode, ShapeTransform } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital } from "../../../address.ts";
import { type Box, exactBox } from "../../../box.ts";
import { execute } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { defineTool } from "../../../tool.ts";
import { type Tracking, UNTRACKED, recording } from "../../../track.ts";
import { type OfficeShapes, type Placing, notWhole, shapesChanged, shapesIn, shapesNow } from "./office.ts";

/** A shape moved, sized or turned on its page, to a box as its read gives one: the engine's `setShapeTransform`. */
export function setShapeTransform<
    Address extends z.ZodRawShape,
    Code extends string,
    Now extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeShapes<Address, Code, Now, z.ZodRawShape, Tracking<TrackIn, TrackOut>>) {
    const { noun } = office.pages;
    const word = office.docType === "wordprocessing";
    return defineTool({
        name: "set_shape_transform",
        description:
            `Moves, sizes or turns a shape of ${office.what}, as one step to undo: its box as ${office.reads} gives ` +
            "it, each of `x`, `y`, `width`, `height` and `rotation` that's given set and the rest kept, in points " +
            `from the ${noun}'s upper left, a shape's in a group too. A group moves, sizes and turns with its ` +
            `shapes.${office.whole ? ` ${office.whole}` : ""} Returns ${office.nowSaid}. render_shapes shows how ` +
            `it looks.${word ? UNTRACKED : ""}`,
        input: z.strictObject({
            at: office.address.at!,
            shape: z.string().describe(`The shape's id, as ${office.reads} gives it.`),
            x: z
                .number()
                .optional()
                .describe(`How far its left edge is to be from the ${noun}'s, as it would stand unturned.`),
            y: z
                .number()
                .optional()
                .describe(`How far its top edge is to be from the ${noun}'s, as it would stand unturned.`),
            width: z.number().min(0).optional().describe("Its width."),
            height: z.number().min(0).optional().describe("Its height."),
            rotation: z
                .number()
                .optional()
                .describe("How far it's to be turned clockwise about its center, in degrees."),
        }),
        output: shapesNow(office),
        errors: [
            ...office.errors,
            "no_place",
            ...(word ? (["whole_drawing", "untrackable"] as const) : []),
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { at, shape, ...wanted } = input as unknown as { at: unknown; shape: string } & Partial<
                Required<Box>
            >;
            const address = { at, shapes: [shape] };
            const found = shapesIn(session, office, address);
            notWhole(found);
            const placing = office.placing(session, address as never, shape);
            const laid = placing.laid;
            if (!laid?.shape || !laid.frame) {
                throw new ToolError(
                    "no_place",
                    `${capital(found.trees[0]!.shapes[0]!.name)} stands nowhere on ${placing.page} to move it from: ` +
                        `${placing.nowhere}.`,
                );
            }
            const now = exactBox(...laid.shape);
            const box = {
                x: wanted.x ?? now.x,
                y: wanted.y ?? now.y,
                width: wanted.width ?? now.width,
                height: wanted.height ?? now.height,
                rotation: wanted.rotation ?? now.rotation,
            };
            const transform = transformAt(box, laid.frame, childSpace(placing.groups), transformOf(placing.node));
            execute(
                session,
                found.trees[0]!.edit({ setShapeTransform: { id: shape, transform } }),
                recording(session, context),
            );
            return await shapesChanged(session, office, address, context);
        },
    });
}

/**
 * How a distance on the page, in points, runs in the space the shape
 * `placing` places is placed in: the page's own outside any group, and inside
 * one, its group's child space, taken back through where the group stands and
 * how it scales its shapes. Rejects with a `no_place` `ToolError` for a shape
 * in a group that stands nowhere on its page.
 */
export function distanceIn(
    placing: Placing,
    name: string,
): (distance: { x: number; y: number }) => { x: number; y: number } {
    // Outside any group, or on a page not laid out, whose own space is the page's: as it is.
    if (placing.groups.length === 0 || !placing.laid) return (distance) => distance;
    const frame = placing.laid.frame;
    if (!frame) {
        throw new ToolError("no_place", `The group ${name} is in stands nowhere on ${placing.page} to move it in.`);
    }
    const space = childSpace(placing.groups);
    const det = frame.scaleX * frame.scaleY - frame.skewX * frame.skewY;
    return ({ x, y }) => ({
        x: (frame.scaleY * x - frame.skewX * y) / det / space.sx,
        y: (-frame.skewY * x + frame.scaleX * y) / det / space.sy,
    });
}

/**
 * The `a:xfrm` that stands a shape transformed as `was` at `box` on the slide,
 * where `frame` lifts the box of the group it's in onto it, and `space` is the
 * child space that group gives it: the inverse of how the engine places one.
 * `box` is taken back through `frame` into the group's box, which turns and
 * mirrors but never scales it, and from there into `space`, which scales but
 * never turns it, the shape's own flips kept.
 */
function transformAt(box: Required<Box>, frame: Affine, space: Space, was: ShapeTransform | null): ShapeTransform {
    const { width: w, height: h } = box;
    const turn = (box.rotation * Math.PI) / 180;
    const [fx, fy] = [was?.flipH ? -1 : 1, was?.flipV ? -1 : 1];
    // Its left edge runs down from its upper left when it's unturned; its top
    // edge runs across, or back where the shape shows mirrored, as read: a
    // shape without a left edge reads its turn off its top edge as it runs.
    const det = frame.scaleX * frame.scaleY - frame.skewX * frame.skewY;
    const across = h > 0 && det * fx * fy < 0 ? -1 : 1;
    const down = { x: -Math.sin(turn) * h, y: Math.cos(turn) * h };
    const top = { x: Math.cos(turn) * w * across, y: Math.sin(turn) * w * across };

    // Back into the group's box.
    const vector = (v: { x: number; y: number }) => ({
        x: (frame.scaleY * v.x - frame.skewX * v.y) / det,
        y: (-frame.skewY * v.x + frame.scaleX * v.y) / det,
    });
    const center = vector({ x: box.x + w / 2 - frame.translateX, y: box.y + h / 2 - frame.translateY });
    const [u, v] = [vector(top), vector(down)];
    // The box's turn there: its edges' directions, its own mirror taken off.
    const rotation = quantize(
        w > 0
            ? (Math.atan2((fx * u.y) / w, (fx * u.x) / w) * 180) / Math.PI
            : h > 0
              ? (Math.atan2((-fy * v.x) / h, (fy * v.y) / h) * 180) / Math.PI
              : 0,
    );

    // Back into the child space, whose scale acts along the group's axes,
    // exchanged for a shape turned a quarter.
    const { sx, sy } = space;
    const [width, height] = quarters(space, rotation) ? [w / sy, h / sx] : [w / sx, h / sy];
    const middle = { x: center.x / sx + space.x, y: center.y / sy + space.y };
    return {
        offset: { x: middle.x - width / 2, y: middle.y - height / 2 },
        extents: { width, height },
        rotation,
        flipH: was?.flipH ?? false,
        flipV: was?.flipV ?? false,
    };
}

/**
 * A group's child space, as the engine gives it: the origin, `a:chOff`, its
 * coordinates are measured from, and how far one carries along each axis,
 * `a:ext / a:chExt`.
 */
interface Space {
    x: number;
    y: number;
    sx: number;
    sy: number;
}

/** Outside any group, and on the slide itself: coordinates pass through untouched. */
const IDENTITY: Space = { x: 0, y: 0, sx: 1, sy: 1 };

/**
 * The child space the last of `groups`, the groups a shape is placed in,
 * outermost first, gives the shape: each group placed in the space of the one
 * it's in, and scaling its children onto the box it lands at, as the engine
 * walks them. With none, it stands in its page's own space.
 */
function childSpace(groups: readonly ShapeGroup[]): Space {
    let space = IDENTITY;
    for (const { properties } of groups) {
        const { width, height } = placed(space, properties.transform).extents;
        // A zero child extent scales by one: there's no ratio to take.
        const ratio = (extent: number, child = 0) => (Math.abs(child) < Number.EPSILON ? 1 : extent / child || 1);
        space = {
            x: properties.childOffset?.x ?? 0,
            y: properties.childOffset?.y ?? 0,
            sx: ratio(width, properties.childExtents?.width),
            sy: ratio(height, properties.childExtents?.height),
        };
    }
    return space;
}

/** `transform`, written in `space`, re-expressed in the box of the group that gives it: its offset and extents. */
function placed(space: Space, transform: ShapeTransform | null): { extents: { width: number; height: number } } {
    const width = transform?.extents?.width ?? 0;
    const height = transform?.extents?.height ?? 0;
    return quarters(space, transform?.rotation ?? 0)
        ? { extents: { width: width * space.sy, height: height * space.sx } }
        : { extents: { width: width * space.sx, height: height * space.sy } };
}

/** Whether a shape turned `rotation` degrees takes `space`'s scales exchanged: a quarter turn, scaled unevenly. */
function quarters(space: Space, rotation: number): boolean {
    return Math.abs(space.sx - space.sy) > Number.EPSILON && Math.abs((((rotation % 180) + 180) % 180) - 90) < 1e-9;
}

/** `degrees` in [0, 360), to `@rot`'s own resolution, a 60000th of a degree. */
function quantize(degrees: number): number {
    const turned = Math.round((((degrees % 360) + 360) % 360) * 60000) / 60000;
    return turned === 360 ? 0 : turned;
}

/** `node`'s own `a:xfrm`: none for a placeholder that takes its slide layout's. */
export function transformOf(node: ShapeNode): ShapeTransform | null {
    if ("shape" in node) return node.shape.properties.transform;
    if ("group" in node) return node.group.properties.transform;
    if ("picture" in node) return node.picture.properties.transform;
    if ("connector" in node) return node.connector.properties.transform;
    return node.graphicFrame.transform ?? null;
}
