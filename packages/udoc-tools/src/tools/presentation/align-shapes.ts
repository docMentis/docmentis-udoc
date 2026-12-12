import * as z from "zod";

import { execute } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { shapesChanged, shapesNow } from "../drawing/shape/office.ts";
import { ARRANGED_ERRORS, arranged, onThePage, siblingsOf } from "./arrange.ts";
import { presentationShapes, slideSizeOf } from "./shapes.ts";

/** Shapes on a slide lined up on an edge or a center line: the engine's `alignShapes`. */
export const presentationAlignShapes = defineTool({
    name: "align_shapes",
    description:
        "Lines shapes on a slide up, as one step to undo, as the editor's Align does: each moved across or down " +
        "only, till the box it covers, as it's turned, meets `edge` of the box they all cover together, or with " +
        "`toSlide` of the slide. The shapes are side by side in one group, or all outside any, as read_slides " +
        `nests them. Returns ${presentationShapes.nowSaid}.`,
    input: z.strictObject({
        ...arranged,
        edge: z
            .enum(["left", "centerX", "right", "top", "centerY", "bottom"])
            .describe(
                "Which line: `left`, `right`, `top` or `bottom` edge, `centerX` the center across, `centerY` the " +
                    "middle down.",
            ),
        toSlide: z
            .boolean()
            .optional()
            .describe("Whether to line them up on the slide's own edges: one shape alone too. Otherwise each other."),
    }),
    output: shapesNow(presentationShapes),
    errors: [...ARRANGED_ERRORS, "not_siblings", "few_shapes", "not_on_slide", "layout_not_ready"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, input, context) => {
        const toSlide = input.toSlide ?? false;
        const { tree, ids, parent } = siblingsOf(session, input, toSlide ? 1 : 2, "to line up with each other");
        if (toSlide && (!("slide" in input.at[0]) || !onThePage(session, input, parent))) {
            throw new ToolError(
                "not_on_slide",
                "Only shapes on a slide outside any group line up on its edges: line their group up instead.",
            );
        }
        const { width, height } = slideSizeOf(session);
        const frame = toSlide ? { frame: { x0: 0, y0: 0, x1: width, y1: height } } : {};
        execute(session, tree.edit({ alignShapes: { ids, edge: input.edge, ...frame } }));
        return await shapesChanged(session, presentationShapes, input, context);
    },
});
