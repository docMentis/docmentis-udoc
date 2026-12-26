import * as z from "zod";

import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { showLoops } from "./slide-show.ts";

/** How the presentation's slide show plays: the engine's `patchSlideShow`. */
export const presentationPatchSlideShow = defineTool({
    name: "patch_slide_show",
    description:
        "Sets whether the presentation's slide show starts again after its last slide, until someone ends it, as " +
        "PowerPoint's Loop continuously until 'Esc' does, as one step to undo. For a screen that plays on by itself " +
        "its slides need to move on by themselves too, which patch_slide_transition sets.",
    input: z.strictObject({
        loop: z.boolean().describe("Whether it starts again, rather than ending."),
    }),
    output: z.object({
        loop: z.boolean().describe("Whether it starts again now."),
    }),
    errors: ["kiosk"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { loop }) => {
        const { loops, kiosk } = showLoops(session);
        if (kiosk && !loop) {
            throw new ToolError(
                "kiosk",
                "The slide show is set to be browsed at a kiosk, which always starts again: that is changed in " +
                    "PowerPoint's Set Up Slide Show, not here.",
            );
        }
        if (loop !== loops) session.execute({ presentation: { patchSlideShow: { patch: { loop } } } });
        return { loop: showLoops(session).loops };
    },
});
