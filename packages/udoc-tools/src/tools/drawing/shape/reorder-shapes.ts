import * as z from "zod";

import { execute } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { type Tracking, UNTRACKED, recording } from "../../../track.ts";
import { type OfficeShapes, shapesChanged, shapesNow, siblingsOf } from "./office.ts";

/** Shapes brought forward or sent back among those beside them: the engine's `reorderShapes`. */
export function reorderShapes<
    Address extends z.ZodRawShape,
    Code extends string,
    Now extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeShapes<Address, Code, Now, z.ZodRawShape, Tracking<TrackIn, TrackOut>>) {
    const word = office.docType === "wordprocessing";
    return defineTool({
        name: "reorder_shapes",
        description:
            `Brings ${office.what} forward, or sends them back, among the shapes beside them, as one step to ` +
            `undo, as the editor's Arrange does: together, in the order they're in. ${office.reads} lists shapes ` +
            `back to front, the last on top. The shapes are ${office.siblings}, as ${office.reads} nests them.` +
            `${office.whole ? ` ${office.whole}` : ""} Returns ${office.nowSaid}.${word ? UNTRACKED : ""}`,
        input: z.strictObject({
            ...office.address,
            order: z
                .enum(["front", "back", "forward", "backward"])
                .describe(
                    "`front` on top of all the shapes beside them, `back` behind them all, `forward` and " +
                        "`backward` one step up or down.",
                ),
        }),
        output: shapesNow(office),
        errors: [
            ...office.errors,
            "not_siblings",
            ...(word ? (["whole_drawing", "untrackable"] as const) : []),
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { order } = input as unknown as { order: "front" | "back" | "forward" | "backward" };
            const { tree, ids } = siblingsOf(session, office, input);
            execute(session, tree.edit({ reorderShapes: { ids, order } }), recording(session, context));
            return await shapesChanged(session, office, input, context);
        },
    });
}
