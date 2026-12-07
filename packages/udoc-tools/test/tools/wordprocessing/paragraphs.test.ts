/**
 * The tools adding and deleting a Word document's paragraphs: `add_paragraphs`
 * after a paragraph or before it, or after a section's last, each in the
 * style given or the default, the one taking the end of the paragraph it goes
 * next to restyled, next to a table beside the paragraph on that side of it;
 * `delete_paragraphs` deleting the blocks a range touches whole, a section
 * keeping its last paragraph; and, live, paragraphs of the demo's sample
 * document added and deleted, each keeping its style, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ParagraphStyleSummary, TextBlock, UDocCommand } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { documentSession, executing, table } from "../../model.ts";

const STYLES = [
    { id: "Normal", name: "Normal", default: true, inGallery: true },
    { id: "Heading1", name: "heading 1", default: false, inGallery: true },
    { id: "ListBullet", name: "List Bullet", default: false, inGallery: false },
] as ParagraphStyleSummary[];

const MARK = { mark: { properties: { props: [] } } };

/** A paragraph of `text` in style `style`. */
function para(text: string, style?: string): TextBlock {
    return {
        paragraph: {
            properties: { props: style ? [{ styleRef: style }] : [] },
            end: MARK,
            spans: text ? [{ regular: { properties: { props: [] }, text } }] : [],
        },
    } as unknown as TextBlock;
}

const TABLE = { table: { table: table([["A"]]) } } as unknown as TextBlock;

/**
 * A stand-in Word document, which executes nothing, its section `section0`
 * holding `blocks`: by default `Title`, from 0 to 5, in heading 1; `Body`,
 * from 6 to 10; a table at 11; and `End`, from 12 to 15.
 */
function document(blocks: TextBlock[] = [para("Title", "Heading1"), para("Body"), TABLE, para("End")]) {
    return executing(documentSession([blocks], STYLES));
}

/** The text commands each of `commands` runs on section `section0`'s text. */
function edits(commands: UDocCommand[]): unknown[] {
    return commands.map((command) => {
        const { story, command: edit } = (
            command as { wordprocessing: { editSectionText: { story: string; command: unknown } } }
        ).wordprocessing.editSectionText;
        assert.equal(story, "section0-story");
        return edit;
    });
}

/** A paragraph added: `text` in style `style`. */
function added(text: string, style: string): TextBlock {
    return {
        paragraph: {
            properties: { props: [{ styleRef: style }] },
            end: MARK,
            spans: text ? [{ regular: { properties: { props: [] }, text } }] : [],
        },
    } as unknown as TextBlock;
}

/** The paragraph a fragment keeps the end of the paragraph it goes next to with: `style`'s, and empty. */
function kept(style?: string): TextBlock {
    return { paragraph: { properties: { props: style ? [{ styleRef: style }] : [] }, end: MARK, spans: [] } } as never;
}

test("paragraphs are added after one, each in its style, the last taking its end restyled", async () => {
    const { session, commands, steps } = document();
    const result = await callTool(session, "add_paragraphs", {
        section: "section0",
        start: { offset: 6 },
        end: { offset: 10 },
        quote: "Body",
        paragraphs: [{ text: "New" }, { text: "Item a\r\nItem b", style: "list bullet" }],
    });
    // After `Body`'s end, at 10: `New` from 11, `Item a` from 15 and `Item b` from 22.
    assert.deepEqual(result, {
        paragraphs: [
            { start: { offset: 11 }, end: { offset: 14 } },
            { start: { offset: 15 }, end: { offset: 21 } },
            { start: { offset: 22 }, end: { offset: 28 } },
        ],
    });
    assert.deepEqual(edits(commands), [
        {
            replaceText: {
                range: { start: { offset: 10 }, end: { offset: 10 } },
                fragment: {
                    blocks: [
                        kept(),
                        added("New", "Normal"),
                        added("Item a", "ListBullet"),
                        added("Item b", "ListBullet"),
                    ],
                },
            },
        },
        // `Body` has no properties of its own to clear.
        { applyParagraphStyle: { range: { start: 22, end: 28 }, style: "ListBullet" } },
    ]);
    assert.equal(steps.length, 1);
});

test("paragraphs are added before one, the first taking its place restyled; and after the last by default", async () => {
    const { session, commands } = document();
    const before = await callTool(session, "add_paragraphs", {
        section: "section0",
        quote: "Title",
        before: true,
        paragraphs: [{ text: "Pre" }],
    });
    assert.deepEqual(before, { paragraphs: [{ start: { offset: 0 }, end: { offset: 3 } }] });
    const last = await callTool(session, "add_paragraphs", { section: "section0", paragraphs: [{ text: "" }] });
    assert.deepEqual(last, { paragraphs: [{ start: { offset: 16 }, end: { offset: 16 } }] });
    assert.deepEqual(edits(commands), [
        {
            replaceText: {
                range: { start: { offset: 0 }, end: { offset: 0 } },
                fragment: { blocks: [added("Pre", "Normal"), kept("Heading1")] },
            },
        },
        // It took the heading's own properties, which go before its style is set.
        { clearParagraphProperties: { range: { start: 0, end: 3 }, keys: ["styleRef"] } },
        { applyParagraphStyle: { range: { start: 0, end: 3 }, style: "Normal" } },
        {
            replaceText: {
                range: { start: { offset: 15 }, end: { offset: 15 } },
                fragment: { blocks: [kept(), added("", "Normal")] },
            },
        },
        { applyParagraphStyle: { range: { start: 16, end: 16 }, style: "Normal" } },
    ]);
});

