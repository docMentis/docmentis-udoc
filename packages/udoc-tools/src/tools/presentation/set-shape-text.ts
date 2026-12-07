import type { ShapeCommand } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../error.ts";
import { rewriting } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { shapeOn, textless } from "./shapes.ts";

/** A shape's text, set: what it said replaced whole, each paragraph in the format of the one it takes the place of. */
export const presentationSetShapeText = defineTool({
    name: "set_shape_text",
    description:
        "Sets a shape's text: all it says replaced by `text`, a paragraph per line, as one step to undo. Each " +
        "paragraph keeps the format of the one in its place, in order, the last taking the last's: its bullet, " +
        "level and alignment, and its first character's font, size and color. A shape without text, such as a " +
        "drawn rectangle, gets it. read_slides gives the slide's and the shape's ids. Text longer than what it " +
        "replaces can overflow its shape: render_slides shows whether it fits.",
    input: z.strictObject({
        slide: z.string().describe("The id of the slide the shape is on."),
        shape: z.string().describe("The shape's id."),
        text: z.string().describe("Its new text, a line per paragraph. Empty clears it."),
    }),
    output: z.object({}),
    errors: ["no_slide", "no_shape", "no_text"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, shape, text }) => {
        const { node } = shapeOn(session, slide, shape);
        if (!("shape" in node)) throw new ToolError("no_text", `Shape ${shape} ${textless(node)}`);
        const story = node.shape.textBody?.story;
        if (!story && text === "") return {};
        const command: ShapeCommand = story
            ? { editShapeText: { id: shape, command: rewriting(story, text) } }
            : { addShapeText: { id: shape, command: rewriting(undefined, text) } };
        session.execute({ presentation: { editShape: { container: { slide }, command } } });
        return {};
    },
});
