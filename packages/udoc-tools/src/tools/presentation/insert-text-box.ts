import type { ShapeNode } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { changedNow, substitutionsOutput } from "../../settle.ts";
import { slideStep } from "../../steps.ts";
import { defineTool } from "../../tool.ts";
import { minting } from "../drawing/table/office.ts";
import { type ShapeRead, slideShape, slideShapesRead } from "./read-slides.ts";
import { insertOnTop, slideSizeOf } from "./shapes.ts";
import { slideNamed } from "./slides.ts";

/** How big text is where nothing sizes it, in points: the size a text box's height is guessed from. */
const DEFAULT_SIZE = 18;

/** How tall a line of text is, as a share of its size. */
const LINE_HEIGHT = 1.2;

/** How wide a character is on average, as a share of its size. */
const CHARACTER_WIDTH = 0.5;

/** A text box's insets, in points: across its sides and down its top and bottom. */
const INSET_SIDE = 7.2;
const INSET_END = 3.6;

/** `text`'s lines, a paragraph each. */
function lines(text: string): string[] {
    return text.replace(/\r\n?/gu, "\n").split("\n");
}

/**
 * How tall `paragraphs` likely run across `across` points, in the default
 * size: each as many lines as its characters fill, an average character half
 * as wide as it's tall, one line at least.
 */
function textHeight(paragraphs: readonly string[], across: number): number {
    return paragraphs.reduce((height, paragraph) => {
        const count = Math.max(
            Math.ceil(([...paragraph].length * CHARACTER_WIDTH * DEFAULT_SIZE) / Math.max(across, 1)),
            1,
        );
        return height + count * DEFAULT_SIZE * LINE_HEIGHT;
    }, 0);
}

/** A text box on a slide, as the editor's Text Box draws one. */
export const presentationInsertTextBox = defineTool({
    name: "insert_text_box",
    description:
        "Inserts a text box on a slide, on top of its shapes, as one step to undo, as the editor's Text Box draws " +
        "one: a rectangle with no fill or outline holding `text`, wrapped at its width, in the deck's default " +
        "font and size. It stands where a paste of text puts one, centred on the slide, two thirds of its width " +
        "and as tall as its text is likely to run at its width, unless `x`, `y`, `width` or `height` say " +
        "otherwise. It says it " +
        "fits its text, so PowerPoint resizes it once it's edited there; here it keeps the size it's given. " +
        "Returns it as read_slides gives it, laid out: where it stands and how its text fits it. The text tools " +
        "format its text, set_shape_transform moves and sizes it, and set_shape_fill and set_shape_line give it a " +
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
        const paragraphs = lines(text);
        const slide = slideSizeOf(session);
        const wide = box.width ?? (slide.width * 2) / 3;
        const high = box.height ?? textHeight(paragraphs, wide - 2 * INSET_SIDE) + 2 * INSET_END;
        const node = {
            shape: {
                id,
                nonVisual: { name: "TextBox", description: null, title: null, hidden: false, placeholder: null },
                properties: {
                    transform: {
                        offset: {
                            x: box.x ?? (slide.width - wide) / 2,
                            y: box.y ?? Math.max((slide.height - high) / 2, 0),
                        },
                        extents: { width: wide, height: high },
                        rotation: 0,
                        flipH: false,
                        flipV: false,
                    },
                    geometry: { preset: { preset: "rect", adjustValues: [] } },
                    fill: null,
                    line: null,
                    effects: null,
                    scene3d: null,
                    shape3d: null,
                },
                style: null,
                textBody: {
                    properties: { wrap: "square", autoFit: "shape" },
                    content: {
                        story: {
                            id: story,
                            blocks: paragraphs.map((line) => ({
                                paragraph: {
                                    properties: { props: [] },
                                    spans: line ? [{ regular: { properties: { props: [] }, text: line } }] : [],
                                    end: { mark: { properties: { props: [] } } },
                                },
                            })),
                        },
                    },
                },
                textTransform: null,
                diagramPoint: null,
            },
        } as ShapeNode;
        insertOnTop(session, step, node);
        return await changedNow(session, context, "read_slides", () => ({
            shape: slideShapesRead(session, step, [id])[0]!,
        }));
    },
});
