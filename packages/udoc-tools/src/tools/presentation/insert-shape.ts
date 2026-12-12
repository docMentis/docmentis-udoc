import type {
    PaintColor,
    PaintLine,
    PaintLineEnd,
    PaintSchemeColor,
    ShapeNode,
    ShapeNonVisualProperties,
    ShapePoint,
    ShapePresetGeometryType,
    ShapeProperties,
    ShapeStyle,
    TextBlock,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../error.ts";
import { presetDefinition } from "../../geometry.ts";
import { changedNow, substitutionsOutput } from "../../settle.ts";
import { slideStep, type SlideStep } from "../../steps.ts";
import { defineTool, type ToolContext } from "../../tool.ts";
import { noPreset, PRESETS } from "../drawing/shape/set-shapes-geometry.ts";
import { minting } from "../drawing/table/office.ts";
import { type ShapeRead, slideShape, slideShapesRead } from "./read-slides.ts";
import { insertOnTop } from "./shapes.ts";
import { slideNamed } from "./slides.ts";

/** DrawingML's presets for a line, drawn from one point to another as a connector. */
const LINES: ReadonlySet<string> = new Set([
    "line",
    "lineInv",
    "straightConnector1",
    "bentConnector2",
    "bentConnector3",
    "bentConnector4",
    "bentConnector5",
    "curvedConnector2",
    "curvedConnector3",
    "curvedConnector4",
    "curvedConnector5",
]);

/** The presets that are an open outline — an arc, a bracket or a brace — styled as a line is. */
const OUTLINES: ReadonlySet<string> = new Set([
    "arc",
    "leftBracket",
    "rightBracket",
    "leftBrace",
    "rightBrace",
    "bracketPair",
    "bracePair",
]);

/** The theme color `name`, darkened by `shade` when given, a fraction. */
function scheme(name: PaintSchemeColor, shade?: number): PaintColor {
    return { base: { scheme: name }, transforms: shade === undefined ? [] : [{ shade }] };
}

/** A shape's theme style, as PowerPoint gives a shape it inserts: filled with the first accent, outlined in it
 *  darkened, its text in the light text color. */
const SHAPE_STYLE: ShapeStyle = {
    lineRef: { index: 2, color: scheme("accent1", 0.15) },
    fillRef: { index: 1, color: scheme("accent1") },
    effectRef: { index: 0, color: scheme("accent1") },
    fontRef: { index: "minor", color: scheme("light1") },
};

/** A line's theme style, and an open outline's: outlined in the first accent, unfilled, its text in the dark
 *  text color. */
const LINE_STYLE: ShapeStyle = {
    lineRef: { index: 1, color: scheme("accent1") },
    fillRef: { index: 0, color: scheme("accent1") },
    effectRef: { index: 0, color: scheme("accent1") },
    fontRef: { index: "minor", color: scheme("text1") },
};

/** An arrowhead, sized by the line it ends. */
const ARROWHEAD: PaintLineEnd = { kind: "triangle", width: null, length: null };

/** The ends of a line it draws arrowheads at. */
type Arrows = "end" | "both";

/** A shape's own outline, which a line states its arrowheads in, the rest from its style. */
function arrowheads(arrows: Arrows): PaintLine {
    return {
        width: null,
        cap: null,
        compound: null,
        align: null,
        fill: null,
        dash: null,
        join: null,
        headEnd: arrows === "both" ? ARROWHEAD : null,
        tailEnd: ARROWHEAD,
    };
}

/** What a shape named `name` states of itself. */
function nonVisual(name: string): ShapeNonVisualProperties {
    return { name, description: null, title: null, hidden: false, placeholder: null };
}

/** The properties of `preset` spanning the box of `from` and `to`, flipped to run from `from` to `to` where `flip`. */
function across(preset: string, from: ShapePoint, to: ShapePoint, flip: boolean): ShapeProperties {
    return {
        transform: {
            offset: { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y) },
            extents: { width: Math.abs(to.x - from.x), height: Math.abs(to.y - from.y) },
            rotation: 0,
            flipH: flip && to.x < from.x,
            flipV: flip && to.y < from.y,
        },
        geometry: { preset: { preset: preset as ShapePresetGeometryType, adjustValues: [] } },
        fill: null,
        line: null,
        effects: null,
        scene3d: null,
        shape3d: null,
    };
}

/** `text`, a paragraph per line, each centred, unformatted otherwise; one empty paragraph for none. */
function centredLines(text: string | undefined): TextBlock[] {
    return (text ?? "")
        .replace(/\r\n?/gu, "\n")
        .split("\n")
        .map((line) => ({
            paragraph: {
                properties: { props: [{ align: "center" }] },
                spans: line ? [{ regular: { properties: { props: [] }, text: line } }] : [],
            },
        }));
}

/**
 * Checks `geometry` is a preset of the engine's, and whether it's a line as
 * `line` says. Rejects with a `no_preset` `ToolError` where it isn't.
 */
function presetOf(geometry: string, line: boolean): string {
    if (presetDefinition(geometry) === undefined) throw new ToolError("no_preset", noPreset(geometry));
    if (line && !LINES.has(geometry)) {
        throw new ToolError("no_preset", `\`${geometry}\` isn't a line: insert_shape inserts it.`);
    }
    if (!line && LINES.has(geometry)) {
        throw new ToolError("no_preset", `\`${geometry}\` is a line, which insert_line inserts.`);
    }
    return geometry;
}

