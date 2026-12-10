/**
 * `read_text` in a Word document: any text of it by its address, the body's
 * section by section in reading order, each block where it is in its text,
 * each paragraph with its style, its list label and its text, tracked changes
 * as markup and notes' marks where they're referenced, the notes after their
 * block; each table with its cells, each a text with its `at`, read alike;
 * each drawing with how it stands and its text boxes' text with their `at`,
 * read alike; the body's text, its cells' and its text boxes', laid out as a
 * slide's is: each block's pages, a list item's level and bullet, a
 * paragraph's lines, a text box's fit and a drawing's box on its page; a range,
 * from the block `start` is in to the one `end` is in, into a later section's
 * body, or the text on `pages`; a header's, a footer's and a note's text;
 * stopping short at its size limit, saying where to go on; and, live, the
 * corpus' documents, a heading's part as get_structure gives it, the list
 * labels each paragraph shows, and each block's page.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ParagraphStyleSummary, ShapeNode, Table, TextBlock, TextSpan, TextStory } from "@docmentis/udoc-wasm";

import type * as z from "zod";

import { callTool } from "../../../src/call.ts";
import { search } from "../../../src/search.ts";
import { parseSource } from "../../../src/source.ts";
import { type ReadTextPath, readTextAt, textStepsOf } from "../../../src/tools/wordprocessing/address.ts";
import { bodyParagraphs } from "../../../src/tools/wordprocessing/order.ts";
import { readText } from "../../../src/text.ts";
import type { wordprocessingGetStructure } from "../../../src/tools/wordprocessing/get-structure.ts";
import { live, withSample } from "../../live.ts";
import type { WordTextRead } from "../../../src/tools/wordprocessing/read-text.ts";
import { type DocumentParts, VERSION, documentSession, paragraph, shape, table, textRead } from "../../model.ts";

const STYLES = [
    { id: "Normal", name: "Normal", default: true, inGallery: true },
    { id: "Heading1", name: "heading 1", default: false, inGallery: true },
    { id: "ListBullet", name: "List Bullet", default: false, inGallery: false },
] as ParagraphStyleSummary[];

/** A drawing `width` by `height` points large, of `node`, placed as `placement` says. */
function drawing(id: string, node: ShapeNode, width: number, height: number, placement?: unknown): TextSpan {
    return {
        drawing: { id, extents: { width, height }, tree: { root: node }, ...(placement ? { placement } : {}) },
    } as unknown as TextSpan;
}

/** A picture, with `alt` as its alternative text. */
function picture(id: string, name: string, alt: string | null): ShapeNode {
    return { picture: { id, nonVisual: { name, placeholder: null, description: alt } } } as unknown as ShapeNode;
}

/** The story of cell `row`, `column` of `grid`, counting from 0. */
function cellStory(grid: Table, row: number, column: number): TextStory {
    return (grid.rows[row] as { regular: { cells: { regular: { body: { content: { story: TextStory } } } }[] } })
        .regular.cells[column]!.regular.body.content.story;
}

/** What get_structure gives in a Word document. */
type Structure = z.output<typeof wordprocessingGetStructure.output>;

/** A block of a text, as a read gives it. */
type Block = WordTextRead["blocks"][number];

/** The paragraphs of `blocks`, short of the tables. */
function paragraphsOf(blocks: readonly Block[]) {
    return blocks.flatMap((block) => (block.kind === "paragraph" ? [block] : []));
}

/** What `block` says: a table nothing. */
function textOf(block: Block | undefined): string {
    return block?.kind === "paragraph" ? block.text : "";
}

/** The text of each block of each text `read` gives, by its path's first step's id. */
function texts(read: { texts: WordTextRead[] }): [string, string[]][] {
    return read.texts.map(({ at, blocks }) => [Object.values(at[0] as Record<string, string>)[0]!, blocks.map(textOf)]);
}

