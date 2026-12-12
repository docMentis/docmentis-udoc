import type { ShapeNode, TextFragment } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { changedNow, substitutionsOutput } from "../../settle.ts";
import { slideStep } from "../../steps.ts";
import { defineTool } from "../../tool.ts";
import { minting } from "../drawing/table/office.ts";
import { type ShapeRead, slideShape, slideShapesRead } from "./read-slides.ts";
import { insertOnTop } from "./shapes.ts";
import { slideNamed } from "./slides.ts";

/** `text`, a paragraph per line, unformatted, so the deck's defaults set it. */
export function linesFragment(text: string): TextFragment {
    return {
        blocks: text
            .replace(/\r\n?/gu, "\n")
            .split("\n")
            .map((line) => ({
                paragraph: {
                    properties: { props: [] },
                    spans: line ? [{ regular: { properties: { props: [] }, text: line } }] : [],
                },
            })),
    };
}

/** The box `node` stands in, with each of `x`, `y`, `width` and `height` that's given in place of its own. */
export function boxed(
    node: ShapeNode,
    {
        x,
        y,
        width,
        height,
    }: { x?: number | undefined; y?: number | undefined; width?: number | undefined; height?: number | undefined },
): ShapeNode {
    const properties = "shape" in node ? node.shape.properties : undefined;
    const { offset, extents } = properties?.transform ?? {};
    if (!properties?.transform || !offset || !extents) throw new Error("The engine placed its text box nowhere.");
    properties.transform = {
        ...properties.transform,
        offset: { x: x ?? offset.x, y: y ?? offset.y },
        extents: { width: width ?? extents.width, height: height ?? extents.height },
    };
    return node;
}

/** A text box on a slide, as the editor's Text Box draws one. */
export const presentationInsertTextBox = defineTool({
    name: "insert_text_box",
    description:
        "Inserts a text box on a slide, on top of its shapes, as one step to undo, as the editor's Text Box draws " +
        "one: a rectangle with no fill or outline holding `text`, wrapped at its width, in the deck's default " +
        "font and size. It stands where a paste of text puts one, centred on the slide, two thirds of its width " +
        "and as tall as its text is likely to run, unless `x`, `y`, `width` or `height` say otherwise. It says it " +
        "fits its text, so PowerPoint resizes it once it's edited there; here it keeps the size it's given. " +
        "Returns it as read_slides gives it, laid out: where it stands and how its text fits it. The text tools " +
        "format its text, set_shape_box moves and sizes it, and set_shapes_fill and patch_shapes_line give it a " +
        "fill or an outline.",
    input: z.strictObject({
        at: z.tuple([slideStep]).describe("Where it goes: `[{ slide }]`, the slide's id."),
        text: z.string().min(1).describe("Its text, a paragraph per line."),
        x: z.number().optional().describe("How far its left edge is from the slide's, in points."),
        y: z.number().optional().describe("How far its top edge is from the slide's, in points."),
        width: z.number().positive().optional().describe("Its width, in points, which its text wraps at."),
        height: z.number().positive().optional().describe("Its height, in points."),
    }),
    output: z.object({
        shape: (slideShape as z.ZodType<ShapeRead>).describe(
            "The text box, as read_slides gives it, laid out: where it stands on the slide and how its text fits it.",
        ),
        substitutions: substitutionsOutput,
    }),
    errors: ["no_slide", "layout_not_ready"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { at: [step], text, ...box }, context) => {
        slideNamed(session, step.slide);
        const mint = minting(session);
        const [id, story] = [mint(), mint()];
        const node = session.presentation.pastedTextBox(id, story, linesFragment(text));
        if (!node) throw new Error("The engine made no text box of the text.");
        insertOnTop(session, step, boxed(node, box));
        return await changedNow(session, context, "read_slides", () => ({
            shape: slideShapesRead(session, step, [id])[0]!,
        }));
    },
});
