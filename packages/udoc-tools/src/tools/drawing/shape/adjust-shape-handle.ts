import * as z from "zod";

import { capital } from "../../../address.ts";
import { executeAll } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { defineTool } from "../../../tool.ts";
import { recording, UNTRACKED } from "../../../track.ts";
import { type OfficeShapes, shapesChanged, shapesIn, shapesNow } from "./office.ts";
import { geometryOf } from "./set-shape-adjust-values.ts";

/** A point in a shape's own box, as a tool's input gives it. */
export const pointGiven = z.strictObject({
    x: z.number().describe("How far across from its left edge, in points."),
    y: z.number().describe("How far down from its top edge."),
});

/** An adjust handle of shapes' outlines dragged to a point: the engine's `adjustShapeHandle`. */
export function adjustShapeHandle<Address extends z.ZodRawShape, Code extends string, Now extends z.ZodRawShape>(
    office: OfficeShapes<Address, Code, Now>,
) {
    return defineTool({
        name: "adjust_shape_handle",
        description:
            `Drags a yellow adjust handle of ${office.what} to a point, as one step to undo, as the editor does: ` +
            "the adjust value it moves set where it lands it there, held within its travel. The point is in each " +
            "shape's own box, from its top-left corner, as it would stand unturned. set_shape_adjust_values sets " +
            `the value itself. Returns ${office.nowSaid}.` +
            (office.docType === "wordprocessing" ? UNTRACKED : ""),
        input: z.strictObject({
            ...office.address,
            handle: z
                .int()
                .min(1)
                .describe("Which handle, counting from 1 in the order its outline's shape defines them."),
            to: pointGiven.describe("Where to drag it."),
        }),
        output: shapesNow(office),
        errors: [
            ...office.errors,
            ...(office.docType === "wordprocessing" ? (["untrackable"] as const) : []),
            "no_geometry",
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { handle, to } = input as unknown as { handle: number; to: { x: number; y: number } };
            const commands = shapesIn(session, office, input).trees.flatMap((tree) =>
                tree.shapes.map(({ id, node, name }) => {
                    if (!geometryOf(node)) {
                        throw new ToolError(
                            "no_geometry",
                            `${capital(name)} has no outline's shape of its own to tune.`,
                        );
                    }
                    return tree.edit({ adjustShapeHandle: { id, index: handle - 1, to } });
                }),
            );
            executeAll(session, commands, recording(session, context));
            return await shapesChanged(session, office, input, context);
        },
    });
}
