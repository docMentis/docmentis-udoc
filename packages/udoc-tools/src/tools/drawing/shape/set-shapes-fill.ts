import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { COLORS, color, paint } from "../../../paint.ts";
import { defineTool } from "../../../tool.ts";
import { type OfficeShapes, onEachTree, shapesIn } from "./office.ts";

/** Shapes filled with a color, or with nothing: the engine's `setShapeFill`. */
export function setShapesFill<Address extends z.ZodRawShape, Code extends string>(office: OfficeShapes<Address, Code>) {
    return defineTool({
        name: "set_shapes_fill",
        description:
            `Fills ${office.what} with a color, or with none, as one step to undo, as the editor's Fill does: ` +
            "inside a shape's outline, behind its text, or a picture's background where it's transparent.",
        input: z.strictObject({
            ...office.address,
            fill: z
                .union([color, z.literal("none")])
                .describe(
                    `The color to fill them with: ${COLORS} Or \`none\`, for no fill, which shows what's behind.`,
                ),
        }),
        output: z.object({}),
        errors: [...office.errors],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input) => {
            const { fill } = input as unknown as { fill: string };
            const painted = fill === "none" ? ("none" as const) : { solid: paint(fill) };
            executeAll(
                session,
                onEachTree(shapesIn(session, office, input), (ids) => ({ setShapeFill: { ids, fill: painted } })),
            );
            return {};
        },
    });
}
