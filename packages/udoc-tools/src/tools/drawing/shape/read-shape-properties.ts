import * as z from "zod";

import { settled, substitutionsOf, substitutionsOutput } from "../../../settle.ts";
import { defineTool } from "../../../tool.ts";
import { addressIn } from "../text/office.ts";
import { type OfficeShapes, shapesIn } from "./office.ts";

/**
 * The properties of shapes of an Office document, as the shape tools take
 * them: each one's in effect, as the layout composes it, and those set on it.
 */
export function readShapeProperties<
    Address extends z.ZodRawShape,
    Code extends string,
    Now extends z.ZodRawShape,
    Properties extends z.ZodRawShape,
>(office: OfficeShapes<Address, Code, Now, Properties>) {
    const output = z.object({ ...office.properties, substitutions: substitutionsOutput });
    return defineTool({
        name: "read_shape_properties",
        description:
            `Reads the properties of ${office.what}, by the ids the shape tools take: each one's \`fill\`, \`line\`, ` +
            "`textBody`, and `geometry` and `adjust`, its outline's shape, as set_shapes_fill, patch_shapes_line, " +
            "patch_shapes_text_body_properties and set_shapes_geometry take them, so a value read passes to them " +
            "as it is, but for a `custom` geometry, which no tool sets. Each value is the one " +
            "in effect, as it's laid out: its own, else what it inherits, from its placeholder or its theme's " +
            "style; `set` names those set on it itself. One the layout doesn't lay out comes with `set` alone. " +
            `Where it stands is ${office.reads}'s, and its text's properties read_text_properties'. For these it ` +
            "lays the document out first, waiting for the fonts and pictures it asks for.",
        input: z.strictObject(office.address),
        output,
        errors: [...office.errors, "layout_not_ready"],
        readOnly: true,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            // Rejects for a shape there isn't, as the shape tools do.
            shapesIn(session, office, input);
            const address = addressIn(office, input);
            const read = () => office.readProperties(session, address);
            // What `properties`' fields and the fonts that stood in give, which a generic `Properties` hides from the compiler.
            return { ...(await settled(context, read)), ...substitutionsOf(session) } as z.output<typeof output>;
        },
    });
}
