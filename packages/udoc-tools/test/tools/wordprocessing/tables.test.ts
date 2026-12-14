/**
 * The table tools in a Word document, each the engine's table command it's
 * named for, run on a table in a section's body: a table as Insert Table makes
 * one put in, before a paragraph at its start or splitting it elsewhere, its
 * cells filled, as one step, suggested with `track`; its cells' text set, rows
 * and columns inserted like those beside them, deleted, never all of them,
 * and its cells' character and paragraph properties patched, a page property
 * among them; a section or a table there isn't refused before anything is
 * edited; and, live, tables inserted in the demo's sample document, one
 * tracked, and a table of it edited, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SectionProperties, ShapeNode, Styles, TextBlock, UDocCommand } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { newTable } from "../../../src/tools/drawing/table/new-table.ts";
import { minting } from "../../../src/tools/drawing/table/office.ts";
import { type SectionTextPath, sectionTextAt } from "../../../src/tools/wordprocessing/address.ts";
import { drawingsOf } from "../../../src/text.ts";
import { BodyLayout } from "../../../src/tools/wordprocessing/body-layout.ts";
import type { WordTableRead } from "../../../src/tools/wordprocessing/read-text.ts";
import { wordprocessingTable } from "../../../src/tools/wordprocessing/table.ts";
import { live, liveCase, withCase, withSample } from "../../live.ts";
import {
    type AnyBlock,
    type DocumentParts,
    VERSION,
    documentSession,
    executing,
    firstSection,
    paragraph,
    said,
    table,
    textRead,
} from "../../model.ts";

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
    await callTool(session, "insert_table_rows", { ...at, row: 2 });
    await callTool(session, "insert_table_columns", { ...at });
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
    await callTool(session, "patch_table_cell_character_properties", { ...at, columns: [1], baseline: "superscript" });
    await callTool(session, "patch_table_cell_paragraph_properties", { ...at, rows: [1], keepWithNext: true });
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
        callTool(session, "insert_table_rows", { at: [{ section: "section9" }], table: "table" }),
        "no_section",
        /no section with the id section9/u,
    );
    await refused(
        callTool(session, "insert_table_columns", { at: [{ section: "section0" }], table: "x" }),
        "no_table",
        /^Section section0's text has no table with the id x/u,
    );
    await refused(
        callTool(session, "delete_table_rows", { ...at, rows: [2, 1] }),
        "whole_table",
        /^That's every row of table table: a table keeps at least one, and delete_text deletes the table/u,
    );
    await refused(
        callTool(session, "patch_table_cell_character_properties", { ...at, columns: [3], bold: true }),
        "no_cell",
        /no column 3/u,
    );
    // A Word table's cell is shaded in a color, which is all its file keeps.
    const gradient = {
        type: "linear",
        stops: ["#000000", "#FFFFFF"].map((color, i) => ({ color, position: i * 100 })),
    };
    await assert.rejects(
        callTool(session, "patch_table_cell_properties", { ...at, rows: [1], fill: { gradient } } as never),
        { code: "invalidRequest" },
    );
    assert.deepEqual(commands, []);
});

/** What insert_table answers in a Word document. */
type WordInserted = { table: WordTableRead; tracked?: true; version: string };

test("a Word table's rows break across pages and its table sits across its column, as a slide's can't", async () => {
    const { session, commands } = document();
    await callTool(session, "patch_table_row_properties", { ...at, rows: [1], height: { exact: 30 }, header: true });
    await callTool(session, "patch_table_row_properties", { ...at, height: "auto", cantSplit: true });
    await callTool(session, "patch_table_properties", { ...at, alignment: "center" });
    assert.deepEqual(tableEdits(commands), [
        { patchRowProperties: { rows: ["r0"], properties: { height: { exact: 30 }, header: true } } },
        { patchRowProperties: { rows: ["r0", "r1"], properties: { height: "auto", cantSplit: true } } },
        { patchTableProperties: { properties: { alignment: "center" } } },
    ]);
});

