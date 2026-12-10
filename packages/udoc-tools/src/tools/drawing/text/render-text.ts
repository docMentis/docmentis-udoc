import * as z from "zod";

import { capital, pointer, range } from "../../../address.ts";
import { ToolError } from "../../../error.ts";
import type { TextRead } from "../../../read.ts";
import { LIMIT, MARGIN, RECT, elementOutput, elementPicture, keyed } from "../../../render.ts";
import { settled, substitutionsOf, substitutionsOutput } from "../../../settle.ts";
import { defineTool } from "../../../tool.ts";
import { type OfficeText, RANGE_ERRORS, addressIn, partSaid, propertiesAt } from "./office.ts";

/**
 * A text of an Office document as it shows: the paragraphs and tables a
 * range of it runs through, a picture of each page they're on, cropped to
 * them.
 */
export function renderText<
    Address extends z.ZodRawShape,
    Paragraph extends { text: z.ZodString },
    Code extends string,
    Read extends TextRead<unknown, unknown>,
    PropertiesRead extends TextRead<unknown, unknown>,
    Noun extends "slide" | "page",
>(
    office: OfficeText<Address, Paragraph, Code, z.ZodRawShape, Read, PropertiesRead> & {
        readonly pages: { readonly noun: Noun };
    },
) {
    const { noun } = office.pages;
    const pages = `${noun}s` as `${Noun}s`;
    const output = z.object({
        ...keyed(
            pages,
            z
                .array(
                    z.object({
                        n: z.int().min(1).describe(`The ${noun}'s number, counting from 1.`),
                        ...elementOutput("points"),
                    }),
                )
                .describe(
                    `A picture of each ${noun} the paragraphs show on, in order. None where the layout hides them ` +
                        "all.",
                ),
        ),
        next: pointer
            .optional()
            .describe(
                `Where the text goes on, past the last ${noun} rendered, where it stopped at ${LIMIT}: render ` +
                    "again with `start` at it. Absent where it rendered them all.",
            ),
        substitutions: substitutionsOutput,
    });
    return defineTool({
        name: "render_text",
        description:
            `Renders the paragraphs and tables touched by ${partSaid(office)}, in ${office.where}, as they show ` +
            `on their ${pages}; all of it where neither is given. Each ${noun} they're on comes as a picture of ` +
            `them, cropped to the lines they take with ${MARGIN} points around them, so what's beside them shows ` +
            `too, ${RECT} pixels on its long side, up to ${LIMIT} ${pages} a call. Each comes with the rect it ` +
            `shows, in the ${noun}'s points, and its scale, so a place on the picture is a place on the ${noun}. ` +
            `It lays the document out first, waiting for the fonts and pictures it asks for, and says which fonts ` +
            "aren't here.",
        input: z.strictObject({ ...office.address, ...range }),
        output,
        errors: [...office.errors, ...RANGE_ERRORS, "not_laid_out", "layout_not_ready"],
        readOnly: true,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { at, range: given } = propertiesAt(session, office, input);
            const address = addressIn(office, input);
            const areas = await settled(context, () => office.areas(session, address, given));
            if (!areas) throw new ToolError("not_laid_out", `${capital(at.name)} isn't laid out: ${office.unlaid}`);
            const pictures = areas.slice(0, LIMIT).flatMap(({ n, rect }) => {
                const picture = elementPicture(session, office.pages, n, rect);
                return picture ? [{ n, ...picture }] : [];
            });
            const next = areas[LIMIT]?.from;
            const answer = {
                ...keyed(pages, pictures),
                ...(next !== undefined ? { next: { offset: next } } : {}),
                ...substitutionsOf(session),
            };
            // What `pages`' field holds, which a field named at run time hides from the compiler.
            return answer as z.output<typeof output>;
        },
    });
}
