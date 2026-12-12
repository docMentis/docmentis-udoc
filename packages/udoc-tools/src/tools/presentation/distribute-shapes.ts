import * as z from "zod";

import { execute } from "../../edit.ts";
import { defineTool } from "../../tool.ts";
import { shapesChanged, shapesNow } from "../drawing/shape/office.ts";
import { ARRANGED_ERRORS, arranged, siblingsOf } from "./arrange.ts";
import { presentationShapes } from "./shapes.ts";

/** Shapes on a slide spaced evenly: the engine's `distributeShapes`. */
export const presentationDistributeShapes = defineTool({
    name: "distribute_shapes",
    description:
        "Spaces shapes on a slide or in its speaker notes evenly, as one step to undo, as the editor's Distribute " +
        "does: the two furthest apart where they are, the others moved across or down only till the gaps between " +
        "the boxes they cover, as they're turned, are equal. The shapes are side by side in one group, or all " +
        `outside any, as read_slides nests them. Returns ${presentationShapes.nowSaid}.`,
    input: z.strictObject({
        ...arranged,
        axis: z.enum(["horizontal", "vertical"]).describe("`horizontal` to space them across, `vertical` down."),
    }),
    output: shapesNow(presentationShapes),
    errors: [...ARRANGED_ERRORS, "not_siblings", "few_shapes", "layout_not_ready"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, input, context) => {
        const { tree, ids } = siblingsOf(session, input, 3, "to space evenly");
        execute(session, tree.edit({ distributeShapes: { ids, axis: input.axis } }));
        return await shapesChanged(session, presentationShapes, input, context);
    },
});
