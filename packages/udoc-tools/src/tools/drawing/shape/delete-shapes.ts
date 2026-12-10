import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { type OfficeShapes, countOf, onEachTree, shapesIn } from "./office.ts";

/** Shapes deleted: the engine's `deleteShapes`, or in a Word document, the text a drawing is in. */
export function deleteShapes<Address extends z.ZodRawShape, Code extends string, Now extends z.ZodRawShape>(
    office: OfficeShapes<Address, Code, Now>,
) {
    return defineTool({
        name: "delete_shapes",
        description:
            `Deletes ${office.what}, a group with every shape in it, as one step to undo. Returns how many it ` +
            "deleted.",
        input: z.strictObject({ ...office.address }),
        output: z.object({ deleted: z.int().min(0).describe("How many it deleted.") }),
        errors: [...office.errors],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input) => {
            const at = shapesIn(session, office, input);
            executeAll(session, at.deleting?.() ?? onEachTree(at, (ids) => ({ deleteShapes: { ids } })));
            return { deleted: countOf(at) };
        },
    });
}
