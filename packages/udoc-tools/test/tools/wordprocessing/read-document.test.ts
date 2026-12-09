/**
 * `read_document` in a Word document: its body's paragraphs and tables in
 * reading order, section by section, each where it is in its section's text,
 * each paragraph with the style it's in, its text with its tracked changes
 * made and the pictures and text boxes in it, each text box with the shape
 * its text is in, each table with its id and cells, each with where its text
 * is and the tables and drawings it holds; a read from a place, starting
 * with the block it's in; stopping short
 * at its size limit, saying where to go on; and, live, the demo's sample
 * document's.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ParagraphStyleSummary, ShapeNode, TextBlock, TextSpan, TextStory } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { parseSource } from "../../../src/source.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, documentSession, paragraph, shape, table } from "../../model.ts";

const STYLES = [
    { id: "Normal", name: "Normal", default: true, inGallery: true },
    { id: "Heading1", name: "heading 1", default: false, inGallery: true },
    { id: "ListBullet", name: "List Bullet", default: false, inGallery: false },
] as ParagraphStyleSummary[];

/** A drawing `width` by `height` points large, of `node`. */
function drawing(id: string, node: ShapeNode, width: number, height: number): TextSpan {
    return { drawing: { id, extents: { width, height }, tree: { root: node } } } as unknown as TextSpan;
}

/** A picture, with `alt` as its alternative text. */
function picture(id: string, name: string, alt: string | null): ShapeNode {
    return { picture: { id, nonVisual: { name, placeholder: null, description: alt } } } as unknown as ShapeNode;
}

test("a document's paragraphs and tables are told in reading order, section by section, each where it is", async () => {
    // Cell 2, 2 holds a table of its own and a text box, read as the body's are.
    const outer = table([
        ["Mission", "Status"],
        ["Artemis II", ""],
    ]);
    const nested = (outer.rows[1] as { regular: { cells: { regular: { body: { story: TextStory } } }[] } }).regular
        .cells[1]!.regular.body.story;
    (nested.blocks as TextBlock[]).push(
        { table: { table: { ...table([["Go"]]), id: "inner" } } } as unknown as TextBlock,
        paragraph([drawing("d3", shape("t2", "Text Box 3", { text: ["Crewed"] }), 50, 20)]),
    );
    const session = documentSession(
        [
            [
                paragraph("Status Report", "Heading1"),
                paragraph("Plain", "Normal"),
                paragraph(""),
                paragraph([
                    { regular: { text: "Was " } },
                    { revision: { revision: { deletion: {} }, spans: [{ regular: { text: "late" } }] } },
                    { revision: { revision: { insertion: {} }, spans: [{ regular: { text: "on time" } }] } },
                    { break: { kind: "page" } },
                ] as unknown as TextSpan[]),
                {
                    control: { control: { id: "control" }, blocks: [paragraph("Launch", "ListBullet")] },
                } as unknown as TextBlock,
            ],
            [
                { table: { table: outer } } as unknown as TextBlock,
                paragraph(
                    [
                        drawing("d1", picture("p1", "Picture 1", " The rocket "), 200, 400),
                        { regular: { text: "Figure 1" } },
                        drawing("d2", shape("t1", "Text Box 2", { text: ["Callout", "two"] }), 100, 50.5),
                    ] as TextSpan[],
                    "Caption",
                ),
            ],
        ],
        STYLES,
    );
    const at = (offset: number, markup?: string) => (markup ? { offset, markup } : { offset });
    // Where a paragraph's text is: its section's story, and the range of it.
    const source = (section: string, start: number, end: number) =>
        `udoc:text?story=${section}-story&start=${start}&end=${end}`;
    // A cell's: its own story, which the test's cells all call `story`.
    const cell = "udoc:text?story=story";
    assert.deepEqual(await callTool(session, "read_document", {}), {
        sections: [
            {
                section: "section0",
                blocks: [
                    {
                        kind: "paragraph",
                        start: at(0),
                        end: at(13),
                        style: "heading 1",
                        text: "Status Report",
                        source: source("section0", 0, 13),
                    },
                    // The default style isn't said; a style the document doesn't list is named by its id.
                    {
                        kind: "paragraph",
                        start: at(14),
                        end: at(19),
                        text: "Plain",
                        source: source("section0", 14, 19),
                    },
                    { kind: "paragraph", start: at(20), end: at(20), text: "", source: source("section0", 20, 20) },
                    // Text deleted still counts, as the engine counts: `Was `, `late`, `on time` and the break.
                    {
                        kind: "paragraph",
                        start: at(21),
                        end: at(37),
                        text: "Was on time\f",
                        source: source("section0", 21, 37),
                    },
                    {
                        kind: "paragraph",
                        start: at(38, "control"),
                        end: at(44, "control"),
                        style: "List Bullet",
                        text: "Launch",
                        source: source("section0", 38, 44),
                    },
                ],
            },
            {
                section: "section1",
                blocks: [
                    {
                        kind: "table",
                        start: at(0),
                        end: at(1),
                        table: "table",
                        // An empty cell says nothing, so nothing says where.
                        cells: [
                            [
                                { text: "Mission", source: cell },
                                { text: "Status", source: cell },
                            ],
                            [
                                { text: "Artemis II", source: cell },
                                // Its text, short of the table's and the text box's, is two empty lines.
                                {
                                    text: "\n",
                                    tables: [{ table: "inner", cells: [[{ text: "Go", source: cell }]] }],
                                    drawings: [
                                        {
                                            id: "d3",
                                            name: "Text Box 3",
                                            kind: "shape",
                                            width: 50,
                                            height: 20,
                                            shape: "t2",
                                            text: "Crewed",
                                            source: cell,
                                        },
                                    ],
                                },
                            ],
                        ],
                    },
                    {
                        kind: "paragraph",
                        start: at(1),
                        end: at(11),
                        style: "Caption",
                        text: "Figure 1",
                        source: source("section1", 1, 11),
                        drawings: [
                            {
                                id: "d1",
                                name: "Picture 1",
                                kind: "picture",
                                width: 200,
                                height: 400,
                                alt: "The rocket",
                            },
                            {
                                id: "d2",
                                name: "Text Box 2",
                                kind: "shape",
                                width: 100,
                                height: 50.5,
                                shape: "t1",
                                text: "Callout\ntwo",
                                // A text box's text is all of its story.
                                source: "udoc:text?story=story",
                            },
                        ],
                    },
                ],
            },
        ],
        version: VERSION,
    });
});

