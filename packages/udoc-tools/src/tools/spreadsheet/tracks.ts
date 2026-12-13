import type { GridCellRef, WasmSession, WorksheetCommand } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { execute } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { settled } from "../../settle.ts";
import { type ToolContext, defineTool } from "../../tool.ts";
import { type Area, LAST_COLUMN, LAST_ROW, columnName, columnNumber } from "./a1.ts";
import { cellPropertiesOutput, planeOf, tracksOf } from "./read-sheet-cell-properties.ts";
import { worksheetNamed } from "./read-sheet-cells.ts";

/** The most rows or columns one call inserts. */
const MOST_INSERTED = 1_000;

/** The most rows or columns one call sizes. */
const MOST_SIZED = 1_000;

/** The tallest a row can be, in points, as Excel holds it. */
const TALLEST_ROW = 409;

/**
 * A sheet's rows or its columns, as the tools that insert and delete them
 * take them, `Shape` the input naming the first of them and `Plural` them.
 */
interface Axis<Shape extends z.ZodRawShape, Plural extends "rows" | "columns" = "rows" | "columns"> {
    /** The input naming the first of them. */
    readonly key: "row" | "column";
    /** Its schema, for a delete: the first deleted. */
    readonly first: Shape;
    /** Its schema, for an insert: the one they go beside. */
    readonly besideInput: Shape;
    /** Them, in a sentence. */
    readonly plural: Plural;
    /** The number of the one `given` names, counting from 1, or none past the sheet. */
    number(given: number | string): number;
    /** How the one numbered `number` is named: `3`, `C`. */
    name(number: number): string;
    /** The sheet's last one's number. */
    readonly last: number;
    /** Where a new one goes beside the one it's inserted at: above, left of. */
    readonly beside: string;
    /** Those after one, beside it: below, right of. */
    readonly past: string;
    /** The way those after it move on an insert: down, right. */
    readonly on: string;
    /** The way they move on a delete: up, left. */
    readonly back: string;
    /** Where the sheet starts: its top, its left edge. */
    readonly start: string;
    /** The way it's measured: tall, wide. */
    readonly size: string;
    /** Excel's commands that insert and delete them. */
    readonly excel: { readonly insert: string; readonly delete: string };
    /** Its id in `cell`. */
    id(cell: GridCellRef): string;
    /** The A1 address of a cell in the one numbered `number`. */
    cellIn(number: number): string;
    /** A command creating `count` before `before`, each like `like`. */
    create(before: string, count: number, like: string): WorksheetCommand;
    /** A command deleting `first` to `last`. */
    delete(first: string, last: string): WorksheetCommand;
    /** The block of cells of those numbered `first` to `last`, in its first row or column. */
    span(first: number, last: number): Area;
}

const rows = {
    key: "row",
    first: { row: z.int().min(1).max(LAST_ROW).describe("The number of the first, as read_sheet_cells numbers rows.") },
    besideInput: {
        row: z
            .int()
            .min(1)
            .max(LAST_ROW)
            .describe("The number of the row they go above, whose place they take, as read_sheet_cells numbers rows."),
    },
    plural: "rows",
    number: (given) => Number(given),
    name: String,
    last: LAST_ROW,
    beside: "above",
    past: "below",
    on: "down",
    back: "up",
    start: "top",
    size: "tall",
    excel: { insert: "Insert Sheet Rows", delete: "Delete Sheet Rows" },
    id: (cell) => cell.row,
    cellIn: (number) => `A${number}`,
    create: (before, count, like) => ({ createRows: { before, count, like } }),
    delete: (first, last) => ({ deleteRows: { first, last } }),
    span: (first, last) => ({ top: first, bottom: last, left: 1, right: 1 }),
} as const satisfies Axis<z.ZodRawShape>;

/** A column's letters, such as `C`. */
const LETTERS = /^[A-Za-z]{1,3}$/u;