test("a document's paragraphs and tables are told in reading order, section by section, each where it is", async () => {
    // Cell 2, 2 holds a table of its own and a text box, read as the body's are.
    const outer = table([
        ["Mission", "Status"],
        ["Artemis II", ""],
    ]);
    (cellStory(outer, 1, 1).blocks as TextBlock[]).push(
        { table: { table: { ...table([["Go"]]), id: "inner" } } } as unknown as TextBlock,
        paragraph([drawing("d3", shape("t2", "Text Box 3", { text: ["Crewed"] }), 50, 20)]),
    );
    const floating = { floating: { wrap: { square: { side: "both" } }, behindDocument: false } };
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
                        drawing("d2", shape("t1", "Text Box 2", { text: ["Callout", "two"] }), 100, 50.5, floating),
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
    // A cell's and a text box's text is read as any is, in its own story, which the test's all call `story`.
    const body = [{ section: "section1" }];
    const outerCell = (row: number, column: number) => [...body, { table: "table", row, column }];
    const inCell = (offset: number, end: number) => `udoc:text?story=story&start=${offset}&end=${end}`;
    assert.deepEqual(await callTool(session, "read_text", {}), {
        texts: [
            {
                at: [{ section: "section0" }],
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
                        text: "Was <del>late</del><ins>on time</ins>\f",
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
                at: body,
                blocks: [
                    {
                        kind: "table",
                        start: at(0),
                        end: at(1),
                        table: "table",
                        cells: [
                            [textRead(outerCell(1, 1), ["Mission"]), textRead(outerCell(1, 2), ["Status"])],
                            [
                                textRead(outerCell(2, 1), ["Artemis II"]),
                                // An empty paragraph, a table of its own, and a paragraph holding a text box.
                                {
                                    at: outerCell(2, 2),
                                    blocks: [
                                        {
                                            kind: "paragraph",
                                            start: at(0),
                                            end: at(0),
                                            text: "",
                                            source: inCell(0, 0),
                                        },
                                        {
                                            kind: "table",
                                            start: at(1),
                                            end: at(2),
                                            table: "inner",
                                            cells: [
                                                [
                                                    textRead(
                                                        [...outerCell(2, 2), { table: "inner", row: 1, column: 1 }],
                                                        ["Go"],
                                                    ),
                                                ],
                                            ],
                                        },
                                        {
                                            kind: "paragraph",
                                            start: at(2),
                                            end: at(3),
                                            text: "",
                                            source: inCell(2, 3),
                                            drawings: [
                                                {
                                                    id: "d3",
                                                    name: "Text Box 3",
                                                    kind: "shape",
                                                    width: 50,
                                                    height: 20,
                                                    placement: "inline",
                                                    text: textRead(
                                                        [...outerCell(2, 2), { drawing: "d3", shape: "t2" }],
                                                        ["Crewed"],
                                                    ),
                                                },
                                            ],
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
                                alt: "The rocket",
                                width: 200,
                                height: 400,
                                placement: "inline",
                            },
                            {
                                id: "d2",
                                name: "Text Box 2",
                                kind: "shape",
                                width: 100,
                                height: 50.5,
                                placement: "floating",
                                wrap: "square",
                                text: textRead([...body, { drawing: "d2", shape: "t1" }], ["Callout", "two"]),
                            },
                        ],
                    },
                ],
            },
        ],
        version: VERSION,
    });
});

test("tracked changes read as markup, by who and when, each run of like changes once", async () => {
    const ann = { id: "r", author: "Ann", date: "2026-11-06T00:00:00Z" };
    const bo = { id: "s", author: "Bo" };
    const revision = (kind: string, by: object, spans: object[]) => ({
        revision: { revision: { [kind]: by }, spans },
    });
    const changed = {
        paragraph: {
            properties: { props: [] },
            spans: [
                { regular: { text: "Was " } },
                revision("deletion", ann, [{ regular: { text: "late" } }]),
                // Two changes alike, side by side, read as one.
                revision("insertion", ann, [{ regular: { text: "on " } }]),
                revision("insertion", ann, [{ regular: { text: "time" } }]),
                { regular: { text: ". " } },
                // Bo deleted what Ann inserted.
                revision("deletion", bo, [revision("insertion", ann, [{ regular: { text: "Soon" } }])]),
                revision("moveFrom", bo, [{ regular: { text: "A" } }]),
                revision("moveTo", bo, [{ regular: { text: "B" } }]),
            ],
            // Its end inserted: it was split from the paragraph after.
            end: { mark: { properties: { props: [] }, revisions: [{ insertion: ann }] } },
        },
    } as unknown as TextBlock;
    const session = documentSession([[changed, paragraph("Next")]]);
    const [first] = (await callTool(session, "read_text", {})).texts[0]!.blocks;
    const by = 'by="Ann" date="2026-11-06T00:00:00Z"';
    assert.equal(
        textOf(first),
        `Was <del ${by}>late</del><ins ${by}>on time</ins>. <del by="Bo"><ins ${by}>Soon</ins></del>` +
            `<del moved by="Bo">A</del><ins moved by="Bo">B</ins><ins ${by}>¶</ins>`,
    );
    // A quote is the text with its changes made.
    assert.equal(
        readText(session.wordprocessing.model.root.section("section0").story()!).split("\n")[0],
        "Was on time. B",
    );
});

test("a note shows where it's referenced, and its text after its block, which its `at` reads", async () => {
    const reference = (kind: string, note: string) => ({
        noteRef: { kind, note, customMark: false, properties: { props: [] } },
    });
    const session = documentSession(
        [
            [
                paragraph([
                    { regular: { text: "Claim" } },
                    reference("footnote", "n1"),
                    { regular: { text: " and more" } },
                    reference("endnote", "e1"),
                    // A note referenced twice is told once.
                    reference("footnote", "n1"),
                ] as unknown as TextSpan[]),
            ],
        ],
        [],
        [],
        {
            footnotes: { n1: [paragraph([{ noteMark: {} }, { regular: { text: " Source: NASA" } }] as TextSpan[])] },
            endnotes: { e1: [paragraph("See appendix")] },
        },
    );
    const [block] = paragraphsOf((await callTool(session, "read_text", {})).texts[0]!.blocks);
    assert.equal(block!.text, "Claim[^n1] and more[^e1][^n1]");
    // Each note a text read alike: the footnote's mark, which counts, says nothing.
    const footnote = {
        at: [{ footnote: "n1" }],
        blocks: [
            {
                kind: "paragraph",
                start: { offset: 0 },
                end: { offset: 14 },
                text: " Source: NASA",
                source: "udoc:text?story=footnote-n1-story&start=0&end=14",
            },
        ],
    };
    assert.deepEqual(block!.notes, [footnote, textRead([{ endnote: "e1" }], ["See appendix"], "", "endnote-e1-story")]);
    assert.deepEqual(await callTool(session, "read_text", { at: [{ footnote: "n1" }] }), {
        texts: [footnote],
        version: VERSION,
    });
    await assert.rejects(callTool(session, "read_text", { at: [{ endnote: "x" }] }), {
        code: "no_note",
        message: "The document has no endnote with the id x: its reference in a read gives it.",
    });
});

test("a header's and a footer's text is read by its id", async () => {
    const session = documentSession([[paragraph("Body")]], [], [], {
        headers: { h1: [paragraph("Confidential")] },
        footers: { f1: [paragraph("Page")] },
        // The body's label shows on the body's paragraph alone.
        labels: ["1."],
    });
    assert.deepEqual(await callTool(session, "read_text", { at: [{ header: "h1" }] }), {
        texts: [
            {
                at: [{ header: "h1" }],
                blocks: [
                    {
                        kind: "paragraph",
                        start: { offset: 0 },
                        end: { offset: 12 },
                        text: "Confidential",
                        source: "udoc:text?story=header-h1-story&start=0&end=12",
                    },
                ],
            },
        ],
        version: VERSION,
    });
    assert.deepEqual(texts(await callTool(session, "read_text", { at: [{ footer: "f1" }] })), [["f1", ["Page"]]]);
    await assert.rejects(callTool(session, "read_text", { at: [{ header: "x" }] }), {
        code: "no_header",
        message: "The document has no header with the id x: get_structure gives them.",
    });
    await assert.rejects(callTool(session, "read_text", { at: [{ footer: "x" }] }), { code: "no_footer" });
});

test("a list item's label is the one the engine gives its paragraph, a cell's too, in reading order", async () => {
    // Cell 1, 2 is covered by a merge, and the engine reads past it: 1, 1, then 2, 1, then 2, 2.
    const grid = table([
        ["a", "covered"],
        ["b", "c"],
    ]);
    // Each cell's text a story of its own, as the engine's are.
    for (const [r, c] of [
        [0, 0],
        [0, 1],
        [1, 0],
        [1, 1],
    ] as const)
        cellStory(grid, r, c).id = `cell${r}${c}`;
    (grid.rows[0] as { regular: { cells: { regular: object }[] } }).regular.cells[1]!.regular = {
        ...(grid.rows[0] as { regular: { cells: { regular: object }[] } }).regular.cells[1]!.regular,
        horizontal: "merged",
    };
    const session = documentSession(
        [
            [paragraph("Intro"), paragraph("First"), { table: { table: grid } } as unknown as TextBlock],
            [paragraph("After")],
        ],
        [],
        [],
        { labels: [null, "1.", "a)", "b)", null, "2."] },
    );
    const read = await callTool(session, "read_text", {});
    const labels = read.texts.map(({ blocks }) =>
        blocks.map((block) => (block.kind === "paragraph" ? (block.label ?? null) : null)),
    );
    assert.deepEqual(labels, [[null, "1.", null], ["2."]]);
    const label = async (row: number, column: number) =>
        (
            await callTool(session, "read_text", { at: [{ section: "section0" }, { table: "table", row, column }] })
        ).texts[0]!.blocks.flatMap((block) => (block.kind === "paragraph" ? [block.label] : []))[0];
    assert.equal(await label(1, 1), "a)");
    assert.equal(await label(1, 2), undefined);
    assert.equal(await label(2, 1), "b)");
    assert.equal(await label(2, 2), undefined);
});

test("a range reads from the block `start` is in to the one `end` is in, into a later section's body", async () => {
    // `a` runs from 0 to 1, `b` from 2 to 3, `c` from 4 to 5; `d` and `e` from 0 and 2; `f` from 0.
    const session = documentSession([
        ["a", "b", "c"].map((text) => paragraph(text)),
        ["d", "e"].map((text) => paragraph(text)),
        [paragraph("f")],
    ]);
    const read = async (input: object) => texts(await callTool(session, "read_text", input));
    const at = [{ section: "section0" }];
    assert.deepEqual(await read({ at, start: { offset: 3 } }), [
        ["section0", ["b", "c"]],
        ["section1", ["d", "e"]],
        ["section2", ["f"]],
    ]);
    assert.deepEqual(await read({ at: [{ section: "section1" }] }), [
        ["section1", ["d", "e"]],
        ["section2", ["f"]],
    ]);
    // The block `end` is at the start of reads none of it, but for the one the read starts with.
    assert.deepEqual(await read({ at, start: { offset: 2 }, end: { offset: 3 } }), [["section0", ["b"]]]);
    assert.deepEqual(await read({ at, start: { offset: 2 }, end: { offset: 4 } }), [["section0", ["b"]]]);
    assert.deepEqual(await read({ at, start: { offset: 4 }, end: { offset: 4 } }), [["section0", ["c"]]]);
    assert.deepEqual(await read({ at, start: { offset: 3 }, end: { section: "section1", offset: 2 } }), [
        ["section0", ["b", "c"]],
        ["section1", ["d"]],
    ]);
    assert.deepEqual(await read({ at, start: { offset: 4 }, end: { section: "section2", offset: 0 } }), [
        ["section0", ["c"]],
        ["section1", ["d", "e"]],
    ]);
    const refused = async (input: object, code: string, message?: RegExp) =>
        await assert.rejects(callTool(session, "read_text", input), message ? { code, message } : { code });
    await refused(
        { at, start: { offset: 99 } },
        "bad_range",
        /^`start`, 99, isn't in section section0's text, which runs from 0 to 6\./u,
    );
    await refused({ at, end: { offset: 7 } }, "bad_range", /^`end`, 7, isn't in/u);
    await refused({ at, start: { offset: 4 }, end: { offset: 2 } }, "bad_range", /^`start`, 4, is past `end`, 2\./u);
    await refused(
        { at: [{ section: "section1" }], end: { section: "section0", offset: 0 } },
        "bad_range",
        /comes before/u,
    );
    await refused({ at, end: { section: "x", offset: 0 } }, "no_section");
    await refused({ at: [{ section: "x" }] }, "no_section");
    await refused(
        { at: [{ header: "h" }], end: { section: "section1", offset: 0 } },
        "bad_range",
        /only where `at` is a section's body/u,
    );
});

/**
 * A body laid out on four pages: `Intro` from 0 to 5 and the bullet `Item`
 * from 6 to 10 on page 1; `Runs on`, with a text box saying `Note` at 18,
 * from 11 to 19, running on to page 2 at 15; a table at 20, its cell a
 * bullet, and `End` from 21 to 24 on page 2; page 3 blank; and the next
 * section's `Next` on page 4.
 */
function laidOutSession(more: DocumentParts = {}) {
    const grid = table([["c"]]);
    return documentSession(
        [
            [
                paragraph("Intro"),
                paragraph("Item", "ListBullet"),
                paragraph([
                    { regular: { text: "Runs on" } } as TextSpan,
                    drawing("d1", shape("p1", "Text Box 1", { text: ["Note"] }), 100, 50),
                ]),
                { table: { table: grid } } as unknown as TextBlock,
                paragraph("End"),
            ],
            [paragraph("Next")],
        ],
        STYLES,
        [],
        {
            // The model numbers `End`; the layout would show it doubled, as under a tracked change.
            labels: [null, null, null, null, "2.", null],
            pages: [
                [
                    {
                        section: "section0",
                        start: 0,
                        end: 15,
                        lines: [0, 6, 11],
                        labels: { 6: "• " },
                        levels: { 0: 0, 6: 1, 11: 0 },
                    },
                ],
                [
                    {
                        section: "section0",
                        start: 15,
                        end: 25,
                        lines: [15, 21],
                        labels: { 21: "2.2." },
                        transform: { scaleX: 1, skewY: 0, skewX: 0, scaleY: 1, translateX: 72, translateY: 72 },
                        drawings: {
                            18: {
                                transform: { scaleX: 1, skewY: 0, skewX: 0, scaleY: 1, translateX: 10, translateY: 20 },
                                placements: {
                                    p1: [
                                        { x0: 0, y0: 0, x1: 100, y1: 50 },
                                        { scaleX: 1, skewY: 0, skewX: 0, scaleY: 1, translateX: 0, translateY: 0.04 },
                                    ],
                                },
                                texts: { p1: { height: 14, room: 40, labels: [[0, "a."]], lines: { 0: [0, 1] } } },
                            },
                        },
                        tables: { 20: [{ "r0/c0": { height: 0, room: null, labels: [[0, "– "]], levels: { 0: 1 } } }] },
                    },
                ],
                [],
                [{ section: "section1", start: 0, end: 5 }],
            ],
            ...more,
        },
    );
}

test("the body's blocks come with their pages, a list item's level and bullet, its lines, a drawing's place", async () => {
    const session = laidOutSession();
    const read = await callTool(session, "read_text", {});
    const facts = read.texts.flatMap(({ blocks }) =>
        blocks.map((block) =>
            block.kind === "paragraph"
                ? [block.text, block.page, block.endPage, block.level, block.label, block.lines]
                : [block.kind, block.page, block.endPage],
        ),
    );
    assert.deepEqual(facts, [
        ["Intro", 1, undefined, undefined, undefined, undefined],
        ["Item", 1, undefined, 2, "•", undefined],
        // Its lines on both its pages.
        ["Runs on", 1, 2, undefined, undefined, 2],
        ["table", 2, undefined],
        // The model's number, not the layout's.
        ["End", 2, undefined, undefined, "2.", undefined],
        ["Next", 4, undefined, undefined, undefined, undefined],
    ]);
    const [, item, runsOn, grid] = read.texts[0]!.blocks;
    assert.ok(runsOn?.kind === "paragraph" && grid?.kind === "table");
    // A text box stands on its page and says how its text fits, as a slide's shape does.
    const [box] = runsOn.drawings!;
    assert.deepEqual(Object.keys(box!), [
        "id",
        "name",
        "kind",
        "page",
        "x",
        "y",
        "width",
        "height",
        "placement",
        "text",
    ]);
    assert.deepEqual([box!.page, box!.x, box!.y, box!.width, box!.height], [2, 82, 92, 100, 50]);
    const boxText = {
        at: [{ section: "section0" }, { drawing: "d1", shape: "p1" }] as ReadTextPath,
        fit: { height: 14, room: 40 },
        blocks: [{ kind: "paragraph", page: 2, label: "a.", lines: 2, text: "Note" }],
    };
    const brief = ({ at, fit, blocks }: WordTextRead) => ({
        at,
        fit,
        blocks: paragraphsOf(blocks).map(({ kind, page, level, label, lines, text }) => ({
            kind,
            page,
            ...(level ? { level } : {}),
            label,
            lines,
            text,
        })),
    });
    assert.deepEqual(brief(box!.text!), boxText);
    // A cell's text shows on its page, with its level and bullet, as the body's does.
    const cellText = {
        at: [{ section: "section0" }, { table: "table", row: 1, column: 1 }] as ReadTextPath,
        fit: undefined,
        blocks: [{ kind: "paragraph", page: 2, level: 2, label: "–", lines: undefined, text: "c" }],
    };
    assert.deepEqual(brief(grid.cells[0]![0]!), cellText);
    // Each the same read by its own `at`.
    const by = async (at: ReadTextPath) => brief((await callTool(session, "read_text", { at })).texts[0]!);
    assert.deepEqual(await by(cellText.at), cellText);
    assert.deepEqual(await by(boxText.at), boxText);
    // Where a paragraph is, then its pages, its style, and how it shows, as every doc type gives them.
    assert.deepEqual(Object.keys(item!).slice(0, 7), ["kind", "start", "end", "page", "style", "level", "label"]);
});

test("the body is laid out whole, and again as each font it asks for arrives, before it's read", async () => {
    let laid = 0;
    const session = laidOutSession({
        onLayout: () => laid++,
        standIns: [{ family: "Brand Sans", with: "Arial", sameMetrics: false }],
    });
    let orders = 2;
    const settle = async () => orders-- > 0;
    const read = await callTool(session, "read_text", {}, { settle });
    assert.equal(laid, 3);
    assert.deepEqual(read.substitutions, [{ font: "Brand Sans", with: "Arial", sameMetrics: false }]);
    // A header's text isn't laid out, and says nothing of the fonts.
    laid = 0;
    const header = documentSession([[paragraph("a")]], [], [], {
        headers: { h: [paragraph("Title")] },
        onLayout: () => laid++,
        standIns: [{ family: "Brand Sans", with: "Arial", sameMetrics: false }],
    });
    assert.equal((await callTool(header, "read_text", { at: [{ header: "h" }] })).substitutions, undefined);
    assert.equal(laid, 0);
});

test("`pages` reads the body's text on those pages, from the block the first starts in", async () => {
    const session = laidOutSession();
    const read = async (input: object) => texts(await callTool(session, "read_text", input));
    assert.deepEqual(await read({ pages: { from: 1 } }), [["section0", ["Intro", "Item", "Runs on"]]]);
    // A paragraph from the page before, where it runs on.
    assert.deepEqual(await read({ pages: { from: 2 } }), [["section0", ["Runs on", "", "End"]]]);
    assert.deepEqual(await read({ pages: { from: 3 } }), []);
    assert.deepEqual(await read({ pages: { from: 2, to: 4 } }), [
        ["section0", ["Runs on", "", "End"]],
        ["section1", ["Next"]],
    ]);
    const refused = async (input: object, code: string, message?: RegExp) =>
        await assert.rejects(callTool(session, "read_text", input), message ? { code, message } : { code });
    await refused({ pages: { from: 5 } }, "no_page", /^Page 5 isn't in the document, which has 4 pages\./u);
    await refused({ pages: { from: 2, to: 1 } }, "bad_range", /back to 1/u);
    await refused({ pages: { from: 1 }, start: { offset: 0 } }, "bad_range", /in place of `at`, `start` and `end`/u);
});

test("a long document is read short of its size limit, saying where to go on", async () => {
    const long = "x".repeat(25_000);
    const session = documentSession([
        [long, long].map((text) => paragraph(text)),
        [long, "y"].map((text) => paragraph(text)),
    ]);
    const first = await callTool(session, "read_text", {});
    assert.deepEqual(
        first.texts.map(({ at, blocks }) => [at, blocks.length]),
        [[[{ section: "section0" }], 2]],
    );
    assert.deepEqual(first.next, { at: [{ section: "section1" }], start: { offset: 0 } });
    const rest = await callTool(session, "read_text", { ...first.next! });
    assert.deepEqual(texts(rest), [["section1", [long, "y"]]]);
    assert.equal(rest.next, undefined);
    // Always one block, however large.
    const huge = documentSession([[paragraph("y".repeat(70_000)), paragraph("z")]]);
    const alone = await callTool(huge, "read_text", {});
    assert.deepEqual(
        alone.texts.map(({ blocks }) => blocks.length),
        [1],
    );
    assert.deepEqual(alone.next, { at: [{ section: "section0" }], start: { offset: 70_001 } });
    // A read to an end goes on to it, its section named.
    const ended = await callTool(huge, "read_text", { end: { offset: 70_002 } });
    assert.deepEqual(ended.next, {
        at: [{ section: "section0" }],
        start: { offset: 70_001 },
        end: { offset: 70_002, section: "section0" },
    });
});

/** The text of each block of `read`'s, one after another. */
function blockTexts(read: { texts: WordTextRead[] }): string[] {
    return read.texts.flatMap(({ blocks }) => blocks.map(textOf));
}

test("live: the sample document's body is read in order, each block where it is", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const read = await callTool(session, "read_text", {});
        assert.equal(read.next, undefined);
        assert.equal(read.texts.length, 1);
        const [{ at, blocks }] = read.texts as [(typeof read.texts)[number]];
        assert.ok(blocks.length > 50, `${blocks.length} blocks`);
        // Each block starts past the one before.
        for (const [index, block] of blocks.entries()) {
            assert.ok(block.start.offset <= block.end.offset);
            if (index > 0) assert.ok(block.start.offset > blocks[index - 1]!.start.offset);
        }
        const paragraphs = paragraphsOf(blocks);
        const heading = paragraphs.find(({ text }) => text === "1. Executive Summary");
        assert.equal(heading?.style, "heading 1");
        assert.ok(paragraphs.some(({ style }) => style === "List Bullet"));
        const tables = blocks.flatMap((block) => (block.kind === "table" ? [block] : []));
        assert.match(tables[0]?.table ?? "", /\S/);
        const header = tables[0]!.cells[0]!;
        const said = (cell: WordTextRead) => blockTexts({ texts: [cell] }).join("\n");
        assert.deepEqual(header.map(said), ["Mission", "Type", "Key Objectives", "Status"]);
        // Each cell's `at` reads it again.
        for (const cell of header) {
            assert.deepEqual((await callTool(session, "read_text", { at: cell.at })).texts, [cell]);
        }
        // Each cell's text is in a story of its own, where find_text finds it.
        const stories = header.map(
            ({ blocks: [first] }) => first?.kind === "paragraph" && parseSource(first.source)?.story,
        );
        assert.equal(new Set(stories).size, 4, JSON.stringify(stories));
        const found = await callTool(session, "find_text", { query: "Key Objectives" });
        assert.ok(found.matches.some((match) => "source" in match && parseSource(match.source)?.story === stories[2]));
        const pictures = paragraphs.flatMap(({ drawings = [] }) => drawings);
        assert.ok(pictures.length >= 3, `${pictures.length} pictures`);
        for (const { kind, width = 0, height = 0 } of pictures) {
            assert.equal(kind, "picture");
            assert.ok(width > 0 && height > 0);
        }
        // A page break reads as a form feed, not a line's end.
        assert.ok(paragraphs.some(({ text }) => text === "\f"));
        // A read from a block's start is the blocks of the whole from there.
        const from = await callTool(session, "read_text", { at, start: heading!.start });
        assert.deepEqual(from.texts[0]?.blocks, blocks.slice(blocks.indexOf(heading!)));
    });
});

test("live: a heading's part, as get_structure gives it, reads what's under it", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const { headings } = (await callTool(session, "get_structure", {})) as Structure;
        const [summary, next] = headings;
        assert.ok(summary?.part && next?.part, JSON.stringify(headings.slice(0, 2)));
        const part = await callTool(session, "read_text", { ...summary.part });
        const read = blockTexts(part);
        assert.equal(read[0], summary.title);
        // It stops short of the next heading as high.
        assert.ok(!read.includes(next.title), JSON.stringify(read));
        assert.equal(blockTexts(await callTool(session, "read_text", { ...next.part }))[0], next.title);
        // The last heading's part runs to the body's end.
        const last = headings.at(-1)!;
        assert.equal(last.part?.end, undefined);
    });
});

