import * as z from "zod";

import { png, pngOutput } from "../../image.ts";
import { defineTool } from "../../tool.ts";

/** The pixels on a picture's long side. */
const SIZE = 1024;

/** The most slides one call renders. */
const LIMIT = 10;

/** The plane of a presentation's slides: a page per slide, in slide order. */
const SLIDES = 0;

/** Slides as they look. */
export const presentationRenderSlides = defineTool({
    name: "render_slides",
    description:
        `Renders slides \`from\` to \`to\` as pictures, each as it looks on screen, ${SIZE} pixels on its long ` +
        "side, to see what read_slides can't say: colors, pictures and charts, how the shapes sit together, " +
        `whether text fits its box. It renders at most ${LIMIT} a call, and \`next\` says where to go on. A ` +
        "picture costs as much as some 800 tokens of text, so render the slides you need to see. Others may be " +
        "editing as you look, which can change what a slide shows, and its number, but never its id.",
    input: z.strictObject({
        from: z.int().min(1).default(1).describe("The number of the first slide to render."),
        to: z.int().min(1).optional().describe("The number of the last slide to render. Absent for the last of all."),
    }),
    output: z.object({
        slides: z.array(
            z.object({
                n: z.int().min(1).describe("Its number, counting from 1, as people see it."),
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
    }),
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session, { from, to }) => {
        const { layout, model } = session.presentation;
        const ids = model.root.slideIds();
        const last = Math.min(to ?? ids.length, ids.length);
        const slides = [];
        for (let n = from; n <= last; n++) {
            if (slides.length === LIMIT) return { slides, next: n };
            const page = n - 1;
            // Laid out as the slides plane is, whichever the viewers show.
            layout.plane(SLIDES).update({ pages: { start: page, limit: page } });
            const { width, height } = session.pageDisplaySize(SLIDES, page);
            const bytes = session.exportPageToBytes(SLIDES, page, { png: { scale: SIZE / Math.max(width, height) } });
            slides.push({ n, id: ids[page]!, image: png(bytes) });
        }
        return { slides };
    },
});
