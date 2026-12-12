import type { PaintLine, ShapeNode } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { COLORS, color, paint } from "../../../paint.ts";
import { defineTool } from "../../../tool.ts";
import { recording, UNTRACKED } from "../../../track.ts";
import { type OfficeShapes, shapesIn, shapesChanged, shapesNow } from "./office.ts";

/** The dashes a line takes, by the names the engine gives them. */
export const DASHES = ["solid", "dot", "dash", "largeDash", "dashDot", "largeDashDot", "largeDashDotDot"] as const;

/** A line's properties, as a tool's input gives them. */
interface LineGiven {
    readonly color?: string;
    readonly width?: number;
    readonly dash?: (typeof DASHES)[number];
}

/**
 * The outline of shapes set, each property given over the line each has, the
 * rest kept: the engine's `setShapeLine`, which sets the line as one value.
 */
export function setShapeLine<Address extends z.ZodRawShape, Code extends string, Now extends z.ZodRawShape>(
    office: OfficeShapes<Address, Code, Now>,
) {
    return defineTool({
        name: "set_shape_line",
        description:
            `Sets the outline of ${office.what}, as one step to undo, as the editor's Line does: each property ` +
            "given, on each shape's own line, the rest of it kept, so a new width keeps its color. A shape with no " +
            "line takes one with `color`; `none` takes it away. A picture's outline is its border." +
            ` Returns ${office.nowSaid}.` +
            (office.docType === "wordprocessing" ? UNTRACKED : ""),
        input: z
            .strictObject({
                ...office.address,
                color: z
                    .union([color, z.literal("none")])
                    .optional()
                    .describe(`Its color: ${COLORS} Or \`none\`, for no line.`),
                width: z.number().min(0).max(1584).optional().describe("How thick it is, in points."),
                dash: z.enum(DASHES).optional().describe("Whether it's solid, dotted or dashed."),
            })
            .refine((given: object) => ["color", "width", "dash"].some((key) => key in given), {
                message: "Give at least one of `color`, `width` and `dash`.",
            }),
        output: shapesNow(office),
        errors: [
            ...office.errors,
            ...(office.docType === "wordprocessing" ? (["untrackable"] as const) : []),
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const given = input as unknown as LineGiven;
            const commands = shapesIn(session, office, input).trees.flatMap((tree) =>
                tree.shapes.map(({ id, node }) =>
                    tree.edit({ setShapeLine: { ids: [id], line: lineWith(lineOf(node), given) } }),
                ),
            );
            executeAll(session, commands, recording(session, context));
            return await shapesChanged(session, office, input, context);
        },
    });
}

/** The line `node` sets of its own: none where it takes its style's, or has no line to give. */
function lineOf(node: ShapeNode): PaintLine | null {
    if ("shape" in node) return node.shape.properties.line;
    if ("picture" in node) return node.picture.properties.line;
    if ("connector" in node) return node.connector.properties.line;
    return null;
}

/** `current` with what `given` sets: what it doesn't, carried, or left to the shape's style. */
function lineWith(current: PaintLine | null, given: LineGiven): PaintLine {
    const fill =
        given.color === undefined ? undefined : given.color === "none" ? "none" : { solid: paint(given.color) };
    return {
        width: given.width ?? current?.width ?? null,
        cap: current?.cap ?? null,
        compound: current?.compound ?? null,
        align: current?.align ?? null,
        fill: fill ?? current?.fill ?? null,
        dash: given.dash ? { preset: given.dash } : (current?.dash ?? null),
        join: current?.join ?? null,
        headEnd: current?.headEnd ?? null,
        tailEnd: current?.tailEnd ?? null,
    };
}
