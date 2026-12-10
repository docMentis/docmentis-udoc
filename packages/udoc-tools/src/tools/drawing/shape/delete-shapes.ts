import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { type OfficeShapes, countOf, onEachTree, shapesIn } from "./office.ts";

/** Shapes deleted: the engine's `deleteShapes`, or in a Word document, the text a drawing is in. */
export function deleteShapes<
    Address extends z.ZodRawShape,
    Code extends string,
    Now extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeShapes<Address, Code, Now, z.ZodRawShape, Tracking<TrackIn, TrackOut>>) {
    return defineTool({
        name: "delete_shapes",
        description:
            `Deletes ${office.what}, a group with every shape in it, as one step to undo. Returns how many it ` +
            "deleted.",
        input: z.strictObject({ ...office.address, ...office.tracking.input }),
        output: z.object({ deleted: z.int().min(0).describe("How many it deleted."), ...office.tracking.output }),
        errors: [...office.errors],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const at = shapesIn(session, office, input);
            executeAll(session, at.deleting?.() ?? onEachTree(at, (ids) => ({ deleteShapes: { ids } })), revision);
            return { deleted: countOf(at), ...trackedBy(office.tracking, revision) } as never;
        },
    });
}
