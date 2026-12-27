import { test } from "node:test";
import assert from "node:assert/strict";
import type { PaintEffectList } from "@docmentis/udoc-wasm";
import {
    effectChoice,
    effectChoices,
    REFLECTION,
    resizedShadow,
    SHADOW,
    shadowOf,
    withEffect,
    withShadow,
} from "../src/effects-edit.ts";

const NONE: PaintEffectList = {
    blur: null,
    fillOverlay: null,
    glow: null,
    innerShadow: null,
    outerShadow: null,
    presetShadow: null,
    reflection: null,
    softEdge: null,
};
const INNER = { blurRadius: 2, distance: 1, direction: 90, color: SHADOW.color };
const PRESET = { preset: 3, distance: 5, direction: 45, color: SHADOW.color };
const ACCENT = SHADOW.color;

test("picking a shadow's kind leaves it as the one shadow, and the other effects as they are", () => {
    const old = { ...NONE, softEdge: 5, presetShadow: PRESET };
    assert.equal(effectChoice("shadow", old), "preset", "neither outer nor inner");
    const outer = withEffect(old, "shadow", "outer", ACCENT);
    assert.deepEqual(outer, { ...NONE, softEdge: 5, outerShadow: SHADOW });
    const inner = withEffect(outer, "shadow", "inner", ACCENT);
    assert.deepEqual(inner, {
        ...NONE,
        softEdge: 5,
        innerShadow: { blurRadius: 4, distance: 3, direction: 45, color: SHADOW.color },
    });
    assert.deepEqual(withEffect(inner, "shadow", "none", ACCENT), { ...NONE, softEdge: 5 });
});

test("a change to the shadow shown keeps the one beside it", () => {
    const both = { ...NONE, outerShadow: SHADOW, innerShadow: INNER };
    assert.equal(effectChoice("shadow", both), "outer");
    const blurred = { ...SHADOW, blurRadius: 9 };
    assert.deepEqual(withShadow(both, blurred), { ...both, outerShadow: blurred });
    const inside = { ...NONE, innerShadow: INNER };
    assert.deepEqual(withShadow(inside, { ...shadowOf(inside)!, blurRadius: 9 }), {
        ...NONE,
        innerShadow: { ...INNER, blurRadius: 9 },
    });
});

test("a shadow is resized in its own proportion", () => {
    const flat = { ...SHADOW, scaleX: 1, scaleY: -0.5 };
    assert.deepEqual(resizedShadow(flat, 1.2), { ...flat, scaleX: 1.2, scaleY: -0.6 });
    assert.deepEqual(resizedShadow({ ...flat, scaleX: 0 }, 1.2), { ...flat, scaleX: 1.2, scaleY: 1.2 });
});

test("another size of an effect keeps the rest of it, and one turned on starts as usual", () => {
    const faint = { ...REFLECTION, startAlpha: 0.2 };
    assert.deepEqual(withEffect({ ...NONE, reflection: faint }, "reflection", "0.9", ACCENT).reflection, {
        ...faint,
        endPosition: 0.9,
    });
    assert.deepEqual(withEffect(NONE, "reflection", "0.55", ACCENT).reflection, REFLECTION);
    assert.deepEqual(withEffect(NONE, "glow", "8", ACCENT).glow, { radius: 8, color: ACCENT });
    assert.equal(withEffect(NONE, "softEdges", "2.5", ACCENT).softEdge, 2.5);
    assert.deepEqual(withEffect({ ...NONE, softEdge: 5 }, "softEdges", "none", ACCENT), NONE);
});

test("a size that is no usual one is offered among them, in its place", () => {
    const glow = effectChoice("glow", { ...NONE, glow: { radius: 10, color: ACCENT } });
    const values = (choices: readonly { value: string }[]) => choices.map(({ value }) => value);
    assert.deepEqual(values(effectChoices("glow", glow)), ["none", "5", "8", "10", "11", "18"]);
    assert.deepEqual(values(effectChoices("glow", "8")), values(effectChoices("glow")));
    assert.deepEqual(values(effectChoices("softEdges", "60")).slice(-2), ["50", "60"]);
    assert.deepEqual(values(effectChoices("shadow", "preset")), ["none", "outer", "inner", "preset"]);
});
