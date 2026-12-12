import type { ShapePresetGeometryType } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital } from "../../../address.ts";
import { executeAll } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { guidesOf, presetDefinition } from "../../../geometry.ts";
import { geometryless } from "../../../shapes.ts";
import { defineTool } from "../../../tool.ts";
import { recording, UNTRACKED } from "../../../track.ts";
import { type OfficeShapes, onEachTree, shapesIn, shapesChanged, shapesNow } from "./office.ts";

/** Presets a description names, of the engine's many. */
export const PRESETS =
    "`rect`, `roundRect`, `ellipse`, `triangle`, `diamond`, `hexagon`, `rightArrow`, `chevron`, `star5`";

/** Shapes given a preset's outline, and its adjust values: the engine's `setShapeGeometry`. */
export function setShapesGeometry<Address extends z.ZodRawShape, Code extends string, Now extends z.ZodRawShape>(
    office: OfficeShapes<Address, Code, Now>,
) {
    return defineTool({
        name: "set_shapes_geometry",
        description:
            `Changes the shape of the outline of ${office.what} to a preset's, as one step to undo, as the editor's ` +
            "Change Shape does: a rectangle to a rounded one, an ellipse or an arrow, each keeping its place, size, " +
            "fill, line and text. A picture is cropped to it; a group's shapes and pictures each take it. `adjust` " +
            "tunes it, such as how round a rounded rectangle's corners are, each value not given at the preset's " +
            "default. read_shape_properties reads `geometry` and `adjust` as this takes them." +
            ` Returns ${office.nowSaid}.` +
            (office.docType === "wordprocessing" ? UNTRACKED : ""),
        input: z.strictObject({
            ...office.address,
            geometry: z
                .string()
                .describe(
                    `The preset, by DrawingML's name for it, such as ${PRESETS} or \`cloud\`. Not \`custom\`, an ` +
                        "outline drawn point by point.",
                ),
            adjust: z
                .record(z.string(), z.int())
                .optional()
                .describe(
                    "Its adjust values, by the preset's names for them, such as `roundRect`'s `adj`, how round its " +
                        "corners are, or `rightArrow`'s `adj1` and `adj2`, its shaft's thickness and its head's length. " +
                        "Each is in the preset's own units: most a length's share in 100000ths, `50000` half, and " +
                        "an angle in 60000ths of a degree. Each not given is at the preset's default. Absent for " +
                        "every default.",
                ),
        }),
        output: shapesNow(office),
        errors: [
            ...office.errors,
            ...(office.docType === "wordprocessing" ? (["untrackable"] as const) : []),
            "no_preset",
            "no_adjust",
            "no_geometry",
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { geometry, adjust = {} } = input as unknown as {
                geometry: string;
                adjust?: Record<string, number>;
            };
            const definition = presetDefinition(geometry);
            if (definition === undefined) throw new ToolError("no_preset", noPreset(geometry));
            const names = definition.adjustValues.map(({ name }) => name);
            const unknown = Object.keys(adjust).filter((name) => !names.includes(name));
            if (unknown.length > 0) throw new ToolError("no_adjust", noAdjust(geometry, unknown, names));
            const at = shapesIn(session, office, input);
            for (const { name, node } of at.trees.flatMap(({ shapes }) => shapes)) {
                if ("connector" in node || "graphicFrame" in node) {
                    throw new ToolError("no_geometry", `${capital(name)} ${geometryless(node)}`);
                }
            }
            const preset = { preset: geometry as ShapePresetGeometryType, adjustValues: guidesOf(adjust) };
            executeAll(
                session,
                onEachTree(at, (ids) => ({ setShapeGeometry: { ids, geometry: { preset } } })),
                recording(session, context),
            );
            return await shapesChanged(session, office, input, context);
        },
    });
}

/** Why `geometry` isn't a preset this takes. */
export function noPreset(geometry: string): string {
    const instead = `give a preset's name, such as ${PRESETS}.`;
    if (geometry === "custom") return `A \`custom\` outline, drawn point by point, can't be given: ${instead}`;
    return `There's no preset \`${geometry}\`: ${instead}`;
}

/** Why the adjust values `unknown` aren't `geometry`'s, which has `names`. */
function noAdjust(geometry: string, unknown: readonly string[], names: readonly string[]): string {
    const listed = (list: readonly string[]) => list.map((name) => `\`${name}\``).join(", ");
    const has = names.length > 0 ? `it has ${listed(names)}` : "it has none";
    return `\`${geometry}\` has no adjust value ${listed(unknown)}: ${has}.`;
}
