import type { WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../../error.ts";
import { LIMIT, MARGIN, RECT, type ShapeArea, elementOutput, elementPicture, keyed } from "../../../render.ts";
import { settled, substitutionsOf, substitutionsOutput } from "../../../settle.ts";
import { defineTool } from "../../../tool.ts";
import { addressIn } from "../text/office.ts";
import { type OfficeShapes, countOf, shapesIn } from "./office.ts";

/** Shapes of an Office document as they show, each a picture of it on its page, cropped to what it paints. */
export function renderShapes<
    Address extends z.ZodRawShape,
    Code extends string,
    Named extends "shapes" | "drawings",
    Noun extends "slide" | "page",
>(
    office: OfficeShapes<Address, Code, z.ZodRawShape, z.ZodRawShape> & {
        readonly named: Named;
        readonly pages: { readonly noun: Noun };
    },
) {
    const { noun } = office.pages;
    const { rect, scale, image } = elementOutput("points");
    const shown = z.object({
        id: z.string(),
        ...keyed(noun, z.int().min(1).optional().describe(`The number of the ${noun} it's on, counting from 1.`)),
        rect: rect.optional(),
        scale: scale.optional(),
        image: image.optional(),
    });
    const output = z.object({
        ...keyed(
            office.named,
            z
                .array(shown)
                .describe(
                    `Each shape, in the order given, with a picture of it on its ${noun}. One that shows nowhere, a ` +
                        `hidden one or one off its ${noun}, comes without one.`,
                ),
        ),
        substitutions: substitutionsOutput,
    });
    return defineTool({
        name: "render_shapes",
        description:
            `Renders ${office.what} as they show, by the ids ${office.reads} gives: a picture of each on its ` +
            `${noun}, cropped to what it paints, its line, shadow and text past its box included, with ${MARGIN} ` +
            `points around it, so what's beside it, over it and under it shows too. Each is ${RECT} pixels on its ` +
            `long side, up to ${LIMIT} shapes a call, and comes with the rect it shows, in the ${noun}'s points, ` +
            `and its scale, so a place on the picture is a place on the ${noun}. It lays the ${noun} out first, ` +
            "waiting for the fonts and pictures it asks for, and says which fonts aren't here.",
        input: z.strictObject(office.address),
        output,
        errors: [...office.errors, "too_many", "not_laid_out", "layout_not_ready"],
        readOnly: true,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const count = countOf(shapesIn(session, office, input));
            if (count > LIMIT) {
                throw new ToolError(
                    "too_many",
                    `It renders up to ${LIMIT} shapes a call, not ${count}: give them in calls of ${LIMIT}.`,
                );
            }
            const address = addressIn(office, input);
            const areas = await settled(context, () => office.areas(session, address));
            if (!areas) throw new ToolError("not_laid_out", office.unlaid);
            const shapes = areas.map((area) => shapePicture(session, office, area));
            // What `named`'s field holds, which a field named at run time hides from the compiler.
            return { ...keyed(office.named, shapes), ...substitutionsOf(session) } as z.output<typeof output>;
        },
    });
}

/** Shape `area.id` as render_shapes gives it: its page, and its picture there, where it shows. */
function shapePicture(session: WasmSession, office: OfficeShapes, { id, n, rect }: ShapeArea) {
    const picture = n !== undefined && rect && elementPicture(session, office.pages, n, rect);
    return picture ? { id, ...keyed(office.pages.noun, n), ...picture } : { id };
}
