import type { TextBodyProperties } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital } from "../../../address.ts";
import { executeAll } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { textless } from "../../../shapes.ts";
import { defineTool } from "../../../tool.ts";
import { recording, UNTRACKED } from "../../../track.ts";
import { type OfficeShapes, onEachTree, shapesIn, shapesChanged, shapesNow } from "./office.ts";

/** How far in from a shape's edge its text sits, in points. */
const inset = z.number().min(0).max(1584).optional();

/** The text body properties a tool sets, each left as it is where it's absent. */
const textBodyProperties = {
    anchor: z.enum(["top", "middle", "bottom"]).optional().describe("Where its text sits, top to bottom."),
    insetLeft: inset.describe("How far its text is from its left edge, in points."),
    insetRight: inset.describe("From its right edge, in points."),
    insetTop: inset.describe("From its top edge, in points."),
    insetBottom: inset.describe("From its bottom edge, in points."),
    wrap: z.boolean().optional().describe("Whether its text wraps at its width, or runs on in one line."),
    autofit: z
        .enum(["none", "shrinkText", "resizeShape"])
        .optional()
        .describe(
            "What gives where its text outgrows it: `none`, the text overflowing, `shrinkText`, the text made " +
                "smaller to fit, or `resizeShape`, the shape made taller to fit it.",
        ),
};

type TextBodyGiven = {
    [Name in keyof typeof textBodyProperties]?: z.output<(typeof textBodyProperties)[Name]>;
};

/** How text sits in shapes, the rest kept: the engine's `patchShapeTextBodyProperties`. */
export function patchShapesTextBodyProperties<
    Address extends z.ZodRawShape,
    Code extends string,
    Now extends z.ZodRawShape,
>(office: OfficeShapes<Address, Code, Now>) {
    return defineTool({
        name: "patch_shapes_text_body_properties",
        description:
            `Sets how text sits in ${office.what}, as one step to undo: ` +
            "each property given, where it sits top to bottom, how far it is from each edge, whether it wraps, and " +
            "what gives where it outgrows its shape. The rest stay as they were. Only a shape that holds text, " +
            "such as a text box, has them." +
            ` Returns ${office.nowSaid}.` +
            (office.docType === "wordprocessing" ? UNTRACKED : ""),
        input: z
            .strictObject({ ...office.address, ...textBodyProperties })
            .refine((given: object) => Object.keys(textBodyProperties).some((key) => key in given), {
                message: `Give at least one property to set: ${Object.keys(textBodyProperties).join(", ")}.`,
            }),
        output: shapesNow(office),
        errors: [
            ...office.errors,
            ...(office.docType === "wordprocessing" ? (["untrackable"] as const) : []),
            "no_text",
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const at = shapesIn(session, office, input);
            for (const { name, node } of at.trees.flatMap(({ shapes }) => shapes)) {
                if (!("shape" in node)) throw new ToolError("no_text", `${capital(name)} ${textless(node)}`);
            }
            const properties = textBodyPatch(input as TextBodyGiven);
            executeAll(
                session,
                onEachTree(at, (ids) => ({ patchShapeTextBodyProperties: { ids, properties } })),
                recording(session, context),
            );
            return await shapesChanged(session, office, input, context);
        },
    });
}

/** The text body properties `given` sets, as the engine names them. */
function textBodyPatch(given: TextBodyGiven): TextBodyProperties {
    const properties: TextBodyProperties = {};
    if (given.anchor !== undefined) properties.anchor = given.anchor === "middle" ? "center" : given.anchor;
    if (given.insetLeft !== undefined) properties.insetLeft = given.insetLeft;
    if (given.insetRight !== undefined) properties.insetRight = given.insetRight;
    if (given.insetTop !== undefined) properties.insetTop = given.insetTop;
    if (given.insetBottom !== undefined) properties.insetBottom = given.insetBottom;
    if (given.wrap !== undefined) properties.wrap = given.wrap ? "square" : "none";
    if (given.autofit === "none") properties.autoFit = "none";
    if (given.autofit === "shrinkText") properties.autoFit = { normal: { fontScale: null, lineSpaceReduction: null } };
    if (given.autofit === "resizeShape") properties.autoFit = "shape";
    return properties;
}
