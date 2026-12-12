import * as z from "zod";

import { execute } from "../../edit.ts";
import { defineTool } from "../../tool.ts";
import { shapesChanged, shapesNow } from "../drawing/shape/office.ts";
import { ARRANGED_ERRORS, arranged, siblingsOf } from "./arrange.ts";
import { presentationShapes } from "./shapes.ts";

/** Shapes on a slide brought forward or sent back among those beside them: the engine's `reorderShapes`. */
export const presentationReorderShapes = defineTool({
    name: "reorder_shapes",
    description:
        "Brings shapes on a slide or in its speaker notes forward, or sends them back, among the shapes beside " +
        "them, as one step to undo, as the editor's Arrange does: together, in the order they're in. read_slides " +
        "lists a slide's shapes back to front, the last on top. The shapes are side by side in one group, or all " +
        `outside any, as read_slides nests them. Returns ${presentationShapes.nowSaid}.`,
    input: z.strictObject({
        ...arranged,
        order: z
            .enum(["front", "back", "forward", "backward"])
            .describe(
                "`front` on top of all the shapes beside them, `back` behind them all, `forward` and `backward` " +
                    "one step up or down.",
            ),
    }),
    output: shapesNow(presentationShapes),
    errors: [...ARRANGED_ERRORS, "not_siblings", "layout_not_ready"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, input, context) => {
        const { tree, ids } = siblingsOf(session, input);
        execute(session, tree.edit({ reorderShapes: { ids, order: input.order } }));
        return await shapesChanged(session, presentationShapes, input, context);
    },
});
