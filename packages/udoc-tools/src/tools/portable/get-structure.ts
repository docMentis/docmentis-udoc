import * as z from "zod";

import { defineTool } from "../../tool.ts";

/** A PDF's structure, from its root alone: how many pages it has, and what else it holds. */
export const portableGetStructure = defineTool({
    name: "get_structure",
    description:
        "Gives the PDF's structure without its content: how many pages it has, and whether it has bookmarks, an " +
        "interactive form, layers, and tags that give its text a reading order. It reads the document's root " +
        "alone, no page, so it's quick however large the document is.",
    input: z.strictObject({}),
    output: z.object({
        pages: z.int().min(0).describe("How many pages it has."),
        bookmarks: z.literal(true).optional().describe("Present where it has bookmarks, an outline of its parts."),
        form: z.literal(true).optional().describe("Present where it has an interactive form, of fields to fill in."),
        layers: z.literal(true).optional().describe("Present where it has layers, which a reader shows or hides."),
        tagged: z
            .literal(true)
            .optional()
            .describe(
                "Present for a tagged PDF, whose tags give its text a reading order, as assistive technology reads it.",
            ),
    }),
    readOnly: true,
    docTypes: ["portable"],
    run: async (session) => {
        // The root alone, with the page list it loads with: no page, nor any other part.
        const { root } = session.portable.model;
        const catalog = root.dump();
        return {
            pages: root.pageIds().length,
            ...(catalog.outline !== null ? { bookmarks: true as const } : {}),
            ...(catalog.acroForm !== null ? { form: true as const } : {}),
            ...(catalog.optionalContentProperties !== null ? { layers: true as const } : {}),
            ...(catalog.markInfo?.marked ? { tagged: true as const } : {}),
        };
    },
});
