import type { FooterRef, HeaderRef, SectionProperties } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { automationRead, automationSaid } from "../../automation.ts";
import { defineTool } from "../../tool.ts";

/** Which pages a header or footer is on. */
const KINDS = ["default", "first", "even"] as const;

const kinds = z
    .array(z.enum(KINDS))
    .optional()
    .describe(
        "`default` on every page, `first` on the section's first page and `even` on even pages. Absent for none.",
    );

/**
 * A Word document's structure, from its root and the automation part it
 * names: its body's sections in order, each one's page, and whether it's a
 * template.
 */
export const wordprocessingGetStructure = defineTool({
    name: "get_structure",
    description:
        "Gives the document's structure without its content: every section of its body in order, by number and " +
        "id, with how it starts and its pages: their size, margins and columns, and the headers and footers it " +
        "has; and whether the document is a template, or an instance made from one. Use it to see how the " +
        "document is laid out before reading it, section by section, with read_document. It reads the " +
        "document's root, and its automation, no text, so it's quick however large the document is.",
    input: z.strictObject({}),
    output: z.object({
        automation: automationSaid("document"),
        sections: z.array(
            z.object({
                n: z.int().min(1).describe("Its number, counting from 1."),
                section: z.string().describe("Its id, as read_document and the editing tools take it."),
                start: z
                    .enum(["nextPage", "continuous", "evenPage", "oddPage", "nextColumn"])
                    .describe(
                        "Where it starts after the section before: on the next page, on the same page, on the next " +
                            "even or odd page, or in the next column.",
                    ),
                page: z
                    .object({ width: z.number(), height: z.number() })
                    .optional()
                    .describe("Its pages' size, in points, 72 to the inch. Absent where the file gives none."),
                margins: z
                    .object({ top: z.number(), right: z.number(), bottom: z.number(), left: z.number() })
                    .optional()
                    .describe("Its pages' margins, in points. Absent where the file gives none."),
                columns: z.int().min(2).optional().describe("How many columns its text is in. Absent for one."),
                headers: kinds,
                footers: kinds,
            }),
        ),
    }),
    readOnly: true,
    docTypes: ["wordprocessing"],
    run: async (session) => {
        // The root, its sections' own properties, not their text, and the automation part it names: no other.
        const { model } = session.wordprocessing;
        const sections = [];
        for (const [index, section] of model.root.sectionIds().entries()) {
            const properties = model.root.section(section).properties();
            if (!properties) continue;
            sections.push({ n: index + 1, section, ...told(properties) });
        }
        return { ...automationRead(model.automation.dump()), sections };
    },
});

/** What a section's properties tell of its pages. */
function told(properties: SectionProperties) {
    const { start, pageSize, pageMargins, columns, titlePage } = properties;
    const headers = used(properties.headers, titlePage);
    const footers = used(properties.footers, titlePage);
    return {
        start,
        ...(pageSize ? { page: { width: pageSize.width, height: pageSize.height } } : {}),
        ...(pageMargins
            ? {
                  margins: {
                      top: pageMargins.top,
                      right: pageMargins.right,
                      bottom: pageMargins.bottom,
                      left: pageMargins.left,
                  },
              }
            : {}),
        ...(columns && columns.count > 1 ? { columns: columns.count } : {}),
        ...(headers.length > 0 ? { headers } : {}),
        ...(footers.length > 0 ? { footers } : {}),
    };
}

/** The kinds of `refs` the pages show: a first page's only where the section gives its first page its own. */
function used(refs: readonly (HeaderRef | FooterRef)[], titlePage: boolean): (typeof KINDS)[number][] {
    const has = new Set(refs.map(({ kind }) => kind));
    return KINDS.filter((kind) => has.has(kind) && (kind !== "first" || titlePage));
}
