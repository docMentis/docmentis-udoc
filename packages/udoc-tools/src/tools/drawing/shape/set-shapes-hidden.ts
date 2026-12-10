import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { recording, UNTRACKED } from "../../../track.ts";
import { type OfficeShapes, onEachTree, shapesIn, shapesChanged, shapesNow } from "./office.ts";

/** Shapes hidden, or shown again: the engine's `setShapeHidden`. */
export function setShapesHidden<Address extends z.ZodRawShape, Code extends string, Now extends z.ZodRawShape>(
    office: OfficeShapes<Address, Code, Now>,
) {
    return defineTool({
        name: "set_shapes_hidden",
        description:
            `Hides ${office.what}, or shows them again, as one step to undo. A hidden shape stays where it is, ` +
            `${office.hidden}, and shows nowhere.` +
            ` Returns ${office.nowSaid}.` +
            (office.docType === "wordprocessing" ? UNTRACKED : ""),
        input: z.strictObject({
            ...office.address,
            hidden: z.boolean().describe("Whether they're to be hidden: false shows them again."),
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
            const { hidden } = input as unknown as { hidden: boolean };
            executeAll(
                session,
                onEachTree(shapesIn(session, office, input), (ids) => ({ setShapeHidden: { ids, hidden } })),
                recording(session, context),
            );
            return await shapesChanged(session, office, input, context);
        },
    });
}
