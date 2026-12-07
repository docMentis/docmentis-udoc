import type { WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../error.ts";
import { shapesOf } from "../../shapes.ts";
import { defineTool } from "../../tool.ts";
import { insertedSlides, numbered } from "./slides.ts";

/** A new slide, built on a slide layout, as the editor's New Slide adds one. */
export const presentationAddSlide = defineTool({
    name: "add_slide",
    description:
        "Adds a slide, as one step to undo, as the editor's New Slide does: built on a slide layout, with the " +
        "layout's placeholders for its title, its body and the like, empty, for set_shape_text to fill. The " +
        "slides from where it goes on move down one. Returns its number, its id and its placeholders.",
    input: z.strictObject({
        at: z.int().min(1).optional().describe("The number it's to have. Absent for after the last slide."),
        layout: z
            .string()
            .optional()
            .describe(
                "The name of the slide layout to build it on, such as `Title and Content`; list_slides gives each " +
                    "slide's. Absent for the one the slide before it is built on.",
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
        if (id === undefined) throw new Error("the engine added no slide");
        const tree = model.shapeTree({ slide: id }).dump();
        const shapes = [...(tree ? shapesOf(tree) : [])].map(({ id, nonVisual }) => ({
            id,
            name: nonVisual.name,
            ...(nonVisual.placeholder ? { placeholder: nonVisual.placeholder.kind } : {}),
        }));
        return { ...numbered(session, [id])[0]!, shapes };
    },
});

/**
 * The id of the slide layout named `name`, matched as written or else in any
 * case: where two slide masters each have one, the one in the slide master of
 * slide `along`'s. Rejects with a `no_layout` `ToolError` where none is named so.
 */
function layoutNamed(session: WasmSession, name: string, along: string | undefined): string {
    const masters = session.presentation.model.slideMasters.summary();
    const layouts = masters.flatMap(({ slideLayouts }) => slideLayouts.map((layout) => ({ ...layout, slideLayouts })));
    const fold = (text: string) => text.trim().toLowerCase();
    let named = layouts.filter((layout) => layout.name === name);
    if (named.length === 0)
        named = layouts.filter((layout) => layout.name !== null && fold(layout.name) === fold(name));
    if (named.length === 0) {
        throw new ToolError(
            "no_layout",
            `No slide layout is named \`${name}\`. The presentation's slide layouts: ${layoutList(session)}.`,
        );
    }
    const its = along !== undefined ? session.presentation.model.slide(along).slideLayoutId() : undefined;
    return (named.find(({ slideLayouts }) => slideLayouts.some(({ id }) => id === its)) ?? named[0]!).id;
}

/** The names of the presentation's slide layouts, each once, for a model to choose from. */
function layoutList(session: WasmSession): string {
    const names = session.presentation.model.slideMasters
        .summary()
        .flatMap(({ slideLayouts }) => slideLayouts.flatMap(({ name }) => (name ? [name] : [])));
    return [...new Set(names)].map((name) => `\`${name}\``).join(", ");
}
