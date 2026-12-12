import * as z from "zod";

import { defineTool } from "../../tool.ts";
import { numbered, slidesNamed } from "./slides.ts";

/** Slides, moved together, as dragging them in the editor's slide list moves them. */
export const presentationReorderSlides = defineTool({
    name: "reorder_slides",
    description:
        "Moves slides together, in the order given, as one step to undo: the first takes number `to`, the " +
        "others follow it, and the rest keep their order around them. Returns their numbers after.",
    input: z.strictObject({
        slides: z.array(z.string()).min(1).describe("The ids of the slides to move, in the order they're to go."),
        to: z
            .int()
            .min(1)
            .describe("The number the first of them is to have. Past the last slide's moves them to the end."),
    }),
    output: z.object({
        slides: z
            .array(z.object({ n: z.int().min(1).describe("Its number now."), id: z.string().describe("Its id.") }))
            .describe("The slides moved, in order."),
    }),
    errors: ["no_slide"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slides, to }) => {
        const ids = slidesNamed(session, slides);
        session.execute({ presentation: { editSlide: { command: { reorderSlides: { ids, to: to - 1 } } } } });
        return { slides: numbered(session, ids) };
    },
});
