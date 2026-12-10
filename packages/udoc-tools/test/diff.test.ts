/**
 * What a rewrite compares: a text's tokens, a word, a character of a script
 * written without spaces, or any other one character; and the changes
 * between two texts' tokens, the most tokens kept, two changes only spaces
 * and punctuation part made one.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { changesBetween, tokensOf } from "../src/diff.ts";

/** `text`'s tokens, as written. */
function tokens(text: string): string[] {
    return tokensOf(text).map((token) => token.text);
}

/** The changes between `old` and `next`, each as the old tokens it changes and the new ones in their place. */
function changes(old: string, next: string): [string, string][] {
    const [a, b] = [tokens(old), tokens(next)];
    return changesBetween(a, b).map(({ from, to, nextFrom, nextTo }) => [
        a.slice(from, to).join(""),
        b.slice(nextFrom, nextTo).join(""),
    ]);
}

test("a token is a word, a character of a script written without spaces, or any other one character", () => {
    assert.deepEqual(tokens("Q3's café, 2.5\n日本語 ไทย"), [
        "Q3",
        "'",
        "s",
        " ",
        "café",
        ",",
        " ",
        "2",
        ".",
        "5",
        "\n",
        "日",
        "本",
        "語",
        " ",
        "ไ",
        "ท",
        "ย",
    ]);
    // They run through the text end to end.
    const text = "a  b—c";
    assert.equal(
        tokensOf(text)
            .map(({ start, end }) => text.slice(start, end))
            .join(""),
        text,
    );
});

test("a change is the words a text doesn't keep, and what's written in their place", () => {
    assert.deepEqual(changes("the quick brown fox", "the slow brown fox"), [["quick", "slow"]]);
    assert.deepEqual(changes("the brown fox", "the quick brown fox"), [["", "quick "]]);
    assert.deepEqual(changes("the quick brown fox", "the fox"), [["quick brown ", ""]]);
    assert.deepEqual(changes("same words", "same words"), []);
    // A word between two changes keeps them two.
    assert.deepEqual(changes("one two three", "uno two tres"), [
        ["one", "uno"],
        ["three", "tres"],
    ]);
});

test("two changes only spaces and punctuation part are one", () => {
    assert.deepEqual(changes("red, green", "blue, yellow"), [["red, green", "blue, yellow"]]);
    assert.deepEqual(changes("Alpha\nBeta", "One\nTwo"), [["Alpha\nBeta", "One\nTwo"]]);
});

test("a script written without spaces is compared a character at a time", () => {
    assert.deepEqual(changes("我喜欢猫", "我喜欢狗"), [["猫", "狗"]]);
});
