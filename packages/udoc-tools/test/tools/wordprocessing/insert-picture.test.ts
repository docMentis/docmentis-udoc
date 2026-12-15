/**
 * `insert_picture` in a Word document: the room a picture is fitted to, as
 * wide as the lines of the text it goes in, a section's, its column's, a
 * header's, a cell's or a text box's; and, live, in the demo's sample
 * document, a picture in a line; in a paragraph of its own after a heading,
 * before one and after the last, in the default style, the headings keeping
 * theirs; in a cell and in a header; as a suggestion, rejected whole; then
 * undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { TextBlock, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import type { ToolInput } from "../../../src/catalog.ts";
import { ToolError } from "../../../src/error.ts";
import type { ToolContext } from "../../../src/tool.ts";
import type { EditTextPath } from "../../../src/tools/wordprocessing/address.ts";
import { roomAt } from "../../../src/tools/wordprocessing/room.ts";
import { live, withSample } from "../../live.ts";
import { type DocumentParts, documentSession, firstSection, paragraph, shape, table } from "../../model.ts";
import { READING } from "../../pictures.ts";

const PAGE = {
    pageSize: { width: 500, height: 700 },
    pageMargins: { left: 50, right: 50, top: 60, bottom: 40 },
    headers: [{ kind: "default", id: "h" }],
};

/** What the tool answers of a picture in a Word document, as it does here and not of one on a slide. */
async function inserted(session: WasmSession, input: object, context: ToolContext = READING) {
    const answer = await callTool(session, "insert_picture", input as ToolInput<"insert_picture">, context);
    assert.ok("drawing" in answer);
    return answer;
}

/** The room at `at` in a stand-in document of `blocks`, whose section has `properties`. */
function room(at: EditTextPath, blocks: TextBlock[] = [paragraph("Text")], properties: object = PAGE) {
    const parts = { headers: { h: [paragraph("Header")] }, sectionProperties: properties } as DocumentParts;
    return roomAt(documentSession([blocks], [], [], parts), at);
}

test("a picture has the room between the page's margins, or in one column", () => {
    const at: EditTextPath = [{ section: "section0" }];
    assert.deepEqual(room(at), { width: 400, height: 600 });
    assert.deepEqual(room([{ header: "h" }]), { width: 400, height: 600 });
    assert.deepEqual(room(at, undefined, { ...PAGE, columns: { count: 2, spacing: 20 } }), { width: 190, height: 600 });
    assert.deepEqual(room(at, undefined, {}), { width: 468, height: 648 }, "Word's own page where it gives none");
});

test("in a cell it has the columns the cell spans, less its margins", () => {
    const grid = table([["a", "b", "c"]]);
    for (const [i, width] of [100, 60, 80].entries()) grid.columns[i]!.width = width;
    const cells = (grid.rows[0] as unknown as { regular: { cells: { regular: Record<string, unknown> }[] } }).regular
        .cells;
    cells[1]!.regular["horizontal"] = { origin: 2 };
    cells[1]!.regular["properties"] = { margins: { left: 10 } };
    const blocks = [{ table: { table: grid } } as unknown as TextBlock, paragraph("After")];
    const cell = (column: number): EditTextPath => [{ section: "section0" }, { table: grid.id, row: 1, column }];
    assert.equal(room(cell(1), blocks).width.toFixed(1), "89.2", "Word's margins where none are given");
    assert.equal(room(cell(2), blocks).width.toFixed(1), "124.6", "both columns it spans, less its own margin");
    grid.properties = { defaultMargins: { left: 5, right: 5 } };
    assert.equal(room(cell(1), blocks).width, 90);
    grid.columns[0]!.width = 0;
    assert.equal(room(cell(1), blocks).width, 400, "the text's around it where its columns say no width");
});

test("in a text box it has the box less its insets, as high as the page where the box grows", () => {
    const box = shape("t", "Text Box 1", { text: ["In it"], line: null }) as unknown as {
        shape: { properties: object; textBody: { properties?: object } };
    };
    box.shape.properties = { transform: { offset: { x: 0, y: 0 }, extents: { width: 200, height: 100 } } };
    const drawing = { drawing: { id: "box", extents: { width: 200, height: 100 }, tree: { root: box } } };
    const blocks = [paragraph([drawing] as never)];
    const at: EditTextPath = [{ section: "section0" }, { drawing: "box", shape: "t" }];
    const { width, height } = room(at, blocks);
    assert.deepEqual([width.toFixed(1), height.toFixed(1)], ["185.6", "92.8"]);
    box.shape.textBody.properties = { insetLeft: 0, insetRight: 0, autoFit: "shape" };
    assert.deepEqual(room(at, blocks), { width: 200, height: 600 });
});

