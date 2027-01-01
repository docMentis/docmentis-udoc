import * as z from "zod";

import { pngOutput } from "../../image.ts";
import { LIMIT, pagesRendered, SIZES, size } from "../../render.ts";
import { substitutionsOutput } from "../../settle.ts";
import { defineTool } from "../../tool.ts";
import { presentationShown } from "./place.ts";

/** Slides as they look. */
export const presentationRenderSlides = defineTool({
    name: "render_slides",
    description:
        "Renders slides `from` to `to` as pictures, each whole as it looks on screen, to see what read_slides " +
        "can't say: colors, pictures and charts, how the shapes sit together, whether text fits its box. It renders " +
        `at most ${LIMIT} a call, and \`next\` says where to go on. A picture at the \`standard\` size, ` +
        `${SIZES.standard} pixels on its long side, costs as much as some 800 tokens of text, and a \`thumbnail\` ` +
        "a quarter of that, so render the slides you need to see; render_rect shows a part of one closer. In " +
        "Notes Page view each is the page its notes print on, the slide above them. It waits for the fonts and " +
        "pictures the slides ask for, and says which fonts aren't here and what stood in for them. Others may be " +
        "editing as you look, which can change what a slide shows, and its number, but never its id.",
    input: z.strictObject({
        from: z.int().min(1).default(1).describe("The number of the first slide to render."),
        to: z.int().min(1).optional().describe("The number of the last slide to render. Absent for the last of all."),
        size,
    }),
    output: z.object({
        slides: z.array(
            z.object({
                n: z.int().min(1).describe("Its number, counting from 1, as get_structure counts."),
                id: z.string().describe("Its id, which stays the same as slides are added, moved and deleted."),
                image: pngOutput,
            }),
        ),
        next: z
            .int()
            .min(1)
            .optional()
            .describe(
                `The number of the next slide to render, where this stopped short of \`to\` at ${LIMIT}: render ` +
                    "again from it. Absent where it rendered through `to`.",
            ),
        substitutions: substitutionsOutput,
    }),
    errors: ["layout_not_ready"],
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session, input, context) => {
        const ids = session.presentation.model.root.slideIds();
        const { pages, ...rest } = await pagesRendered(session, presentationShown, input, context);
        return { slides: pages.map(({ n, image }) => ({ n, id: ids[n - 1]!, image })), ...rest };
    },
});
