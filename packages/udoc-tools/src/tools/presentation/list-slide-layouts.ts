import type { ShapePlaceholderType, ShapeTree } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { anyShape } from "../../shapes.ts";
import { defineTool } from "../../tool.ts";

/** A presentation's slide layouts, slide master by slide master, as the editor's New Slide menu lists them. */
export const presentationListSlideLayouts = defineTool({
    name: "list_slide_layouts",
    description:
        "Lists the presentation's slide layouts by name, as the editor's New Slide menu does: those create_slide and " +
        "set_slide_layout take, by name. Each comes with the placeholders a slide built on it gets, such as a " +
        "`title` and a `body`, as create_slide gives them, empty. A presentation with more than one slide master has " +
        "layouts of each, and where two have a layout of one name, create_slide takes the one in the slide master of " +
        "the slide before the new one, and set_slide_layout the one in the slides' own. It reads the slide " +
        "masters and their layouts, no slide, so it's quick. get_structure says which slides are on which layout.",
    input: z.strictObject({}),
    output: z.object({
        slideMasters: z.array(
            z.object({
                n: z.int().min(1).describe("Its number, counting from 1, in the presentation's order."),
                slideLayouts: z
                    .array(
                        z.object({
                            name: z.string().describe("Its name, such as `Title and Content`."),
                            placeholders: z
                                .array(z.string())
                                .describe(
                                    "The placeholders a slide built on it gets, back to front, by kind, such as " +
                                        "`title`, `subTitle`, `body`, `object` or `picture`. A footer, a date and a " +
                                        "slide number, which it gets where the presentation turns them on, " +
                                        "aren't among them.",
                                ),
                        }),
                    )
                    .describe(
                        "Its slide layouts, in its order. One without a name, which no tool can name, is left out.",
                    ),
            }),
        ),
    }),
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session) => {
        const { model } = session.presentation;
        return {
            slideMasters: model.slideMasters.summary().map(({ slideLayouts }, index) => ({
                n: index + 1,
                slideLayouts: slideLayouts.flatMap(({ id, name }) =>
                    name ? [{ name, placeholders: placeholdersOf(model.slideLayout(id).shapeTree.dump()) }] : [],
                ),
            })),
        };
    },
});

/** The placeholders of a slide layout a slide built on it doesn't always get: only where the presentation turns them on. */
const CHROME: ReadonlySet<ShapePlaceholderType> = new Set(["dateTime", "slideNumber", "footer", "header"]);

/**
 * The kinds of the placeholders a slide built on a slide layout of `tree`
 * always gets, as the engine gives a new slide them: those at the tree's top,
 * but a footer, a date, a slide number and a header.
 */
function placeholdersOf(tree: ShapeTree): ShapePlaceholderType[] {
    if (!("group" in tree.root)) return [];
    return tree.root.group.children.flatMap((node) => {
        const kind = anyShape(node).nonVisual.placeholder?.kind;
        return kind !== undefined && !CHROME.has(kind) ? [kind] : [];
    });
}
