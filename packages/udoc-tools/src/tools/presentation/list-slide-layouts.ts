import * as z from "zod";

import { defineTool } from "../../tool.ts";

/** A presentation's slide layouts, slide master by slide master, as the editor's New Slide menu lists them. */
export const presentationListSlideLayouts = defineTool({
    name: "list_slide_layouts",
    description:
        "Lists the presentation's slide layouts by name, as the editor's New Slide menu does: those add_slide and " +
        "set_slides_layout take, by name. A presentation with more than one slide master has layouts of each, and " +
        "where two have a layout of one name, add_slide takes the one in the slide master of the slide before the " +
        "new one, and set_slides_layout the one in the slides' own. It reads the slide masters, no slide, so it's " +
        "quick. It doesn't say what a layout holds: list_slides says which slides are on which layout, and " +
        "render_slides shows them.",
    input: z.strictObject({}),
    output: z.object({
        slideMasters: z.array(
            z.object({
                n: z.int().min(1).describe("Its number, counting from 1, in the presentation's order."),
                slideLayouts: z
                    .array(z.object({ name: z.string().describe("Its name, such as `Title and Content`.") }))
                    .describe(
                        "Its slide layouts, in its order. One without a name, which no tool can name, is left out.",
                    ),
            }),
        ),
    }),
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session) => ({
        slideMasters: session.presentation.model.slideMasters.summary().map(({ slideLayouts }, index) => ({
            n: index + 1,
            slideLayouts: slideLayouts.flatMap(({ name }) => (name ? [{ name }] : [])),
        })),
    }),
});
