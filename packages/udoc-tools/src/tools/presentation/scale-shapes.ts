import * as z from "zod";

import { executeAll } from "../../edit.ts";
import { defineTool } from "../../tool.ts";
import { onEachTree, shapesChanged, shapesIn, shapesNow } from "../drawing/shape/office.ts";
import { ARRANGED_ERRORS, arranged } from "./arrange.ts";
import { presentationShapes } from "./shapes.ts";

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

/** Shapes on a slide each sized by a factor about a point of its own: the engine's `scaleShapes`. */
export const presentationScaleShapes = defineTool({
    name: "scale_shapes",
    description:
        "Sizes shapes on a slide or in its speaker notes by a factor, as one step to undo, as dragging a handle " +
        "of them does: each its own width times `sx` and height times `sy`, about the point of its own box " +
        "`anchor` names, which stays where it is, as it's turned. A group sizes with its shapes. " +
        `set_shape_transform sets one shape's size. Returns ${presentationShapes.nowSaid}.`,
    input: z.strictObject({
        ...arranged,
        sx: z.number().positive().describe("What to multiply each one's width by: 2 doubles it, 0.5 halves it."),
        sy: z.number().positive().describe("What to multiply each one's height by."),
        anchor: z
            .enum(Object.keys(ANCHORS) as [keyof typeof ANCHORS, ...(keyof typeof ANCHORS)[]])
            .optional()
            .describe("The point of each one's box that stays where it is: `topLeft` where it's not given."),
    }),
    output: shapesNow(presentationShapes),
    errors: [...ARRANGED_ERRORS, "layout_not_ready"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, input, context) => {
        const [anchorX, anchorY] = ANCHORS[input.anchor ?? "topLeft"];
        const { sx, sy } = input;
        executeAll(
            session,
            onEachTree(shapesIn(session, presentationShapes, input), (ids) => ({
                scaleShapes: { ids, sx, sy, anchorX, anchorY },
            })),
        );
        return await shapesChanged(session, presentationShapes, input, context);
    },
});
