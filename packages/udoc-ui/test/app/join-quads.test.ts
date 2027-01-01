/** A search match's quads, joined into the shapes it is drawn in. */
import assert from "node:assert/strict";
import { test } from "node:test";

import { joinQuads } from "../../src/app/components/quads.ts";

type Corners = Parameters<typeof joinQuads>[0][number];

/** A quad over text from `left` to `right`, 12 tall. */
const quad = (left: number, right: number, top = 100, bottom = top + 12): Corners => [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
];
const corners = (shape: { x: number; y: number }[]) => shape.map(({ x, y }) => `${x},${y}`).join(" ");

test("a match in one piece is its quad", () => {
    assert.deepEqual(joinQuads([quad(10, 50)]), [quad(10, 50)]);
    assert.deepEqual(joinQuads([]), []);
});

test("a word a PDF draws in two goes is one shape, with no line between them", () => {
    const [shape, ...rest] = joinQuads([quad(10, 28), quad(28.2, 50)]);
    assert.equal(rest.length, 0);
    assert.equal(corners(shape!), "10,100 28,100 28.2,100 50,100 50,112 28.2,112 28,112 10,112");
});

test("so are words with a space between them, and letters of two heights", () => {
    assert.equal(joinQuads([quad(10, 28), quad(32, 50), quad(53, 70)]).length, 1);
    const [shape] = joinQuads([quad(10, 28), quad(28, 50, 98, 113)]);
    assert.equal(corners(shape!), "10,100 28,100 28,98 50,98 50,113 28,113 28,112 10,112");
});

test("text read from right to left joins too", () => {
    const [shape, ...rest] = joinQuads([quad(60, 80), quad(40, 60), quad(20, 38)]);
    assert.equal(rest.length, 0);
    assert.equal(
        corners(shape!),
        "20,100 38,100 40,100 60,100 60,100 80,100 80,112 60,112 60,112 40,112 38,112 20,112",
    );
});

test("narrow letters read from right to left join at the ends that meet", () => {
    const [shape, ...rest] = joinQuads([quad(60, 62.5), quad(57.5, 60), quad(50, 57.5)]);
    assert.equal(rest.length, 0);
    assert.deepEqual(
        [...new Set(corners(shape!).split(" "))],
        ["50,100", "57.5,100", "60,100", "62.5,100", "62.5,112", "60,112", "57.5,112", "50,112"],
    );
});

test("a piece with no width or height does no harm", () => {
    assert.equal(joinQuads([quad(10, 28), quad(28, 28), quad(28, 50)]).length, 1);
    assert.equal(joinQuads([quad(10, 28, 100, 100), quad(40, 50, 100, 100)]).length, 2);
});

test("text turned on its side joins along its own line", () => {
    const turned = (from: number, to: number) => quad(from, to).map(({ x, y }) => ({ x: -y, y: x })) as Corners;
    assert.equal(joinQuads([turned(10, 28), turned(28, 50)]).length, 1);
});

test("a match that goes on in the next line, or across a gap, is two", () => {
    assert.equal(joinQuads([quad(300, 340), quad(20, 60, 114)]).length, 2);
    assert.equal(joinQuads([quad(10, 28), quad(40, 60)]).length, 2);
    // One line right under the other, no wider than it is.
    assert.equal(joinQuads([quad(10, 28), quad(10, 28, 112)]).length, 2);
});
