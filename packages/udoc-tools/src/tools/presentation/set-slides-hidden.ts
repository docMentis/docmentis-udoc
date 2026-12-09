import * as z from "zod";

import { defineTool } from "../../tool.ts";
import { slidesNamed } from "./slides.ts";

/** Slides hidden from the slide show, or shown again, as the editor's Hide Slide does. */
export const presentationSetSlidesHidden = defineTool({
    name: "set_slides_hidden",
    description:
        "Hides slides from the slide show, or shows them again, as one step to undo, as the editor's Hide Slide " +
        "does. A hidden slide stays in the presentation, where get_structure marks it hidden.",
    input: z.strictObject({
        slides: z.array(z.string()).min(1).describe("The ids of the slides, as get_structure gives them."),
        hidden: z.boolean().describe("Whether the slide show is to skip them: false shows them again."),
    }),
    output: z.object({}),
    errors: ["no_slide"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slides, hidden }) => {
        const ids = slidesNamed(session, slides);
        session.execute({ presentation: { editSlide: { command: { setSlidesShow: { ids, show: !hidden } } } } });
        return {};
    },
});
