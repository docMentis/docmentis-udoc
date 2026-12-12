import * as z from "zod";

import { execute } from "../../edit.ts";
import { defineTool } from "../../tool.ts";
import { shapesChanged, shapesNow } from "../drawing/shape/office.ts";
import { ARRANGED_ERRORS, arranged, siblingsOf } from "./arrange.ts";
import { slideDistanceFor } from "./set-shape-transform.ts";
import { presentationShapes } from "./shapes.ts";

/** Shapes on a slide moved together by a distance: the engine's `translateShapes`. */
export const presentationTranslateShapes = defineTool({
    name: "translate_shapes",
    description:
        "Moves shapes on a slide or in its speaker notes together by a distance, as one step to undo, as dragging " +
        "them does: each by `dx` across and `dy` down, in points on the slide, turned and sized as it is. The " +
        "shapes are side by side in one group, or all outside any, as read_slides nests them. set_shape_transform " +
        `puts one shape at a place. Returns ${presentationShapes.nowSaid}.`,
    input: z.strictObject({
        ...arranged,
        dx: z.number().describe("How far to move them right, in points, or left where it's less than 0."),
        dy: z.number().describe("How far to move them down, or up where it's less than 0."),
    }),
    output: shapesNow(presentationShapes),
    errors: [...ARRANGED_ERRORS, "not_siblings", "no_place", "layout_not_ready"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, input, context) => {
        const { tree, ids } = siblingsOf(session, input);
        const [first] = input.at;
        // A notes page isn't laid out: its shapes move in its own space, the page's.
        const distance =
            "slide" in first
                ? slideDistanceFor(session, first.slide, ids[0]!)({ x: input.dx, y: input.dy })
                : { x: input.dx, y: input.dy };
        execute(session, tree.edit({ translateShapes: { ids, dx: distance.x, dy: distance.y } }));
        return await shapesChanged(session, presentationShapes, input, context);
    },
});
