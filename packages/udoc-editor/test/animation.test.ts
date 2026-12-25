/**
 * The animation gallery — its names, and the options of each preset — and what the
 * Animation tab, the Animation Pane and the marks on the slide make of a slide's
 * animations.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Animation, UDocSelection } from "@docmentis/udoc-wasm";

import {
    actedAnimations,
    agreed,
    agreedTextBuild,
    animationMarks,
    editedAnimations,
    clickNumbers,
    optionCommands,
    picksKept,
    reorderCommand,
    selectedSlideShapes,
    takesTime,
} from "../src/animation-edits.ts";
import { ANIMATION_GALLERY, galleryPresetOf, optionsOf } from "../src/animation-gallery.ts";
import { en } from "../src/i18n/en.ts";
import type { ShownAnimations } from "../src/worker/protocol.ts";

const PRESETS = ANIMATION_GALLERY.flatMap((section) => section.groups).flatMap((group) => group.presets);

/** An animation as the engine lists it: the slide's own, on `shape`. */
const animation = (id: string, shape: string, said: Partial<Animation> = {}): Animation => ({
    id,
    target: { shape, name: `Shape ${shape}` },
    class: "entrance",
    preset: { class: "entrance", key: "fade" },
    start: "onClick",
    delay: 0,
    duration: 500,
    repeats: { times: 1 },
    ...said,
});

const shown = (list: Animation[], said: Partial<ShownAnimations> = {}): ShownAnimations => ({
    slide: "s1",
    index: 0,
    list,
    editable: true,
    selected: [],
    unplayable: [],
    corners: {},
    triggers: {},
    shapes: [],
    ...said,
});

const ids = (animations: readonly Animation[]) => animations.map(({ id }) => id);

test("every name of the gallery is worded, and every wording is a name's", () => {
    const named = new Set<string>([
        ...ANIMATION_GALLERY.flatMap((section) => [section.label, ...section.groups.map((group) => group.label)]),
        ...PRESETS.flatMap((preset) => [
            preset.label,
            ...optionsOf(preset).flatMap((group) => group.map((o) => o.label)),
        ]),
    ]);
    // Some options are called as the transitions' are.
    const worded = Object.keys(en).filter((key) => /^animation(Option|Section|Class)?\./.test(key));
    const own = [...named].filter((name) => !name.startsWith("transitionOption."));
    assert.deepEqual(own.sort(), worded.sort());
    for (const name of named) assert.ok(name in en, name);
});

test("each preset stands once in its class, and those shown first among them", () => {
    const names = PRESETS.map((preset) => `${preset.class}.${preset.key}`);
    assert.equal(new Set(names).size, names.length);
    for (const section of ANIMATION_GALLERY) {
        const own = section.groups.flatMap((group) => group.presets);
        for (const preset of section.first) assert.ok(own.includes(preset), preset.label);
    }
    assert.equal(galleryPresetOf({ class: "exit", key: "fly" })?.label, "animation.flyOut");
    assert.equal(galleryPresetOf({ class: "verb", key: "play" }), null);
});

test("an option is the variant it picks, and no other of its group is", () => {
    for (const preset of PRESETS) {
        for (const group of optionsOf(preset)) {
            for (const option of group) {
                const variant = option.pick(undefined);
                assert.deepEqual(
                    group.filter((other) => other.is(variant)),
                    [option],
                    `${preset.label} ${option.label}`,
                );
                assert.ok(!option.is(undefined));
            }
        }
    }
});