/** Where a new shape or line goes. */
const at = z.tuple([slideStep]).describe("Where it goes: `[{ slide }]`, the slide's id.");

/** What a tool inserting a shape answers. */
const inserted = z.object({
    shape: (slideShape as z.ZodType<ShapeRead>).describe(
        "It, as read_slides gives it, laid out: where it stands on the slide and how its text fits it.",
    ),
    substitutions: substitutionsOutput,
});

/** A point on a slide. */
const point = z.strictObject({
    x: z.number().describe("How far it is from the slide's left edge, in points."),
    y: z.number().describe("How far it is from the slide's top edge, in points."),
});

/** Puts `node`, its id `id`, on top of the slide `step` names, and answers with it as read_slides reads it, laid out. */
async function placed(session: WasmSession, context: ToolContext, step: SlideStep, id: string, node: ShapeNode) {
    insertOnTop(session, step, node);
    return await changedNow(session, context, "read_slides", () => ({
        shape: slideShapesRead(session, step, [id])[0]!,
    }));
}

/** A preset shape on a slide, styled as PowerPoint styles a shape it inserts. */
export const presentationInsertShape = defineTool({
    name: "insert_shape",
    description:
        "Inserts a shape on a slide, on top of its shapes, as one step to undo: a preset's outline, such as a " +
        "rectangle, an ellipse or an arrow, across the box `x`, `y`, `width` and `height` give, in points from " +
        "the slide's upper left, named after its preset. It's styled from the deck's theme as PowerPoint styles " +
        "a shape it inserts: filled with the theme's first accent color, outlined in a darker shade of it, its " +
        "text in the theme's light text color, centred both ways. An arc, a bracket or a brace is outlined " +
        "alone, in the accent, its text in the dark text color. Returns it as read_slides gives it, laid out. " +
        "set_shapes_fill, patch_shapes_line and set_shapes_geometry change it after, and the text tools its " +
        "text; insert_line inserts a line or an arrow.",
    input: z.strictObject({
        at,
        geometry: z
            .string()
            .describe(
                `The preset, by DrawingML's name for it, such as ${PRESETS} or \`cloud\`. Not a line, which ` +
                    "insert_line inserts.",
            ),
        x: z.number().describe("How far its left edge is from the slide's, in points."),
        y: z.number().describe("How far its top edge is from the slide's, in points."),
        width: z.number().positive().describe("Its width, in points."),
        height: z.number().positive().describe("Its height, in points."),
        text: z.string().optional().describe("Its text, a paragraph per line. Absent for none."),
    }),
    output: inserted,
    errors: ["no_slide", "no_preset", "layout_not_ready"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { at: [step], geometry, x, y, width, height, text }, context) => {
        slideNamed(session, step.slide);
        const preset = presetOf(geometry, false);
        const mint = minting(session);
        const [id, story] = [mint(), mint()];
        const node: ShapeNode = {
            shape: {
                id,
                nonVisual: nonVisual(preset),
                properties: across(preset, { x, y }, { x: x + width, y: y + height }, false),
                style: OUTLINES.has(preset) ? LINE_STYLE : SHAPE_STYLE,
                textBody: {
                    properties: { anchor: "center" },
                    content: { story: { id: story, blocks: centredLines(text) } },
                },
                textTransform: null,
                diagramPoint: null,
            },
        } as ShapeNode;
        return await placed(session, context, step, id, node);
    },
});

/** A line on a slide, styled as PowerPoint styles a line it inserts. */
export const presentationInsertLine = defineTool({
    name: "insert_line",
    description:
        "Inserts a line on a slide, on top of its shapes, as one step to undo: from `from` to `to`, in points " +
        "from the slide's upper left, straight unless `geometry` bends it, with arrowheads where `arrows` says, " +
        "named after its preset. It's outlined in the theme's first accent color, as PowerPoint styles a line it " +
        "inserts. It isn't joined to the shapes it runs between: moving them leaves it where it is. Returns it " +
        "as read_slides gives it, laid out. patch_shapes_line changes its color, weight and dash after.",
    input: z.strictObject({
        at,
        from: point.describe("Where it starts."),
        to: point.describe("Where it ends."),
        geometry: z
            .string()
            .optional()
            .describe(
                "The line's preset: `line` or `straightConnector1` straight, `bentConnector3` an elbow, " +
                    "`curvedConnector3` a curve; `bentConnector2`, `bentConnector4` and `bentConnector5`, and " +
                    "`curvedConnector2`, `curvedConnector4` and `curvedConnector5`, with one, three or four bends. " +
                    "Absent for a straight line.",
            ),
        arrows: z
            .enum(["end", "both"])
            .optional()
            .describe("Where it draws arrowheads: `end`, at `to`, or `both` ends. Absent for none."),
    }),
    output: inserted,
    errors: ["no_slide", "no_preset", "layout_not_ready"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { at: [step], from, to, geometry, arrows }, context) => {
        slideNamed(session, step.slide);
        // A straight line is PowerPoint's `line`, an arrowed one its `straightConnector1`.
        const preset = presetOf(geometry ?? (arrows ? "straightConnector1" : "line"), true);
        const id = minting(session)();
        const properties = across(preset, from, to, true);
        const node: ShapeNode = {
            connector: {
                id,
                nonVisual: nonVisual(preset),
                startConnection: null,
                endConnection: null,
                properties: { ...properties, line: arrows ? arrowheads(arrows) : null },
                style: LINE_STYLE,
            },
        } as ShapeNode;
        return await placed(session, context, step, id, node);
    },
});
