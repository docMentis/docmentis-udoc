import * as z from "zod";

import { automationRead, automationSaid } from "../../automation.ts";
import { defineTool } from "../../tool.ts";

/**
 * A presentation's structure, from its root and the automation part it names:
 * its slides in order, what groups and plays them, and whether it's a template.
 */
export const presentationGetStructure = defineTool({
    name: "get_structure",
    description:
        "Gives the presentation's structure without its content: every slide in order, by number and id; the " +
        "sections they're grouped in and the custom shows; the slide size; and whether it's a template, or an " +
        "instance made from one. Use it to find your way around the presentation and decide what to read. It " +
        "reads the presentation's root, and its automation, no slide, so it's quick however large the " +
        "presentation is. Others may be adding, moving and deleting slides as you work, which changes a slide's " +
        "number but never its id.",
    input: z.strictObject({}),
    output: z.object({
        slideSize: z
            .object({ width: z.number(), height: z.number() })
            .optional()
            .describe("Every slide's size, in points, 72 to the inch. Absent where the file gives none."),
        automation: automationSaid("presentation"),
        sections: z
            .array(
                z.object({
                    name: z.string(),
                    from: z.int().min(1).optional().describe("Its first slide's number. Absent for an empty section."),
                    to: z.int().min(1).optional().describe("Its last slide's number. Absent for an empty section."),
                }),
            )
            .optional()
            .describe("The sections the slides are grouped in, in order. Absent for a presentation without sections."),
        customShows: z
            .array(
                z.object({
                    name: z.string(),
                    slides: z.array(z.int().min(1)).describe("The numbers of the slides it shows, in its order."),
                }),
            )
            .optional()
            .describe(
                "Named orders of some of the slides, which a slide show can show instead of the whole " +
                    "presentation. Absent for a presentation without any.",
            ),
        slides: z.array(
            z.object({
                n: z.int().min(1).describe("Its number, counting from 1, as people see it."),
                id: z.string().describe("Its id, which stays the same as slides are added, moved and deleted."),
            }),
        ),
    }),
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session) => {
        // The root, and the automation part it names: no slide, nor any other part.
        const { root, automation } = session.presentation.model;
        const ids = root.slideIds();
        const numbers = new Map(ids.map((id, index) => [id, index + 1]));
        // A slide deleted since stays named by a show until a save drops it.
        const numbered = (ids: readonly string[]) => ids.flatMap((id) => numbers.get(id) ?? []);
        const slideSize = root.slideSize();
        const sections = root.slideSectionList().sections.map(({ name, slideIds }) => {
            const slides = numbered(slideIds);
            return slides.length === 0 ? { name } : { name, from: Math.min(...slides), to: Math.max(...slides) };
        });
        const customShows = root.customShows().map(({ name, slideIds }) => ({ name, slides: numbered(slideIds) }));
        const slides = ids.map((id, index) => ({ n: index + 1, id }));
        return {
            ...(slideSize !== undefined ? { slideSize: { width: slideSize.width, height: slideSize.height } } : {}),
            ...automationRead(automation.dump()),
            ...(sections.length > 0 ? { sections } : {}),
            ...(customShows.length > 0 ? { customShows } : {}),
            slides,
        };
    },
});
