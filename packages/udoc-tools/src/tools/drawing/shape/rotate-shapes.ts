import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { recording, UNTRACKED } from "../../../track.ts";
import { type OfficeShapes, onEachTree, shapesChanged, shapesIn, shapesNow } from "./office.ts";

/** Shapes each turned about its own center: the engine's `rotateShapes`. */
export function rotateShapes<Address extends z.ZodRawShape, Code extends string, Now extends z.ZodRawShape>(
    office: OfficeShapes<Address, Code, Now>,
) {
    return defineTool({
        name: "rotate_shapes",
        description:
            `Turns ${office.what} by an angle, as one step to undo, as the editor's Rotate does: each about its ` +
            "own center, by `angle` more than it's turned now, each staying where it stands." +
            ` Returns ${office.nowSaid}.` +
            (office.docType === "wordprocessing" ? UNTRACKED : ""),
        input: z.strictObject({
            ...office.address,
            angle: z
                .number()
                .min(-360)
                .max(360)
                .describe("How far to turn them, in degrees: clockwise, or counterclockwise where it's less than 0."),
        }),
        output: shapesNow(office),
        errors: [
            ...office.errors,
            ...(office.docType === "wordprocessing" ? (["untrackable"] as const) : []),
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { angle } = input as unknown as { angle: number };
            const radians = (angle * Math.PI) / 180;
            executeAll(
                session,
                onEachTree(shapesIn(session, office, input), (ids) => ({ rotateShapes: { ids, angle: radians } })),
                recording(session, context),
            );
            return await shapesChanged(session, office, input, context);
        },
    });
}
