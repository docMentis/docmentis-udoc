import * as z from "zod";

import { defineTool } from "../../tool.ts";
import { shapesOn } from "./shapes.ts";

/** Shapes deleted from a slide. */
export const presentationDeleteShapes = defineTool({
    name: "delete_shapes",
    description:
        "Deletes shapes from a slide, a group with every shape in it, as one step to undo. Returns how many it " +
        "deleted.",
    input: z.strictObject({
        slide: z.string().describe("The id of the slide they're on."),
        shapes: z.array(z.string()).min(1).describe("The shapes' ids, as read_slides gives them."),
    }),
    output: z.object({ deleted: z.int().min(0).describe("How many shapes it deleted.") }),
    errors: ["no_slide", "no_shape"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, shapes }) => {
        const ids = shapesOn(session, slide, shapes);
        session.execute({
            presentation: { editShape: { container: { slide }, command: { deleteShapes: { ids } } } },
        });
        return { deleted: ids.length };
    },
});
