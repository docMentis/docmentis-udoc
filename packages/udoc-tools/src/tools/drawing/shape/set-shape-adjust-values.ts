import type { ShapeGeometry, ShapeNode } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital } from "../../../address.ts";
import { executeAll } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { guidesOf, presetDefinition } from "../../../geometry.ts";
import { defineTool } from "../../../tool.ts";
import { recording, UNTRACKED } from "../../../track.ts";
import { type OfficeShapes, shapesChanged, shapesIn, shapesNow } from "./office.ts";

/** The adjust values that tune shapes' outlines set, the rest kept: the engine's `setShapeAdjustValues`. */
export function setShapeAdjustValues<Address extends z.ZodRawShape, Code extends string, Now extends z.ZodRawShape>(
    office: OfficeShapes<Address, Code, Now>,
) {
    return defineTool({
        name: "set_shape_adjust_values",
        description:
            `Tunes the outline's shape of ${office.what}, as one step to undo, as dragging its yellow handles ` +
            "does: each adjust value given, by the name read_shape_properties gives it in `adjust`, such as " +
            "`roundRect`'s `adj`, how round its corners are; the others as they are. set_shape_geometry changes " +
            `the outline's shape itself. Returns ${office.nowSaid}.` +
            (office.docType === "wordprocessing" ? UNTRACKED : ""),
        input: z.strictObject({
            ...office.address,
            adjust: z
                .record(z.string(), z.int())
                .refine((given) => Object.keys(given).length > 0, { message: "Give at least one adjust value." })
                .describe(
                    "The adjust values, by name, each in its outline's own units: most a length's share in " +
                        "100000ths, `50000` half, and an angle in 60000ths of a degree.",
                ),
        }),
        output: shapesNow(office),
        errors: [
            ...office.errors,
            ...(office.docType === "wordprocessing" ? (["untrackable"] as const) : []),
            "no_geometry",
            "no_adjust",
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { adjust } = input as unknown as { adjust: Record<string, number> };
            const commands = shapesIn(session, office, input).trees.flatMap((tree) =>
                tree.shapes.map(({ id, node, name }) => {
                    const geometry = geometryOf(node);
                    if (!geometry) {
                        throw new ToolError(
                            "no_geometry",
                            `${capital(name)} has no outline's shape of its own to tune: set_shape_geometry gives it one.`,
                        );
                    }
                    return tree.edit({
                        setShapeAdjustValues: { id, values: guidesOf(adjusted(geometry, adjust, name)) },
                    });
                }),
            );
            executeAll(session, commands, recording(session, context));
            return await shapesChanged(session, office, input, context);
        },
    });
}

/** The outline's shape `node` states of its own: none for a group, a connector or a graphic frame, or one taking its placeholder's. */
export function geometryOf(node: ShapeNode): ShapeGeometry | null {
    if ("shape" in node) return node.shape.properties.geometry;
    if ("picture" in node) return node.picture.properties.geometry;
    return null;
}

/**
 * The adjust values `geometry` takes with `given` over its own, by name.
 * Rejects with a `no_adjust` `ToolError`, naming `name`, for a name its
 * outline has no adjust value by.
 */
function adjusted(
    geometry: ShapeGeometry,
    given: Readonly<Record<string, number>>,
    name: string,
): Record<string, number> {
    const [own, names] =
        "preset" in geometry
            ? [geometry.preset.adjustValues, presetDefinition(geometry.preset.preset)?.adjustValues ?? []]
            : [geometry.custom.adjustValues, geometry.custom.adjustValues];
    const known = names.map((guide) => guide.name);
    const unknown = Object.keys(given).filter((key) => !known.includes(key));
    if (unknown.length > 0) {
        const listed = (list: readonly string[]) => list.map((key) => `\`${key}\``).join(", ");
        throw new ToolError(
            "no_adjust",
            `${capital(name)}'s outline has no adjust value ${listed(unknown)}: ` +
                (known.length > 0 ? `it has ${listed(known)}.` : "it has none."),
        );
    }
    const values: Record<string, number> = {};
    for (const { name: key, formula } of own) {
        const value = /^val (-?\d+)$/u.exec(formula.trim());
        if (value) values[key] = Number(value[1]);
    }
    return { ...values, ...given };
}
