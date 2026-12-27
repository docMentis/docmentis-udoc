import { test } from "node:test";
import assert from "node:assert/strict";
import {
    NO_EFFECTS,
    resizedShadow,
    SHADOW,
    shadowKind,
    sharedEffects,
    withShadow,
    withShadowKind,
} from "../src/effects-edit.ts";

const INNER = { blurRadius: 2, distance: 1, direction: 90, color: SHADOW.color };
const PRESET = { preset: 3, distance: 5, direction: 45, color: SHADOW.color };

test("picking a shadow's kind leaves it as the one shadow, and the other effects as they are", () => {
    const old = { ...NO_EFFECTS, softEdge: 5, presetShadow: PRESET };
    assert.equal(shadowKind(old), null, "a preset is neither");
    const outer = withShadowKind(old, "outer", SHADOW);
    assert.deepEqual(outer, { ...NO_EFFECTS, softEdge: 5, outerShadow: SHADOW });
    const inner = withShadowKind(outer, "inner", SHADOW);
    assert.deepEqual(inner, {
        ...NO_EFFECTS,
        softEdge: 5,
        innerShadow: { blurRadius: 4, distance: 3, direction: 45, color: SHADOW.color },
    });
    assert.deepEqual(withShadowKind(inner, "none", SHADOW), { ...NO_EFFECTS, softEdge: 5 });
});

test("a change to the shadow shown keeps the one beside it", () => {
    const both = { ...NO_EFFECTS, outerShadow: SHADOW, innerShadow: INNER };
    assert.equal(shadowKind(both), "outer");
    const blurred = { ...SHADOW, blurRadius: 9 };
    assert.deepEqual(withShadow(both, blurred), { ...both, outerShadow: blurred });
});

test("a shadow is resized in its own proportion", () => {
    const flat = { ...SHADOW, scaleX: 1, scaleY: -0.5 };
    assert.deepEqual(resizedShadow(flat, 1.2), { ...flat, scaleX: 1.2, scaleY: -0.6 });
    assert.deepEqual(resizedShadow({ ...flat, scaleX: 0 }, 1.2), { ...flat, scaleX: 1.2, scaleY: 1.2 });
});

test("shapes share the effects all of them have, and none of those they differ in", () => {
    const soft = { ...NO_EFFECTS, softEdge: 5, outerShadow: SHADOW };
    const shared = sharedEffects([soft, { ...soft, outerShadow: { ...SHADOW, blurRadius: 9 } }]);
    assert.deepEqual(shared, { ...NO_EFFECTS, softEdge: 5 });
    assert.deepEqual(sharedEffects([soft]), soft);
    assert.deepEqual(sharedEffects([]), NO_EFFECTS);
});
