import * as z from "zod";

import { defineTool } from "../../tool.ts";
import { shapesOn } from "./shapes.ts";

/** Shapes hidden on their slide, or shown again. */
export const presentationSetShapesHidden = defineTool({
    name: "set_shapes_hidden",
    description:
        "Hides shapes on a slide, or shows them again, as one step to undo. A hidden shape stays on the slide, " +
        "where read_slides marks it hidden, and shows nowhere, the slide show included.",
    input: z.strictObject({
        slide: z.string().describe("The id of the slide they're on."),
        shapes: z.array(z.string()).min(1).describe("The shapes' ids, as read_slides gives them."),
        hidden: z.boolean().describe("Whether they're to be hidden: false shows them again."),
    }),
    output: z.object({}),
    errors: ["no_slide", "no_shape"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, shapes, hidden }) => {
        const ids = shapesOn(session, slide, shapes);
        session.execute({
            presentation: { editShape: { container: { slide }, command: { setShapeHidden: { ids, hidden } } } },
        });
        return {};
    },
});
