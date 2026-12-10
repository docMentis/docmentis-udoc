/**
 * The table tools in a Word document, each the engine's table command it's
 * named for, run on a table in a section's body: its cells' text set, rows
 * and columns inserted like those beside them, deleted, never all of them,
 * and its cells' character and paragraph properties patched, a page property
 * among them; a section or a table there isn't refused before anything is
 * edited; and, live, a table of the demo's sample document edited, then
 * undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { TextBlock, UDocCommand } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import type { SectionTextPath } from "../../../src/tools/wordprocessing/address.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, documentSession, executing, firstSection, paragraph, said, table, textRead } from "../../model.ts";

/**
 * A stand-in Word document, which executes nothing, its section `section0`
 * holding `Intro`, from 0 to 5, a table at 6, rows `r0`, `r1` and columns
 * `c0`, `c1`, and `End`.
 */
function document() {
    const tabled = {
        table: {
            table: table([
                ["A", "B"],
                ["C", "D"],
            ]),
        },
    } as unknown as TextBlock;
    return executing(documentSession([[paragraph("Intro"), tabled, paragraph("End")]]));
}

/** The table commands each of `commands` runs on the table at 6 in section `section0`. */
function tableEdits(commands: UDocCommand[]): unknown[] {
    return commands.map((command) => {
        const { story, command: edit } = (
            command as { wordprocessing: { editSectionText: { story: string; command: unknown } } }
        ).wordprocessing.editSectionText;
        assert.equal(story, "section0-story");
        const { offset, command: onTable } = (edit as { editTable: { offset: number; command: unknown } }).editTable;
        assert.equal(offset, 6);
        return onTable;
    });
}

const at = { at: [{ section: "section0" }] as SectionTextPath, table: "table" };

test("a Word table's cells are set, its rows and columns inserted and deleted, as a slide's are", async () => {
    const { session, commands, steps } = document();
    // The table after, a block of its text read as read_text reads it.
    const { table, version } = await callTool(session, "set_table_cells", {
        ...at,
        cells: [{ row: 2, column: 1, text: "Cee" }],
    });
    assert.deepEqual(table, {
        kind: "table",
        start: { offset: 6 },
        end: { offset: 7 },
        table: "table",
        cells: [
            ["A", "B"],
            ["C", "D"],
        ].map((row, r) =>
            row.map((text, c) =>
                textRead([{ section: "section0" }, { table: "table", row: r + 1, column: c + 1 }], [text]),
            ),
        ),
    });
    assert.equal(version, VERSION);
    await callTool(session, "add_table_rows", { ...at, row: 2 });
    await callTool(session, "add_table_columns", { ...at });
    await callTool(session, "delete_table_rows", { ...at, rows: [1] });
    await callTool(session, "delete_table_columns", { ...at, columns: [2] });
    const edits = tableEdits(commands) as Record<string, { rows?: unknown[]; index?: number }>[];
    assert.deepEqual(
        edits.map((edit) => Object.keys(edit)[0]),
        ["editCellText", "insertRows", "insertColumns", "deleteRows", "deleteColumns"],
    );
    assert.deepEqual(edits[0], {
        editCellText: {
            cell: { row: "r1", column: "c0" },
            command: {
                replaceText: {
                    range: { start: { offset: 0 }, end: { offset: 1 } },
                    fragment: {
                        blocks: [
                            {
                                paragraph: {
                                    properties: { props: [] },
                                    end: { mark: { properties: { props: [] } } },
                                    spans: [{ regular: { properties: { props: [] }, text: "Cee" } }],
                                },
                            },
                        ],
                    },
                },
            },
        },
    });
    const { insertRows } = edits[1] as { insertRows: { parent: unknown; index: number; rows: { id: string }[] } };
    assert.deepEqual([insertRows.parent, insertRows.index, insertRows.rows.map(({ id }) => id)], [null, 1, ["id1"]]);
    const { insertColumns } = edits[2] as { insertColumns: { index: number; columns: unknown[]; cells: unknown[][] } };
    assert.deepEqual(
        [insertColumns.index, insertColumns.columns, insertColumns.cells.length],
        [2, [{ id: "id4", width: 1 }], 2],
    );
    assert.deepEqual(edits.slice(3), [{ deleteRows: { rows: ["r0"] } }, { deleteColumns: { columns: ["c1"] } }]);
    assert.equal(steps.length, 5);
});