test("a Word table's look is set over the one it shows: its own, its style's, or Word's own", async () => {
    const look = (on: string[]) =>
        Object.fromEntries(
            ["firstRow", "lastRow", "firstColumn", "lastColumn", "rowBanding", "columnBanding"].map((part) => [
                part,
                on.includes(part),
            ]),
        );
    const lookSent = async (styled: { style?: string; look?: object }, styles?: Styles) => {
        const grid = table([["A", "B"]]);
        const properties = {
            ...(styled.style ? { style: { id: styled.style } } : {}),
            ...(styled.look ? { look: styled.look } : {}),
        };
        const tabled = { table: { table: { ...grid, properties } } } as unknown as TextBlock;
        const parts = styles ? { styles } : {};
        const { session, commands } = executing(documentSession([[paragraph("Intro"), tabled]], [], [], parts));
        await callTool(session, "patch_table_properties", { ...at, look: { lastRow: true } });
        const [edit] = tableEdits(commands) as { patchTableProperties: { properties: { look: object } } }[];
        return edit!.patchTableProperties.properties.look;
    };
    const styles = (defaultTable: string | null): Styles =>
        ({
            documentDefaults: { paragraph: null, character: { props: [] } },
            paragraph: [],
            defaultParagraph: null,
            character: [],
            table: [
                { id: "Plain", basedOn: "Banded" },
                { id: "Banded", base: { table: { look: look(["columnBanding"]) } } },
            ],
            defaultTable,
        }) as unknown as Styles;
    // Its own look stated.
    assert.deepEqual(await lookSent({ look: look(["firstColumn"]) }), look(["firstColumn", "lastRow"]));
    // None of its own: its style's, from the style it's based on.
    assert.deepEqual(await lookSent({ style: "Plain" }, styles(null)), look(["columnBanding", "lastRow"]));
    // Nor a style named: the default table style's.
    assert.deepEqual(await lookSent({}, styles("Banded")), look(["columnBanding", "lastRow"]));
    // None stated anywhere: Word's, the first row and column and row bands.
    assert.deepEqual(await lookSent({}), look(["firstRow", "firstColumn", "rowBanding", "lastRow"]));
});

test("a Word table's merged cells are read beside its cells", async () => {
    const grid = table([
        ["Title", ""],
        ["C", "D"],
    ]);
    const [first, second] = (grid.rows[0] as { regular: { cells: { regular: object }[] } }).regular.cells;
    Object.assign(first!.regular, { horizontal: { origin: 2 } });
    Object.assign(second!.regular, { horizontal: "merged" });
    const tabled = { table: { table: grid } } as unknown as TextBlock;
    const session = documentSession([[paragraph("Intro"), tabled]]);
    const { blocks } = await firstSection(session);
    assert.deepEqual((blocks[1] as WordTableRead).merges, [{ row: 1, column: 1, rows: 1, columns: 2 }]);
    assert.equal("merges" in blocks[0]!, false);
});

/**
 * Stand-in section `section0` holding `Intro`, from 0 to 5, and `End`, from 6
 * to 9, with `parts` beside it, which takes a table inserted into it after
 * `Intro`, at 6.
 */
function insertingInto(parts: DocumentParts = {}) {
    const blocks = [paragraph("Intro"), paragraph("End")];
    const { session, commands, steps } = executing(documentSession([blocks], [], [], parts), (command) => {
        const { command: edit } = (command as { wordprocessing: { editSectionText: { command: object } } })
            .wordprocessing.editSectionText;
        if (!("replaceText" in edit)) return undefined;
        const { fragment } = (edit as { replaceText: { fragment: { blocks: TextBlock[] } } }).replaceText;
        const tabled = fragment.blocks.find((block) => "table" in block);
        if (tabled) blocks.splice(1, 0, tabled);
        return undefined;
    });
    return { session, commands, steps };
}

/** Word's Insert Table look: the header row, first column and banded rows on. */
const LOOK = {
    firstRow: true,
    lastRow: false,
    firstColumn: true,
    lastColumn: false,
    rowBanding: true,
    columnBanding: false,
};

/** A new table's empty cell, `width` wide, its story `story`. */
function emptyCell(story: string, width: number) {
    return {
        regular: {
            properties: { width: { fixed: width } },
            body: {
                properties: {},
                content: { story: { id: story, blocks: [{ paragraph: { properties: { props: [] }, spans: [] } }] } },
            },
        },
    };
}

