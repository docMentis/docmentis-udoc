/**
 * The properties reads in a Word document: `list_styles`, each style by name
 * with the style it's based on, what it sets of its own in the patch tools'
 * vocabulary, a theme's font as its typeface, a list as bullets or numbers,
 * and how much of the body is in it, its tables' too; and, live, the sample
 * document's body, a table's cells and a picture read for their properties,
 * page by page, a heading's runs what its style sets.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Styles, TextBlock, TextSpan, Theme } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import type { ParagraphPropertiesRead } from "../../../src/read-properties.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, documentSession, table } from "../../model.ts";

/** A run of `text` that sets `props` of its own. */
function regular(text: string, ...props: object[]): TextSpan {
    return { regular: { properties: { props }, text } } as unknown as TextSpan;
}

/** A paragraph of `spans` in the style `style`, where it names one. */
function paragraph(spans: TextSpan[], style?: string): TextBlock {
    return {
        paragraph: { properties: { props: style ? [{ styleRef: style }] : [] }, spans },
    } as unknown as TextBlock;
}

/** A table of one cell, its text a paragraph in `style`. */
function tableIn(style: string): TextBlock {
    const grid = table([["Cell"]]) as unknown as {
        rows: { regular: { cells: { regular: { body: { content: { story: { blocks: TextBlock[] } } } } }[] } }[];
    };
    grid.rows[0]!.regular.cells[0]!.regular.body.content.story.blocks = [paragraph([regular("Cell")], style)];
    return { table: { table: grid } } as unknown as TextBlock;
}

/** Normal, the default; Heading 1 on it; a list style; and Strong, a character style. */
const STYLES = {
    documentDefaults: {
        paragraph: { props: [{ spacingAfter: { percent: 0.5 } }, { lineSpacing: { percent: 1.15 } }] },
        character: { props: [{ size: 11 }, { fontLatin: { theme: { collection: "minor", script: "latin" } } }] },
    },
    paragraph: [
        { id: "Normal", name: "Normal", basedOn: null, next: null, paragraph: { props: [] }, character: { props: [] } },
        {
            id: "Heading1",
            name: "heading 1",
            basedOn: "Normal",
            next: "Normal",
            paragraph: { props: [{ spacingBefore: { points: 24 } }, { keepWithNext: true }, { align: "left" }] },
            character: {
                props: [
                    { bold: true },
                    { size: 16 },
                    { fontLatin: { theme: { collection: "major", script: "latin" } } },
                    { fill: { solid: { base: { scheme: "accent1" }, transforms: [] } } },
                    { strike: false },
                    { doubleStrike: true },
                ],
            },
        },
        {
            id: "ListNumber",
            name: "List Number",
            basedOn: "Normal",
            next: null,
            paragraph: { props: [{ numbering: { reference: 3 } }, { level: 1 }, { indentLeft: 36 }] },
            character: { props: [{ baselineAlign: { percent: 0.3 } }] },
        },
    ],
    defaultParagraph: "Normal",
    character: [
        {
            id: "Strong",
            name: "Strong",
            basedOn: null,
            character: {
                props: [
                    { bold: true },
                    { fill: { solid: { base: { scheme: "text1" }, transforms: [{ lumMod: 50 }] } } },
                ],
            },
        },
    ],
    table: [],
    defaultTable: null,
} as unknown as Styles;

/** A theme whose headings are in Calibri Light and its body in Calibri. */
const THEME = {
    fonts: {
        major: { latin: { name: "Calibri Light" } },
        minor: { latin: { name: "Calibri" } },
    },
} as unknown as Theme;

