/**
 * Reading a story's text as the engine counts it: one entry per offset, so a
 * selection's offsets index it; read as a reader reads it, on one line, and
 * its words counted as Word counts them.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { TextSelection, TextSpan, UDocSelection } from "@docmentis/udoc-wasm";

import { shapesOf } from "../src/shapes.ts";
import { countWords, oneLine, selectedText, storyText, storyUnits } from "../src/text.ts";
import { live, withSample } from "./live.ts";
import { story } from "./model.ts";

/** A range from `anchor` to `focus`. */
function range(anchor: number, focus: number): TextSelection {
    return { range: { story: "story", anchor: { offset: anchor }, focus: { offset: focus } } };
}

test("each offset is a character, a paragraph's end, a break, a tab, or what the engine counts one", () => {
    const spans = [
        { regular: { text: "Slide " } },
        { simpleField: { result: "3" } },
        { tab: {} },
        { revision: { spans: [{ regular: { text: "new" } }] } },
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

test("text on one line is its words between single spaces", () => {
    assert.equal(oneLine("Q3\nResults \u000b 2026 "), "Q3 Results 2026");
    assert.equal(oneLine(" \n "), "");
});

test("words are the runs between spaces, and each ideograph", () => {
    assert.equal(countWords("Revenue grew 12%,\nbeating plan."), 5);
    assert.equal(countWords(""), 0);
    // Four ideographs and one Latin run.
    assert.equal(countWords("季度收入 Q3"), 5);
    // Kana counts as a word per character too.
    assert.equal(countWords("こんにちは"), 5);
});

test("live: the text a selection selects is the text the engine copies of it", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const { model } = session.presentation;
        let compared = 0;
        for (const slide of model.root.slideIds()) {
            for (const container of [{ slide }, { notes: slide }]) {
                const tree = model.shapeTree(container).dump();
                for (const { id, textBody } of tree ? shapesOf(tree) : []) {
                    if (!textBody) continue;
                    const { story } = textBody;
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