/** The text command each of `commands` runs on section `section0`'s body. */
function inBody(commands: UDocCommand[]): Record<string, Record<string, unknown>>[] {
    return commands.map((command) => {
        const { story, command: edit } = (
            command as { wordprocessing: { editSectionText: { story: string; command: unknown } } }
        ).wordprocessing.editSectionText;
        assert.equal(story, "section0-story");
        return edit as Record<string, Record<string, unknown>>;
    });
}

test("at a paragraph's start a table goes before it, its cells filled, as one step", async () => {
    const { session, commands, steps } = insertingInto();
    const { table: read } = (await callTool(session, "insert_table", {
        at: [{ section: "section0" }],
        quote: "End",
        before: true,
        rows: [["Name", "Role"]],
    })) as WordInserted;
    assert.equal(steps.length, 1);
    const [insert, ...fills] = inBody(commands);
    // A document with no Table Grid style and no page of its own: Letter's text width, 468 points, shared
    // alike, and a single half point line on every edge, as Word's Insert Table makes one.
    const rule = {
        line: {
            width: null,
            cap: null,
            compound: null,
            align: null,
            fill: null,
            dash: null,
            join: null,
            headEnd: null,
            tailEnd: null,
        },
        border: { style: "single", width: 0.5, spacing: 0 },
    };
    assert.deepEqual(insert, {
        replaceText: {
            range: { start: { offset: 6 }, end: { offset: 6 } },
            fragment: {
                blocks: [
                    {
                        table: {
                            table: {
                                id: "id1",
                                properties: {
                                    look: LOOK,
                                    width: "auto",
                                    borders: {
                                        top: rule,
                                        bottom: rule,
                                        left: rule,
                                        right: rule,
                                        insideHorizontal: rule,
                                        insideVertical: rule,
                                    },
                                },
                                columns: [
                                    { id: "id2", width: 234 },
                                    { id: "id3", width: 234 },
                                ],
                                rows: [
                                    { regular: { id: "id4", cells: [emptyCell("id5", 234), emptyCell("id6", 234)] } },
                                ],
                            },
                        },
                    },
                ],
            },
        },
    });
    // Then each cell given text, as set_table_cells writes it, in the table now at 6.
    const written = fills.map(({ editTable }) => {
        const { cell, command } = (editTable!["command"] as { editCellText: { cell: unknown; command: object } })
            .editCellText;
        const { blocks } = (command as { replaceText: { fragment: { blocks: TextBlock[] } } }).replaceText.fragment;
        const { spans } = (blocks[0] as { paragraph: { spans: { regular: { text: string } }[] } }).paragraph;
        return [editTable!["offset"], cell, spans.map(({ regular }) => regular.text).join("")];
    });
    assert.deepEqual(written, [
        [6, { row: "id4", column: "id2" }, "Name"],
        [6, { row: "id4", column: "id3" }, "Role"],
    ]);
    assert.deepEqual([read.kind, read.start, read.table], ["table", { offset: 6 }, "id1"]);
});

test("elsewhere a table splits the paragraph, the text before it keeping a mark, and with `track` is suggested", async () => {
    // Table Grid, and a page set in two columns: the table runs across one.
    const { session, commands } = insertingInto({
        styles: {
            documentDefaults: { paragraph: null, character: { props: [] } },
            paragraph: [],
            defaultParagraph: null,
            character: [],
            table: [{ id: "TableGrid" }],
            defaultTable: null,
        } as unknown as Styles,
        sectionProperties: {
            pageSize: { width: 612, height: 792 },
            pageMargins: { top: 72, right: 70.85, bottom: 72, left: 70.85, header: 36, footer: 36 },
            columns: { count: 2, spacing: 36, equalWidth: true, columns: [], separator: false },
        } as unknown as SectionProperties,
    });
    const answer = (await callTool(session, "insert_table", {
        at: [{ section: "section0" }],
        quote: "Intro",
        rows: [["x"]],
        track: true,
    })) as WordInserted;
    assert.equal(answer.tracked, true);
    const [insert, ...fills] = inBody(commands);
    const { range, fragment, revision } = insert!["replaceText"] as {
        range: unknown;
        fragment: { blocks: TextBlock[] };
        revision: { author: string };
    };
    assert.deepEqual(range, { start: { offset: 5 }, end: { offset: 5 } });
    const empty = { props: [] };
    const width = (612 - 70.85 - 70.85 - 36) / 2;
    assert.deepEqual(fragment.blocks, [
        { paragraph: { properties: empty, end: { mark: { properties: empty } }, spans: [] } },
        {
            table: {
                table: {
                    id: "id1",
                    properties: { style: { id: "TableGrid" }, look: LOOK, width: "auto" },
                    columns: [{ id: "id2", width }],
                    rows: [{ regular: { id: "id3", cells: [emptyCell("id4", width)] } }],
                },
            },
        },
        { paragraph: { properties: empty, end: "none", spans: [] } },
    ]);
    assert.equal(revision.author, "AI");
    // The cell's text a suggestion too.
    assert.equal(fills.length, 1);
    assert.match(JSON.stringify(fills[0]), /"author":"AI"/u);
});

