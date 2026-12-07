import type { Table, TableCell, TableCellRef, TableRow, TableSelection, TextStory } from "@docmentis/udoc-wasm";

import { selectedText, storyText } from "./text.ts";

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
 * `table`'s grid: its rows, as `tableText` reads them, and the id of each of
 * its columns, in order.
 */
export function tableGrid(table: Table): { rows: Row[]; columns: string[] } {
    return { rows: rowsOf(table.rows), columns: table.columns.map(({ id }) => id) };
}

/** The text of each cell of `table`, row by row. */
export function tableText(table: Table): string[][] {
    return rowsOf(table.rows).map(({ cells }) => cells.map(storyText));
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