test("live: the body's paragraphs are walked in the engine's reading order, cells and merges too", live, async () => {
    const cases = ["vmerge_rows", "anchor_in_cell", "list_style", "section_break_next_page", "awery_charter_quotation"];
    for (const name of cases) {
        await withSample(`../../../../docmentis-udoc-test-cases/cases/docx/${name}/document.docx`, async (session) => {
            const paragraphs = bodyParagraphs(session);
            assert.ok(paragraphs.length > 0, name);
            for (const [ordinal, paragraph] of paragraphs.entries()) {
                // The engine selects a caret at the paragraph's start, in the text the walk says it's in.
                const selection = session.searchMatchSelection({ start: [ordinal, 0], end: [ordinal, 0] });
                const found = selection && textStepsOf(session, selection);
                assert.ok(found, `${name}: paragraph ${ordinal}`);
                assert.equal(readTextAt(session, found.at).story?.id, paragraph.story, `${name}: paragraph ${ordinal}`);
                assert.equal(found.start.offset, paragraph.offset, `${name}: paragraph ${ordinal}`);
            }
            // The engine names no paragraph of the body past those the walk finds: the next is a header's, or none.
            const after = session.searchMatchSelection({ start: [paragraphs.length, 0], end: [paragraphs.length, 0] });
            const next = after && "wordprocessing" in after ? after.wordprocessing : "none";
            assert.ok(next === "none" || !("sectionText" in next), `${name}: ${JSON.stringify(next)}`);
        });
    }
});

