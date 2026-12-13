import type { SheetEntry, UDocOutcome, WasmSession, WorkbookCommand } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { execute } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { sheetNamed } from "./a1.ts";
import { gridColor } from "./cell-formats.ts";

/** The rules Excel holds a sheet's name to, which the engine refuses a name for breaking. */
const NAME_RULES =
    "1 to 31 characters, none of `\\ / ? * [ ] :`, no `'` first or last, not `History`, and no other sheet's " +
    "name in any case";

/** A sheet's name, as a tool that names one takes it. */
const newName = z.string().describe(`Its name: ${NAME_RULES}.`);

/** The sheets a tool acts on, by name. */
const sheetsGiven = z.array(z.string()).min(1).describe("The names of the sheets, as get_structure gives them.");

/** A sheet, as a tool that moves or inserts one gives it back. */
const sheetOutput = z.object({
    n: z.int().min(1).describe("Its number now, counting from 1, in tab order."),
    name: z.string().describe("Its name."),
});

/** Refused where no sheet would be left to show, as Excel refuses. */
const LAST_VISIBLE = "Refused where it would leave no sheet visible, as Excel refuses.";

/** An empty worksheet, inserted as Excel's Insert Sheet inserts one. */
export const spreadsheetCreateWorksheet = defineTool({
    name: "create_worksheet",
    description:
        "Inserts an empty worksheet, as one step to undo, as Excel's Insert Sheet does. The sheets from where it " +
        `goes on move along one. A name breaking Excel's rules for one, ${NAME_RULES}, is refused. Returns its number and ` +
        "name: set_sheet_cell_content fills it.",
    input: z.strictObject({
        name: newName.optional().describe(`Its name: ${NAME_RULES}. Absent for the next \`SheetN\` along.`),
        at: z.int().min(1).optional().describe("The number it's to have, in tab order. Absent for after the last."),
    }),
    output: sheetOutput,
    readOnly: false,
    docTypes: ["spreadsheet"],
    run: async (session, { name, at }) => {
        const { sheets } = session.spreadsheet.model.root.sheetList();
        const index = Math.min((at ?? Infinity) - 1, sheets.length);
        const outcome = workbookEdit(session, { createWorksheet: { index, ...(name !== undefined ? { name } : {}) } });
        const [id] = sheetsInserted(outcome);
        if (id === undefined) throw new Error("the engine inserted no sheet");
        return numbered(session, [id])[0]!;
    },
});

/** A sheet renamed, as Excel's Rename does, the formulas naming it following. */
export const spreadsheetRenameSheet = defineTool({
    name: "rename_sheet",
    description:
        "Renames a sheet, as one step to undo, as Excel's Rename does: each formula that names it, on any sheet, " +
        `names it by its new name. A name breaking Excel's rules for one, ${NAME_RULES}, is refused. The other ` +
        "tools then take it by its new name.",
    input: z.strictObject({
        sheet: z.string().describe("The sheet's name now, as get_structure gives it."),
        name: newName.describe(`The name it's to have: ${NAME_RULES}.`),
    }),
    output: z.object({}),
    errors: ["no_sheet"],
    readOnly: false,
    docTypes: ["spreadsheet"],
    run: async (session, { sheet, name }) => {
        const id = sheetNamed(session, sheet);
        if (name !== sheet) workbookEdit(session, { renameSheet: { id, name } });
        return {};
    },
});

/** Sheets, moved together, as dragging their tabs in Excel moves them. */
export const spreadsheetReorderSheets = defineTool({
    name: "reorder_sheets",
    description:
        "Moves sheets together, in the order given, as one step to undo: the first takes number `to` in tab " +
        "order, the others follow it, and the rest keep their order around them. Formulas keep reading the " +
        "sheets they read. Returns their numbers after.",
    input: z.strictObject({
        sheets: sheetsGiven.describe("The names of the sheets to move, in the order they're to go."),
        to: z
            .int()
            .min(1)
            .describe("The number the first of them is to have. Past the last sheet's moves them to the end."),
    }),
    output: z.object({ sheets: z.array(sheetOutput).describe("The sheets moved, in order.") }),
    errors: ["no_sheet"],
    readOnly: false,
    docTypes: ["spreadsheet"],
    run: async (session, { sheets, to }) => {
        const ids = sheetsNamed(session, sheets);
        workbookEdit(session, { reorderSheets: { ids, to: to - 1 } });
        return { sheets: numbered(session, ids) };
    },
});

