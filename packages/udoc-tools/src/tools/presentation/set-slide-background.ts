import * as z from "zod";

import { COLORS, type Fill, GRADIENTS, PATTERNS, fillInput, paintFill } from "../../paint.ts";
import { defineTool } from "../../tool.ts";
import { slidesNamed } from "./slides.ts";

/** What a slide's background is filled with: any fill. */
const filled = fillInput({ gradients: GRADIENTS, patterns: PATTERNS, picture: true });

/** `data`, base64, as bytes. */
function bytesOf(data: string): Uint8Array {
    return Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
}

/** Slides given a background of their own, or their layout's again, as the editor's Background does. */
export const presentationSetSlideBackground = defineTool({
    name: "set_slide_background",
    description:
        "Gives slides a background of their own, as one step to undo, as the editor's Background does: a color, " +
        "a gradient, a pattern, or a picture stretched over the slide. Or takes their own away, so their layout's " +
        "shows again. read_slides gives the background each slide shows.",
    input: z.strictObject({
        slides: z.array(z.string()).min(1).describe("The ids of the slides, as get_structure gives them."),
        background: z
            .union([filled, z.literal("layout")])
            .describe(
                `What they're painted with: a color, ${COLORS} Or \`{ gradient }\`; \`{ pattern }\`; ` +
                    "`{ picture }`, stretched over the slide; or `layout`, for their layout's background.",
            ),
    }),
    output: z.object({}),
    errors: ["no_slide"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slides, background }) => {
        const ids = slidesNamed(session, slides);
        const fill = background as Fill;
        if (typeof fill === "object" && "picture" in fill) {
            const { data, mimeType } = fill.picture;
            session.setSlideBackgroundImage(ids, bytesOf(data), mimeType);
            return {};
        }
        const set = fill === "layout" ? { ids } : { ids, fill: paintFill(fill) };
        session.execute({ presentation: { editSlide: { command: { setSlideBackground: set } } } });
        return {};
    },
});
