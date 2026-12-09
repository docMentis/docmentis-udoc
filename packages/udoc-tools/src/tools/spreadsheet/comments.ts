import type { CommentAt, GridCellRef, WasmSession } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";
import * as z from "zod";

import { madeAt } from "../../comments.ts";
import { ToolError } from "../../error.ts";
import type { CommentsAt, OfficeComments } from "../drawing/comment/office.ts";

/** A cell's A1 address on its sheet, such as `B3`: its column's letters, then its row's number. */
const A1 = /^\$?([A-Za-z]{1,3})\$?([1-9]\d*)$/u;

/** Where comments are in a workbook: the sheet they're on, by name. */
const address = { sheet: z.string().describe("The sheet's name, as get_structure and find_text give it.") };

/** What a comment is on: a cell on a sheet. */
const anchor = { ...address, cell: z.string().regex(A1).describe("The cell it's on, such as `B3`.") };

/** What a thread `list_comments` lists is on. */
const on = {
    sheet: z.string().describe("The name of the sheet it's on."),
    cell: z.string().optional().describe("The cell it's on, such as `B3`. Absent for one whose cell is gone."),
};

/**
 * A workbook's comments, as the comment tools act on them: each sheet's its
 * own, each thread on a cell.
 */
export const spreadsheetComments = {
    docType: "spreadsheet",
    address,
    where: "on a sheet",
    errors: ["no_sheet"],
    commentsAt: (session, { sheet: name }): CommentsAt => {
        const sheet = sheetNamed(session, name);
        return {
            comments: commentsOn(session, sheet).map(({ comment }) => comment),
            name: `Sheet \`${name}\``,
            reply: (thread, comment) => ({ spreadsheet: { insertCommentReply: { sheet, thread, comment } } }),
            edit: (id, command) => ({ spreadsheet: { editComment: { sheet, id, command } } }),
            delete: (ids) => ({ spreadsheet: { deleteComments: { sheet, ids: [...ids] } } }),
        };
    },

    anchor,
    anchorErrors: ["no_sheet", "no_cell"],
    commenting:
        "on a cell of a sheet, such as `B3`, as find_text gives it. A cell with a thread already takes a reply, " +
        "add_comment_reply's, rather than another thread.",
    inserting: (session, input) => {
        const { sheet: name, cell: address } = input as { sheet: string; cell: string };
        const sheet = sheetNamed(session, name);
        const cell = cellRefOf(session, sheet, address);
        if (!cell) throw new ToolError("no_cell", `Sheet \`${name}\` has no cell ${address}.`);
        return (comment) => ({ spreadsheet: { insertComment: { sheet, cell, comment } } });
    },

    listed: "in the workbook, sheet by sheet, then row by row",
    said: "the cell it's on, with its sheet",
    on,
    threads: (session) => {
        const { model } = session.spreadsheet;
        const opening = [];
        const comments = [];
        for (const { id, name } of model.root.sheetList().sheets) {
            const held = commentsOn(session, id);
            comments.push(...held.map(({ comment }) => comment));
            const placed = held
                .filter(({ comment }) => comment.replyTo === undefined)
                .map(({ anchor: at, comment }) => ({ comment, cell: model.sheet(id).cellAddress(at) }))
                .sort((a, b) => order(a.cell, b.cell) || madeAt(a.comment) - madeAt(b.comment));
            for (const { comment, cell } of placed) {
                opening.push({ comment, on: () => ({ sheet: name, ...(cell !== undefined ? { cell } : {}) }) });
            }
        }
        return { opening, comments };
    },
} as const satisfies OfficeComments<typeof address, "no_sheet", typeof anchor, "no_sheet" | "no_cell", typeof on>;

/** The id of the sheet named `name`. Rejects with a `no_sheet` `ToolError` for a name no sheet has. */
function sheetNamed(session: WasmSession, name: string): string {
    const found = session.spreadsheet.model.root.sheetList().sheets.find((sheet) => sheet.name === name);
    if (!found)
        throw new ToolError("no_sheet", `The workbook has no sheet named \`${name}\`: get_structure names them.`);
    return found.id;
}

/** Sheet `sheet`'s comments, every reply among them, each at its cell: none for a sheet without, or a chartsheet. */
function commentsOn(session: WasmSession, sheet: string): CommentAt<GridCellRef>[] {
    return session.spreadsheet.model.sheet(sheet).comments.dump()?.comments ?? [];
}

/** The cell `address` names on sheet `sheet`: none for a chartsheet, or past the sheet's last row or column. */
function cellRefOf(session: WasmSession, sheet: string, address: string): GridCellRef | undefined {
    try {
        return session.spreadsheet.model.sheet(sheet).cellRef(address);
    } catch (error) {
        // An address past Excel's last column or row isn't one the engine reads.
        if (error instanceof UDocError && error.code === "invalidRequest") return undefined;
        throw error;
    }
}

/** The order of two cells, `B3` before `A4`, row by row: a cell that's gone last. */
function order(a: string | undefined, b: string | undefined): number {
    if (a === undefined || b === undefined) return (a === undefined ? 1 : 0) - (b === undefined ? 1 : 0);
    const [aRow, aColumn] = position(a);
    const [bRow, bColumn] = position(b);
    return aRow - bRow || aColumn - bColumn;
}

/** The row and the column, from 1, of the cell at A1 address `cell`. */
function position(cell: string): [number, number] {
    const [, letters = "", digits = "0"] = A1.exec(cell) ?? [];
    const column = [...letters.toUpperCase()].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0);
    return [Number(digits), column];
}
