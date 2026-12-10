import * as z from "zod";

import { pageNumber, rectAbout, rectOutput, rectRendered, rect } from "../../render.ts";
import { defineTool } from "../../tool.ts";
import { presentationSlides } from "./place.ts";

/** A part of a slide, as it looks. */
export const presentationRenderRect = defineTool({
    name: "render_rect",
    description: rectAbout("slide", "points", "as read_slides gives a shape's box"),
    input: z.strictObject({ slide: pageNumber("slide"), rect: rect("points") }),
    output: z.object({ slide: z.int().min(1), ...rectOutput("points") }),
    errors: ["no_slide", "bad_rect", "layout_not_ready"],
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session, { slide, rect: asked }, context) => ({
        slide,
        ...(await rectRendered(session, presentationSlides, slide, asked, context, {
            what: "slide",
            missing: "no_slide",
        })),
    }),
});
