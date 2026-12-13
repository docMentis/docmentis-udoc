import * as z from "zod";

import { execute } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { type Tracking, UNTRACKED, recording } from "../../../track.ts";
import { type OfficeShapes, shapesChanged, shapesNow, siblingsOf } from "./office.ts";

/** Shapes spaced evenly: the engine's `distributeShapes`. */
export function distributeShapes<
    Address extends z.ZodRawShape,
    Code extends string,
    Now extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeShapes<Address, Code, Now, z.ZodRawShape, Tracking<TrackIn, TrackOut>>) {
    const word = office.docType === "wordprocessing";
    return defineTool({
        name: "distribute_shapes",
        description:
            `Spaces ${office.what} evenly, as one step to undo, as the editor's Distribute does: the two furthest ` +
            "apart where they are, the others moved across or down only till the gaps between the boxes they " +
            `cover, as they're turned, are equal. The shapes are ${office.siblings}, as ${office.reads} nests ` +
            `them.${office.whole ? ` ${office.whole}` : ""} Returns ${office.nowSaid}.${word ? UNTRACKED : ""}`,
        input: z.strictObject({
            ...office.address,
            axis: z.enum(["horizontal", "vertical"]).describe("`horizontal` to space them across, `vertical` down."),
        }),
        output: shapesNow(office),
        errors: [
            ...office.errors,
            "not_siblings",
            "few_shapes",
            ...(word ? (["whole_drawing", "untrackable"] as const) : []),
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { axis } = input as unknown as { axis: "horizontal" | "vertical" };
            const { tree, ids } = siblingsOf(session, office, input, 3, "to space evenly");
            execute(session, tree.edit({ distributeShapes: { ids, axis } }), recording(session, context));
            return await shapesChanged(session, office, input, context);
        },
    });
}