test("an option of a preset with two things to choose keeps the other", () => {
    const [ways, amounts] = optionsOf({ class: "emphasis", key: "spin" });
    const counterclockwise = ways!.find((option) => option.label === "transitionOption.counterclockwise")!;
    const half = amounts!.find((option) => option.label === "animationOption.halfSpin")!;
    assert.equal(counterclockwise.pick("quarterClockwise"), "quarterCounterclockwise");
    assert.equal(half.pick("quarterCounterclockwise"), "halfCounterclockwise");
    // Two that differ in the other take an edit each; two that don't, one.
    const spin = (id: string, variant: string) =>
        animation(id, id, { preset: { class: "emphasis", key: "spin", variant } });
    const differ = optionCommands([spin("a", "quarterClockwise"), spin("b", "fullClockwise")], counterclockwise);
    assert.deepEqual(differ, [
        {
            setAnimationPreset: {
                ids: ["a"],
                preset: { class: "emphasis", key: "spin", variant: "quarterCounterclockwise" },
            },
        },
        {
            setAnimationPreset: {
                ids: ["b"],
                preset: { class: "emphasis", key: "spin", variant: "fullCounterclockwise" },
            },
        },
    ]);
    assert.equal(optionCommands([spin("a", "quarterClockwise"), spin("b", "fullClockwise")], half).length, 1);
});

test("the controls act on the picks, else on the selected shapes' animations", () => {
    const list = [animation("a", "1"), animation("b", "2"), animation("c", "1")];
    assert.deepEqual(ids(actedAnimations(shown(list), [])), []);
    assert.deepEqual(ids(actedAnimations(shown(list, { selected: ["1"] }), [])), ["a", "c"]);
    assert.deepEqual(ids(actedAnimations(shown(list, { selected: ["1"] }), ["c"])), ["c"]);
    // A pick gone since leaves the shapes'.
    assert.deepEqual(ids(actedAnimations(shown(list, { selected: ["2"] }), ["gone"])), ["b"]);
    assert.deepEqual(actedAnimations(shown(list, { selected: ["1"], editable: false }), ["a"]), []);
    assert.deepEqual(actedAnimations(null, ["a"]), []);
});

test("the text of the animations acted on plays one way, or several", () => {
    const built = (id: string, textBuild?: Animation["textBuild"]) => animation(id, id, textBuild && { textBuild });
    const [whole, once] = [built("a", "whole"), built("b", "allAtOnce")];
    const [first, second] = [1, 2].map((level) => built(`p${level}`, { byParagraph: { level } })) as [
        Animation,
        Animation,
    ];
    assert.equal(agreedTextBuild([whole, built("picture")]), "asOneObject");
    assert.equal(agreedTextBuild([once]), "allAtOnce");
    assert.equal(agreedTextBuild([first, second]), "byParagraph");
    assert.equal(agreedTextBuild([whole, once]), undefined);
    assert.equal(agreedTextBuild([built("picture")]), undefined);
});

test("picks stand until other shapes are selected, or another slide shows", () => {
    const list = [animation("a", "1"), animation("b", "2")];
    const before = shown(list, { selected: ["1"] });
    const picked = ["a"];
    assert.equal(picksKept(picked, before, shown(list, { selected: ["1"] })), picked);
    assert.deepEqual(picksKept(picked, before, shown(list, { selected: [] })), []);
    assert.deepEqual(picksKept(picked, before, shown(list, { selected: ["2"] })), []);
    // Their own shapes selected, as picking them does.
    assert.equal(picksKept(["b"], before, shown(list, { selected: ["2"] })).length, 1);
    assert.deepEqual(picksKept(picked, before, shown(list, { selected: ["1"], slide: "s2" })), []);
    assert.deepEqual(picksKept(picked, before, null), []);
});

test("what animations agree on, or nothing", () => {
    const list = [animation("a", "1"), animation("b", "2", { delay: 100, repeats: { times: 1 } })];
    assert.deepEqual(
        agreed(list, (one) => one.repeats),
        { times: 1 },
    );
    assert.equal(
        agreed(list, (one) => one.delay),
        undefined,
    );
    assert.equal(
        agreed([], (one: Animation) => one.delay),
        undefined,
    );
    // Appear takes no time to change; one nothing ends can be given an end.
    assert.ok(!takesTime(animation("a", "1", { duration: 1 })));
    const { duration: _, ...endless } = animation("a", "1");
    assert.ok(takesTime(endless));
});

