import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { type OfficeShapes, onEachTree, shapesIn } from "./office.ts";

/** Shapes hidden, or shown again: the engine's `setShapeHidden`. */
export function setShapesHidden<Address extends z.ZodRawShape, Code extends string>(
    office: OfficeShapes<Address, Code>,
) {
    return defineTool({
        name: "set_shapes_hidden",
        description:
            `Hides ${office.what}, or shows them again, as one step to undo. A hidden shape stays where it is, ` +
            `${office.hidden}, and shows nowhere.`,
        input: z.strictObject({
            ...office.address,
            hidden: z.boolean().describe("Whether they're to be hidden: false shows them again."),
        }),
        output: z.object({}),
        errors: [...office.errors],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input) => {
            const { hidden } = input as unknown as { hidden: boolean };
            executeAll(
                session,
                onEachTree(shapesIn(session, office, input), (ids) => ({ setShapeHidden: { ids, hidden } })),
            );
            return {};
        },
    });
}