/** The text of each block of each section `read` gives, by section. */
function texts(read: {
    sections: { section: string; blocks: { text?: string | undefined }[] }[];
}): [string, string[]][] {
    return read.sections.map(({ section, blocks }) => [section, blocks.map(({ text }) => text ?? "")]);
}

test("a read from a place starts with the block it's in, and goes on through the sections after", async () => {
    // `a` runs from 0 to 1, `b` from 2 to 3, `c` from 4 to 5.
    const session = documentSession([["a", "b", "c"].map((text) => paragraph(text)), [paragraph("d")]]);
    const from = async (section: string, offset: number) =>
        texts(await callTool(session, "read_document", { from: { section, start: { offset } } }));
    assert.deepEqual(await from("section0", 3), [
        ["section0", ["b", "c"]],
        ["section1", ["d"]],
    ]);
    assert.deepEqual(await from("section0", 4), [
        ["section0", ["c"]],
        ["section1", ["d"]],
    ]);
    assert.deepEqual(await from("section1", 0), [["section1", ["d"]]]);
    assert.deepEqual(await from("section0", 99), [["section1", ["d"]]]);
    await assert.rejects(callTool(session, "read_document", { from: { section: "x", start: { offset: 0 } } }), {
        code: "no_section",
        message: "The document has no section with the id x.",
    });
});

test("a long document is read short of its size limit, saying where to go on", async () => {
    const long = "x".repeat(25_000);
    const session = documentSession([
        [long, long].map((text) => paragraph(text)),
        [long, "y"].map((text) => paragraph(text)),
    ]);
    const first = await callTool(session, "read_document", {});
    assert.deepEqual(
        first.sections.map(({ section, blocks }) => [section, blocks.length]),
        [["section0", 2]],
    );
    assert.deepEqual(first.next, { section: "section1", start: { offset: 0 } });
    const rest = await callTool(session, "read_document", { from: first.next });
    assert.deepEqual(texts(rest), [["section1", [long, "y"]]]);
    assert.equal(rest.next, undefined);
    // Always one block, however large.
    const huge = documentSession([[paragraph("y".repeat(70_000)), paragraph("z")]]);
    const alone = await callTool(huge, "read_document", {});
    assert.deepEqual(
        alone.sections.map(({ blocks }) => blocks.length),
        [1],
    );
    assert.deepEqual(alone.next, { section: "section0", start: { offset: 70_001 } });
});

test("live: the sample document's body is read in order, each block where it is", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const read = await callTool(session, "read_document", {});
        assert.equal(read.next, undefined);
        assert.equal(read.sections.length, 1);
        const [{ section, blocks }] = read.sections as [(typeof read.sections)[number]];
        assert.ok(blocks.length > 50, `${blocks.length} blocks`);
        // Each block starts past the one before.
        for (const [index, block] of blocks.entries()) {
            assert.ok(block.start.offset <= block.end.offset);
            if (index > 0) assert.ok(block.start.offset > blocks[index - 1]!.start.offset);
        }
        const heading = blocks.find(({ text }) => text === "1. Executive Summary");
        assert.equal(heading?.style, "heading 1");
        assert.ok(blocks.some(({ style }) => style === "List Bullet"));
        const tables = blocks.filter(({ kind }) => kind === "table");
        assert.match(tables[0]?.table ?? "", /\S/);
        const header = tables[0]!.cells![0]!;
        assert.deepEqual(
            header.map(({ text }) => text),
            ["Mission", "Type", "Key Objectives", "Status"],
        );
        // Each cell's text is in a story of its own, where find_text finds it.
        const stories = header.map(({ source }) => parseSource(source!)?.story);
        assert.equal(new Set(stories).size, 4, JSON.stringify(stories));
        const found = await callTool(session, "find_text", { query: "Key Objectives" });
        assert.ok(found.matches.some((match) => "source" in match && parseSource(match.source)?.story === stories[2]));
        const pictures = blocks.flatMap(({ drawings = [] }) => drawings);
        assert.ok(pictures.length >= 3, `${pictures.length} pictures`);
        for (const { kind, width, height } of pictures) {
            assert.equal(kind, "picture");
            assert.ok(width > 0 && height > 0);
        }
        // A page break reads as a form feed, not a line's end.
        assert.ok(blocks.some(({ text }) => text === "\f"));
        // A read from a block's start is the blocks of the whole from there.
        const from = await callTool(session, "read_document", { from: { section, start: heading!.start } });
        assert.deepEqual(from.sections[0]?.blocks, blocks.slice(blocks.indexOf(heading!)));
    });
});
