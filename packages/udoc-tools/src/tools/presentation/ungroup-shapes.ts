import * as z from "zod";

import { capital } from "../../address.ts";
import { executeAll } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { shapeIdOf } from "../../shapes.ts";
import { defineTool } from "../../tool.ts";
import { shapesChangedTo, shapesIn, shapesNow } from "../drawing/shape/office.ts";
import { ARRANGED_ERRORS, arranged, nodesOf } from "./arrange.ts";
import { presentationShapes } from "./shapes.ts";

/** Group shapes on a slide taken apart into the shapes they held: the engine's `ungroupShapes`. */
export const presentationUngroupShapes = defineTool({
    name: "ungroup_shapes",
    description:
        "Takes group shapes on a slide or in its speaker notes apart, as one step to undo, as the editor's " +
        "Ungroup does: each group's shapes where it was, in their order, each where it stands, the group gone. " +
        "Returns the shapes they held, as read_slides gives them now, laid out.",
    input: z.strictObject({
        ...arranged,
        shapes: arranged.shapes.describe("The groups' ids, as read_slides gives them."),
    }),
    output: shapesNow(presentationShapes),
    errors: [...ARRANGED_ERRORS, "not_group", "layout_not_ready"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, input, context) => {
        const at = shapesIn(session, presentationShapes, input);
        const held = nodesOf(at).flatMap(({ node, name }) => {
            if (!("group" in node)) throw new ToolError("not_group", `${capital(name)} isn't a group to take apart.`);
            return node.group.children.map(shapeIdOf);
        });
        executeAll(
            session,
            at.trees.map((tree) => tree.edit({ ungroupShapes: { ids: tree.shapes.map(({ id }) => id) } })),
        );
        return await shapesChangedTo(session, presentationShapes, input, held, context);
    },
});
