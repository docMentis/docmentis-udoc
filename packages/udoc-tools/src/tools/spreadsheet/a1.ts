import type { WasmSession } from "@docmentis/udoc-wasm";

import { ToolError } from "../../error.ts";

/** A sheet's last row, as Excel numbers them. */
export const LAST_ROW = 1_048_576;

/** A sheet's last column, `XFD`, as Excel numbers them. */
export const LAST_COLUMN = 16_384;

/** A cell's place on a sheet: its row and its column, counting from 1. */
export interface Place {
    readonly row: number;
    readonly column: number;
}

/** A block of cells, by its first and last rows and columns, counting from 1. */
export interface Area {
    readonly top: number;
    readonly left: number;
    readonly bottom: number;
    readonly right: number;
}

/** The letters of column `column`, counting from 1: `A`, …, `Z`, `AA`. */
export function columnName(column: number): string {
    let letters = "";
    for (let n = column; n > 0; n = Math.floor((n - 1) / 26))
        letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
    return letters;
}

/** The number of column `letters`, in any case, counting from 1: `A` is 1. */
export function columnNumber(letters: string): number {
    return [...letters.toUpperCase()].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0);
}

/** The place of the cell A1 address `address` names, `$` signs or not: none for none, or text that isn't one. */
export function placeOf(address: string | undefined): Place | undefined {
    const parts = address !== undefined ? /^\$?([A-Za-z]{1,3})\$?([1-9]\d*)$/u.exec(address) : null;
    return parts ? { row: Number(parts[2]), column: columnNumber(parts[1]!) } : undefined;
}

/** The A1 address of the cell at `place`. */
export function addressOf({ row, column }: Place): string {
    return `${columnName(column)}${row}`;
}

/**
 * The block of cells A1 text `range` names: a cell, `B3`; cells between two
 * corners, `B3:F40`, in either order; whole columns, `A:C`; or whole rows,
 * `3:10`. None for text that isn't one, or past a sheet's last row or column.
 */
export function areaOf(range: string): Area | undefined {
    const parts = range.replace(/\$/gu, "").split(":");
    const [from = "", to = from] = parts;
    if (parts.length > 2) return undefined;
    const columns = /^([A-Za-z]{1,3})$/u;
    const rows = /^([1-9]\d*)$/u;
    let area: Area | undefined;
    // A column or a row alone is a range only with a colon: `B:B`, `3:3`.
    const whole = parts.length === 2;
    if (whole && columns.test(from) && columns.test(to)) {
        area = block(1, columnNumber(from), LAST_ROW, columnNumber(to));
    } else if (whole && rows.test(from) && rows.test(to)) {
        area = block(Number(from), 1, Number(to), LAST_COLUMN);
    } else {
        const [a, b] = [placeOf(from), placeOf(to)];
        area = a && b ? block(a.row, a.column, b.row, b.column) : undefined;
    }
    return area && area.bottom <= LAST_ROW && area.right <= LAST_COLUMN ? area : undefined;
}

/** The A1 text of `area`: `B3` for a cell, `B3:F40` for more. */
export function rangeOf(area: Area): string {
    const first = addressOf({ row: area.top, column: area.left });
    const last = addressOf({ row: area.bottom, column: area.right });
    return first === last ? first : `${first}:${last}`;
}

/** The cells `a` and `b` share: none where they share none. */
export function overlap(a: Area, b: Area): Area | undefined {
    const shared = {
        top: Math.max(a.top, b.top),
        left: Math.max(a.left, b.left),
        bottom: Math.min(a.bottom, b.bottom),
        right: Math.min(a.right, b.right),
    };
    return shared.top <= shared.bottom && shared.left <= shared.right ? shared : undefined;
}

/**
 * `area`, whole columns or rows cut to the rows or columns `used` reaches:
 * none where they reach none. A block stays as it is, whatever is in use.
 */
export function inUse(area: Area, used: Area | undefined): Area | undefined {
    const allRows = area.top === 1 && area.bottom === LAST_ROW;
    const allColumns = area.left === 1 && area.right === LAST_COLUMN;
    if (!allRows && !allColumns) return area;
    if (!used) return undefined;
    return {
        top: allRows ? used.top : area.top,
        bottom: allRows ? used.bottom : area.bottom,
        left: allColumns ? used.left : area.left,
        right: allColumns ? used.right : area.right,
    };
}

/** The block between corners at `row`, `column` and `row2`, `column2`, in order. */
function block(row: number, column: number, row2: number, column2: number): Area {
    return {
        top: Math.min(row, row2),
        left: Math.min(column, column2),
        bottom: Math.max(row, row2),
        right: Math.max(column, column2),
    };
}

/** The most cells one call to a tool that formats or merges cells takes. */
export const MOST_CELLS = 10_000;

/**
 * The block of cells `range` names, for a tool that does `act` to them, done
 * `done`: `format`, `formatted`. Rejects with a `bad_range` `ToolError` for
 * text that isn't one, whole rows or columns, and more cells than one call
 * takes.
 */
export function blockOf(range: string, { act, done }: { act: string; done: string }): Area {
    const area = areaOf(range);
    if (!area) {
        throw new ToolError(
            "bad_range",
            `\`${range}\` isn't a block of cells in A1: give \`B3:F40\` or \`B3\`, without the sheet's name.`,
        );
    }
    if ((area.top === 1 && area.bottom === LAST_ROW) || (area.left === 1 && area.right === LAST_COLUMN)) {
        throw new ToolError(
            "bad_range",
            `\`${range}\` is whole rows or columns, which aren't ${done} yet: give the block of cells they hold, ` +
                "such as `C2:C40`.",
        );
    }
    const count = (area.bottom - area.top + 1) * (area.right - area.left + 1);
    if (count > MOST_CELLS) {
        throw new ToolError(
            "bad_range",
            `\`${range}\` is ${count.toLocaleString("en-US")} cells: ${act} at most ` +
                `${MOST_CELLS.toLocaleString("en-US")} a call.`,
        );
    }
    return area;
}

/** The id of the sheet named `name`. Rejects with a `no_sheet` `ToolError` for a name no sheet has. */
export function sheetNamed(session: WasmSession, name: string): string {
    const found = session.spreadsheet.model.root.sheetList().sheets.find((sheet) => sheet.name === name);
    if (!found)
        throw new ToolError("no_sheet", `The workbook has no sheet named \`${name}\`: get_structure names them.`);
    return found.id;
}

/** `range` on sheet `name`, as a formula names it, the name quoted: `'Q3 Sales'!B3:F40`. */
export function onSheet(name: string, range: string): string {
    return `'${name.replace(/'/gu, "''")}'!${range}`;
}
