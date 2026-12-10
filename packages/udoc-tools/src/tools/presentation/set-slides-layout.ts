import * as z from "zod";

import { shapesOf } from "../../shapes.ts";
import { bodyStory, storyText } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { layoutNamed, numbered, slidesNamed } from "./slides.ts";

/** Slides put on another slide layout, as the editor's Layout menu puts them. */
export const presentationSetSlidesLayout = defineTool({
    name: "set_slides_layout",
    description:
        "Puts slides on another slide layout, as one step to undo, as the editor's Layout menu does. Their " +
        "placeholders follow it: each that holds something takes the new layout's place for it, an empty one is " +
        "replaced, a place left over gets an empty placeholder, and one with no place on the new layout stays, " +
        "at its own size, pushed to the slide's nearer side. Nothing but placeholders moves, and nothing is lost. " +
        "Returns each slide's placeholders after, to fill new ones with replace_text.",
    input: z.strictObject({
        slides: z.array(z.string()).min(1).describe("The ids of the slides, as get_structure gives them."),
        layout: z
            .string()
            .describe(
                "The name of the slide layout to put them on, such as `Two Content`, as list_slide_layouts lists them.",
            ),
    }),
    output: z.object({
        slides: z.array(
            z.object({
                n: z.int().min(1).describe("Its number."),
                id: z.string().describe("Its id."),
                placeholders: z
                    .array(
                        z.object({
                            id: z.string().describe("Its id."),
                            name: z.string().describe("Its name, such as `Title 1`."),
                            placeholder: z.string().describe("The placeholder it fills, such as `title` or `body`."),
                            text: z.string().optional().describe("Absent for an empty one."),
                        }),
                    )
                    .describe("Its placeholders, back to front."),
            }),
        ),
    }),
    errors: ["no_slide", "no_layout"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slides, layout }) => {
        const ids = slidesNamed(session, slides);
        const id = layoutNamed(session, layout, ids[0]);
        session.execute({ presentation: { editSlide: { command: { setSlidesLayout: { ids, layout: id } } } } });
        const { model } = session.presentation;
        return {
            slides: numbered(session, ids).map((slide) => {
                const tree = model.shapeTree({ slide: slide.id }).dump();
                const placeholders = [...(tree ? shapesOf(tree) : [])].flatMap(({ id, nonVisual, textBody }) => {
                    if (!nonVisual.placeholder) return [];
                    const story = bodyStory(textBody);
                    const text = story ? storyText(story).trim() : "";
                    return [
                        {
                            id,
                            name: nonVisual.name,
                            placeholder: nonVisual.placeholder.kind,
                            ...(text ? { text } : {}),
                        },
                    ];
                });
                return { ...slide, placeholders };
            }),
        };
    },
});