test("a Word table's cells' properties are patched, a page property too", async () => {
    const { session, commands } = document();
    await callTool(session, "patch_cell_character_properties", { ...at, columns: [1], baseline: "superscript" });
    await callTool(session, "patch_cell_paragraph_properties", { ...at, rows: [1], keepWithNext: true });
    assert.deepEqual(tableEdits(commands), [
        {
            patchCellCharacterProperties: {
                cells: [
                    { row: "r0", column: "c0" },
                    { row: "r1", column: "c0" },
                ],
                properties: { props: [{ baselineAlign: "superscript" }] },
            },
        },
        {
            patchCellParagraphProperties: {
                cells: [
                    { row: "r0", column: "c0" },
                    { row: "r0", column: "c1" },
                ],
                properties: { props: [{ keepWithNext: true }] },
            },
        },
    ]);
});

test("a section, a table or a row there isn't is refused, and nothing is edited", async () => {
    const { session, commands } = document();
    const refused = async (call: Promise<unknown>, code: string, message: RegExp) => {
        await assert.rejects(call, (error: unknown) => {
            assert.ok(error instanceof ToolError, String(error));
            assert.equal(error.code, code);
            assert.match(error.message, message);
            return true;
        });
    };
    await refused(
        callTool(session, "add_table_rows", { at: [{ section: "section9" }], table: "table" }),
        "no_section",
        /no section with the id section9/u,
    );
    await refused(
        callTool(session, "add_table_columns", { at: [{ section: "section0" }], table: "x" }),
        "no_table",
        /^Section section0's text has no table with the id x/u,
    );
    await refused(
        callTool(session, "delete_table_rows", { ...at, rows: [2, 1] }),
        "whole_table",
        /^That's every row of table table: a table keeps at least one\. Delete_text deletes the table/u,
    );
    await refused(
        callTool(session, "patch_cell_character_properties", { ...at, columns: [3], bold: true }),
        "no_cell",
        /no column 3/u,
    );
    assert.deepEqual(commands, []);
});

test("live: a Word table filled, grown, formatted and shrunk, each one step, then undone", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const read = async () => await firstSection(session);
        const was = await read();
        const { section } = was;
        const texts = (cells: { blocks: object[] }[][]) => cells.map((row) => row.map(said));
        const cellsOf = async () => (await read()).blocks.find((block) => block.table === "0-2a")!.cells!;
        const before = texts(await cellsOf());
        assert.deepEqual([before.length, before[0]!.length], [6, 4]);
        const at = { at: [{ section }] as SectionTextPath, table: "0-2a" };

        await callTool(session, "set_table_cells", { ...at, cells: [{ row: 2, column: 1, text: "Artemis I" }] });
        await callTool(session, "add_table_rows", { ...at, row: 2 });
        const table = texts((await callTool(session, "add_table_columns", { ...at })).table.cells!);
        assert.deepEqual([table.length, table[0]!.length], [7, 5]);
        assert.deepEqual(table[1], ["", "", "", "", ""]);
        assert.equal(table[2]![0], "Artemis I");
        await callTool(session, "patch_cell_character_properties", { ...at, rows: [2], italic: true });
        await callTool(session, "patch_cell_paragraph_properties", { ...at, columns: [5], align: "right" });
        await callTool(session, "delete_table_rows", { ...at, rows: [2] });
        const shrunk = texts((await callTool(session, "delete_table_columns", { ...at, columns: [5] })).table.cells!);
        assert.deepEqual(shrunk.slice(1), before.slice(1));

        for (let i = 0; i < 7; i++) await callTool(session, "undo", {});
        assert.deepEqual(await read(), was);
    });
});
