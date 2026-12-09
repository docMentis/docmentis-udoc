/**
 * `get_editor_state` in a workbook: each collaborator by the sheet they're on
 * and the cells they've selected, told by sheet name and A1 address; and,
 * live, a collaborator's cells as another session shares them.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { GridCellRef, Peer, SpreadsheetSelection, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, viewing } from "../../model.ts";

/** Someone else in the workbook: their name, their selection and the sheet their pointer is on, each where shared. */
interface Someone {
    name?: string;
    selection?: SpreadsheetSelection;
    pointer?: number;
}

/** The workbook's sheets, by id, in tab order. */
const SHEETS = [
    ["budget", "Budget"],
    ["actuals", "Actuals"],
];

/**
 * A stand-in session on a workbook of two sheets, `Budget` and `Actuals`, with
 * `others` in it. A cell's row id is `r` and its row number, its column id `c`
 * and its column number; any other id is a row or a column deleted since.
 */
function workbook(others: Someone[]): WasmSession {
    const peers: Peer[] = others.map(({ name }, index) => ({ id: `peer-${index}`, name: name ?? null }));
    const address = ({ row, column }: GridCellRef) => {
        const [, r] = /^r(\d+)$/.exec(row) ?? [];
        const [, c] = /^c(\d+)$/.exec(column) ?? [];
        return r && c ? `${String.fromCharCode(64 + Number(c))}${r}` : undefined;
    };
    return {
        docType: () => "spreadsheet",
        frontier: () => VERSION,
        sourceFormat: () => "xlsx",
        peers: () => peers,
        peerSelections: () =>
            others.flatMap(({ selection }, index) =>
                selection ? [{ peer: peers[index], selection: { spreadsheet: selection } }] : [],
            ),
        peerPointers: () =>
            others.flatMap(({ pointer }, index) =>
                pointer !== undefined
                    ? [{ peer: peers[index], pointer: { plane: pointer, page: 0, point: { x: 0, y: 0 } } }]
                    : [],
            ),
        planeCount: () => SHEETS.length,
        planeName: (plane: number) => SHEETS[plane]?.[1],
        spreadsheet: {
            model: {
                root: { sheetIdByIndex: (index: number) => SHEETS[index]?.[0] },
                sheet: () => ({ cellAddress: address }),
            },
        },
    } as unknown as WasmSession;
}

/** Cells on `sheet`: the ranges `[first, last]`, each a `[row, column]`, and the active cell. */
function cells(
    sheet: string,
    ranges: [[string, string], [string, string]][],
    [row, column]: [string, string],
    typing = false,
): SpreadsheetSelection {
    return {
        cells: {
            sheet,
            ranges: ranges.map(([[firstRow, firstCol], [lastRow, lastCol]]) => ({
                firstRow,
                firstCol,
                lastRow,
                lastCol,
            })),
            activeRange: 0,
            activeCell: { row, column },
            entry: typing ? ({ caret: { story: "entry", offset: 0 } } as never) : null,
        },
    };
}

/** What `get_editor_state` tells of `others`. */
async function collaborators(others: Someone[]) {
    return (await callTool(workbook(others), "get_editor_state", {})).collaborators;
}

test("the workbook is told by its type and its format", async () => {
    assert.deepEqual(await callTool(workbook([]), "get_editor_state", {}, { fileName: "Q3.xlsx" }), {
        document: { type: "spreadsheet", format: "xlsx", fileName: "Q3.xlsx" },
        collaborators: [],
        version: VERSION,
    });
});

test("cells are told by their sheet's name and their A1 ranges, the active one among them", async () => {
    const block = cells(
        "actuals",
        [
            [
                ["r2", "c2"],
                ["r9", "c4"],
            ],
            [
                ["r1", "c6"],
                ["r1", "c6"],
            ],
        ],
        ["r2", "c2"],
    );
    const typing = cells("budget", [], ["r3", "c1"], true);
    assert.deepEqual(
        await collaborators([
            { name: "Alice", selection: block, pointer: 0 },
            { name: "Bob", selection: typing },
        ]),
        [
            {
                name: "Alice",
                sheet: "Actuals",
                selected: { cells: { sheet: "Actuals", ranges: ["B2:D9", "F1"], active: "B2" } },
            },
            {
                name: "Bob",
                sheet: "Budget",
                selected: { cells: { sheet: "Budget", ranges: ["A3"], active: "A3", typing: true } },
            },
        ],
    );
});

test("drawings are told by how many, and a collaborator without a selection by their pointer's sheet", async () => {
    assert.deepEqual(
        await collaborators([
            { selection: { drawingAnchors: { sheet: "budget", ids: ["chart", "picture"] } } },
            { selection: { drawingAnchors: { sheet: "budget", ids: [] } } },
            { name: "Carol", pointer: 1 },
            { selection: "none" },
        ]),
        [
            { sheet: "Budget", selected: { drawings: { sheet: "Budget", count: 2 } } },
            { sheet: "Budget" },
            { name: "Carol", sheet: "Actuals" },
            {},
        ],
    );
});

test("a selection on a sheet deleted since tells nothing, and cells gone tell only their sheet", async () => {
    const onGone = cells("gone", [], ["r1", "c1"]);
    const activeGone = cells("budget", [], ["gone", "c1"]);
    const rangeGone = cells(
        "budget",
        [
            [
                ["r1", "c1"],
                ["gone", "c2"],
            ],
        ],
        ["r1", "c1"],
    );
    assert.deepEqual(
        await collaborators([{ selection: onGone }, { selection: onGone, pointer: 1 }, { selection: activeGone }]),
        [{}, { sheet: "Actuals" }, { sheet: "Budget" }],
    );
    assert.deepEqual(await collaborators([{ selection: rangeGone }]), [
        { sheet: "Budget", selected: { cells: { sheet: "Budget", ranges: ["A1"], active: "A1" } } },
    ]);
});

test("live: a collaborator's cells are told by sheet and address", live, async () => {
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (alice) => {
        await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (agent) => {
            alice.selectCells(0, ["B2:C3"], "C3");
            alice.setUserInfo("Alice");
            agent.mergePresence(alice.presence());

            const state = await callTool(agent, "get_editor_state", {});
            assert.deepEqual(state, {
                document: { type: "spreadsheet", format: "xlsx" },
                collaborators: [
                    {
                        name: "Alice",
                        sheet: "6-Month Schedule",
                        selected: { cells: { sheet: "6-Month Schedule", ranges: ["B2:C3"], active: "C3" } },
                    },
                ],
                version: alice.frontier(),
            });
        });
    });
});

test("in shared mode, the editor shared is told as a collaborator is: the sheet in view and the cells selected", async () => {
    const selection = cells(
        "actuals",
        [
            [
                ["r2", "c2"],
                ["r3", "c3"],
            ],
        ],
        ["r2", "c2"],
    );
    const session = viewing(workbook([]), { selection: { spreadsheet: selection }, plane: 0 });
    const { mode, editor, collaborators } = await callTool(session, "get_editor_state", {}, { mode: "shared" });
    assert.equal(mode, "shared");
    // The sheet the selection is on, whichever is in view.
    assert.deepEqual(editor, {
        sheet: "Actuals",
        selected: { cells: { sheet: "Actuals", ranges: ["B2:C3"], active: "B2" } },
    });
    // The person shares the editor: no collaborator.
    assert.deepEqual(collaborators, []);
    const viewed = viewing(workbook([]), { plane: 1, page: 0 });
    assert.deepEqual((await callTool(viewed, "get_editor_state", {}, { mode: "shared" })).editor, { sheet: "Actuals" });
});
