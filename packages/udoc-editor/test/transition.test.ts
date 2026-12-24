/**
 * The transition gallery — each option an effect of its own, which a slide's is
 * matched back to — and what the Animation tab writes from it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Transition } from "@docmentis/udoc-wasm";

import { en } from "../src/i18n/en.ts";
import {
    ADVANCE_RANGE,
    DURATION_RANGE,
    millisecondsIn,
    pickPatch,
    playedPatch,
    secondsText,
    wholePatch,
} from "../src/transition-edits.ts";
import { TRANSITION_SECTIONS, transitionOf } from "../src/transition-gallery.ts";

const PRESETS = TRANSITION_SECTIONS.flatMap((section) => section.presets);
const presetOf = (name: string) => PRESETS.find((preset) => preset.label === `transition.${name}`)!;

/** A slide's transition as the engine reads it. */
const transition = (said: Partial<Transition>) => said as Transition;

test("every option of the gallery is matched back to its transition and itself", () => {
    for (const preset of PRESETS) {
        for (const option of preset.options) {
            const found = transitionOf(option.effect);
            assert.equal(found?.preset, preset, `${preset.label} ${option.label}`);
            assert.equal(found?.option, option, `${preset.label} ${option.label}`);
        }
        assert.ok(preset.options[preset.initial], preset.label);
        assert.ok(preset.duration >= DURATION_RANGE.min && preset.duration <= DURATION_RANGE.max, preset.label);
    }
});

test("every name of the gallery is worded, and every wording is a name's", () => {
    const named = new Set<string>([
        "transition.none",
        ...TRANSITION_SECTIONS.map((section) => section.label),
        ...PRESETS.flatMap((preset) => [preset.label, ...preset.options.map((option) => option.label)]),
    ]);
    const worded = Object.keys(en).filter((key) => /^transition(Option|Section)?\./.test(key));
    assert.deepEqual([...named].sort(), worded.sort());
});

test("an effect that leaves its attributes out is its defaults'", () => {
    const push = transitionOf({ push: {} });
    assert.equal(push?.preset, presetOf("push"));
    assert.equal(push?.option?.label, "transitionOption.fromRight");
    assert.equal(transitionOf({ fade: { throughBlack: false } })?.option?.label, "transitionOption.smoothly");
    // As the engine says an attribute left out.
    assert.equal(
        transitionOf({ split: { orientation: null, direction: null } })?.option?.label,
        "transitionOption.horizontalOut",
    );
});

test("a wheel of more spokes than the gallery offers is a clock with no option", () => {
    assert.deepEqual(transitionOf({ wheel: {} }), { preset: presetOf("clock"), option: null });
    assert.equal(transitionOf({ wheel: { spokes: 1 } })?.option?.label, "transitionOption.clockwise");
});

test("an effect the gallery doesn't have matches none", () => {
    assert.equal(transitionOf({ preset: { preset: "somethingNew" } }), null);
});

test("a pick writes the effect and its time, and None no time", () => {
    assert.deepEqual(pickPatch(presetOf("push")), {
        effect: { set: { push: { direction: "up" } } },
        duration: 1000,
    });
    assert.deepEqual(pickPatch(null), { effect: "none" });
});

test("a transition given on keeps its options and time, its advance left out", () => {
    const push = transition({ effect: { push: { direction: "left" } }, duration: 2500, advanceOnClick: false });
    assert.deepEqual(playedPatch(push), { effect: { set: { push: { direction: "left" } } }, duration: 2500 });
});

test("Apply to All Slides writes all the controls show", () => {
    assert.deepEqual(
        wholePatch(transition({ effect: "circle", duration: 2000, advanceOnClick: false, advanceAfterTime: 0 })),
        { effect: { set: "circle" }, duration: 2000, advanceOnClick: false, advanceAfterTime: { after: 0 } },
    );
    const none = { effect: "none", advanceOnClick: true, advanceAfterTime: "never" };
    assert.deepEqual(wholePatch(null), none);
    assert.deepEqual(wholePatch(transition({ duration: 500 })), none);
});

test("a seconds field says milliseconds, within its range, or nothing", () => {
    assert.equal(secondsText(1250), "1.25");
    assert.equal(secondsText(700), "0.7");
    assert.equal(millisecondsIn("1.25", DURATION_RANGE), 1250);
    assert.equal(millisecondsIn("0.7", DURATION_RANGE), 700);
    assert.equal(millisecondsIn("0", DURATION_RANGE), DURATION_RANGE.min);
    assert.equal(millisecondsIn("0", ADVANCE_RANGE), 0);
    assert.equal(millisecondsIn("1e9", ADVANCE_RANGE), ADVANCE_RANGE.max);
    assert.equal(millisecondsIn(" ", DURATION_RANGE), null);
    assert.equal(millisecondsIn("soon", DURATION_RANGE), null);
});