const columns = {
    key: "column",
    first: {
        column: z
            .string()
            .regex(LETTERS)
            .describe("The letters of the first, such as `C`, as read_sheet_cells names columns."),
    },
    besideInput: {
        column: z
            .string()
            .regex(LETTERS)
            .describe("The letters of the column they go left of, whose place they take, such as `C`."),
    },
    plural: "columns",
    number: (given) => columnNumber(String(given)),
    name: columnName,
    last: LAST_COLUMN,
    beside: "left of",
    past: "right of",
    on: "right",
    back: "left",
    start: "left edge",
    size: "wide",
    excel: { insert: "Insert Sheet Columns", delete: "Delete Sheet Columns" },
    id: (cell) => cell.column,
    cellIn: (number) => `${columnName(number)}1`,
    create: (before, count, like) => ({ createColumns: { before, count, like } }),
    delete: (first, last) => ({ deleteColumns: { first, last } }),
    span: (first, last) => ({ top: 1, bottom: 1, left: first, right: last }),
} as const satisfies Axis<z.ZodRawShape>;

/** The sheets the tools that insert and delete rows or columns refuse: those holding what can't yet move. */
const refusedOn =
    "Refused on a sheet holding a PivotTable or its data, a slicer, a form control or an embedded object, " +
    "scenarios or a custom view, which can't yet move with them.";

/** What a tool that inserts or deletes rows or columns returns. */
const tracksOutput = z.object({
    sheet: z.string().describe("The sheet's name."),
    usedRange: z
        .string()
        .optional()
        .describe(
            "The sheet's used range after, as get_structure gives it, such as `A1:F120`. Absent for a sheet with " +
                "nothing in it.",
        ),
});

/** Empty rows or columns inserted into a sheet, as Excel's Insert Sheet Rows or Columns inserts them. */
function insertTracks<Shape extends z.ZodRawShape, Plural extends "rows" | "columns">(axis: Axis<Shape, Plural>) {
    const { key, plural } = axis;
    return defineTool({
        name: `create_sheet_${plural}`,
        description:
            `Inserts empty ${plural} into a sheet, as one step to undo, as Excel's ${axis.excel.insert} does: ` +
            `${axis.beside} the ${key} given, which moves ${axis.on} with every ${key} ${axis.past} it, the first ` +
            `new ${key} taking its place. Each new ${key} is as ${axis.size} as the ${key} ${axis.beside} it and ` +
            `its cells formatted as that ${key}'s, or as the given ${key}'s at the sheet's ${axis.start}. Formulas ` +
            `keep reading the cells they read, wherever those move. ${refusedOn} Refused too where a ${key} ` +
            `pushed off the sheet's end holds anything, or where they'd cut through an array formula` +
            `${key === "column" ? " or a table" : ""}. Returns the sheet's used range after: set_sheet_cell_content fills the ` +
            `new ${plural}.`,
        input: z.strictObject({
            sheet: z.string().describe("The sheet's name, as get_structure gives it."),
            ...axis.besideInput,
            count: z.int().min(1).max(MOST_INSERTED).default(1).describe("How many to insert."),
        }),
        output: tracksOutput,
        errors: ["no_sheet", "no_cells", "bad_range"],
        readOnly: false,
        docTypes: ["spreadsheet"],
        run: async (session, input) => {
            const { name, id, first, count } = tracksAsked(session, axis, input);
            const at = idAt(session, axis, id, name);
            const like = at(Math.max(1, first - 1));
            execute(session, {
                spreadsheet: { editWorksheet: { sheet: id, command: axis.create(at(first), count, like) } },
            });
            return usedAfter(session, name, id);
        },
    });
}

