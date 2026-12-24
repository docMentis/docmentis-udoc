/**
 * A drawing paint's opacity: read through its alpha transforms as the engine
 * resolves them, and set in place of them, leaving the color itself alone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { PaintBlipEffect, PaintColor, PaintFill } from "@docmentis/udoc-wasm";

import { colorOpacity, fillOpacity, fillWithOpacity, specifiedFill, withOpacity } from "../src/opacity.ts";

const accent: PaintColor = { base: { scheme: "accent1" }, transforms: [{ shade: 0.15 }] };

test("a color with no alpha transform is opaque", () => {
    assert.equal(colorOpacity(accent), 1);
});

test("alpha transforms read in order, as the engine applies them", () => {
    const color: PaintColor = {
        base: { scheme: "accent1" },
        transforms: [{ alpha: 0.5 }, { alphaMod: 0.5 }, { alphaOff: 0.1 }],
    };
    assert.ok(Math.abs(colorOpacity(color) - 0.35) < 1e-9);
});

test("opacity keeps within 0 to 1", () => {
    assert.equal(colorOpacity({ base: { scheme: "accent1" }, transforms: [{ alphaOff: 0.5 }] }), 1);
    assert.equal(colorOpacity({ base: { scheme: "accent1" }, transforms: [{ alpha: 0.2 }, { alphaOff: -0.5 }] }), 0);
});

test("setting opacity keeps the color's own transforms", () => {
    assert.deepEqual(withOpacity(accent, 0.5), {
        base: { scheme: "accent1" },
        transforms: [{ shade: 0.15 }, { alpha: 0.5 }],
    });
});

test("setting opacity replaces the alpha transforms a color had", () => {
    const color: PaintColor = { base: { scheme: "accent1" }, transforms: [{ alpha: 0.9 }, { alphaMod: 0.5 }] };
    assert.deepEqual(withOpacity(color, 0.25).transforms, [{ alpha: 0.25 }]);
});

test("opaque states no alpha transform", () => {
    const color: PaintColor = { base: { scheme: "accent1" }, transforms: [{ shade: 0.15 }, { alpha: 0.5 }] };
    assert.deepEqual(withOpacity(color, 1).transforms, [{ shade: 0.15 }]);
});

test("a solid fill has an opacity to read, a gradient none", () => {
    assert.equal(fillOpacity({ solid: withOpacity(accent, 0.75) }), 0.75);
    assert.equal(fillOpacity("none"), null);
    assert.equal(fillOpacity("group"), null);
    assert.equal(fillOpacity({ gradient: {} } as unknown as PaintFill), null);
});

/** A picture fill with `effects` on it. */
const picture = (effects: PaintBlipEffect[]) =>
    ({ blip: { blip: { source: null, effects }, sourceRect: null } }) as unknown as PaintFill;

test("a picture's opacity is set among its other effects", () => {
    const gray: PaintBlipEffect = "grayscale";
    assert.equal(fillOpacity(picture([gray])), 1);
    const faded = fillWithOpacity(picture([gray]), 0.25);
    assert.equal(fillOpacity(faded), 0.25);
    const half = fillWithOpacity(faded, 0.5);
    assert.equal(fillOpacity(half), 0.5);
    assert.deepEqual(fillWithOpacity(half, 1), picture([gray]));
});

test("a fill with no one color is left as it is", () => {
    assert.equal(fillWithOpacity("none", 0.5), "none");
    const gradient = { gradient: {} } as unknown as PaintFill;
    assert.equal(fillWithOpacity(gradient, 0.5), gradient);
});

const red: PaintColor = { base: { sRgb: { r: 255, g: 0, b: 0 } }, transforms: [] };

test("nothing specified is the document's default", () => {
    assert.equal(specifiedFill(null, null, accent), null);
});

test("a color specified paints as it is, opaque", () => {
    assert.deepEqual(specifiedFill(red, null, accent), { solid: red });
});

test("a color and an opacity specified paint together", () => {
    assert.deepEqual(specifiedFill(red, 0.5, accent), {
        solid: { base: { sRgb: { r: 255, g: 0, b: 0 } }, transforms: [{ alpha: 0.5 }] },
    });
});

test("an opacity alone takes the default color", () => {
    assert.deepEqual(specifiedFill(null, 0.25, accent), {
        solid: { base: { scheme: "accent1" }, transforms: [{ shade: 0.15 }, { alpha: 0.25 }] },
    });
});
