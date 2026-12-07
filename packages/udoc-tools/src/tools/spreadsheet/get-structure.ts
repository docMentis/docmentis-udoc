import * as z from "zod";

import { defineTool } from "../../tool.ts";

/** A workbook's structure, from its root alone: its sheets in order, and its defined names. */
export const spreadsheetGetStructure = defineTool({
    name: "get_structure",
    description:
        "Gives the workbook's structure without its content: every sheet in tab order, by number and name, and " +
        "whether it's hidden; and the names defined in it, each with the range or formula it stands for. Use it " +
        "to find your way around the workbook and decide what to read. It reads the workbook's root alone, no " +
        "sheet, so it's quick however large the workbook is.",
    input: z.strictObject({}),
    output: z.object({
        sheets: z.array(
            z.object({
                n: z.int().min(1).describe("Its number, counting from 1, in tab order."),
                name: z.string().describe("Its name, as its tab shows it."),
                hidden: z.literal(true).optional().describe("Present for a sheet hidden from the tabs."),
            }),
        ),
        names: z
            .array(
                z.object({
                    name: z
                        .string()
                        .describe(
                            "The name, which a formula can use in place of what it stands for: one Excel defines, " +
                                "such as `Print_Area`, among them.",
                        ),
                    sheet: z
                        .string()
                        .optional()
                        .describe("The name of the sheet it belongs to. Absent for one every sheet sees."),
                    formula: z
                        .string()
                        .describe("What it stands for, a formula without its `=`, such as `Sheet1!$A$1:$F$20`."),
                }),
            )
            .optional()
            .describe("The names defined in it, as the Name Manager lists them. Absent for none."),
    }),
    readOnly: true,
    docTypes: ["spreadsheet"],
    run: async (session) => {
        // The root alone: no sheet, nor any other part.
        const { root } = session.spreadsheet.model;
        const { sheets } = root.sheetList();
        const named = new Map(sheets.map(({ id, name }) => [id, name]));
        const names = root
            .definedNames()
            // The Name Manager doesn't list a hidden name.
            .filter(({ hidden }) => !hidden)
            .map(({ name, sheet, formula }) => {
                const owner = sheet !== null ? named.get(sheet) : undefined;
                // A name Excel defines is stored with a prefix the Name Manager doesn't show.
                const shown = name.replace(/^_xlnm\./u, "");
                return { name: shown, ...(owner !== undefined ? { sheet: owner } : {}), formula: formula.text };
            });
        return {
            sheets: sheets.map(({ name, state }, index) => ({
                n: index + 1,
                name,
                ...(state !== "visible" ? { hidden: true as const } : {}),
            })),
            ...(names.length > 0 ? { names } : {}),
        };
    },
});