test("clicks are counted in each sequence, a shape's own from its first", () => {
    const list = [
        animation("a", "1", { start: "afterPrevious" }),
        animation("b", "1"),
        animation("c", "2", { start: "withPrevious" }),
        animation("d", "2"),
        animation("e", "1", { trigger: "9", start: "withPrevious" }),
        animation("f", "3", { trigger: "9" }),
    ];
    assert.deepEqual([...clickNumbers(list).values()], [0, 1, 1, 2, 1, 2]);
    assert.deepEqual(
        [...animationMarks(list)].map(([shape, marks]) => [shape, marks.map(({ click, ids }) => [click, ids.join()])]),
        [
            [
                "1",
                [
                    [0, "a"],
                    [1, "b"],
                    [null, "e"],
                ],
            ],
            [
                "2",
                [
                    [1, "c"],
                    [2, "d"],
                ],
            ],
            ["3", [[null, "f"]]],
        ],
    );
});

test("a drop says where the animations moved land in their sequence", () => {
    const list = [
        ...["a", "b", "c", "d"].map((id) => animation(id, id)),
        animation("e", "1", { trigger: "9" }),
        animation("f", "1", { trigger: "9" }),
    ];
    const to = (moved: string[], before: string | null) => {
        const command = reorderCommand(list, moved, before);
        return command && "reorderAnimations" in command ? command.reorderAnimations : null;
    };
    assert.deepEqual(to(["a"], "d"), { ids: ["a"], to: 2 });
    assert.deepEqual(to(["a"], null), { ids: ["a"], to: 3 });
    assert.deepEqual(to(["d"], "a"), { ids: ["d"], to: 0 });
    // Two apart come together.
    assert.deepEqual(to(["c", "a"], "d"), { ids: ["a", "c"], to: 1 });
    // Back where it was, before itself or past another sequence, is no move.
    assert.equal(to(["b"], "c"), null);
    assert.equal(to(["b"], "b"), null);
    assert.equal(to(["a"], "f"), null);
    // A sequence's own order alone.
    assert.deepEqual(to(["f", "a"], "e"), null);
    assert.deepEqual(to(["f"], "e"), { ids: ["f"], to: 0 });
});

test("the shapes of a slide a selection is of", () => {
    const on = (selection: object): UDocSelection =>
        ({ presentation: { shapes: { container: { slide: "s1" }, selection } } }) as UDocSelection;
    assert.deepEqual(selectedSlideShapes(on({ shapes: ["1", "2"] })), { slide: "s1", shapes: ["1", "2"] });
    assert.deepEqual(selectedSlideShapes(on({ shapeText: ["1", {}] })), { slide: "s1", shapes: ["1"] });
    assert.equal(selectedSlideShapes(on({ shapes: [] })), null);
    assert.equal(selectedSlideShapes({ presentation: "none" }), null);
    assert.equal(selectedSlideShapes({ presentation: { slides: { ids: ["s1"] } } }), null);
    const notes = { presentation: { shapes: { container: { notes: "s1" }, selection: { shapes: ["1"] } } } };
    assert.equal(selectedSlideShapes(notes as UDocSelection), null);
    assert.equal(selectedSlideShapes(null), null);
});

test("an edit that makes animations says which", () => {
    const edited = (outcome: object) => ({ presentation: { animationEdited: { slide: "s1", outcome } } }) as never;
    assert.deepEqual(editedAnimations(edited({ animationsInserted: { ids: ["a", "b"] } })), ["a", "b"]);
    assert.deepEqual(editedAnimations(edited({ animationPropertiesUpdated: { ids: ["c"] } })), ["c"]);
    assert.deepEqual(editedAnimations(edited({ animationsDeleted: { ids: ["a"] } })), []);
    assert.deepEqual(editedAnimations(undefined), []);
});
