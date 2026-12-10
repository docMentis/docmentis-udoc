import * as z from "zod";

import { MOST_SCALE, RECT, pageNumber, rectOutput, rectRendered, rect } from "../../render.ts";
import { defineTool } from "../../tool.ts";
import { imagePages } from "./pages.ts";

/** A part of an image, as it looks. */
export const imageRenderRect = defineTool({
    name: "render_rect",
    description:
        `Renders a rect of a page of the image as a picture, ${RECT} pixels on its long side, to see a part of it ` +
        "closer than render_image shows it whole: a detail, small text, a face. The rect is in the image's pixels, " +
        "from its top left corner as it shows, as get_structure gives its size. It zooms in up to " +
        `${MOST_SCALE} of the picture's pixels to one of the image's, past which there's nothing more to make ` +
        "out. It gives back the rect it rendered, cut to the image, and its scale, so a place on the picture is a " +
        "place on the image.",
    input: z.strictObject({ page: pageNumber("page").default(1), rect: rect("the image's pixels") }),
    output: z.object({ page: z.int().min(1), ...rectOutput("the image's pixels") }),
    errors: ["no_page", "bad_rect", "layout_not_ready"],
    readOnly: true,
    docTypes: ["image"],
    run: async (session, { page, rect: asked }, context) => ({
        page,
        ...(await rectRendered(session, imagePages, page, asked, context, { what: "image", whole: "image" })),
    }),
});
