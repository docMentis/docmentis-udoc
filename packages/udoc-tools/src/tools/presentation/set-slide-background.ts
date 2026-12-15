import * as z from "zod";

import { COLORS, type Fill, GRADIENTS, PATTERNS, fillInput, paintFill } from "../../paint.ts";
import { OFFICE_PICTURES, PICTURE_ERRORS, imageFill, pictureFile, staged } from "../../picture.ts";
import { defineTool } from "../../tool.ts";
import { slidesNamed } from "./slides.ts";

/** What a slide's background is filled with: any fill. */
const filled = fillInput({ gradients: GRADIENTS, patterns: PATTERNS, picture: true });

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
                    `\`{ picture }\`, ${OFFICE_PICTURES}, stretched over the slide; or \`layout\`, for their ` +
                    "layout's background.",
            ),
    }),
    output: z.object({}),
    errors: ["no_slide", ...PICTURE_ERRORS],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slides, background }, context) => {
        const fill = background as Fill;
        const file =
            typeof fill === "object" && "picture" in fill ? await pictureFile(context, fill.picture) : undefined;
        const ids = slidesNamed(session, slides);
        const set = file
            ? { ids, fill: { blip: imageFill(staged(session, file).id) } }
            : fill === "layout"
              ? { ids }
              : { ids, fill: paintFill(fill as Exclude<Fill, { picture: unknown }>) };
        session.execute({ presentation: { editSlide: { command: { setSlideBackground: set } } } });
        return {};
    },
});
