import type {
    Table,
    TableCell,
    TableCellRef,
    TableCommand,
    TableRow,
    TableSelection,
    TableSelectionEdit,
    TextStory,
} from "@docmentis/udoc-wasm";

import { ToolError } from "./error.ts";
import { rewriting, selectedText, storyText, occurrences } from "./text.ts";
import { type FormatProperties, patches } from "./text-format.ts";

/** A row of a table: its id, and its cells' text, column by column. */
export interface Row {
    readonly id: string;
    readonly cells: readonly TextStory[];
}

/**
 * The text of what `selection` selects in `table`: for a block of cells, each
 * cell's text, a tab between cells and a line between rows; for text in a
 * cell, that text. Nothing for a cell gone since.
 */
export function tableSelectionText(table: Table, selection: TableSelection): string {
    const rows = rowsOf(table.rows);
    const columns = table.columns.map(({ id }) => id);
    const at = ({ row, column }: TableCellRef): [number, number] => [
        rows.findIndex(({ id }) => id === row),
        columns.indexOf(column),
    ];
    if ("cellText" in selection) {
        const [row, column] = at(selection.cellText.cell);
        const story = rows[row]?.cells[column];
        return story ? selectedText(story, selection.cellText.text) : "";
    }
    const [anchorRow, anchorColumn] = at(selection.cells.anchor);
    const [focusRow, focusColumn] = at(selection.cells.focus);
    if (Math.min(anchorRow, anchorColumn, focusRow, focusColumn) < 0) return "";
    const [top, bottom] = [Math.min(anchorRow, focusRow), Math.max(anchorRow, focusRow)];
    const [left, right] = [Math.min(anchorColumn, focusColumn), Math.max(anchorColumn, focusColumn)];
    return rows
        .slice(top, bottom + 1)
        .map(({ cells }) =>
            cells
                .slice(left, right + 1)
                .map(storyText)
                .join("\t"),
        )
        .join("\n");
}

/**
 * A table as a tool finds it, whatever the document holds it in: the table,
 * its rows, as `tableText` reads them, and the id of each of its columns, in
 * order; and what its tool's messages say of it.
 */
export interface TableGrid {
    readonly table: Table;
    readonly rows: readonly Row[];
    readonly columns: readonly string[];
    /** What a message calls it, such as `table 0-12`. */
    readonly name: string;
    /** What deletes it whole, for a message, such as `delete_shapes deletes the table`. */
    readonly whole: string;
}

/** `table`'s grid, called `name` and deleted whole by `whole` in a message. */
export function gridOf(table: Table, name: string, whole: string): TableGrid {
    return { table, rows: rowsOf(table.rows), columns: table.columns.map(({ id }) => id), name, whole };
}

/** Row `n` of `grid`, counting from 1. Rejects with a `no_cell` `ToolError` for a row it hasn't. */
export function rowAt(grid: TableGrid, n: number): Row {
    const row = grid.rows[n - 1];
    if (!row)
        throw new ToolError("no_cell", `${capital(grid.name)} has ${count(grid.rows.length, "row")}: no row ${n}.`);
    return row;
}

/** The id of column `n` of `grid`, counting from 1. Rejects with a `no_cell` `ToolError` for a column it hasn't. */
export function columnAt(grid: TableGrid, n: number): string {
    const column = grid.columns[n - 1];
    if (!column) {
        throw new ToolError(
            "no_cell",
            `${capital(grid.name)} has ${count(grid.columns.length, "column")}: no column ${n}.`,
        );
    }
    return column;
}

/** Where cell `ref` of `grid` is: its row and its column, counting from 1. Undefined for a cell `grid` hasn't. */
export function cellNumbers(grid: TableGrid, ref: TableCellRef): { row: number; column: number } | undefined {
    const row = grid.rows.findIndex(({ id }) => id === ref.row) + 1;
    const column = grid.columns.indexOf(ref.column) + 1;
    return row > 0 && column > 0 ? { row, column } : undefined;
}

/**
 * The cells of `grid` in row `row` and column `column`, counting from 1:
 * every row's for no `row`, and every column's for no `column`. Rejects as
 * `rowAt` and `columnAt` do.
 */
export function cellsAt(grid: TableGrid, row?: number, column?: number): { ref: TableCellRef; story: TextStory }[] {
    const rows = row === undefined ? grid.rows : [rowAt(grid, row)];
    const columns = column === undefined ? grid.columns : [columnAt(grid, column)];
    return rows.flatMap(({ id, cells }) =>
        columns.flatMap((columnId) => {
            const story = cells[grid.columns.indexOf(columnId)];
            return story ? [{ ref: { row: id, column: columnId }, story }] : [];
        }),
    );
}

/**
 * The commands setting each of `cells`' text, by row and column, counting
 * from 1, each paragraph in the format of the one in its place: a cell given
 * twice the last text given it. Rejects as `rowAt` and `columnAt` do, before
 * any is set.
 */
export function cellsSet(
    grid: TableGrid,
    cells: readonly { row: number; column: number; text: string }[],
): TableCommand[] {
    const last = new Map(cells.map((cell) => [`${cell.row}:${cell.column}`, cell]));
    return [...last.values()].map(({ row, column, text }) => {
        const { id, cells: stories } = rowAt(grid, row);
        const cell = { row: id, column: columnAt(grid, column) };
        return { editCellText: { cell, command: rewriting(stories[column - 1], text) } };
    });
}

