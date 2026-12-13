import * as z from "zod";

import { execute } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { type Tracking, UNTRACKED, recording } from "../../../track.ts";
import { type OfficeShapes, shapesChanged, shapesNow, siblingsOf } from "./office.ts";
import { distanceIn } from "./set-shape-transform.ts";

/** Shapes moved together by a distance: the engine's `translateShapes`. */
export function translateShapes<
    Address extends z.ZodRawShape,
    Code extends string,
    Now extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeShapes<Address, Code, Now, z.ZodRawShape, Tracking<TrackIn, TrackOut>>) {
    const { noun } = office.pages;
    const word = office.docType === "wordprocessing";
    return defineTool({
        name: "translate_shapes",
        description:
            `Moves ${office.what} together by a distance, as one step to undo, as dragging them does: each by ` +
            `\`dx\` across and \`dy\` down, in points on the ${noun}, turned and sized as it is. The shapes are ` +
            `${office.siblings}, as ${office.reads} nests them.${office.whole ? ` ${office.whole}` : ""} ` +
            `set_shape_transform puts one shape at a place. Returns ${office.nowSaid}.${word ? UNTRACKED : ""}`,
        input: z.strictObject({
            ...office.address,
            dx: z.number().describe("How far to move them right, in points, or left where it's less than 0."),
            dy: z.number().describe("How far to move them down, or up where it's less than 0."),
        }),
        output: shapesNow(office),
        errors: [
            ...office.errors,
            "not_siblings",
            "no_place",
            ...(word ? (["whole_drawing", "untrackable"] as const) : []),
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { dx, dy } = input as unknown as { dx: number; dy: number };
            const { tree, ids, at } = siblingsOf(session, office, input);
            const name = at.trees[0]!.shapes[0]!.name;
            const placing = office.placing(session, { ...input, shapes: [ids[0]!] } as never, ids[0]!);
            const distance = distanceIn(placing, name)({ x: dx, y: dy });
            execute(
                session,
                tree.edit({ translateShapes: { ids, dx: distance.x, dy: distance.y } }),
                recording(session, context),
            );
            return await shapesChanged(session, office, input, context);
        },
    });
}
