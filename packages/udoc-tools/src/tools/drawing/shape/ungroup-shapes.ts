import * as z from "zod";

import { capital } from "../../../address.ts";
import { executeAll } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { shapeIdOf } from "../../../shapes.ts";
import { defineTool } from "../../../tool.ts";
import { type Tracking, UNTRACKED, recording } from "../../../track.ts";
import { type OfficeShapes, nodesOf, notWhole, shapesChangedTo, shapesIn, shapesNow } from "./office.ts";

/** Group shapes taken apart into the shapes they held: the engine's `ungroupShapes`. */
export function ungroupShapes<
    Address extends z.ZodRawShape,
    Code extends string,
    Now extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeShapes<Address, Code, Now, z.ZodRawShape, Tracking<TrackIn, TrackOut>>) {
    const word = office.docType === "wordprocessing";
    const shapes = office.address.shapes as z.ZodType;
    return defineTool({
        name: "ungroup_shapes",
        description:
            `Takes group shapes of ${office.what} apart, as one step to undo, as the editor's Ungroup does: each ` +
            "group's shapes where it was, in their order, each where it stands, the group gone." +
            `${office.whole ? ` ${office.whole}` : ""} Returns the shapes they held, as ${office.reads} gives ` +
            `them now, laid out.${word ? UNTRACKED : ""}`,
        input: z.strictObject({
            ...office.address,
            shapes: shapes.describe(`The groups' ids, as ${office.reads} gives them.`),
        }),
        output: shapesNow(office),
        errors: [
            ...office.errors,
            "not_group",
            ...(word ? (["whole_drawing", "untrackable"] as const) : []),
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const at = shapesIn(session, office, input);
            notWhole(at);
            const held = nodesOf(at).flatMap(({ node, name }) => {
                if (!("group" in node))
                    throw new ToolError("not_group", `${capital(name)} isn't a group to take apart.`);
                return node.group.children.map(shapeIdOf);
            });
            executeAll(
                session,
                at.trees.map((tree) => tree.edit({ ungroupShapes: { ids: tree.shapes.map(({ id }) => id) } })),
                recording(session, context),
            );
            return await shapesChangedTo(session, office, input, held, context);
        },
    });
}
