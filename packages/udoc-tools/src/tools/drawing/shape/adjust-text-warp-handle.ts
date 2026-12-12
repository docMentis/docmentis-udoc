import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { recording, UNTRACKED } from "../../../track.ts";
import { pointGiven } from "./adjust-shape-handle.ts";
import { type OfficeShapes, shapesChanged, shapesIn, shapesNow } from "./office.ts";
import { warpOf } from "./set-text-warp-adjust-values.ts";

/** A handle of shapes' text warps dragged to a point: the engine's `adjustTextWarpHandle`. */
export function adjustTextWarpHandle<Address extends z.ZodRawShape, Code extends string, Now extends z.ZodRawShape>(
    office: OfficeShapes<Address, Code, Now>,
) {
    return defineTool({
        name: "adjust_text_warp_handle",
        description:
            `Drags a handle of the warp the text of ${office.what} is drawn through to a point, as one step to ` +
            "undo, as the editor does: the adjust value it moves set where it lands it there. The point is in the " +
            "box each shape's text is laid out in, from its top-left corner. set_text_warp_adjust_values sets the " +
            `value itself. Returns ${office.nowSaid}.` +
            (office.docType === "wordprocessing" ? UNTRACKED : ""),
        input: z.strictObject({
            ...office.address,
            handle: z.int().min(1).describe("Which handle, counting from 1 in the order the warp defines them."),
            to: pointGiven.describe("Where to drag it."),
        }),
        output: shapesNow(office),
        errors: [
            ...office.errors,
            ...(office.docType === "wordprocessing" ? (["untrackable"] as const) : []),
            "no_warp",
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { handle, to } = input as unknown as { handle: number; to: { x: number; y: number } };
            const commands = shapesIn(session, office, input).trees.flatMap((tree) =>
                tree.shapes.map(({ id, node, name }) => {
                    warpOf(node, name);
                    return tree.edit({ adjustTextWarpHandle: { id, index: handle - 1, to } });
                }),
            );
            executeAll(session, commands, recording(session, context));
            return await shapesChanged(session, office, input, context);
        },
    });
}
