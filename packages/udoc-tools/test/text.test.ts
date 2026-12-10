/**
 * Reading a story's text as the engine counts it: one entry per offset, so a
 * selection's offsets index it; and, live, a selection's text checked against
 * what the engine copies of it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { TextBlock, TextSelection, TextSpan, UDocSelection } from "@docmentis/udoc-wasm";

import { shapesOf } from "../src/shapes.ts";
import {
    bodyStory,
    commentedText,
    drawingsIn,
    flowOf,
    occurrences,
    paragraphText,
    readText,
    selectedText,
    storyText,
    storyUnits,
} from "../src/text.ts";
import { live, withSample } from "./live.ts";
import { paragraph, story } from "./model.ts";

/** A range from `anchor` to `focus`. */
function range(anchor: number, focus: number): TextSelection {
    return { range: { story: "story", anchor: { offset: anchor }, focus: { offset: focus } } };
}

test("each offset is a character, a paragraph's end, a break, a tab, or what the engine counts one", () => {
    const spans = [
        { regular: { text: "Slide " } },
        { simpleField: { result: "3" } },
        { tab: {} },
        { revision: { revision: { insertion: {} }, spans: [{ regular: { text: "new" } }] } },
        { break: {} },
        { bookmarkStart: {} },
        { simpleField: {} },
        { binding: { choice: { options: [{ spans: [{ regular: { text: "a" } }] }], otherwise: { spans: [] } } } },
    ] as unknown as TextSpan[];
    assert.deepEqual(storyUnits(story("Q3", spans)), [
        ..."Q3\n",
        ..."Slide ",
        "3",
        "\t",
        ..."new",
        "\n",
        "",
        "",
        "a",
        "\n",
    ]);
    const unmarked = story("no end");
    assert.ok("paragraph" in unmarked.blocks[0]!);
    unmarked.blocks[0].paragraph.end = "none";
    assert.equal(storyText(unmarked), "no end");
});

test("a selection's text is what's between its ends, either way round, and nothing for a caret", () => {
    // 😀 is one offset, as the engine counts codepoints.
    const twoParagraphs = story("Q3 😀 Results", "beat plan");
    assert.equal(selectedText(twoParagraphs, range(3, 4)), "😀");
    assert.equal(selectedText(twoParagraphs, range(17, 5)), "Results\nbeat");
    assert.equal(selectedText(twoParagraphs, range(2, 2)), "");
    // The story's last paragraph's end isn't copied.
    assert.equal(selectedText(twoParagraphs, range(13, 23)), "beat plan");
    assert.equal(
        selectedText(twoParagraphs, { table: { story: "story", offset: 0, table: {} } } as unknown as TextSelection),
        "",
    );
});

test("text is found where it occurs, a paragraph's end a line's, as the offsets it runs between", () => {
    // 😀 is one offset; a comment's marks are one each, and read as nothing.
    const spans = [
        { regular: { text: "a " } },
        { commentRangeStart: { comment: "c1" } },
        { regular: { text: "😀 b" } },
        { commentRangeEnd: { comment: "c1" } },
        { simpleField: { result: "12" } },
    ] as unknown as TextSpan[];
    const marked = story(spans, "b a");
    assert.deepEqual(occurrences(marked, "b"), [
        { start: 5, end: 6 },
        { start: 9, end: 10 },
    ]);
    // Across a mark, a field read whole, a paragraph's end.
    assert.deepEqual(occurrences(marked, "a 😀"), [{ start: 0, end: 4 }]);
    assert.deepEqual(occurrences(marked, "2\nb"), [{ start: 7, end: 10 }]);
    // As written, none overlapping.
    assert.deepEqual(occurrences(story("aaa"), "aa"), [{ start: 0, end: 2 }]);
    assert.deepEqual(occurrences(marked, "B"), []);
    assert.equal(commentedText(marked, "c1"), "😀 b");
    assert.equal(commentedText(marked, "c2"), undefined);
});

test("a document reads with its tracked changes made, a page break as a form feed, unlike the engine's count", () => {
    const spans = [
        { regular: { text: "was " } },
        {
            revision: {
                revision: { deletion: {} },
                spans: [{ regular: { text: "old" } }, { drawing: { id: "gone" } }],
            },
        },
        { revision: { revision: { insertion: {} }, spans: [{ regular: { text: "new" } }] } },
        { revision: { revision: { moveFrom: {} }, spans: [{ regular: { text: "moved" } }] } },
        { break: { kind: "page" } },
        { break: { kind: "line" } },
        { control: { spans: [{ drawing: { id: "kept" } }] } },
    ] as unknown as TextSpan[];
    const changed = story(spans, "end");
    assert.equal(storyText(changed), "was oldnewmoved\n\n\nend");
    assert.equal(readText(changed), "was new\f\n\nend");
    const [first] = changed.blocks;
    assert.ok(first && "paragraph" in first);
    assert.equal(paragraphText(first.paragraph), "was new\f\n");
    assert.deepEqual(
        drawingsIn(first.paragraph.spans).map(({ id }) => id),
        ["kept"],
    );
});

test("a story's flow is its paragraphs and tables in reading order, those in what holds blocks too", () => {
    const blocks = [
        paragraph("a"),
        { control: { control: { id: "control" }, blocks: [{ table: { table: {} } }] } },
        { customXml: { customXml: { id: "xml" }, blocks: [paragraph("b")] } },
        { binding: { repeat: { binding: { id: "repeat" }, blocks: [paragraph("c")] } } },
        {
            binding: {
                choice: {
                    options: [{ binding: { id: "option" }, blocks: [paragraph("d")] }],
                    otherwise: { binding: { id: "otherwise" }, blocks: [paragraph("e")] },
                },
            },
        },
        { binding: { condition: { binding: { id: "condition" }, blocks: [paragraph("f")] } } },
    ] as unknown as TextBlock[];
    assert.deepEqual(
        [...flowOf(blocks)].map((block) => ("table" in block ? "table" : paragraphText(block.paragraph))),
        ["a", "table", "b", "c", "d", "e", "f"],
    );
});

test("live: the text a selection selects is the text the engine copies of it", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const { model } = session.presentation;
        let compared = 0;
        for (const slide of model.root.slideIds()) {
            for (const container of [{ slide }, { notes: slide }]) {
                const tree = model.shapeTree(container).dump();
                for (const { id, textBody } of tree ? shapesOf(tree) : []) {
                    const story = bodyStory(textBody);
                    if (!story) continue;
                    const length = storyUnits(story).length;
                    // The whole story, and a range inside it.
                    for (const [anchor, focus] of [
                        [0, length],
                        [1, Math.max(1, length - 2)],
                    ] as const) {
                        const text: TextSelection = {
                            range: { story: story.id, anchor: { offset: anchor }, focus: { offset: focus } },
                        };
                        session.setSelection(0, {
                            presentation: { shapes: { container, selection: { shapeText: [id, text] } } },
                        } as UDocSelection);
                        const copied = session.copy();
                        // The engine copies a line break as U+000B, which reads as a line's end.
                        const engine = copied ? session.plainText(copied).replaceAll("\u000b", "\n") : "";
                        assert.equal(selectedText(story, text), engine, `${id} ${anchor}..${focus}`);
                        compared++;
                    }
                }
            }
        }
        assert.ok(compared > 100, `compared ${compared}`);
    });
});
