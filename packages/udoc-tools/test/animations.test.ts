/**
 * The names the tools and the editor's gallery call transitions and animations
 * by: each its own, each effect read back as the one that writes it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { animationName, animationOptionName, clickNumbers } from "../src/animations.ts";
import { TRANSITION_SECTIONS, transitionOf } from "../src/transitions.ts";
import { animation } from "./model.ts";

const TRANSITIONS = TRANSITION_SECTIONS.flatMap(({ presets }) => presets);

test("each transition and each of its options has a name of its own", () => {
    const names = TRANSITIONS.map(({ name }) => name);
    assert.equal(new Set(names).size, names.length);
    for (const { name, options } of TRANSITIONS) {
        const own = options.map((option) => option.name);
        assert.equal(new Set(own).size, own.length, name);
        // Only one that comes one way goes without a name.
        assert.equal(own.includes(undefined), options.length === 1, name);
        for (const said of [name, ...own]) assert.match(said ?? "plain", /^[a-z]+([A-Z][a-z]+)*$/u);
    }
});

test("an effect is read back as the option that writes it", () => {
    for (const preset of TRANSITIONS) {
        for (const option of preset.options) assert.deepEqual(transitionOf(option.effect), { preset, option });
    }
    assert.deepEqual(transitionOf({ wheel: { spokes: 4 } })?.option, null);
    assert.equal(transitionOf({ preset: { preset: "somethingNew" } }), null);
});

test("an animation is called as PowerPoint calls it, an exit's side the one it goes to", () => {
    assert.equal(animationName({ class: "entrance", key: "fly" }), "flyIn");
    assert.equal(animationName({ class: "entrance", key: "floating" }), "float");
    assert.equal(animationName({ class: "entrance", key: "float" }), "floatIn");
    assert.equal(animationName({ class: "exit", key: "riseUp" }), "sinkDown");
    assert.equal(animationName({ class: "exit", key: "fade" }), "fade");
    assert.equal(animationName({ class: "verb", key: "play" }), "play");
    assert.equal(animationOptionName({ class: "entrance", key: "fly" }, "bottomLeft"), "fromBottomLeft");
    assert.equal(animationOptionName({ class: "exit", key: "fly" }, "bottomLeft"), "toBottomLeft");
    assert.equal(animationOptionName({ class: "exit", key: "wipe" }, "left"), "fromLeft");
    assert.equal(animationOptionName({ class: "exit", key: "stretch" }, "across"), "across");
    assert.equal(animationOptionName({ class: "path", key: "line" }, "left"), "left");
});

test("clicks are counted in each sequence, a shape's click its first", () => {
    const list = [
        animation("a", "1", { start: "withPrevious" }),
        animation("b", "2"),
        animation("c", "3", { start: "afterPrevious" }),
        animation("d", "4"),
        animation("e", "5", { trigger: "1", start: "withPrevious" }),
        animation("f", "6", { trigger: "1" }),
    ];
    assert.deepEqual([...clickNumbers(list).values()], [0, 1, 1, 2, 1, 2]);
});
