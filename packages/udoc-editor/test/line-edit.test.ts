/**
 * A change to a line: what it states replaces what the line has, and the rest is
 * carried, so changing a line's weight doesn't change its color.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { LineStyle, PaintFill, PaintLine } from "@docmentis/udoc-wasm";

import {
    changedDrawingEnd,
    changedDrawingLine,
    changedPortableLine,
    endingOfDrawing,
    lineDashOfDrawing,
    lineDashOfPortable,
} from "../src/line-edit.ts";
import { joinOf, linePicture } from "../src/line-picture.ts";

const accent: PaintFill = { solid: { base: { scheme: "accent1" }, transforms: [{ shade: 0.15 }] } };
const fallback = {
    fill: { solid: { base: { sRgb: { r: 0, g: 0, b: 0 } }, transforms: [] } } as PaintFill,
    weight: 1,
    dash: "solid" as const,
};
const line: PaintLine = {
    width: 2,
    cap: "round",
    compound: null,
    align: null,
    fill: accent,
    dash: { preset: "dash" },
    join: "round",
    headEnd: null,
    tailEnd: { kind: "triangle", width: null, length: null },
};

test("a new weight keeps a line's color, dash and arrowhead", () => {
    const changed = changedDrawingLine(line, { width: 6 }, fallback);
    assert.deepEqual(changed, { ...line, width: 6 });
});

test("a new dash keeps a line's color and weight", () => {
    const changed = changedDrawingLine(line, { dash: { preset: "dot" } }, fallback);
    assert.deepEqual(changed, { ...line, dash: { preset: "dot" } });
});

test("a new color keeps a line's weight and dash", () => {
    const red: PaintFill = { solid: { base: { sRgb: { r: 255, g: 0, b: 0 } }, transforms: [] } };
    assert.deepEqual(changedDrawingLine(line, { fill: red }, fallback), { ...line, fill: red });
});

test("no line takes what the panel last set, and the change", () => {
    const changed = changedDrawingLine(null, { width: 3 }, fallback);
    assert.equal(changed.width, 3);
    assert.deepEqual(changed.fill, fallback.fill);
    assert.deepEqual(changed.dash, { preset: "solid" });
});

test("a line painting nothing is turned on in the panel's color", () => {
    const changed = changedDrawingLine({ ...line, fill: "none" }, { width: 3 }, fallback);
    assert.deepEqual(changed.fill, fallback.fill);
});

test("a line with no paint of its own keeps taking it from its style", () => {
    const changed = changedDrawingLine({ ...line, fill: null }, { width: 3 }, fallback);
    assert.equal(changed.fill, null);
});

test("a new arrowhead keeps the size of the one it replaces, and the line", () => {
    const headEnd = changedDrawingEnd({ kind: "stealth", width: "large", length: "small" }, "circle");
    assert.deepEqual(headEnd, { kind: "oval", width: "large", length: "small" });
    assert.deepEqual(changedDrawingLine(line, { headEnd }, fallback), { ...line, headEnd });
});

test("a drawing line's end reads as one the panel offers", () => {
    assert.equal(endingOfDrawing(null), "none");
    assert.equal(endingOfDrawing(line.tailEnd), "closedArrow");
    assert.equal(endingOfDrawing({ kind: "stealth", width: null, length: null }), null);
});

test("a line's picture stops its bands at the arrowhead they meet", () => {
    const picture = linePicture({ width: 2, compound: "double", tailEnd: line.tailEnd }, 100, 20);
    // The 6pt head covers the last of both bands, 1pt in from the edge.
    assert.deepEqual(
        [...picture.matchAll(/H(\d+)/g)].map((match) => match[1]),
        ["93", "93"],
    );
    assert.match(picture, /fill="currentColor" d="M99 10L93 7L93 13Z"/);
});

test("a line that names no join turns round corners", () => {
    assert.equal(joinOf({}), "round");
    assert.equal(joinOf({ join: null }), "round");
    assert.equal(joinOf({ join: "bevel" }), "bevel");
    assert.equal(joinOf({ join: { miter: { limit: 8 } } }), "miter");
});

test("a closed line's picture has no arrowheads", () => {
    assert.doesNotMatch(linePicture({ width: 2, tailEnd: line.tailEnd }, 100, 20, true), /fill="currentColor"/);
});

test("a drawing dash reads as one the panel offers", () => {
    assert.equal(lineDashOfDrawing(null), "solid");
    assert.equal(lineDashOfDrawing({ preset: "dot" }), "dot");
    assert.equal(lineDashOfDrawing({ preset: "largeDash" }), null);
    assert.equal(lineDashOfDrawing({ custom: [] }), null);
});

const pdfLine: LineStyle = {
    width: 2,
    lineCap: "butt",
    lineJoin: "bevel",
    miterLimit: 4,
    dashArray: [6, 6],
    dashOffset: 1,
};

test("a new weight on a PDF line scales its dashes and keeps the rest", () => {
    assert.deepEqual(changedPortableLine(pdfLine, { weight: 4 }, fallback), {
        ...pdfLine,
        width: 4,
        dashArray: [12, 12],
    });
});

test("a solid PDF line stays solid at a new weight", () => {
    const solid = { ...pdfLine, dashArray: null };
    assert.equal(changedPortableLine(solid, { weight: 4 }, fallback).dashArray, null);
});

test("a new dash on a PDF line sets its array at its weight, keeping its joins", () => {
    assert.deepEqual(changedPortableLine(pdfLine, { dash: "dot" }, fallback), {
        ...pdfLine,
        lineCap: "round",
        dashArray: [2, 4],
    });
});

test("a PDF side with no line takes what the panel last set", () => {
    const changed = changedPortableLine(null, { weight: 3 }, fallback);
    assert.equal(changed.width, 3);
    assert.equal(changed.dashArray, null);
});

test("a PDF dash reads as one the panel offers, at the line's weight", () => {
    assert.equal(lineDashOfPortable({ ...pdfLine, dashArray: null }), "solid");
    assert.equal(lineDashOfPortable(pdfLine), "dash");
    assert.equal(lineDashOfPortable({ ...pdfLine, dashArray: [2, 4] }), "dot");
    assert.equal(lineDashOfPortable({ ...pdfLine, dashArray: [6, 4, 2, 4] }), "dashDot");
    assert.equal(lineDashOfPortable({ ...pdfLine, dashArray: [5, 1] }), null);
});
