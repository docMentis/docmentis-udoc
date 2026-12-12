import type { ShapePlaceholderType } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital } from "../../address.ts";
import { executeAll } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { anyShape } from "../../shapes.ts";
import { defineTool } from "../../tool.ts";
import { shapesChanged, shapesIn, shapesNow } from "../drawing/shape/office.ts";
import { ARRANGED_ERRORS, arranged, nodesOf } from "./arrange.ts";
import { transformOf } from "./set-shape-transform.ts";
import { presentationShapes } from "./shapes.ts";

/** The kinds of placeholder a shape fills. */
const KINDS = [
    "title",
    "body",
    "centeredTitle",
    "subTitle",
    "dateTime",
    "slideNumber",
    "footer",
    "header",
    "object",
    "chart",
    "table",
    "clipArt",
    "diagram",
    "media",
    "slideImage",
    "picture",
] as const satisfies readonly ShapePlaceholderType[];

/** A shape on a slide made a placeholder, filling a slot of its slide layout: the engine's `setShapePlaceholder`. */
export const presentationSetShapePlaceholder = defineTool({
    name: "set_shape_placeholder",
    description:
        "Makes shapes on a slide fill a placeholder of its slide layout, as one step to undo: each then takes " +
        "the layout's look for that placeholder, its text's included where it states none of its own, as " +
        "read_slides' `placeholder` tells. With `keepPlace` each stays where it stands; otherwise it goes where " +
        "the layout's placeholder is, and moves with it. A shape that fills a placeholder already fills this one " +
        `instead. Returns ${presentationShapes.nowSaid}.`,
    input: z.strictObject({
        ...arranged,
        placeholder: z
            .enum(KINDS)
            .describe("Which kind of placeholder, as read_slides names one: such as `title`, `body` or `subTitle`."),
        index: z
            .int()
            .min(0)
            .optional()
            .describe(
                "Which of the layout's placeholders of that kind, by its own number, where it has more than one, " +
                    "such as a second body. None for the first.",
            ),
        keepPlace: z.boolean().optional().describe("Whether each is to stay where it stands. Not where not given."),
    }),
    output: shapesNow(presentationShapes),
    errors: [...ARRANGED_ERRORS, "not_placeholder", "layout_not_ready"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, input, context) => {
        const at = shapesIn(session, presentationShapes, input);
        const [tree] = at.trees;
        const commands = nodesOf(at).map(({ id, node, name }) => {
            if ("group" in node || "connector" in node) {
                throw new ToolError(
                    "not_placeholder",
                    `${capital(name)} is a ${Object.keys(node)[0]}, which fills no placeholder.`,
                );
            }
            const was = anyShape(node).nonVisual.placeholder;
            return tree!.edit({
                setShapePlaceholder: {
                    id,
                    placeholder: {
                        kind: input.placeholder,
                        index: input.index ?? null,
                        size: was?.size ?? "full",
                        orientation: was?.orientation ?? "horizontal",
                        hasCustomPrompt: was?.hasCustomPrompt ?? false,
                    },
                    transform: input.keepPlace ? transformOf(node) : null,
                },
            });
        });
        executeAll(session, commands);
        return await shapesChanged(session, presentationShapes, input, context);
    },
});
