import type { GridCellContentPlain, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { commentRead } from "../../comments.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { type Area, areaOf, columnName, onSheet, overlap, placeOf, rangeOf, sheetNamed } from "./a1.ts";
import { commentsOn } from "./comments.ts";

/** The most characters of rows one call gives back, as JSON: some 15,000 tokens. */
const LIMIT = 60_000;

/** The most rows one call looks through, those it leaves out as empty among them, so it answers soon. */
const SCAN = 10_000;

/** The most cells one read of the engine's fetches. */
const FETCH = 50_000;

/** A cell's value, where its text shows it otherwise. */
const value = z.union([z.number(), z.string(), z.boolean()]);

/** A row, as read. */
interface RowRead {
    row: number;
    cells: string[];
    formulas?: Record<string, string>;
    values?: Record<string, number | string | boolean>;
    comments?: Record<string, string>;
}

/** The cells of a range, as read_sheet_cells reads them, and as set_sheet_cell_content gives back those it wrote. */
export const cellsOutput = z.object({
    sheet: z.string().describe("The sheet's name."),
    range: z
        .string()
        .optional()
        .describe("The cells looked through: those asked for, within the used range. Absent for none."),
    columns: z
        .array(z.string())
        .describe("The letters of the columns a row's `cells` are in, in order, as far as any row's reach."),
    rows: z
        .array(
            z.object({
                row: z.int().min(1).describe("Its number."),
                cells: z
                    .array(z.string())
                    .describe(
                        "Each cell's text as it displays, a column each as `columns` names them, empty for an " +
                            "empty cell, short of the row's last empty ones.",
                    ),
                formulas: z
                    .record(z.string(), z.string())
                    .optional()
                    .describe("Each formula, by its column's letters, as the formula bar shows it. Absent for none."),
                values: z
                    .record(z.string(), value)
                    .optional()
                    .describe(
                        "Each value the text shows otherwise, by its column's letters: `0.125` for `12.5%`, a " +
                            "date's serial number, a number the format rounds. Absent for none.",
                    ),
                comments: z
                    .record(z.string(), z.string())
                    .optional()
                    .describe(
                        "What the comment or the note on a cell says, the thread's first, by its column's " +
                            "letters: list_comments gives the replies. Absent for none.",
                    ),
            }),
        )
        .describe("The rows with anything in them, in order."),
    merged: z
        .array(z.string())
        .optional()
        .describe(
            "The merged areas the cells read are in, such as `A1:C1`: the first cell holds what they show, the " +
                "rest nothing. Absent for none.",
        ),
    next: z
        .string()
        .optional()
        .describe("The rest of the range, where this stopped short to keep its answer short: read it as `range`."),
});

/** Reads a range of a sheet's cells: what each displays, and beside it what differs. */
export const spreadsheetReadSheetCells = defineTool({
    name: "read_sheet_cells",
    description:
        "Reads a range of a sheet's cells, row by row: each cell's text as it displays, in its number format " +
        "(`12.5%`, `1/2/2026`) whatever its column's width, and beside it only what differs: its formula, its " +
        "value where the text shows it rounded or formatted, and the comment or note on it. Also the merged " +
        "areas among them. A row with nothing in it is left out. Give the sheet by name and the range in A1, " +
        "as get_structure gives a sheet's used range and its tables; without a range it reads the used range. " +
        "On a large range it stops short to keep its answer short, and `next` says where to go on. It doesn't " +
        "say how cells look, or which rows or columns are hidden.",
    input: z.strictObject({
        sheet: z.string().describe("The sheet's name, as get_structure gives it."),
        range: z
            .string()
            .optional()
            .describe(
                "The cells to read, in A1 without the sheet: `B3:F40`, a cell, `B3`, whole columns, `A:C`, or " +
                    "whole rows, `3:10`. Read as far as the sheet's used range reaches. Absent for the used range.",
            ),
    }),
    output: cellsOutput,
    errors: ["no_sheet", "bad_range", "no_cells"],
    readOnly: true,
    docTypes: ["spreadsheet"],
    run: async (session, { sheet: name, range }) => {
        const id = worksheetNamed(session, name);
        const asked = range === undefined ? undefined : areaOf(range);
        if (range !== undefined && !asked) {
            throw new ToolError(
                "bad_range",
                `\`${range}\` isn't a range of a sheet in A1: give \`B3:F40\`, \`B3\`, \`A:C\` or \`3:10\`, ` +
                    "without the sheet's name.",
            );
        }
        return cellsRead(session, name, id, asked);
    },
});

/**
 * The id of the worksheet named `name`. Rejects with a `no_sheet` `ToolError`
 * for a name no sheet has, and a `no_cells` one for a chartsheet.
 */
export function worksheetNamed(session: WasmSession, name: string): string {
    const id = sheetNamed(session, name);
    if (!session.spreadsheet.model.sheet(id).cellRef("A1")) {
        throw new ToolError("no_cells", `Sheet \`${name}\` is a chartsheet, a chart alone: it has no cells.`);
    }
    return id;
}

/**
 * The cells `asked` names on worksheet `id`, named `name`, as read_sheet_cells
 * reads them: as far as its used range reaches, the used range for none
 * asked.
 */
export function cellsRead(
    session: WasmSession,
    name: string,
    id: string,
    asked: Area | undefined,
): Omit<z.infer<typeof cellsOutput>, "version"> {
    const used = areaOf(session.spreadsheet.model.sheet(id).usedRange() ?? "");
    const area = used && (asked ? overlap(asked, used) : used);
    if (!area) return { sheet: name, columns: [], rows: [] };
    const notes = notesOf(session, id);
    const rows: RowRead[] = [];
    let size = 0;
    let next: string | undefined;
    const width = area.right - area.left + 1;
    const step = Math.max(1, Math.min(200, Math.floor(FETCH / width)));
    reading: for (let top = area.top; top <= area.bottom; top += step) {
        if (top - area.top >= SCAN) {
            next = rangeOf({ ...area, top });
            break;
        }
        const block = { ...area, top, bottom: Math.min(area.bottom, top + step - 1) };
        const content = session.spreadsheet.cellContent(onSheet(name, rangeOf(block)));
        for (const [index, cells] of content.entries()) {
            const read = rowRead(top + index, area.left, cells, notes);
            if (!read) continue;
            size += JSON.stringify(read).length;
            // Always at least one row, however much it holds.
            if (size > LIMIT && rows.length > 0) {
                next = rangeOf({ ...area, top: read.row });
                break reading;
            }
            rows.push(read);
        }
    }
    const right = Math.max(area.left - 1, ...rows.map(({ cells }) => area.left + cells.length - 1));
    const columns = Array.from({ length: right - area.left + 1 }, (_, index) => columnName(area.left + index));
    const merged = mergesIn(session, id, area);
    return {
        sheet: name,
        range: rangeOf(area),
        columns,
        rows,
        ...(merged.length > 0 ? { merged } : {}),
        ...(next !== undefined ? { next } : {}),
    };
}

/**
 * Row `row`, its cells from column `left` on holding `cells`, as read: each
 * cell's text, and its formula, its value and the comment on it where it has
 * one, `notes` by row and column. None for a row with nothing in it.
 */
function rowRead(
    row: number,
    left: number,
    cells: readonly GridCellContentPlain[],
    notes: ReadonlyMap<string, string>,
): RowRead | undefined {
    const noteAt = (index: number) => notes.get(`${row}:${left + index}`);
    let last = -1;
    cells.forEach(({ text, formula }, index) => {
        if (text !== "" || formula !== null || noteAt(index) !== undefined) last = index;
    });
    if (last < 0) return undefined;
    const read: RowRead = { row, cells: [] };
    const formulas: Record<string, string> = {};
    const values: Record<string, number | string | boolean> = {};
    const comments: Record<string, string> = {};
    for (const [index, { value, text, formula }] of cells.slice(0, last + 1).entries()) {
        const column = columnName(left + index);
        read.cells.push(text);
        if (formula !== null) formulas[column] = formula;
        if (value !== null && typeof value !== "object" && shown(value) !== text) values[column] = value;
        const note = noteAt(index);
        if (note !== undefined) comments[column] = note;
    }
    if (Object.keys(formulas).length > 0) read.formulas = formulas;
    if (Object.keys(values).length > 0) read.values = values;
    if (Object.keys(comments).length > 0) read.comments = comments;
    return read;
}

/** `value` as a cell in no number format shows it. */
function shown(value: number | string | boolean): string {
    return typeof value === "boolean" ? (value ? "TRUE" : "FALSE") : String(value);
}

/** What the first comment of each thread on sheet `sheet` says, by its cell's row and column: `3:2` for `B3`. */
function notesOf(session: WasmSession, sheet: string): Map<string, string> {
    const notes = new Map<string, string>();
    const reads = session.spreadsheet.model.sheet(sheet);
    for (const { anchor, comment } of commentsOn(session, sheet)) {
        if (comment.replyTo !== undefined) continue;
        const place = placeOf(reads.cellAddress(anchor));
        if (place) notes.set(`${place.row}:${place.column}`, commentRead(comment).text);
    }
    return notes;
}

/** The merged areas of sheet `sheet` that cells of `area` are in, in A1, row by row. */
export function mergesIn(session: WasmSession, sheet: string, area: Area): string[] {
    const reads = session.spreadsheet.model.sheet(sheet);
    return reads
        .merges()
        .flatMap(({ firstRow, firstCol, lastRow, lastCol }) => {
            const first = placeOf(reads.cellAddress({ row: firstRow, column: firstCol }));
            const last = placeOf(reads.cellAddress({ row: lastRow, column: lastCol }));
            if (!first || !last) return [];
            const merge = { top: first.row, left: first.column, bottom: last.row, right: last.column };
            return overlap(merge, area) ? [merge] : [];
        })
        .sort((a, b) => a.top - b.top || a.left - b.left)
        .map(rangeOf);
}
