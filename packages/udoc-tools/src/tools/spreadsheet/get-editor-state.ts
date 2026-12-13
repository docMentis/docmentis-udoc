import type { UDocSelection, SpreadsheetSelection, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { editorState, editorStateDescription, editorStateOutput } from "../../editor-state.ts";
import { defineTool } from "../../tool.ts";

/** The one doc type this `get_editor_state` is for. */
const TYPES = ["spreadsheet"] as const;

const sheet = z.string().describe("The sheet's name.");

/** What's selected, as get_editor_state tells it. */
export const selected = z.union([
    z.object({
        cells: z
            .object({
                sheet,
                ranges: z
                    .array(z.string())
                    .describe("The ranges of cells, in A1 notation, such as `B2:D9`, or `B2` for a cell alone."),
                active: z.string().describe("The cell active among them, which what they type goes in."),
                typing: z
                    .literal(true)
                    .optional()
                    .describe(
                        "Present while they're typing in the active cell: what they type isn't in it until they " +
                            "enter it.",
                    ),
            })
            .describe("Cells on a sheet."),
    }),
    z.object({
        drawings: z
            .object({
                sheet,
                count: z.int().min(1).describe("How many: the tools don't edit a sheet's drawings."),
            })
            .describe("Charts, pictures and shapes on a sheet, whole."),
    }),
]);

/** What's open, the mode the agent is in, and who's in the workbook, on which sheet and which cells. */
export const spreadsheetGetEditorState = defineTool({
    name: "get_editor_state",
    description: editorStateDescription(
        "the sheet they're on and what they've selected on it: cells, by A1 address, or its charts, pictures " +
            'and shapes. What they\'ve selected is what they mean by "this" or "here".',
    ),
    input: z.strictObject({}),
    output: editorStateOutput(TYPES, "`xlsx`, say, or `csv`", {
        sheet: z
            .string()
            .optional()
            .describe(
                "The sheet they're on, by name: where their selection is, else their pointer, " +
                    "or in the editor you share, the sheet in view.",
            ),
        selected: selected.optional().describe("What they've selected on it. Absent for nothing."),
    }),
    readOnly: true,
    docTypes: TYPES,
    run: async (session, _input, context) => {
        const names = sheetNames(session);
        return editorState(session, TYPES, context, (selection, at) => {
            const told =
                selection !== undefined && "spreadsheet" in selection
                    ? tell(session, selection.spreadsheet, names)
                    : {};
            // A plane is a sheet, in tab order.
            const sheet = told.sheet ?? (at !== undefined ? session.planeName(at.plane) : undefined);
            return {
                ...(sheet !== undefined ? { sheet } : {}),
                ...(told.selected !== undefined ? { selected: told.selected } : {}),
            };
        });
    },
});

/** Each sheet's name, by its id. */
function sheetNames(session: WasmSession): Map<string, string> {
    const names = new Map<string, string>();
    for (let plane = 0; plane < session.planeCount(); plane++) {
        const id = session.spreadsheet.model.root.sheetIdByIndex(plane);
        const name = session.planeName(plane);
        if (id !== undefined && name !== undefined) names.set(id, name);
    }
    return names;
}

/**
 * A selection, told by the name of the sheet it's on and the A1 addresses of
 * the cells it selects. Nothing for a sheet deleted since; the sheet alone for
 * cells gone from it.
 */
function tell(
    session: WasmSession,
    selection: SpreadsheetSelection,
    names: ReadonlyMap<string, string>,
): { sheet?: string; selected?: z.output<typeof selected> } {
    if (selection === "none") return {};
    if ("drawingAnchors" in selection) {
        const sheet = names.get(selection.drawingAnchors.sheet);
        const drawings = selection.drawingAnchors.ids.length;
        if (sheet === undefined) return {};
        return drawings === 0 ? { sheet } : { sheet, selected: { drawings: { sheet, count: drawings } } };
    }
    const { sheet: id, ranges, activeCell, entry } = selection.cells;
    const sheet = names.get(id);
    if (sheet === undefined) return {};
    const grid = session.spreadsheet.model.sheet(id);
    const active = grid.cellAddress(activeCell);
    if (active === undefined) return { sheet };
    const cells = ranges.flatMap(({ firstRow, firstCol, lastRow, lastCol }) => {
        const first = grid.cellAddress({ row: firstRow, column: firstCol });
        const last = grid.cellAddress({ row: lastRow, column: lastCol });
        if (first === undefined || last === undefined) return [];
        return [first === last ? first : `${first}:${last}`];
    });
    return {
        sheet,
        selected: {
            cells: {
                sheet,
                ranges: cells.length > 0 ? cells : [active],
                active,
                ...(entry !== null ? { typing: true as const } : {}),
            },
        },
    };
}

/** What `selection` selects, told as get_editor_state tells it. Undefined for nothing, and what's gone. */
export function selectedIn(session: WasmSession, selection: UDocSelection): z.output<typeof selected> | undefined {
    return "spreadsheet" in selection ? tell(session, selection.spreadsheet, sheetNames(session)).selected : undefined;
}
