import * as z from "zod";

import { pageNumber, rectAbout, rectOutput, rectRendered, rect } from "../../render.ts";
import { defineTool } from "../../tool.ts";
import { wordprocessingPages } from "./pages.ts";

/** A part of a Word document's page, as it looks. */
export const wordprocessingRenderRect = defineTool({
    name: "render_rect",
    description: rectAbout("page", "points", "as get_structure gives a section's page size and margins"),
    input: z.strictObject({ page: pageNumber("page"), rect: rect("points") }),
    output: z.object({ page: z.int().min(1), ...rectOutput("points") }),
    errors: ["no_page", "bad_rect", "layout_not_ready"],
    readOnly: true,
    docTypes: ["wordprocessing"],
    run: async (session, { page, rect: asked }, context) => ({
        page,
        ...(await rectRendered(session, wordprocessingPages, page, asked, context)),
    }),
});