/** A place in a text, as a tool gives it. */
type Pointer = { offset: number; markup?: string | undefined };

/** A docx of the corpus, by its case's name. */
const corpus = (name: string) => `../../../../docmentis-udoc-test-cases/cases/docx/${name}/document.docx`;

/** Every block `session`'s body holds, read to its end, a read at a time. */
async function wholeBody(session: Parameters<typeof callTool>[0]) {
    const blocks = [];
    let from: object = {};
    for (;;) {
        const read = await callTool(session, "read_text", from);
        blocks.push(...read.texts.flatMap((text) => text.blocks));
        if (!read.next) return blocks;
        from = read.next;
    }
}

test("live: a tracked change reads as markup, by who made it and when", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        session.setUserInfo("Ann");
        session.wordprocessing.setTrackRevisions(true);
        const { matches } = search(session, { query: "represents", caseSensitive: true, fuzzy: false, regex: false });
        session.setSelection(0, session.searchMatchSelection(matches[0]!.location)!);
        session.executeOnSelection(0, { wordprocessing: { common: { text: { insertText: { text: "is" } } } } });
        const { texts } = await callTool(session, "read_text", {});
        const changed = paragraphsOf(texts[0]!.blocks).find(({ text }) => text.startsWith("The Artemis program"))!;
        assert.match(
            changed.text,
            /^The Artemis program <del by="Ann" date="[^"]+">represents<\/del><ins by="Ann" date="[^"]+">is<\/ins> NASA's/u,
        );
        // A quote is the text with the change made.
        const story = readTextAt(session, texts[0]!.at).story!;
        assert.ok(readText(story).includes("The Artemis program is NASA's"));
    });
});

