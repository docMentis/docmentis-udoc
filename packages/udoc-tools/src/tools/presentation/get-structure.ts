import type { ShapeTree, SlideCommentList } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { shapesOf } from "../../shapes.ts";
import { countWords, oneLine, storyText } from "../../text.ts";
import { defineTool } from "../../tool.ts";

/** A presentation's structure: its slides in order, each summarized, and what groups and plays them. */
export const presentationGetStructure = defineTool({
    name: "get_structure",
    description:
        "Gives the presentation's structure without its content: every slide in order, with its number, id, title " +
        "and layout, whether it's hidden, how many words its speaker notes hold and how many comment threads on it " +
        "are open; and the slide size, the sections, the custom shows, and whether the presentation is a template. " +
        "Use it to find your way around the presentation. It reads every slide, so on a large presentation it takes " +
        "a while: call it when you need the whole presentation, and again only when it may have changed. Others may " +
        "be adding, moving and deleting slides as you work, which changes a slide's number but never its id.",
    input: z.strictObject({}),
    output: z.object({
        slideSize: z
            .object({ width: z.number(), height: z.number() })
            .optional()
            .describe("Every slide's size, in points, 72 to the inch. Absent where the file gives none."),
        template: z
            .enum(["template", "instance"])
            .optional()
            .describe(
                "`template` for a presentation that makes other presentations, its bindings filled in from data; " +
                    "`instance` for a presentation made from one. Absent for a plain presentation.",
            ),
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
                title: z
                    .string()
                    .optional()
                    .describe("The text of its title, on one line. Absent for a slide without one."),
                layout: z
                    .string()
                    .optional()
                    .describe("The name of the slide layout it's built on, such as `Title and Content`."),
                hidden: z.literal(true).optional().describe("Present for a slide the slide show skips."),
                notes: z
                    .int()
                    .min(1)
                    .optional()
                    .describe("How many words its speaker notes hold. Absent for a slide without notes."),
                comments: z
                    .int()
                    .min(1)
                    .optional()
                    .describe("How many comment threads on it are open. Absent for none."),
            }),
        ),
    }),
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session) => {
        const { model } = session.presentation;
        const ids = model.root.slideIds();
        const numbers = new Map(ids.map((id, index) => [id, index + 1]));
        // A slide deleted since stays named by a show until a save drops it.
        const numbered = (ids: readonly string[]) => ids.flatMap((id) => numbers.get(id) ?? []);
        const slideSize = model.root.slideSize();
        const role = model.automation.dump()?.role;
        const sections = model.root.slideSectionList().sections.map(({ name, slideIds }) => {
            const slides = numbered(slideIds);
            return slides.length === 0 ? { name } : { name, from: Math.min(...slides), to: Math.max(...slides) };
        });
        const customShows = model.root
            .customShows()
            .map(({ name, slideIds }) => ({ name, slides: numbered(slideIds) }));
        const layouts = new Map(
            model.slideMasters.summary().flatMap(({ slideLayouts }) => slideLayouts.map(({ id, name }) => [id, name])),
        );
        const slides = ids.map((id, index) => {
            const slide = model.slide(id);
            const title = titleOf(model.shapeTree({ slide: id }).dump());
            const layout = layouts.get(slide.slideLayoutId());
            const notes = notesWords(model.shapeTree({ notes: id }).dump());
            const comments = openThreads(slide.comments.dump());
            return {
                n: index + 1,
                id,
                ...(title ? { title } : {}),
                ...(layout ? { layout } : {}),
                ...(!slide.show() ? { hidden: true as const } : {}),
                ...(notes > 0 ? { notes } : {}),
                ...(comments > 0 ? { comments } : {}),
            };
        });
        return {
            ...(slideSize !== undefined ? { slideSize: { width: slideSize.width, height: slideSize.height } } : {}),
            ...(role !== undefined
                ? { template: "template" in role ? ("template" as const) : ("instance" as const) }
                : {}),
            ...(sections.length > 0 ? { sections } : {}),
            ...(customShows.length > 0 ? { customShows } : {}),
            slides,
        };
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

/** How many words a slide's speaker notes hold: those of its notes' body placeholders. */
function notesWords(tree: ShapeTree | undefined): number {
    let words = 0;
    for (const { nonVisual, textBody } of tree ? shapesOf(tree) : []) {
        if (nonVisual.placeholder?.kind === "body" && textBody) words += countWords(storyText(textBody.story));
    }
    return words;
}

/** How many comment threads are open: each opened by a comment that answers none, neither resolved nor closed. */
function openThreads(list: SlideCommentList | undefined): number {
    return (list?.comments ?? []).filter(
        ({ comment }) => comment.replyTo === undefined && (comment.status ?? "active") === "active",
    ).length;
}