test("live: pictures in a line, in paragraphs of their own, in a cell and a header, then undone", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const { section } = await firstSection(session);
        const at: EditTextPath = [{ section }];
        const story = () => session.wordprocessing.model.root.section(section).story()!;
        const was = story();
        const insert = async (input: object, where: EditTextPath = at) =>
            await inserted(session, { at: where, picture: { path: "four.png" }, ...input });
        const around = async (start: number, end: number) =>
            (await callTool(session, "read_text", { at, start: { offset: start }, end: { offset: end } })).texts[0]!
                .blocks;

        const inline = await insert({ quote: "2.1 Background", alt: "Four colors" });
        const { drawing } = inline;
        assert.deepEqual(
            [drawing.kind, drawing.alt, drawing.placement, drawing.width, drawing.height, drawing.page],
            ["picture", "Four colors", "inline", 72, 36, 4],
        );
        assert.equal(inline.end.offset, inline.start.offset + 1);
        const [heading] = await around(inline.start.offset, inline.end.offset);
        assert.ok(heading && "text" in heading);
        assert.deepEqual([heading.text, heading.drawings?.[0]?.id], ["2.1 Background", drawing.id]);

        // After a heading and before one: each in the default style, the headings in theirs.
        const after = await insert({ quote: "2. Program Overview", ownParagraph: true, width: 500 });
        const before = await insert({ quote: "2.2 Objectives", ownParagraph: true, before: true });
        assert.deepEqual([after.drawing.width, after.drawing.height], [500, 250]);
        for (const [own, styles] of [
            [after, ["heading 1", undefined, "heading 2"]],
            [before, [undefined, undefined, "heading 2"]],
        ] as const) {
            const blocks = await around(own.start.offset - 1, own.end.offset + 2);
            assert.deepEqual(
                blocks.map((block) => ("style" in block ? block.style : undefined)),
                styles,
            );
            assert.ok("text" in blocks[1]! && blocks[1].text === "" && blocks[1].drawings?.[0]?.id === own.drawing.id);
        }
        const last = await insert({ ownParagraph: true });
        const [own] = await around(last.start.offset, last.end.offset);
        assert.ok(own && "text" in own && own.text === "" && own.drawings?.[0]?.id === last.drawing.id);

        // In a cell it's scaled to the cell's width.
        const cells = story().blocks.flatMap((block) => ("table" in block ? [block.table.table] : []));
        const [first] = cells as [(typeof cells)[number]];
        const cell = await insert({ picture: { path: "logo.svg" } }, [...at, { table: first.id, row: 1, column: 1 }]);
        assert.ok(cell.drawing.width! <= first.columns[0]!.width, JSON.stringify(cell.drawing));

        const { header } = await callTool(session, "create_header", { section });
        const logo = await insert({ picture: { path: "logo.svg" }, height: 18 }, [{ header }]);
        assert.deepEqual([logo.drawing.width, logo.drawing.height, logo.start.offset], [36, 18, 0]);

        await assert.rejects(
            insert({ quote: "No such words" }),
            (error: unknown) => error instanceof ToolError && error.code === "no_match",
        );
        for (let i = 0; i < 7; i++) await callTool(session, "undo", {});
        assert.deepEqual(story(), was);
    });
});

test(
    "live: a picture suggested in a paragraph of its own is one insertion, and rejecting it leaves no trace",
    live,
    async () => {
        await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
            const { section } = await firstSection(session);
            const at: EditTextPath = [{ section }];
            const read = async () =>
                (await callTool(session, "read_text", { at, start: { offset: 2200 }, end: { offset: 2400 } })).texts;
            const was = await read();
            const suggested = await inserted(
                session,
                { at, quote: "2.3 Key Stakeholders", ownParagraph: true, picture: { path: "four.png" }, track: true },
                { ...READING, agentName: "Claude" },
            );
            assert.equal(suggested.tracked, true);
            const { revisions } = await callTool(session, "list_revisions", {});
            assert.deepEqual(
                revisions.map(({ kind, author }) => [kind, author]),
                [["insertion", "Claude"]],
            );
            await callTool(session, "reject_all_revisions", {});
            assert.deepEqual(await read(), was);
        });
    },
);
