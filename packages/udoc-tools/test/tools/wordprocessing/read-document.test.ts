/**
 * `read_document` in a Word document: its body's paragraphs and tables in
 * reading order, numbered through its sections, each paragraph with the style
 * it's in, its text with its tracked changes made and the pictures and text
 * boxes in it; the blocks of a range; stopping short at its size limit,
 * saying where to go on; and, live, the demo's sample document's.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ParagraphStyleSummary, ShapeNode, TextBlock, TextSpan } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { documentSession, paragraph, shape, table } from "../../model.ts";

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

test("a document's paragraphs and tables are told in reading order, through its sections", async () => {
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
                { control: { blocks: [paragraph("Launch", "ListBullet")] } } as unknown as TextBlock,
            ],
            [
                {
                    table: {
                        table: table([
                            ["Mission", "Status"],
                            ["Artemis II", "Ready"],
                        ]),
                    },
                } as unknown as TextBlock,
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
    assert.deepEqual(await callTool(session, "read_document", {}), {
        count: 7,
        blocks: [
            { n: 1, kind: "paragraph", style: "heading 1", text: "Status Report" },
            // The default style isn't said; a style the document doesn't list is named by its id.
            { n: 2, kind: "paragraph", text: "Plain" },
            { n: 3, kind: "paragraph", text: "" },
            { n: 4, kind: "paragraph", text: "Was on time\f" },
            { n: 5, kind: "paragraph", style: "List Bullet", text: "Launch" },
            {
                n: 6,
                kind: "table",
                table: [
                    ["Mission", "Status"],
                    ["Artemis II", "Ready"],
                ],
            },
            {
                n: 7,
                kind: "paragraph",
                style: "Caption",
                text: "Figure 1",
                drawings: [
                    { id: "d1", name: "Picture 1", kind: "picture", width: 200, height: 400, alt: "The rocket" },
                    { id: "d2", name: "Text Box 2", kind: "shape", width: 100, height: 50.5, text: "Callout\ntwo" },
                ],
            },
        ],
    });
});

test("a range of blocks is read, and none past the last", async () => {
    const session = documentSession([["a", "b", "c", "d"].map((text) => paragraph(text))]);
    assert.deepEqual(await callTool(session, "read_document", { from: 2, to: 3 }), {
        count: 4,
        blocks: [
            { n: 2, kind: "paragraph", text: "b" },
            { n: 3, kind: "paragraph", text: "c" },
        ],
    });
    assert.deepEqual(await callTool(session, "read_document", { from: 4, to: 9 }), {
        count: 4,
        blocks: [{ n: 4, kind: "paragraph", text: "d" }],
    });
    assert.deepEqual(await callTool(session, "read_document", { from: 5 }), { count: 4, blocks: [] });
});

test("a long document is read short of its size limit, saying where to go on", async () => {
    const long = "x".repeat(25_000);
    const session = documentSession([[long, long, long, long].map((text) => paragraph(text))]);
    const first = (await callTool(session, "read_document", {})) as { blocks: { n: number }[]; next?: number };
    assert.deepEqual(
        first.blocks.map(({ n }) => n),
        [1, 2],
    );
    assert.equal(first.next, 3);
    // Always one block, however large.
    const huge = documentSession([[paragraph("y".repeat(70_000)), paragraph("z")]]);
    const alone = (await callTool(huge, "read_document", {})) as { blocks: { n: number }[]; next?: number };
    assert.deepEqual(
        alone.blocks.map(({ n }) => n),
        [1],
    );
    assert.equal(alone.next, 2);
});

test("live: the sample document's body is read in order", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const { count, blocks, next } = await callTool(session, "read_document", {});
        assert.equal(next, undefined);
        assert.equal(blocks.length, count);
        assert.ok(count > 50, `${count} blocks`);
        const heading = blocks.find(({ text }) => text === "1. Executive Summary");
        assert.equal(heading?.style, "heading 1");
        assert.ok(blocks.some(({ style }) => style === "List Bullet"));
        const tables = blocks.filter(({ kind }) => kind === "table");
        assert.deepEqual(tables[0]?.table?.[0], ["Mission", "Type", "Key Objectives", "Status"]);
        const pictures = blocks.flatMap(({ drawings = [] }) => drawings);
        assert.ok(pictures.length >= 3, `${pictures.length} pictures`);
        for (const { kind, width, height } of pictures) {
            assert.equal(kind, "picture");
            assert.ok(width > 0 && height > 0);
        }
        // A page break reads as a form feed, not a line's end.
        assert.ok(blocks.some(({ text }) => text === "\f"));
        // The blocks of a range are those of the whole.
        const { blocks: range } = await callTool(session, "read_document", { from: 29, to: 31 });
        assert.deepEqual(range, blocks.slice(28, 31));
    });
});