test("next to a table, paragraphs go next to the paragraph on that side of it, if there's one", async () => {
    const { session, commands } = document();
    const table = { section: "section0", start: { offset: 11 }, end: { offset: 12 } };
    // After the table is before `End`; before it, after `Body`.
    await callTool(session, "add_paragraphs", { ...table, paragraphs: [{ text: "After" }] });
    await callTool(session, "add_paragraphs", { ...table, before: true, paragraphs: [{ text: "Before" }] });
    const ranges = edits(commands).flatMap((edit) =>
        "replaceText" in (edit as object) ? [(edit as { replaceText: { range: unknown } }).replaceText.range] : [],
    );
    assert.deepEqual(ranges, [
        { start: { offset: 12 }, end: { offset: 12 } },
        { start: { offset: 10 }, end: { offset: 10 } },
    ]);
    const first = document([TABLE, para("End")]);
    await assert.rejects(
        callTool(first.session, "add_paragraphs", { section: "section0", before: true, paragraphs: [{ text: "x" }] }),
        (error: unknown) => error instanceof ToolError && error.code === "no_paragraph",
    );
    await assert.rejects(
        callTool(session, "add_paragraphs", { section: "section0", paragraphs: [{ text: "x", style: "Title" }] }),
        (error: unknown) => error instanceof ToolError && error.code === "no_style",
    );
    assert.equal(first.commands.length, 0);
});

test("the paragraphs and tables a range touches are deleted whole, a section keeping its last paragraph", async () => {
    const deleting = async (given: object, blocks?: TextBlock[]) => {
        const { session, commands } = document(blocks);
        const { deleted } = await callTool(session, "delete_paragraphs", { section: "section0", ...given });
        return [
            deleted,
            edits(commands).map((edit) => (edit as { replaceText: { range: unknown } }).replaceText.range),
        ];
    };
    const range = (start: number, end: number) => ({ start: { offset: start }, end: { offset: end } });
    // `Body`, by its range: through its end, which `End` starts after.
    assert.deepEqual(await deleting(range(6, 10)), [1, [range(6, 11)]]);
    // `Body` and the table, given as read_document gives them, but not `End`, which starts where the table ends.
    assert.deepEqual(await deleting(range(6, 12)), [2, [range(6, 12)]]);
    // A word in `Title`, by its quote.
    assert.deepEqual(await deleting({ quote: "itl" }), [1, [range(0, 6)]]);
    // `End`, the last, after a table: its text is emptied.
    assert.deepEqual(await deleting({ quote: "End" }), [1, [range(12, 15)]]);
    // `B`, the last, after a paragraph: the end before it goes instead.
    assert.deepEqual(await deleting({ quote: "B" }, [para("A"), para("B")]), [1, [range(1, 3)]]);
    // All of them: the last's text is emptied.
    assert.deepEqual(await deleting(range(0, 15)), [4, [range(0, 15)]]);
    // An empty paragraph, by its range.
    assert.deepEqual(await deleting(range(2, 2), [para("A"), para(""), para("B")]), [1, [range(2, 3)]]);
    const { session } = document();
    await assert.rejects(callTool(session, "delete_paragraphs", { section: "section0" }), {
        code: "invalidRequest",
    });
});

test(
    "live: paragraphs added after a heading and before it keep their styles, one deleted, then undone",
    live,
    async () => {
        await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
            const read = async () => (await callTool(session, "read_document", {})).sections[0]!;
            const was = await read();
            const { section } = was;
            const at = (text: string) => was.blocks.findIndex((block) => block.text === text);
            const heading = was.blocks[at("2.1 Background")]!;
            assert.equal(heading.style, "heading 2");
            const after = await callTool(session, "add_paragraphs", {
                section,
                start: heading.start,
                end: heading.end,
                quote: heading.text!,
                paragraphs: [{ text: "First new." }, { text: "A bullet", style: "List Bullet" }],
            });
            await callTool(session, "add_paragraphs", {
                section,
                start: heading.start,
                end: heading.end,
                quote: heading.text!,
                before: true,
                paragraphs: [{ text: "Before heading", style: "heading 3" }],
            });
            const now = await read();
            const index = now.blocks.findIndex((block) => block.text === "2.1 Background");
            assert.deepEqual(
                now.blocks.slice(index - 1, index + 3).map(({ text, style }) => [text, style]),
                [
                    ["Before heading", "heading 3"],
                    ["2.1 Background", "heading 2"],
                    ["First new.", undefined],
                    ["A bullet", "List Bullet"],
                ],
            );
            // Where it said the first added is, before the one added before them moved it.
            const first = after.paragraphs[0]!;
            const moved = now.blocks[index + 1]!;
            assert.equal(moved.start.offset - first.start.offset, "Before heading".length + 1);

            const { deleted } = await callTool(session, "delete_paragraphs", {
                section,
                start: moved.start,
                end: moved.end,
                quote: "First new.",
            });
            assert.equal(deleted, 1);
            const less = await read();
            assert.equal(less.blocks.length, was.blocks.length + 2);
            assert.deepEqual(
                less.blocks.slice(index, index + 2).map(({ text, style }) => [text, style]),
                [
                    ["2.1 Background", "heading 2"],
                    ["A bullet", "List Bullet"],
                ],
            );

            for (let i = 0; i < 3; i++) await callTool(session, "undo", {});
            assert.deepEqual(await read(), was);
        });
    },
);