test("live: a note's mark shows where it's referenced, and its text after the block", live, async () => {
    await withSample(corpus("footnote_beneath_text"), async (session) => {
        const blocks = await wholeBody(session);
        const noted = paragraphsOf(blocks).filter(({ notes }) => notes);
        assert.ok(noted.length > 0);
        for (const { text, notes } of noted) {
            for (const note of notes!) {
                const [step] = note.at;
                const id = "footnote" in step ? step.footnote : "endnote" in step ? step.endnote : undefined;
                assert.ok(text.includes(`[^${id}]`), text);
                // Its `at` reads it again.
                assert.deepEqual((await callTool(session, "read_text", { at: note.at })).texts, [note]);
            }
        }
    });
});

test("live: a header is read by its id, and find_text gives its path", live, async () => {
    await withSample(corpus("microsoft_consolidated_sla_2025_03"), async (session) => {
        const { sections } = (await callTool(session, "get_structure", {})) as Structure;
        const header = sections.map(({ headers }) => headers?.default).find(Boolean)!;
        const read = blockTexts(await callTool(session, "read_text", { at: [{ header }] }));
        // Its page number is the field's result as last updated.
        assert.match(read[0]!, /^Microsoft Volume Licensing Service Level Agreement .*\t\d+$/u);
        const found = await callTool(session, "find_text", { query: "Volume Licensing Service Level Agreement" });
        const matches = found.matches as { at?: ReadTextPath; start?: Pointer; end?: Pointer; text: string }[];
        const inHeader = matches.filter(({ at }) => at && "header" in at[0]);
        assert.ok(inHeader.length > 0, JSON.stringify(matches.map(({ at }) => at)));
        for (const { at, start, end, text } of inHeader) {
            assert.equal(readText(readTextAt(session, at!).story!).slice(start!.offset, end!.offset), text);
        }
    });
});