test("a table goes only into a section there is, and as text there is", async () => {
    const { session, commands } = insertingInto();
    await assert.rejects(
        callTool(session, "insert_table", { at: [{ section: "section9" }], rows: [["x"]] }),
        (error: unknown) => error instanceof ToolError && error.code === "no_section",
    );
    await assert.rejects(
        callTool(session, "insert_table", { at: [{ section: "section0" }], quote: "Nowhere", rows: [["x"]] }),
        (error: unknown) => error instanceof ToolError && error.code === "no_match",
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
        await callTool(session, "insert_table_rows", { ...at, row: 2 });
        const table = texts((await callTool(session, "insert_table_columns", { ...at })).table.cells!);
        assert.deepEqual([table.length, table[0]!.length], [7, 5]);
        assert.deepEqual(table[1], ["", "", "", "", ""]);
        assert.equal(table[2]![0], "Artemis I");
        await callTool(session, "patch_table_cell_character_properties", { ...at, rows: [2], italic: true });
        await callTool(session, "patch_table_cell_paragraph_properties", { ...at, columns: [5], align: "right" });
        await callTool(session, "delete_table_rows", { ...at, rows: [2] });
        const deleted = await callTool(session, "delete_table_columns", { ...at, columns: [5] });
        assert.ok("table" in deleted);
        const shrunk = texts(deleted.table.cells!);
        assert.deepEqual(shrunk.slice(1), before.slice(1));

        for (let i = 0; i < 7; i++) await callTool(session, "undo", {});
        assert.deepEqual(await read(), was);
    });
});

test(
    "live: Word tables inserted at the body's end and, tracked, before a heading, each one step, then undone",
    live,
    async () => {
        await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
            const { section } = await firstSection(session);
            const read = async (offset = 0) =>
                (await callTool(session, "read_text", { at: [{ section }], start: { offset } })).texts[0]!
                    .blocks as AnyBlock[];
            const was = [await read(), await read(7000)];
            const texts = (cells: { blocks: object[] }[][]) => cells.map((row) => row.map(said));

            // At the end of the body, as Insert Table there: after its last paragraph, an empty one after it.
            const { table: ended } = (await callTool(session, "insert_table", {
                at: [{ section }],
                rows: [
                    ["Milestone", "Date"],
                    ["Artemis II", "2026"],
                ],
            })) as WordInserted;
            assert.deepEqual(texts(ended.cells!), [
                ["Milestone", "Date"],
                ["Artemis II", "2026"],
            ]);
            const end = await read(ended.start.offset - 1);
            assert.deepEqual(
                end.map(({ kind, table, text }) => [kind, table ?? text?.slice(0, 12)]),
                [
                    ["paragraph", "Distribution"],
                    ["table", ended.table],
                    ["paragraph", ""],
                ],
            );

            // At a heading's start, before it, suggested: its rows marked inserted.
            const tracked = (await callTool(session, "insert_table", {
                at: [{ section }],
                quote: "1. Executive Summary",
                before: true,
                rows: [["Risk", "Owner"]],
                track: true,
            })) as WordInserted;
            assert.equal(tracked.tracked, true);
            const before = await read(tracked.table.start.offset);
            assert.deepEqual(
                before.slice(0, 2).map(({ kind, table, text }) => [kind, table ?? text]),
                [
                    ["table", tracked.table.table],
                    ["paragraph", "1. Executive Summary"],
                ],
            );
            const { revisions } = await callTool(session, "list_revisions", {});
            assert.deepEqual(
                revisions.map(({ kind, start }) => [kind, start]),
                [["rowInsertion", tracked.table.start]],
            );

            for (let i = 0; i < 2; i++) await callTool(session, "undo", {});
            assert.deepEqual([await read(), await read(7000)], was);
        });
    },
);

