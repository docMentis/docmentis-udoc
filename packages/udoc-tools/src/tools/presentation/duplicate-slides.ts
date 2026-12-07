import * as z from "zod";

import { defineTool } from "../../tool.ts";
import { insertedSlides, numbered, slidesNamed } from "./slides.ts";

/** Copies of slides, as the editor's Duplicate Slide makes them. */
export const presentationDuplicateSlides = defineTool({
    name: "duplicate_slides",
    description:
        "Copies slides, as one step to undo, as the editor's Duplicate Slide does: each copy on the same slide " +
        "layout, with the same background and shapes, its shapes under new ids. The copies go together, in the " +
        "order given, right after the last of the slides copied unless `to` says where. Returns the copies' " +
        "numbers and ids, to edit them by.",
    input: z.strictObject({
        slides: z.array(z.string()).min(1).describe("The ids of the slides to copy, in the order the copies go."),
        to: z
            .int()
            .min(1)
            .optional()
            .describe("The number the first copy is to have. Absent for right after the last of the slides copied."),
    }),
    output: z.object({
        slides: z
            .array(z.object({ n: z.int().min(1).describe("Its number."), id: z.string().describe("Its id.") }))
            .describe("The copies, in order."),
    }),
    errors: ["no_slide"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slides, to }) => {
        const ids = slidesNamed(session, slides);
        const order = session.presentation.model.root.slideIds();
        const index = to !== undefined ? to - 1 : Math.max(...ids.map((id) => order.indexOf(id))) + 1;
        const outcome = session.execute({
            presentation: { editSlide: { command: { duplicateSlides: { ids, to: index } } } },
        });
        return { slides: numbered(session, insertedSlides(outcome)) };
    },
});