test("styles come by name, each with what it sets in the patch tools' vocabulary and how much text is in it", async () => {
    const session = documentSession(
        [
            [
                paragraph([regular("Results")], "Heading1"),
                paragraph([regular("Revenue "), regular("grew", { styleRef: "Strong" })]),
                paragraph([regular("Q3")], "ListNumber"),
                tableIn("Heading1"),
                paragraph([]),
            ],
        ],
        [
            { id: "Normal", name: "Normal", default: true, inGallery: true },
            { id: "Heading1", name: "heading 1", default: false, inGallery: true },
            { id: "ListNumber", name: "List Number", default: false, inGallery: false },
        ],
        [],
        { styles: STYLES, theme: THEME, lists: { "3/1": { format: "decimal" } as never } },
    );
    assert.deepEqual(await callTool(session, "list_styles", {}), {
        // Space after as a share of a line, which no patch sets, isn't given.
        defaults: { paragraph: { lineSpacing: 1.15 }, character: { size: 11, font: "Calibri" } },
        styles: [
            // The two paragraphs given no style are in the default.
            { name: "Normal", kind: "paragraph", default: true, gallery: true, used: 2 },
            {
                name: "heading 1",
                kind: "paragraph",
                basedOn: "Normal",
                gallery: true,
                next: "Normal",
                used: 2,
                paragraph: { spaceBefore: 24, keepWithNext: true, align: "left" },
                character: { bold: true, size: 16, font: "Calibri Light", color: "accent1", strikethrough: true },
            },
            {
                name: "List Number",
                kind: "paragraph",
                basedOn: "Normal",
                used: 1,
                paragraph: { level: 2, indentLeft: 36, list: "numbers" },
                character: { baseline: "superscript" },
            },
            { name: "Strong", kind: "character", used: 1, character: { bold: true, color: "#ABCDEF" } },
        ],
        version: VERSION,
    });
});

test(
    "live: the body, a table's cells and a picture read for their properties, a heading's runs as its style sets",
    live,
    async () => {
        await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
            const at = [{ section: session.wordprocessing.model.root.sectionIds()[0]! }] as [{ section: string }];
            const styles = await callTool(session, "list_styles", {});
            const heading = styles.styles.find(({ name }) => name === "heading 1")!;
            assert.ok(heading.used! > 0);

            // The body, page by page: each read starts where the last stopped.
            const blocks = [];
            let start: { offset: number } | undefined;
            do {
                const read = await callTool(session, "read_text_properties", { at, ...(start ? { start } : {}) });
                assert.ok("text" in read);
                blocks.push(...read.text.blocks);
                start = read.next;
            } while (start);
            const paragraphs = blocks.filter((block) => block.kind === "paragraph") as (ParagraphPropertiesRead & {
                style?: string;
            })[];
            const [first] = paragraphs.filter((block) => block.style === "heading 1");
            // What heading 1 sets of characters, its runs have in effect.
            for (const run of first!.runs) {
                for (const [name, value] of Object.entries(heading.character ?? {})) {
                    assert.deepEqual(run[name as keyof typeof run], value, name);
                }
            }
            // Each block once, in order.
            const starts = blocks.map(({ start: { offset } }) => offset);
            assert.deepEqual(
                starts,
                [...starts].sort((a, b) => a - b),
            );
            assert.equal(new Set(starts).size, starts.length);

            // A table's cells are each a text, read alike by its own `at`.
            const grid = blocks.find((block) => block.kind === "table") as {
                cells: { at: unknown; blocks: unknown[] }[][];
            };
            const cell = grid.cells[1]![0]!;
            const alone = await callTool(session, "read_text_properties", { at: cell.at as [{ section: string }] });
            assert.ok("text" in alone);
            assert.deepEqual(alone.text.blocks, cell.blocks);

            // A picture in the text, by its drawing's id.
            const read = await callTool(session, "read_text", { at });
            const drawing = read.texts
                .flatMap(({ blocks: all }) => all)
                .flatMap((block) => ("drawings" in block ? (block.drawings ?? []) : []))[0]!;
            const answer = await callTool(session, "read_shape_properties", { at, drawings: [drawing.id] });
            assert.ok("drawings" in answer);
            assert.deepEqual(
                answer.drawings.map(({ id, kind, fill }) => ({ id, kind, fill })),
                [{ id: drawing.id, kind: "picture", fill: "picture" }],
            );
        });
    },
);