test(
    "live: a Word table's columns, merges, cells, rows and look set, tracked but its merges, then undone",
    live,
    async () => {
        await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
            const { section, blocks } = await firstSection(session);
            const read = async () => (await firstSection(session)).blocks;
            const was = await read();
            const { start } = blocks.find((block) => (block as WordTableRead).table === "0-2a") as WordTableRead;
            const on = { at: [{ section }] as SectionTextPath, table: "0-2a" };
            // A column's width as laid out: its cell's in the table's second row.
            const widthOf = (column: number) => {
                const { rows, columns } = wordprocessingTable.tableAt(session, on);
                const [piece] = new BodyLayout(session).table(section, start.offset);
                const box = piece!.table.cellRect({ row: rows[1]!.id, column: columns[column - 1]! })!;
                return box.x1 - box.x0;
            };
            const before = [widthOf(1), widthOf(2)];

            const widened = await callTool(session, "set_table_column_width", {
                ...on,
                columns: [{ column: 1, width: 90 }],
                track: true,
            });
            assert.equal("tracked" in widened && widened.tracked, true);
            // Word sizes a column by the widths its cells state, which follow the grid's.
            assert.ok(Math.abs(widthOf(1) - 90) < 0.01, `${widthOf(1)}, ${before[0]} before`);
            assert.ok(Math.abs(widthOf(2) - before[1]!) < 0.01, `${widthOf(2)}, ${before[1]} before`);
            const merged = await callTool(session, "merge_table_cells", {
                ...on,
                from: { row: 1, column: 3 },
                to: { row: 1, column: 4 },
            });
            assert.ok("table" in merged);
            assert.deepEqual((merged.table as WordTableRead).merges, [{ row: 1, column: 3, rows: 1, columns: 2 }]);
            assert.equal("tracked" in merged, false);
            const filled = await callTool(session, "patch_table_cell_properties", {
                ...on,
                rows: [2],
                fill: "#FFF2CC",
                track: true,
            });
            assert.equal("tracked" in filled && filled.tracked, true);
            await callTool(session, "patch_table_cell_borders", {
                ...on,
                edges: "inside",
                color: "#0070C0",
                dash: "dash",
            });
            await callTool(session, "patch_table_row_properties", { ...on, rows: [3], height: { exact: 40 } });
            await callTool(session, "patch_table_properties", { ...on, look: { rowBanding: false } });

            // Set whole, tracked: what no tool sets, the table's style and width, stays.
            const style = () => wordprocessingTable.tableAt(session, on).table.properties?.style;
            const styled = style();
            const centered = await callTool(session, "set_table_properties", {
                ...on,
                alignment: "center",
                track: true,
            });
            assert.equal("tracked" in centered && centered.tracked, true);
            assert.deepEqual(style(), styled);
            assert.equal(wordprocessingTable.tableAt(session, on).table.properties?.alignment, "center");
            await callTool(session, "set_table_row_properties", { ...on, rows: [3], track: true });
            await callTool(session, "set_table_cell_properties", { ...on, rows: [2], track: true });
            const cellText = (answer: object) => {
                assert.ok("table" in answer);
                return (answer.table as WordTableRead).cells!.map((row) =>
                    row.map(({ blocks }) => blocks.map((block) => ("text" in block ? block.text : "")).join("")),
                );
            };
            const cleared = await callTool(session, "clear_table_cell_text", { ...on, rows: [2], track: true });
            assert.equal("tracked" in cleared && cleared.tracked, true);
            const untracked = cellText(await callTool(session, "clear_table_cell_text", { ...on, rows: [5] }));
            assert.deepEqual(
                untracked[4],
                untracked[4]!.map(() => ""),
            );
            const copied = await callTool(session, "replace_table_cells", {
                ...on,
                to: { row: 3, column: 1 },
                source: { ...on, from: { row: 4, column: 1 }, to: { row: 4, column: 2 } },
            });
            assert.equal("tracked" in copied, false);

            for (let i = 0; i < 12; i++) await callTool(session, "undo", {});
            assert.deepEqual(await read(), was);
            assert.ok(Math.abs(widthOf(1) - before[0]!) < 0.01);
        });
    },
);

