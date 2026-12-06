import type { SearchMatch, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { search, searchInput } from "../../search.ts";
import { defineTool } from "../../tool.ts";

/** Finds text in a workbook's cells. */
export const spreadsheetFindText = defineTool({
    name: "find_text",
    description:
        "Finds text in the workbook's cells. Returns the matches sheet by sheet and row by row, each with its " +
        "sheet, its cell and the words around it, at most 100; `more` says there are others, which a narrower " +
        "query finds.",
    input: searchInput,
    output: z.object({
        matches: z.array(
            z.object({
                sheet: z.string().describe("The name of the sheet it's on."),
                cell: z.string().describe("The cell it's in, such as `B3`."),
                before: z.string().describe("The words before it in the cell."),
                text: z.string().describe("The text matched."),
                after: z.string().describe("The words after it in the cell."),
            }),
        ),
        more: z.boolean().describe("Whether there are more matches than these."),
    }),
    readOnly: true,
    docTypes: ["spreadsheet"],
    run: async (session, input) => {
        const { matches, more } = search(session, input);
        return {
            matches: matches.map((match) => {
                const [before, text, after] = match.context;
                return { ...placeOf(session, match), before, text, after };
            }),
            more,
        };
    },
});

/** The sheet and the cell a match is in. A spreadsheet's search reads only cells, each of which has both. */
function placeOf(session: WasmSession, match: SearchMatch): { sheet: string; cell: string } {
    const selection = session.searchMatchSelection(match.location);
    const cells =
        selection !== undefined &&
        "spreadsheet" in selection &&
        typeof selection.spreadsheet === "object" &&
        "cells" in selection.spreadsheet
            ? selection.spreadsheet.cells
            : undefined;
    const sheet = session.planeName(match.plane);
    const cell = cells && session.spreadsheet.model.sheet(cells.sheet).cellAddress(cells.activeCell);
    if (sheet === undefined || cell === undefined) throw new Error("A match isn't in a cell of a sheet.");
    return { sheet, cell };
}