test("live: the engine's list numbers land on their paragraphs, the layout's bullets beside", live, async () => {
    await withSample(corpus("ca_business_process_modeling"), async (session) => {
        const labels = session.wordprocessing.paragraphLabels().filter((label) => label !== null);
        const labelled = paragraphsOf(await wholeBody(session)).filter(({ label }) => label);
        // Each number lands, in order, the layout's bullets between them.
        let landed = 0;
        for (const { label } of labelled) if (label === labels[landed]) landed++;
        assert.equal(landed, labels.length);
        assert.ok(labelled.some(({ label }) => label === "•"));
        assert.deepEqual(
            labelled
                .filter(({ label }) => label !== "•")
                .slice(0, 3)
                .map(({ label, text }) => [label, text]),
            [
                ["1.", "Overview"],
                ["1.1", "How to Use this Tool"],
                ["1.2", "Business Process Modeling Defined"],
            ],
        );
    });
});

test("live: each block of the body comes with its page, and `pages` reads the text on them", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const blocks = paragraphsOf(await wholeBody(session));
        const pages = blocks.map(({ page }) => page!);
        // Every block shows on a page, in order, the first on the first.
        assert.ok(pages.every((page, index) => page >= (pages[index - 1] ?? 1)));
        assert.equal(pages[0], 1);
        const on = (text: string) => blocks.find((block) => block.text === text)?.page;
        assert.equal(on("Table of Contents"), 2);
        assert.equal(on("1. Executive Summary"), 3);
        // A paragraph's lines, and a list item's bullet, as laid out.
        assert.ok(blocks.some(({ lines }) => lines !== undefined && lines > 2));
        assert.ok(blocks.filter(({ style }) => style === "List Bullet").every(({ label }) => label === "•"));
        // The picture, centered on its page, 612 points wide.
        const [picture] = blocks.flatMap(({ drawings }) => drawings ?? []);
        assert.equal(picture?.page, 3);
        assert.ok(Math.abs(picture.x! + picture.width! / 2 - 306) < 1, `${picture.x}`);
        const third = await callTool(session, "read_text", { pages: { from: 3 } });
        const read = paragraphsOf(third.texts.flatMap((text) => text.blocks));
        assert.equal(read[0]?.text, "1. Executive Summary");
        assert.ok(read.every(({ page, endPage }) => (endPage ?? page) === 3));
        await assert.rejects(callTool(session, "read_text", { pages: { from: 999 } }), { code: "no_page" });
    });
});
