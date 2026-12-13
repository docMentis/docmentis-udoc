import * as z from "zod";

import { execute } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { type Tracking, UNTRACKED, recording } from "../../../track.ts";
import { type OfficeShapes, shapesChangedTo, shapesIn, shapesNow, siblingsOf } from "./office.ts";

/** Shapes made one group: the engine's `groupShapes`. */
export function groupShapes<
    Address extends z.ZodRawShape,
    Code extends string,
    Now extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeShapes<Address, Code, Now, z.ZodRawShape, Tracking<TrackIn, TrackOut>>) {
    const word = office.docType === "wordprocessing";
    return defineTool({
        name: "group_shapes",
        description:
            `Groups ${office.what} into one group shape, as one step to undo, as the editor's Group does: the ` +
            "group where the lowest of them was, holding them in their order, each where it stands. The shapes " +
            `are ${office.siblings}, as ${office.reads} nests them.${office.whole ? ` ${office.whole}` : ""} ` +
            `Returns the group, as ${office.reads} gives it now, laid out, its shapes in it.${word ? UNTRACKED : ""}`,
        input: z.strictObject(office.address),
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
            const { tree, ids } = siblingsOf(session, office, input, 2, "to group");
            execute(session, tree.edit({ groupShapes: { ids } }), recording(session, context));
            // The group the first of them is in now.
            const group = shapesIn(session, office, { ...input, shapes: [ids[0]!] }).trees[0]!.shapes[0]!.parent!;
            return await shapesChangedTo(session, office, input, [group], context);
        },
    });
}