/**
 * The commands setting `properties` on `cells`: each whole, its paragraphs'
 * ends too, as a cell selected is; or with `text`, each place it occurs in
 * them. With how many places they format.
 */
export function cellsFormatted(
    cells: readonly { ref: TableCellRef; story: TextStory }[],
    text: string | undefined,
    properties: FormatProperties,
): { commands: TableCommand[]; formatted: number } {
    if (text === undefined) {
        const refs = cells.map(({ ref }) => ref);
        const { characters, paragraphs } = properties;
        const commands: TableCommand[] = [];
        if (characters.length > 0) {
            commands.push({ patchCellCharacterProperties: { cells: refs, properties: { props: characters } } });
        }
        if (paragraphs.length > 0) {
            commands.push({ patchCellParagraphProperties: { cells: refs, properties: { props: paragraphs } } });
        }
        return { commands, formatted: refs.length };
    }
    const commands: TableCommand[] = [];
    let formatted = 0;
    for (const { ref, story } of cells) {
        for (const range of occurrences(story, text)) {
            for (const command of patches(range, properties)) commands.push({ editCellText: { cell: ref, command } });
            formatted++;
        }
    }
    return { commands, formatted };
}

/**
 * Where `count` empty rows go to be numbered from `at`, counting from 1, or
 * after the last for none: the cell beside them to select, and the edit that
 * adds them there, as the editor's Insert Above and Insert Below do.
 */
export function rowsAdded(grid: TableGrid, at: number | undefined, count: number): Insertion {
    const index = Math.min((at ?? Infinity) - 1, grid.rows.length);
    // Above the row they're to take the place of, or below the last.
    const before = index < grid.rows.length;
    const row = rowAt(grid, before ? index + 1 : grid.rows.length);
    return { cell: { row: row.id, column: columnAt(grid, 1) }, edit: { createRows: { before, count } } };
}

/** Where `count` empty columns go to be numbered from `at`, as `rowsAdded` says of rows. */
export function columnsAdded(grid: TableGrid, at: number | undefined, count: number): Insertion {
    const index = Math.min((at ?? Infinity) - 1, grid.columns.length);
    // Left of the column they're to take the place of, or right of the last.
    const before = index < grid.columns.length;
    const column = columnAt(grid, before ? index + 1 : grid.columns.length);
    return { cell: { row: rowAt(grid, 1).id, column }, edit: { createColumns: { before, count } } };
}

/** Rows or columns to add: the cell to select, and the edit on it. */
export interface Insertion {
    readonly cell: TableCellRef;
    readonly edit: TableSelectionEdit;
}

/**
 * The command deleting `grid`'s rows numbered `rows`, counting from 1, each
 * once. Rejects as `rowAt` does, and with a `whole_table` `ToolError` for
 * every row: a table keeps at least one.
 */
export function rowsDeleted(grid: TableGrid, rows: readonly number[]): TableCommand {
    const ids = [...new Set(rows.map((n) => rowAt(grid, n).id))];
    if (ids.length === grid.rows.length) throw wholeTable(grid, "row");
    return { deleteRows: { rows: ids } };
}

/** The command deleting `grid`'s columns numbered `columns`, as `rowsDeleted` deletes rows. */
export function columnsDeleted(grid: TableGrid, columns: readonly number[]): TableCommand {
    const ids = [...new Set(columns.map((n) => columnAt(grid, n)))];
    if (ids.length === grid.columns.length) throw wholeTable(grid, "column");
    return { deleteColumns: { columns: ids } };
}

function wholeTable(grid: TableGrid, part: string): ToolError {
    return new ToolError(
        "whole_table",
        `That's every ${part} of ${grid.name}: a table keeps at least one. ${capital(grid.whole)}.`,
    );
}

/** `n` `things`: "1 row", "3 rows". */
function count(n: number, thing: string): string {
    return `${n} ${thing}${n === 1 ? "" : "s"}`;
}

/** `text` with its first letter a capital. */
function capital(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The text of each cell of `table`, row by row, as `text` reads each: as {@link storyText} does by default. */
export function tableText(table: Table, text: (story: TextStory) => string = storyText): string[][] {
    return rowsOf(table.rows).map(({ cells }) => cells.map((cell) => text(cell)));
}

/** The rows of `rows`, those inside a content control or custom XML among them. A data binding's rows aren't read. */
function rowsOf(rows: readonly TableRow[]): Row[] {
    return rows.flatMap((row): Row[] => {
        if ("regular" in row) return [{ id: row.regular.id, cells: cellsOf(row.regular.cells) }];
        if ("control" in row) return rowsOf(row.control.rows ?? []);
        if ("customXml" in row) return rowsOf(row.customXml.rows ?? []);
        return [];
    });
}

/** The text of each cell of `cells`, those inside a content control or custom XML among them. */
function cellsOf(cells: readonly TableCell[]): TextStory[] {
    return cells.flatMap((cell): TextStory[] => {
        if ("regular" in cell) return [cell.regular.body.story];
        if ("control" in cell) return cellsOf(cell.control.cells ?? []);
        return cellsOf(cell.customXml.cells ?? []);
    });
}
