import * as z from "zod";

import { execute } from "../../edit.ts";
import { defineTool } from "../../tool.ts";
import { shapesChangedTo, shapesNow } from "../drawing/shape/office.ts";
import { ARRANGED_ERRORS, arranged, placedIn, siblingsOf } from "./arrange.ts";
import { presentationShapes } from "./shapes.ts";

/** Shapes on a slide made one group: the engine's `groupShapes`. */
export const presentationGroupShapes = defineTool({
    name: "group_shapes",
    description:
        "Groups shapes on a slide or in its speaker notes into one group shape, as one step to undo, as the " +
        "editor's Group does: the group where the lowest of them was, holding them in their order, each where it " +
        "stands. The shapes are side by side in one group, or all outside any, as read_slides nests them. Returns " +
        "the group, as read_slides gives it now, laid out, its shapes in it.",
    input: z.strictObject(arranged),
    output: shapesNow(presentationShapes),
    errors: [...ARRANGED_ERRORS, "not_siblings", "few_shapes", "layout_not_ready"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, input, context) => {
        const { tree, ids } = siblingsOf(session, input, 2, "to group");
        execute(session, tree.edit({ groupShapes: { ids } }));
        const group = placedIn(session, input, ids[0]!)!.groups.at(-1)!.id;
        return await shapesChangedTo(session, presentationShapes, input, [group], context);
    },
});
