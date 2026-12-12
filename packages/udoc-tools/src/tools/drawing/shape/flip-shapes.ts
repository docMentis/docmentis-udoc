import type { ShapeAxis } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { recording, UNTRACKED } from "../../../track.ts";
import { type OfficeShapes, onEachTree, shapesChanged, shapesIn, shapesNow } from "./office.ts";

/** Shapes each mirrored about its own center: the engine's `flipShapes`. */
export function flipShapes<Address extends z.ZodRawShape, Code extends string, Now extends z.ZodRawShape>(
    office: OfficeShapes<Address, Code, Now>,
) {
    return defineTool({
        name: "flip_shapes",
        description:
            `Mirrors ${office.what}, as one step to undo, as the editor's Flip Horizontal and Flip Vertical do: ` +
            "each about its own center, staying where it stands, and flipped again back as it was." +
            ` Returns ${office.nowSaid}.` +
            (office.docType === "wordprocessing" ? UNTRACKED : ""),
        input: z.strictObject({
            ...office.address,
            axis: z
                .enum(["horizontal", "vertical"])
                .describe("`horizontal` to mirror left to right, `vertical` top to bottom."),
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
            const { axis } = input as unknown as { axis: ShapeAxis };
            executeAll(
                session,
                onEachTree(shapesIn(session, office, input), (ids) => ({ flipShapes: { ids, axis } })),
                recording(session, context),
            );
            return await shapesChanged(session, office, input, context);
        },
    });
}
