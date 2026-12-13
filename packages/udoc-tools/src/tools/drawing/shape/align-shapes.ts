import * as z from "zod";

import { execute } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { type Tracking, UNTRACKED, recording } from "../../../track.ts";
import { type Aligning, type OfficeShapes, shapesChanged, shapesNow, siblingsOf } from "./office.ts";

/** Shapes lined up on an edge or a center line: the engine's `alignShapes`. */
export function alignShapes<
    Address extends z.ZodRawShape,
    Code extends string,
    Now extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    AlignIn extends z.ZodRawShape = Record<never, never>,
>(
    office: OfficeShapes<Address, Code, Now, z.ZodRawShape, Tracking<TrackIn, TrackOut>> & {
        readonly aligning?: Aligning<AlignIn> | undefined;
    },
) {
    const word = office.docType === "wordprocessing";
    const { aligning } = office;
    return defineTool({
        name: "align_shapes",
        description:
            `Lines ${office.what} up, as one step to undo, as the editor's Align does: each moved across or down ` +
            `only, till the box it covers, as it's turned, meets \`edge\` of the box they all cover together` +
            `${aligning ? aligning.said : ""}. The shapes are ${office.siblings}, as ${office.reads} nests them.` +
            `${office.whole ? ` ${office.whole}` : ""} Returns ${office.nowSaid}.${word ? UNTRACKED : ""}`,
        input: z.strictObject({
            ...office.address,
            edge: z
                .enum(["left", "centerX", "right", "top", "centerY", "bottom"])
                .describe(
                    "Which line: `left`, `right`, `top` or `bottom` edge, `centerX` the center across, `centerY` " +
                        "the middle down.",
                ),
            ...((aligning?.input ?? {}) as AlignIn),
        }),
        output: shapesNow(office),
        errors: [
            ...office.errors,
            "not_siblings",
            "few_shapes",
            ...(aligning ? (["not_on_slide"] as const) : []),
            ...(word ? (["whole_drawing", "untrackable"] as const) : []),
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { edge } = input as unknown as { edge: "left" | "centerX" | "right" | "top" | "centerY" | "bottom" };
            const least = aligning?.least(input) ?? 2;
            const { tree, ids, parent } = siblingsOf(session, office, input, least, "to line up with each other");
            const frame = aligning?.frame(session, input, parent);
            execute(
                session,
                tree.edit({ alignShapes: { ids, edge, ...(frame ? { frame } : {}) } }),
                recording(session, context),
            );
            return await shapesChanged(session, office, input, context);
        },
    });
}
