import * as z from "zod";

import { ToolError } from "../../error.ts";
import { shapesOf } from "../../shapes.ts";
import { defineTool } from "../../tool.ts";
import { insertedSlides, layoutList, layoutNamed, numbered } from "./slides.ts";

/** A new slide, built on a slide layout, as the editor's New Slide inserts one. */
export const presentationCreateSlide = defineTool({
    name: "create_slide",
    description:
        "Inserts a slide, as one step to undo, as the editor's New Slide does: built on a slide layout, with the " +
        "layout's placeholders for its title, its body and the like, empty, for replace_text to fill. The " +
        "slides from where it goes on move down one. Returns its number, its id and its placeholders.",
    input: z.strictObject({
        at: z.int().min(1).optional().describe("The number it's to have. Absent for after the last slide."),
        layout: z
            .string()
            .optional()
            .describe(
                "The name of the slide layout to build it on, such as `Title and Content`, as list_slide_layouts " +
                    "lists them. Absent for the one the slide before it is built on.",
            ),
    }),
    output: z.object({
        n: z.int().min(1).describe("Its number, counting from 1."),
        id: z.string().describe("Its id."),
        shapes: z
            .array(
                z.object({
                    id: z.string().describe("Its id."),
                    name: z.string().describe("Its name, such as `Title 1`."),
                    placeholder: z.string().optional().describe("The placeholder it fills, such as `title` or `body`."),
                }),
            )
            .describe("Its shapes, back to front: the placeholders its layout gives it, empty."),
    }),
    errors: ["no_layout"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { at, layout }) => {
        const { model } = session.presentation;
        const ids = model.root.slideIds();
        const index = Math.min((at ?? Infinity) - 1, ids.length);
        // What it's to be built on, or what the engine builds it on: the slide it follows'.
        const along = ids[index - 1] ?? ids[0];
        const named = layout !== undefined ? { layout: layoutNamed(session, layout, along) } : {};
        if (along === undefined && layout === undefined) {
            throw new ToolError(
                "no_layout",
                `The presentation has no slide to take a slide layout from: name one. Its slide layouts: ` +
                    `${layoutList(session)}.`,
            );
        }
        const outcome = session.execute({
            presentation: { editSlide: { command: { createSlide: { index, ...named } } } },
        });
        const [id] = insertedSlides(outcome);
        if (id === undefined) throw new Error("the engine inserted no slide");
        const tree = model.shapeTree({ slide: id }).dump();
        const shapes = [...(tree ? shapesOf(tree) : [])].map(({ id, nonVisual }) => ({
            id,
            name: nonVisual.name,
            ...(nonVisual.placeholder ? { placeholder: nonVisual.placeholder.kind } : {}),
        }));
        return { ...numbered(session, [id])[0]!, shapes };
    },
});