/** Rows or columns deleted from a sheet, as Excel's Delete Sheet Rows or Columns deletes them. */
function deleteTracks<Shape extends z.ZodRawShape, Plural extends "rows" | "columns">(axis: Axis<Shape, Plural>) {
    const { key, plural } = axis;
    return defineTool({
        name: `delete_sheet_${plural}`,
        description:
            `Deletes ${plural} from a sheet, as one step to undo, as Excel's ${axis.excel.delete} does: \`count\` ` +
            `${plural} from the ${key} given, the ${plural} ${axis.past} them moving ${axis.back} to close the gap. ` +
            `A formula reading a deleted cell shows #REF!, as in Excel. ${refusedOn} Refused too where they'd take ` +
            "part of an array formula, " +
            (key === "row"
                ? "a table's header or totals row and not the rest of it, or rows a filter hides."
                : "or part of a table's columns.") +
            " Returns the sheet's used range after.",
        input: z.strictObject({
            sheet: z.string().describe("The sheet's name, as get_structure gives it."),
            ...axis.first,
            count: z.int().min(1).default(1).describe("How many to delete."),
        }),
        output: tracksOutput,
        errors: ["no_sheet", "no_cells", "bad_range"],
        readOnly: false,
        docTypes: ["spreadsheet"],
        run: async (session, input) => {
            const { name, id, first, count } = tracksAsked(session, axis, input);
            const at = idAt(session, axis, id, name);
            execute(session, {
                spreadsheet: {
                    editWorksheet: { sheet: id, command: axis.delete(at(first), at(first + count - 1)) },
                },
            });
            return usedAfter(session, name, id);
        },
    });
}

/**
 * The worksheet `input` names, and the rows or columns on `axis` it asks for:
 * the first's number and how many. Rejects with a `bad_range` `ToolError`
 * where they'd run past the sheet's last.
 */
function tracksAsked(
    session: WasmSession,
    axis: Axis<z.ZodRawShape>,
    input: object,
): { name: string; id: string; first: number; count: number } {
    const asked = input as Record<string, unknown> & { sheet: string; count: number };
    const id = worksheetNamed(session, asked.sheet);
    const first = axis.number(asked[axis.key] as number | string);
    const last = first + asked.count - 1;
    const { key, name } = axis;
    if (first > axis.last) {
        throw new ToolError(
            "bad_range",
            `The sheet has no ${key} ${name(first)}: its last ${key} is ${name(axis.last)}.`,
        );
    }
    if (last > axis.last) {
        throw new ToolError(
            "bad_range",
            `${key === "row" ? "Rows" : "Columns"} ${name(first)} to ${name(last)} run past the sheet's last ` +
                `${key}, ${name(axis.last)}.`,
        );
    }
    return { name: asked.sheet, id, first, count: asked.count };
}

/** The id of the row or column on `axis` numbered `number` on worksheet `id`, named `name`. */
function idAt(session: WasmSession, axis: Axis<z.ZodRawShape>, id: string, name: string): (number: number) => string {
    const sheet = session.spreadsheet.model.sheet(id);
    return (number) => {
        const cell = sheet.cellRef(axis.cellIn(number));
        if (!cell) throw new ToolError("bad_range", `Sheet \`${name}\` has no ${axis.key} ${axis.name(number)}.`);
        return axis.id(cell);
    };
}

/** What a tool that inserted or deleted rows or columns on worksheet `id`, named `name`, returns. */
function usedAfter(session: WasmSession, name: string, id: string): Omit<z.infer<typeof tracksOutput>, "version"> {
    const usedRange = session.spreadsheet.model.sheet(id).usedRange();
    return { sheet: name, ...(usedRange !== undefined ? { usedRange } : {}) };
}

/** Empty rows inserted into a sheet. */
export const spreadsheetCreateSheetRows = insertTracks(rows);

/** Empty columns inserted into a sheet. */
export const spreadsheetCreateSheetColumns = insertTracks(columns);

/** Rows deleted from a sheet. */
export const spreadsheetDeleteSheetRows = deleteTracks(rows);

/** Columns deleted from a sheet. */
export const spreadsheetDeleteSheetColumns = deleteTracks(columns);

