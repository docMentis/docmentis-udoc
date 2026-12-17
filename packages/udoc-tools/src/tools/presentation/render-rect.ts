import * as z from "zod";

import { pageNumber, rectAbout, rectOutput, rectRendered, rect } from "../../render.ts";
import { defineTool } from "../../tool.ts";
import { presentationShown } from "./place.ts";

/** A part of a slide, as it looks. */
export const presentationRenderRect = defineTool({
    name: "render_rect",
    description:
        rectAbout("slide", "points", "as read_slides gives a shape's box") +
        " In Notes Page view it's a rect of the page the slide's notes print on, where the slide is drawn smaller, so " +
        "the boxes read_slides gives don't hold: take it from render_slides' picture.",
    input: z.strictObject({ slide: pageNumber("slide"), rect: rect("points") }),
    output: z.object({ slide: z.int().min(1), ...rectOutput("points") }),
    errors: ["no_slide", "bad_rect", "layout_not_ready"],
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session, { slide, rect: asked }, context) => ({
        slide,
        ...(await rectRendered(session, presentationShown, slide, asked, context, {
            what: "slide",
            missing: "no_slide",
        })),
    }),
});