/** A Word document of drawings, one of them a group. */
const GROUPED = "docx/awery_888_00008363/document.docx";

test(
    "live: a table shape in a drawing, as a slide's table pasted in is, grown, written in and tracked, then deleted and undone",
    liveCase(GROUPED),
    async () => {
        await withCase(GROUPED, async (session) => {
            const { section } = await firstSection(session);
            const at = [{ section }] as SectionTextPath;
            const story = () => session.wordprocessing.model.root.section(section).story()!;
            const was = story();
            // The group drawing, and a table shape put in its group as pasting a slide's table puts one.
            const placed = drawingsOf(was).find(({ drawing }) => "group" in drawing.tree.root)!;
            const mint = minting(session);
            const table = newTable(
                { rows: 2, columns: 2, width: 60, properties: {}, row: { height: { atLeast: 20 } }, cell: {} },
                mint,
            );
            const id = mint();
            const frame = {
                graphicFrame: {
                    id,
                    nonVisual: { name: "Table", description: null, title: null, hidden: false, placeholder: null },
                    transform: {
                        offset: { x: 0, y: 0 },
                        extents: { width: 120, height: 40 },
                        rotation: 0,
                        flipH: false,
                        flipV: false,
                    },
                    graphic: { table },
                },
            } as ShapeNode;
            session.execute(
                sectionTextAt(session, at).edit({
                    editDrawing: {
                        offset: placed.offset,
                        command: {
                            editShape: { command: { insertShapes: { parent: null, index: 0, nodes: [frame] } } },
                        },
                    },
                }),
            );

            // read_text gives its cells, each by the path the text tools take.
            const drawn = (await firstSection(session)).blocks
                .flatMap((block) => block.drawings ?? [])
                .find((drawing) => drawing.id === placed.drawing.id)!;
            const shape = drawn.shapes!.find((one) => one.id === id)!;
            assert.equal(shape.kind, "table");
            const cell = [...at, { table: id, row: 1, column: 2 }] as SectionTextPath;
            assert.deepEqual(shape.cells![0]![1]!.at, cell);

            const grown = await callTool(session, "insert_table_rows", { at, table: id, count: 2 });
            assert.ok("cells" in grown.table);
            assert.equal(grown.table.cells!.length, 4);
            const written = await callTool(session, "insert_text", {
                at: cell,
                paragraphs: [{ text: "Q4" }],
                track: true,
            });
            assert.ok("tracked" in written && written.tracked);
            const [paragraph] = written.text.blocks;
            assert.ok(paragraph && "text" in paragraph);
            assert.match(paragraph.text, /^<ins by="AI" [^>]*>Q4<\/ins>$/u);
            const filled = await callTool(session, "patch_table_cell_properties", {
                at,
                table: id,
                rows: [1],
                fill: "#1F4E79",
            });
            assert.equal(filled.table.cells!.length, 4);

            // A table shape goes as a shape does, delete_text taking the text's tables.
            await assert.rejects(
                callTool(session, "delete_table_rows", { at, table: id, rows: [1, 2, 3, 4] }),
                (error: unknown) =>
                    error instanceof ToolError && /delete_shapes deletes the table/u.test(error.message),
            );
            await callTool(session, "delete_shapes", { at, shapes: [id] });
            await assert.rejects(
                callTool(session, "insert_table_rows", { at, table: id }),
                (error: unknown) => error instanceof ToolError && error.code === "no_table",
            );

            for (let i = 0; i < 5; i++) await callTool(session, "undo", {});
            assert.deepEqual(story(), was);
        });
    },
);