/** Columns' width set, as Excel's Column Width sets it. */
export const spreadsheetResizeSheetColumns = defineTool({
    name: "resize_sheet_columns",
    description:
        "Sets columns' width, as one step to undo, as Excel's Column Width does: `count` columns from the one " +
        "given, each `width` points wide, to within a point, or the sheet's default width. A hidden column " +
        "stays hidden. read_sheet_cell_properties gives each column's width, and the cells whose text shows `####`, " +
        "runs on or is cut off for want of width. Returns the columns' widths after, as read_sheet_cell_properties " +
        "reads them.",
    input: z.strictObject({
        sheet: z.string().describe("The sheet's name, as get_structure gives it."),
        ...columns.first,
        count: z.int().min(1).max(MOST_SIZED).default(1).describe("How many to set."),
        width: z
            .number()
            .positive()
            .nullable()
            .describe(
                "Each one's width, in points, as read_sheet_cell_properties gives it, or `null` for the sheet's default.",
            ),
    }),
    output: z.object({ sheet: z.string().describe("The sheet's name."), columns: cellPropertiesOutput.shape.columns }),
    errors: ["no_sheet", "no_cells", "bad_range", "layout_not_ready"],
    readOnly: false,
    docTypes: ["spreadsheet"],
    run: async (session, input, context) => {
        const width = input.width === null ? null : { points: input.width };
        const { columns: sized } = await resized(session, context, columns, input, (first, last) => ({
            resizeColumns: { first, last, width },
        }));
        return { sheet: input.sheet, columns: sized };
    },
});

/** Rows' height set, as Excel's Row Height sets it, or taken away, leaving the sheet's. */
export const spreadsheetResizeSheetRows = defineTool({
    name: "resize_sheet_rows",
    description:
        "Sets rows' height, as one step to undo: `count` rows from the one given, each `height` points tall, " +
        "a height its content doesn't change, as Excel's Row Height does; or none of their own, so each takes " +
        "the height the sheet gives a row: one fitting its content, its tallest font and its wrapped lines, " +
        "but on a sheet that holds every row to one default height while no row has its own, that height. A " +
        "hidden row stays hidden. read_sheet_cell_properties gives each row's height, and how many lines a cell's " +
        "text wraps onto. Returns the rows' heights after, as read_sheet_cell_properties reads them.",
    input: z.strictObject({
        sheet: z.string().describe("The sheet's name, as get_structure gives it."),
        ...rows.first,
        count: z.int().min(1).max(MOST_SIZED).default(1).describe("How many to set."),
        height: z
            .number()
            .positive()
            .max(TALLEST_ROW)
            .nullable()
            .describe(
                `Each one's height, in points, as read_sheet_cell_properties gives it, at most ${TALLEST_ROW}, or ` +
                    "`null` for none of their own.",
            ),
    }),
    output: z.object({ sheet: z.string().describe("The sheet's name."), rows: cellPropertiesOutput.shape.rows }),
    errors: ["no_sheet", "no_cells", "bad_range", "layout_not_ready"],
    readOnly: false,
    docTypes: ["spreadsheet"],
    run: async (session, input, context) => {
        const height = input.height === null ? null : { exact: input.height };
        const { rows: sized } = await resized(session, context, rows, input, (first, last) => ({
            resizeRows: { first, last, height },
        }));
        return { sheet: input.sheet, rows: sized };
    },
});

/**
 * Sizes the rows or columns on `axis` that `input` asks for, as the command
 * `resize` makes for their positions, counting from 0, and gives back their
 * sizes after, once the sheet is laid out with the fonts they ask for.
 */
async function resized(
    session: WasmSession,
    context: ToolContext,
    axis: Axis<z.ZodRawShape>,
    input: object,
    resize: (first: number, last: number) => WorksheetCommand,
): Promise<ReturnType<typeof tracksOf>> {
    const { id, first, count } = tracksAsked(session, axis, input);
    const last = first + count - 1;
    execute(session, { spreadsheet: { editWorksheet: { sheet: id, command: resize(first - 1, last - 1) } } });
    const plane = planeOf(session, id);
    const edited = { reads: "read_sheet_cell_properties" };
    return await settled(context, () => tracksOf(session, plane, axis.span(first, last), edited), edited);
}
