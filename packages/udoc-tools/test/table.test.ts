/**
 * A table selection's text: a block of cells a tab and a line apart, text in
 * one cell, and nothing for a cell gone since. And the rows and columns a
 * table tool inserts: each like the row or column beside it, without what
 * records a change or where it sits, a row in the list of rows its neighbour
 * is in, and a column's cells one for each row of the grid, a data binding's
 * too, each like the cell beside it past the tracks its row skips.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Table, TableSelection } from "@docmentis/udoc-wasm";

import { columnsInserted, gridOf, rowsInserted, tableSelectionText } from "../src/table.ts";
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

/** A cell whose text is `text`, `fill` its fill, its paragraph's mark italic, with what records changes to drop. */
function cell(text: string, fill: string, more: object = {}) {
    const tracked = { propertiesChange: { author: "A", date: null, id: 1, old: { props: [] } } };
    return {
        regular: {
            ...more,
            properties: { fill, conditional: { firstRow: true }, ...tracked },
            body: {
                properties: { anchor: "center" },
                content: {
                    story: {
                        id: `story-${text}`,
                        blocks: [
                            {
                                paragraph: {
                                    properties: { props: [{ align: "right" }], ...tracked },
                                    end: { mark: { properties: { props: [{ italic: true }], ...tracked } } },
                                    spans: [{ regular: { properties: { props: [] }, text } }],
                                },
                            },
                        ],
                    },
                },
            },
        },
    };
}

/**
 * A table of three rows: `r0`, its first cell spanning two columns, a header;
 * `r1` in content control `ctl`; and `r2`, in a data binding's repeat `rep`,
 * skipping the first column.
 */
const nested = {
    id: "t",
    columns: [
        { id: "c0", width: 10 },
        { id: "c1", width: 20 },
    ],
    rows: [
        {
            regular: {
                id: "r0",
                properties: { header: true, conditional: { firstRow: true } },
                cells: [cell("A", "red", { horizontal: { origin: 2 } }), cell("", "red", { horizontal: "merged" })],
            },
        },
        {
            control: {
                id: "ctl",
                control: {},
                rows: [
                    {
                        regular: {
                            id: "r1",
                            cells: [cell("C", "blue"), cell("D", "green", { vertical: { origin: 1 } })],
                        },
                    },
                ],
            },
        },
        {
            binding: {
                repeat: {
                    id: "rep",
                    binding: {},
                    rows: [{ regular: { id: "r2", properties: { gridBefore: 1 }, cells: [cell("F", "gray")] } }],
                },
            },
        },
    ],
} as unknown as Table;

/** An empty cell like those `cell` makes, its fill `fill`, its text's id `story`. */
function emptyLike(fill: string, story: string, more: object = {}) {
    return {
        ...more,
        properties: { fill },
        body: {
            properties: { anchor: "center" },
            content: {
                story: {
                    id: story,
                    blocks: [
                        {
                            paragraph: {
                                properties: { props: [{ align: "right" }] },
                                end: { mark: { properties: { props: [{ italic: true }] } } },
                                spans: [],
                            },
                        },
                    ],
                },
            },
        },
    };
}

/** Ids `id1`, `id2`, … in turn. */
function minter() {
    let minted = 0;
    return () => `id${++minted}`;
}

test("a row goes in the list of rows its neighbour is in, like it, merged across as it is", () => {
    const grid = gridOf(nested, "table t", "");
    // The rows a read numbers: a content control's and a row binding place's too.
    assert.deepEqual(
        grid.rows.map(({ id }) => id),
        ["r0", "r1", "r2"],
    );
    assert.deepEqual(rowsInserted(grid, 2, 1, minter()), {
        insertRows: {
            parent: "ctl",
            index: 0,
            rows: [
                { id: "id1", cells: [{ regular: emptyLike("blue", "id2") }, { regular: emptyLike("green", "id3") }] },
            ],
        },
    });
    assert.deepEqual(rowsInserted(grid, 1, 1, minter()), {
        insertRows: {
            parent: null,
            index: 0,
            rows: [
                {
                    id: "id1",
                    properties: { header: true },
                    cells: [
                        { regular: emptyLike("red", "id2", { horizontal: { origin: 2 } }) },
                        { regular: emptyLike("red", "id3", { horizontal: "merged" }) },
                    ],
                },
            ],
        },
    });
    // After the last a read numbers, in its list: the row binding place's.
    const after = rowsInserted(grid, undefined, 2, minter());
    assert.ok("insertRows" in after);
    assert.deepEqual([after.insertRows.parent, after.insertRows.index, after.insertRows.rows.length], ["rep", 1, 2]);
});

test("a column's cells are one for each row of the grid, each like the one beside it, as wide", () => {
    const grid = gridOf(nested, "table t", "");
    assert.deepEqual(columnsInserted(grid, undefined, 1, minter()), {
        insertColumns: {
            index: 2,
            columns: [{ id: "id1", width: 20 }],
            cells: [
                [emptyLike("red", "id2")],
                [emptyLike("green", "id3", { vertical: { origin: 1 } })],
                // `r2` skips the first column: its one cell is the second's.
                [emptyLike("gray", "id4")],
            ],
        },
    });
    const first = columnsInserted(grid, 1, 1, minter());
    assert.ok("insertColumns" in first);
    assert.deepEqual(first.insertColumns.index, 0);
    assert.deepEqual(first.insertColumns.columns, [{ id: "id1", width: 10 }]);
    // `r2` has no cell in the first column: a plain one.
    assert.deepEqual(first.insertColumns.cells[2], [
        {
            body: {
                properties: {},
                content: {
                    story: {
                        id: "id4",
                        blocks: [
                            {
                                paragraph: {
                                    properties: { props: [] },
                                    end: { mark: { properties: { props: [] } } },
                                    spans: [],
                                },
                            },
                        ],
                    },
                },
            },
        },
    ]);
});
