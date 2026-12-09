import * as z from "zod";

import { defineTool } from "../../tool.ts";
import { slidesNamed } from "./slides.ts";

/** Slides, deleted. */
export const presentationDeleteSlides = defineTool({
    name: "delete_slides",
    description:
        "Deletes slides, with their speaker notes, as one step to undo. The slides after them move up. Returns " +
        "how many it deleted.",
    input: z.strictObject({
        slides: z.array(z.string()).min(1).describe("The ids of the slides to delete, as get_structure gives them."),
    }),
    output: z.object({ deleted: z.int().min(0).describe("How many slides it deleted.") }),
    errors: ["no_slide"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slides }) => {
        const ids = slidesNamed(session, slides);
        session.execute({ presentation: { editSlide: { command: { deleteSlides: { ids } } } } });
        return { deleted: ids.length };
    },
});
