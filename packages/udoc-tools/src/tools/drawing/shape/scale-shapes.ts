import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { type Tracking, UNTRACKED, recording } from "../../../track.ts";
import { type OfficeShapes, onEachTree, shapesChanged, shapesIn, shapesNow } from "./office.ts";

/** Where in a shape's box a scale holds it fixed, as fractions of its width and height. */
const ANCHORS = {
    topLeft: [0, 0],
    top: [0.5, 0],
    topRight: [1, 0],
    left: [0, 0.5],
    center: [0.5, 0.5],
    right: [1, 0.5],
    bottomLeft: [0, 1],
    bottom: [0.5, 1],
    bottomRight: [1, 1],
} as const;

/** Shapes each sized by a factor about a point of its own: the engine's `scaleShapes`. */
export function scaleShapes<
    Address extends z.ZodRawShape,
    Code extends string,
    Now extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeShapes<Address, Code, Now, z.ZodRawShape, Tracking<TrackIn, TrackOut>>) {
    const word = office.docType === "wordprocessing";
    return defineTool({
        name: "scale_shapes",
        description:
            `Sizes ${office.what} by a factor, as one step to undo, as dragging a handle of them does: each its ` +
            "own width times `sx` and height times `sy`, about the point of its own box `anchor` names, which " +
            "stays where it is, as it's turned. A group sizes with its shapes" +
            (word ? ", and a drawing whole as set_drawing_extents sizes it" : "") +
            `. set_shape_transform sets one shape's size. Returns ${office.nowSaid}.${word ? UNTRACKED : ""}`,
        input: z.strictObject({
            ...office.address,
            sx: z.number().positive().describe("What to multiply each one's width by: 2 doubles it, 0.5 halves it."),
            sy: z.number().positive().describe("What to multiply each one's height by."),
            anchor: z
                .enum(Object.keys(ANCHORS) as [keyof typeof ANCHORS, ...(keyof typeof ANCHORS)[]])
                .optional()
                .describe("The point of each one's box that stays where it is: `topLeft` where it's not given."),
        }),
        output: shapesNow(office),
        errors: [...office.errors, ...(word ? (["untrackable"] as const) : []), "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const given = input as unknown as { sx: number; sy: number; anchor?: keyof typeof ANCHORS };
            const [anchorX, anchorY] = ANCHORS[given.anchor ?? "topLeft"];
            const { sx, sy } = given;
            executeAll(
                session,
                onEachTree(shapesIn(session, office, input), (ids) => ({
                    scaleShapes: { ids, sx, sy, anchorX, anchorY },
                })),
                recording(session, context),
            );
            return await shapesChanged(session, office, input, context);
        },
    });
}
