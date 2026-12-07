import type { TableCommand, UDocCommand, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../error.ts";
import { VIEWER } from "../../search.ts";
import { type Insertion, type TableGrid, gridOf, tableText } from "../../table.ts";
import { shapeOn } from "./shapes.ts";

/** A table on a slide: the shape that holds it, and its grid. */
export interface SlideTable extends TableGrid {
    readonly slide: string;
    readonly shape: string;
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
    const grid = gridOf(node.graphicFrame.graphic.table, `table ${shape}`, "delete_shapes deletes the table");
    return { ...grid, slide, shape };
}

/** `command`, run on `table`. */
export function editing(table: SlideTable, command: TableCommand): UDocCommand {
    return {
        presentation: {
            editShape: { container: { slide: table.slide }, command: { editShapeTable: { id: table.shape, command } } },
        },
    };
}

/** Runs each of `commands` on `table`, as one step to undo. */
export function executeAll(session: WasmSession, table: SlideTable, commands: readonly TableCommand[]): void {
    session.beginUndoGroup();
    try {
        for (const command of commands) session.execute(editing(table, command));
    } finally {
        session.endUndoGroup();
    }
}

/**
 * Runs `insertion`'s edit on `table`'s cell it names, selected, as the
 * editor's table buttons run on the cell selected. What was selected before is
 * selected again after, as an `execute` leaves it, so the person, or whoever
 * else the session is, keeps their selection.
 */
export function onCell(session: WasmSession, table: SlideTable, { cell, edit }: Insertion): void {
    const selection = session.selection();
    const cells = { cells: { table: table.table.id, anchor: cell, focus: cell } };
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
