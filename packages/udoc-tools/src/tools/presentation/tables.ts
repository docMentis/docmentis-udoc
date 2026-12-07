import type {
    Table,
    TableCellRef,
    TableCommand,
    TableSelectionEdit,
    TextStory,
    UDocCommand,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../error.ts";
import { VIEWER } from "../../search.ts";
import { type Row, tableGrid, tableText } from "../../table.ts";
import { shapeOn } from "./shapes.ts";

/** A table on a slide: the shape that holds it, the table, its rows, and the id of each of its columns. */
export interface SlideTable {
    readonly slide: string;
    readonly shape: string;
    readonly table: Table;
    readonly rows: readonly Row[];
    readonly columns: readonly string[];
}

/** What a tool that changes a table's cells returns: what they say after. */
export const tableNow = z.object({
    table: z.array(z.array(z.string())).describe("Its cells' text now, row by row, as read_slides gives it."),
});

/**
 * The table shape `shape` on slide `slide` holds. Rejects as `shapeOn` does,
 * and with a `no_table` `ToolError` for a shape that isn't a table.
 */
export function tableOn(session: WasmSession, slide: string, shape: string): SlideTable {
    const { node } = shapeOn(session, slide, shape);
    if (!("graphicFrame" in node) || !("table" in node.graphicFrame.graphic)) {
        throw new ToolError(
            "no_table",
            `Shape ${shape} isn't a table: read_slides gives a table's cells as \`table\`.`,
        );
    }
    const { table } = node.graphicFrame.graphic;
    return { slide, shape, table, ...tableGrid(table) };
}

/** Row `n` of `table`, counting from 1. Rejects with a `no_cell` `ToolError` for a row it hasn't. */
export function rowAt(table: SlideTable, n: number): Row {
    const row = table.rows[n - 1];
    if (!row)
        throw new ToolError("no_cell", `Table ${table.shape} has ${count(table.rows.length, "row")}: no row ${n}.`);
    return row;
}

/** The id of column `n` of `table`, counting from 1. Rejects with a `no_cell` `ToolError` for a column it hasn't. */
export function columnAt(table: SlideTable, n: number): string {
    const column = table.columns[n - 1];
    if (!column) {
        throw new ToolError(
            "no_cell",
            `Table ${table.shape} has ${count(table.columns.length, "column")}: no column ${n}.`,
        );
    }
    return column;
}

/**
 * The cells of `table` in row `row` and column `column`, counting from 1:
 * every row's for no `row`, and every column's for no `column`. Rejects as
 * `rowAt` and `columnAt` do.
 */
export function cellsAt(table: SlideTable, row?: number, column?: number): { ref: TableCellRef; story: TextStory }[] {
    const rows = row === undefined ? table.rows : [rowAt(table, row)];
    const columns = column === undefined ? table.columns : [columnAt(table, column)];
    return rows.flatMap(({ id, cells }) =>
        columns.flatMap((columnId) => {
            const story = cells[table.columns.indexOf(columnId)];
            return story ? [{ ref: { row: id, column: columnId }, story }] : [];
        }),
    );
}

/** `command`, run on `table`. */
export function editing(table: SlideTable, command: TableCommand): UDocCommand {
    return {
        presentation: {
            editShape: { container: { slide: table.slide }, command: { editShapeTable: { id: table.shape, command } } },
        },
    };
}

/**
 * Runs `edit` on `table`'s cell `ref`, selected, as the editor's table buttons
 * run on the cell selected. What was selected before is selected again after,
 * as an `execute` leaves it, so the person, or whoever else the session is,
 * keeps their selection.
 */
export function onCell(session: WasmSession, table: SlideTable, ref: TableCellRef, edit: TableSelectionEdit): void {
    const selection = session.selection();
    const cells = { cells: { table: table.table.id, anchor: ref, focus: ref } };
    try {
        session.setSelection(VIEWER, {
            presentation: {
                shapes: { container: { slide: table.slide }, selection: { shapeTable: [table.shape, cells] } },
            },
        });
        session.executeOnSelection(VIEWER, { presentation: { common: { table: edit } } });
    } finally {
        if (selection) session.setSelection(VIEWER, selection);
        else session.clearSelection(VIEWER);
    }
}

/** What each cell of `table` says now, row by row. */
export function textNow(session: WasmSession, table: SlideTable): { table: string[][] } {
    return { table: tableText(tableOn(session, table.slide, table.shape).table) };
}

/** `n` `things`: "1 row", "3 rows". */
function count(n: number, thing: string): string {
    return `${n} ${thing}${n === 1 ? "" : "s"}`;
}
