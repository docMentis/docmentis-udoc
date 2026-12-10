import * as z from "zod";

import { pageNumber, rectAbout, rectOutput, rectRendered, rect } from "../../render.ts";
import { defineTool } from "../../tool.ts";
import { portablePages } from "./pages.ts";

/** A part of a PDF's page, as it looks. */
export const portableRenderRect = defineTool({
    name: "render_rect",
    description: rectAbout("page", "points", "as read_pages gives a link's or an annotation's box"),
    input: z.strictObject({ page: pageNumber("page"), rect: rect("points") }),
    output: z.object({ page: z.int().min(1), ...rectOutput("points") }),
    errors: ["no_page", "bad_rect", "layout_not_ready"],
    readOnly: true,
    docTypes: ["portable"],
    run: async (session, { page, rect: asked }, context) => ({
        page,
        ...(await rectRendered(session, portablePages, page, asked, context)),
    }),
});
