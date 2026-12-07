import type { ShapeTree } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { shapesOf } from "../../shapes.ts";
import { oneLine, storyText } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { layoutNames, slideHead } from "./slides.ts";

/** A presentation's slides in order, each by its title and its layout: its table of contents. */
export const presentationListSlides = defineTool({
    name: "list_slides",
    description:
        "Lists every slide in order: its number, id and title, the name of its slide layout, and whether it's " +
        "hidden. Use it to find your way around a large presentation; on a small one, read_slides gives you this " +
        "and every slide's content in one call. It reads every slide, so on a large presentation it takes a while. " +
        "Others may be adding, moving and deleting slides as you work, which changes a slide's number but never " +
        "its id.",
    input: z.strictObject({}),
    output: z.object({
        slides: z.array(
            z.object({
                n: z.int().min(1).describe("Its number, counting from 1, as people see it."),
                id: z.string().describe("Its id, which stays the same as slides are added, moved and deleted."),
                title: z
                    .string()
                    .optional()
                    .describe("The text of its title, on one line. Absent for a slide without one."),
                layout: z
                    .string()
                    .optional()
                    .describe("The name of the slide layout it's built on, such as `Title and Content`."),
                hidden: z.literal(true).optional().describe("Present for a slide the slide show skips."),
            }),
        ),
    }),
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session) => {
        const { model } = session.presentation;
        const layouts = layoutNames(session);
        const slides = model.root.slideIds().map((id, index) => {
            const { n, layout, hidden } = slideHead(session, id, index + 1, layouts);
            const title = titleOf(model.shapeTree({ slide: id }).dump());
            return {
                n,
                id,
                ...(title ? { title } : {}),
                ...(layout !== undefined ? { layout } : {}),
                ...(hidden ? { hidden } : {}),
            };
        });
        return { slides };
    },
});

/** The text of a slide's first title placeholder that holds any, a title slide's included, on one line. */
function titleOf(tree: ShapeTree | undefined): string | undefined {
    for (const { nonVisual, textBody } of tree ? shapesOf(tree) : []) {
        const kind = nonVisual.placeholder?.kind;
        if ((kind === "title" || kind === "centeredTitle") && textBody) {
            const title = oneLine(storyText(textBody.story));
            if (title) return title;
        }
    }
    return undefined;
}
