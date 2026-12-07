/**
 * A table selection's text: a block of cells a tab and a line apart, text in
 * one cell, and nothing for a cell gone since.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { TableSelection } from "@docmentis/udoc-wasm";

import { tableSelectionText } from "../src/table.ts";
import { table } from "./model.ts";

const grid = table([
    ["Quarter", "Revenue", "Growth"],
    ["Q3", "12", "4%"],
    ["Q4", "15", "6%"],
]);

/** The cells from `anchor` to `focus`, each a `[row, column]`. */
function cells([anchorRow, anchorColumn]: [number, number], [focusRow, focusColumn]: [number, number]): TableSelection {
    return {
        cells: {
            table: "table",
            anchor: { row: `r${anchorRow}`, column: `c${anchorColumn}` },
            focus: { row: `r${focusRow}`, column: `c${focusColumn}` },
        },
    };
}

test("a block of cells reads a tab between cells and a line between rows, either way round", () => {
    assert.equal(tableSelectionText(grid, cells([1, 0], [2, 1])), "Q3\t12\nQ4\t15");
    assert.equal(tableSelectionText(grid, cells([2, 2], [1, 1])), "12\t4%\n15\t6%");
});

test("text in a cell reads as the text selected", () => {
    const selection: TableSelection = {
        cellText: {
            table: "table",
            cell: { row: "r0", column: "c1" },
            text: { range: { story: "story", anchor: { offset: 0 }, focus: { offset: 3 } } },
        },
    };
    assert.equal(tableSelectionText(grid, selection), "Rev");
});

test("a cell gone since reads as nothing", () => {
    const gone: TableSelection = {
        cells: { table: "table", anchor: { row: "gone", column: "c0" }, focus: { row: "r1", column: "c1" } },
    };
    assert.equal(tableSelectionText(grid, gone), "");
});