/** Sheets, deleted with all they hold, as Excel's Delete Sheet does. */
export const spreadsheetDeleteSheets = defineTool({
    name: "delete_sheets",
    description:
        "Deletes sheets, worksheets or chartsheets, with all they hold, as one step to undo, as Excel's Delete " +
        "does. A formula left that refers to one of them refers to `#REF!` there instead, as in Excel. " +
        `${LAST_VISIBLE} Returns how many it deleted.`,
    input: z.strictObject({ sheets: sheetsGiven.describe("The names of the sheets to delete.") }),
    output: z.object({ deleted: z.int().min(0).describe("How many sheets it deleted.") }),
    errors: ["no_sheet"],
    readOnly: false,
    docTypes: ["spreadsheet"],
    run: async (session, { sheets }) => {
        const ids = sheetsNamed(session, sheets);
        workbookEdit(session, { deleteSheets: { ids } });
        return { deleted: ids.length };
    },
});

/** Sheets' tabs hidden, or shown again, as Excel's Hide and Unhide do. */
export const spreadsheetSetSheetState = defineTool({
    name: "set_sheet_state",
    description:
        "Hides sheets' tabs, or shows them again, as one step to undo, as Excel's Hide and Unhide do. A hidden " +
        "sheet stays in the workbook, where get_structure marks it hidden, and the other tools read and write it " +
        `as any. ${LAST_VISIBLE}`,
    input: z.strictObject({
        sheets: sheetsGiven,
        hidden: z.boolean().describe("Whether their tabs are to be hidden: false shows them again."),
    }),
    output: z.object({}),
    errors: ["no_sheet"],
    readOnly: false,
    docTypes: ["spreadsheet"],
    run: async (session, { sheets, hidden }) => {
        const ids = new Set(sheetsNamed(session, sheets));
        // Only those it changes: a sheet hidden so Unhide doesn't list it stays so, where it's hidden.
        const changed = session.spreadsheet.model.root
            .sheetList()
            .sheets.filter(({ id, state }) => ids.has(id) && (state === "visible") === hidden)
            .map(({ id }) => id);
        if (changed.length > 0) {
            workbookEdit(session, { setSheetState: { ids: changed, state: hidden ? "hidden" : "visible" } });
        }
        return {};
    },
});

/** Sheets' tabs colored, or their color taken off: the engine's `setSheetTabColor`. */
export const spreadsheetSetSheetTabColor = defineTool({
    name: "set_sheet_tab_color",
    description:
        "Colors sheets' tabs, or takes their color off, as one step to undo, as Excel's Tab Color does. " +
        "get_structure gives each sheet's tab color.",
    input: z.strictObject({
        sheets: sheetsGiven,
        color: z
            .union([z.string().regex(/^#[0-9A-Fa-f]{6}$/u, "A color is `#RRGGBB`."), z.literal("none")])
            .describe("The color, as `#RRGGBB`, such as `#C00000`; or `none` to take a tab's color off."),
    }),
    output: z.object({}),
    errors: ["no_sheet"],
    readOnly: false,
    docTypes: ["spreadsheet"],
    run: async (session, { sheets, color }) => {
        const ids = sheetsNamed(session, sheets);
        workbookEdit(session, { setSheetTabColor: { ids, color: color === "none" ? null : gridColor(color) } });
        return {};
    },
});

/** Runs `command` on the workbook's sheets, and gives back what it did. */
function workbookEdit(session: WasmSession, command: WorkbookCommand): UDocOutcome | undefined {
    return execute(session, { spreadsheet: { editWorkbook: { command } } });
}

/**
 * The ids of the sheets named `names`, each once, in the order given.
 * Rejects with a `no_sheet` `ToolError` naming those no sheet has.
 */
function sheetsNamed(session: WasmSession, names: readonly string[]): string[] {
    const { sheets } = session.spreadsheet.model.root.sheetList();
    const byName = new Map(sheets.map(({ id, name }) => [name, id]));
    const unknown = names.filter((name) => !byName.has(name));
    if (unknown.length > 0) {
        const named = unknown.map((name) => `\`${name}\``).join(", ");
        throw new ToolError("no_sheet", `The workbook has no sheet named ${named}: get_structure names them.`);
    }
    return [...new Set(names.map((name) => byName.get(name)!))];
}

/** Each of `ids` with its number and name, as the workbook now orders them. */
function numbered(session: WasmSession, ids: readonly string[]): { n: number; name: string }[] {
    const { sheets } = session.spreadsheet.model.root.sheetList();
    const at = new Map(sheets.map((sheet: SheetEntry, index) => [sheet.id, { n: index + 1, name: sheet.name }]));
    return ids.flatMap((id) => at.get(id) ?? []);
}

/** The ids of the sheets an edit's `outcome` says it inserted, in order: none for another edit's. */
function sheetsInserted(outcome: UDocOutcome | undefined): string[] {
    if (!outcome || !("spreadsheet" in outcome) || !("workbookEdited" in outcome.spreadsheet)) return [];
    const edited = outcome.spreadsheet.workbookEdited.outcome;
    return "sheetsInserted" in edited ? edited.sheetsInserted.ids : [];
}
