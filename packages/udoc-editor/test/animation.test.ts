/**
 * The animation gallery — its names, and the options of each preset — and what the
 * Animation tab, the Animation Panel and the marks on the slide make of a slide's
 * animations.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { animationName, animationOptionName, clickNumbers } from "@docmentis/udoc-ui/internal";
import type {
    Animation,
    AnimationParameter,
    AnimationPreset,
    AnimationTextUnit,
    PaintColor,
    Path,
    UDocSelection,
} from "@docmentis/udoc-wasm";

import {
    ANIMATION_TEXT_LEVELS,
    agreed,
    agreedTextBuild,
    buildTextAfter,
    buildTextBackwards,
    buildTextBy,
    buildTextLevel,
    animationMarks,
    animationSpans,
    becoming,
    changedAnimations,
    changeCommands,
    changedPreset,
    drawnFor,
    easedFor,
    easedOver,
    motionPaths,
    moveCommand,
    optionCommand,
    pickCommand,
    pickedAnimations,
    picksParagraphs,
    reorderCommand,
    reverseCommands,
    shownColor,
    shownDim,
    slideSelection,
    takesBounce,
    takesEasing,
    takesTime,
    textBackwards,
    textBuildCommands,
    textShapeCommands,
    textBy,
    textUnitKind,
    textUnitPace,
    textUnitsOf,
    triggersFor,
    withPicked,
} from "../src/animation-edits.ts";
import type { AnimationTextBuildChange } from "../src/animation-edits.ts";
import { ANIMATION_GALLERY, CUSTOM_PATH, galleryPresetOf, optionsOf } from "../src/animation-gallery.ts";
import {
    animationPlace,
    animationTarget,
    lastingLabel,
    repeatLabel,
    secondsLabel,
    shapeLabel,
    triggerLabel,
} from "../src/animation-labels.ts";
import { amountIn, parameterChange, parametersOf } from "../src/animation-parameters.ts";
import { editedAnimations, playedAnimations } from "../src/edited-animations.ts";
import { en } from "../src/i18n/en.ts";
import type { I18n } from "../src/i18n/index.ts";
import type { ShownAnimations } from "../src/worker/protocol.ts";

const PRESETS = ANIMATION_GALLERY.flatMap((section) => section.groups).flatMap((group) => group.presets);

/** A value of each kind that is a number. */
const AMOUNTS: readonly AnimationParameter[] = [
    { fontSize: 1.5 },
    { scale: { width: 1.5, height: 1.5 } },
    { rotation: 360 },
    { transparency: 0.5 },
];

/** The English messages, as the shell says them. */
const i18n = {
    locale: "en",
    t: (message: string | [string, object], params?: object) => {
        const [key, values] = typeof message === "string" ? [message, params] : message;
        const said = Object.entries({ ...values }).reduce(
            (text, [name, value]) => text.replace(`{${name}}`, String(value)),
            (en as Record<string, string>)[key]!,
        );
        return said;
    },
} as unknown as I18n;

/** An animation as the engine lists it: the slide's own, on `shape`. */
const animation = (id: string, shape: string, said: Partial<Animation> = {}): Animation => ({
    id,
    target: { shape, name: `Shape ${shape}` },
    class: "entrance",
    preset: { class: "entrance", key: "fade" },
    start: "onClick",
    delay: 0,
    duration: 500,
    totalDuration: 500,
    autoReverse: false,
    repeats: { times: 1 },
    rewind: false,
    ...said,
});

const shown = (list: Animation[], said: Partial<ShownAnimations> = {}): ShownAnimations => ({
    slide: "s1",
    index: 0,
    list,
    editable: true,
    picked: [],
    selected: [],
    unplayable: [],
    recoloring: [],
    outlines: {},
    colors: {},
    dims: {},
    clickable: [],
    shapes: {},
    paragraphs: {},
    ...said,
});

const ids = (animations: readonly Animation[]) => animations.map(({ id }) => id);

test("every name of the gallery is worded, and every wording is a name's", () => {
    const named = new Set<string>([
        "animation.none",
        ...ANIMATION_GALLERY.flatMap((section) => [section.label, ...section.groups.map((group) => group.label)]),
        ...PRESETS.flatMap((preset) => [preset.label, ...optionsOf(preset).map((option) => option.label)]),
        ...AMOUNTS.flatMap((given) => [...amountIn(given)!.ways, ...amountIn(given)!.steps].map((o) => o.label)),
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
    // One drawn has a name, and none of the gallery's rows.
    assert.equal(galleryPresetOf({ class: "path", key: "custom" }), CUSTOM_PATH);
    assert.ok(!PRESETS.includes(CUSTOM_PATH) && CUSTOM_PATH.label in en);
    assert.deepEqual(optionsOf(CUSTOM_PATH), []);
});

test("the names an agent is told are those the gallery shows", () => {
    // The names some paths share with an entrance or an emphasis are worded apart.
    const last = (label: string) => label.slice(label.indexOf(".") + 1).replace(/Path$/u, "");
    for (const preset of PRESETS) {
        assert.equal(last(preset.label), animationName(preset));
        for (const option of optionsOf(preset)) {
            const side = /^(from|to)(Top|Bottom|Left|Right)/u.test(last(option.label));
            if (side) assert.equal(last(option.label), animationOptionName(preset, option.variant));
        }
    }
});

test("an option gives every animation picked its variant, each other of its preset another", () => {
    for (const preset of PRESETS) {
        const variants = optionsOf(preset).map(({ variant }) => variant);
        assert.equal(new Set(variants).size, variants.length, preset.label);
    }
    const fly = (id: string) => animation(id, id, { preset: { class: "entrance", key: "fly", variant: "top" } });
    const left = optionsOf({ class: "entrance", key: "fly" }).find(({ variant }) => variant === "left")!;
    assert.deepEqual(optionCommand([fly("a"), fly("b")], left), {
        setAnimationPreset: { ids: ["a", "b"], preset: { class: "entrance", key: "fly", variant: "left" } },
    });
});

test("an amount is one of its steps and ways, and changing one keeps the other", () => {
    /** What `given` shows as: its number, and the names of its step and its way. */
    const says = (given: AnimationParameter) => {
        const amount = amountIn(given)!;
        const named = [...amount.steps, ...amount.ways].filter((option) => option.is(given));
        return [amount.read(given), ...named.map(({ label }) => label.slice(label.indexOf(".") + 1))];
    };
    const change = (given: AnimationParameter, name: string) => {
        const { steps, ways } = amountIn(given)!;
        return [...steps, ...ways].find(({ label }) => label.endsWith(`.${name}`))!.change(given);
    };
    const typed = (given: AnimationParameter, amount: number) => amountIn(given)!.write(given, amount);
    const scale = (width: number, height: number): AnimationParameter => ({ scale: { width, height } });

    assert.deepEqual(says({ rotation: 360 }), [360, "fullSpin", "clockwise"]);
    assert.deepEqual(says({ rotation: -45.5 }), [45.5, "counterclockwise"]);
    assert.deepEqual(change({ rotation: -45.5 }, "halfSpin"), { rotation: -180 });
    assert.deepEqual(change({ rotation: -45.5 }, "clockwise"), { rotation: 45.5 });
    assert.deepEqual(typed({ rotation: -90 }, 30), { rotation: -30 });

    assert.deepEqual(says(scale(1.5, 1.5)), [150, "larger", "both"]);
    assert.deepEqual(says(scale(1.33, 1)), [133, "horizontal"]);
    assert.deepEqual(says(scale(1, 0.25)), [25, "tiny", "vertical"]);
    // One of two sizes, as a file can have it, is no one number until it is given one.
    assert.deepEqual(says(scale(0.25, 0.6)), [null, "both"]);
    assert.deepEqual(typed(scale(0.25, 0.6), 80), scale(0.8, 0.8));
    assert.deepEqual(change(scale(1.33, 1.33), "horizontal"), scale(1.33, 1));
    assert.deepEqual(change(scale(1.33, 1), "vertical"), scale(1, 1.33));
    assert.deepEqual(change(scale(1.33, 1), "both"), scale(1.33, 1.33));
    assert.deepEqual(typed(scale(1, 1.5), 70), scale(1, 0.7));

    assert.deepEqual(says({ fontSize: 0.5 }), [50, "smaller"]);
    assert.deepEqual(typed({ fontSize: 0.5 }, 115), { fontSize: 1.15 });
    assert.deepEqual(says({ transparency: 0.3 }), [30]);
    assert.deepEqual(change({ transparency: 0.3 }, "percent75"), { transparency: 0.75 });
    assert.equal(amountIn({ font: "Georgia" }), null);
    assert.equal(amountIn({ fontStyle: { bold: true, italic: false, underline: false } }), null);
});

test("those picked are set alike where all have a value of one kind", () => {
    const set = (id: string, parameter: AnimationParameter) => animation(id, id, { parameter });
    const spins = [set("a", { rotation: 90 }), set("b", { rotation: -360 }), set("c", { rotation: 90 })];
    assert.deepEqual(parametersOf(spins), [{ rotation: 90 }, { rotation: -360 }, { rotation: 90 }]);
    assert.deepEqual(parametersOf([...spins, set("d", { transparency: 0.5 })]), []);
    assert.deepEqual(parametersOf([...spins, animation("d", "d")]), []);
    assert.deepEqual(parametersOf([]), []);
    // Those that differ in what a change keeps take an edit each; the rest, one.
    assert.deepEqual(
        changeCommands(
            spins,
            parameterChange((given) => amountIn(given)!.write(given, 45)),
        ),
        [
            { patchAnimations: { ids: ["a", "c"], patch: { parameter: { rotation: 45 } } } },
            { patchAnimations: { ids: ["b"], patch: { parameter: { rotation: -45 } } } },
        ],
    );
    const alike = parameterChange(() => ({ rotation: 45 }));
    assert.equal(changeCommands([...spins, animation("d", "d")], alike).length, 1);
});

test("an animation speeds up and slows down for as long as is typed, within its time", () => {
    const eased = (start: number, end: number, said: Partial<Animation> = {}) =>
        animation("a", "1", { duration: 2000, easing: { start, end }, ...said });
    assert.deepEqual([easedFor(eased(0.5, 0.25), "start"), easedFor(eased(0.5, 0.25), "end")], [1000, 500]);
    assert.equal(easedFor(animation("a", "1"), "start"), 0);
    const over = (at: "start" | "end", ms: number, it: Animation) => easedOver(at, ms)(it)?.easing;
    assert.deepEqual(over("start", 500, eased(0, 0.5)), { start: 0.25, end: 0.5 });
    assert.deepEqual(over("end", 500, animation("a", "1", { duration: 2000 })), { start: 0, end: 0.25 });
    // The other gives way, and neither is more than all there is.
    assert.deepEqual(over("start", 1500, eased(0.5, 0.5)), { start: 0.75, end: 0.25 });
    assert.deepEqual(over("end", 9000, eased(0.5, 0.5)), { start: 0, end: 1 });
    assert.deepEqual(over("start", 0, eased(0.5, 0.5)), { start: 0, end: 0.5 });
    // Each of several by its own duration, and those that take none left out.
    const { duration: _, ...endless } = animation("d", "1");
    const list = [
        eased(0, 0),
        animation("b", "1", { duration: 1000 }),
        animation("c", "1", { duration: 1 }),
        endless,
        animation("e", "1", { class: "mediaCall", duration: 9000 }),
    ];
    assert.deepEqual(list.map(takesEasing), [true, true, false, false, false]);
    assert.deepEqual(changeCommands(list, easedOver("start", 500)), [
        { patchAnimations: { ids: ["a"], patch: { easing: { start: 0.25, end: 0 } } } },
        { patchAnimations: { ids: ["b"], patch: { easing: { start: 0.5, end: 0 } } } },
    ]);
});

test("an animation that moves its shape bounces for as long as is typed, in place of slowing down", () => {
    const eased = (start: number, end: number, bounce?: number) =>
        animation("a", "1", { duration: 2000, easing: { start, end }, ...(bounce === undefined ? {} : { bounce }) });
    assert.equal(easedFor(eased(0, 0, 0.4), "bounce"), 800);
    const over = (at: "start" | "end" | "bounce", ms: number, it: Animation) => easedOver(at, ms)(it);
    // Slowing down goes for it, and speeding up gives way to it.
    assert.deepEqual(over("bounce", 1000, eased(0.25, 0.5, 0)), { easing: { start: 0.25, end: 0 }, bounce: 0.5 });
    assert.deepEqual(over("bounce", 1500, eased(0.5, 0, 0)), { easing: { start: 0.25, end: 0 }, bounce: 0.75 });
    assert.deepEqual(over("bounce", 9000, eased(0, 0, 0)), { easing: { start: 0, end: 0 }, bounce: 1 });
    // It goes for slowing down, and gives way to speeding up.
    assert.deepEqual(over("end", 500, eased(0.25, 0, 0.5)), { easing: { start: 0.25, end: 0.25 }, bounce: 0 });
    assert.deepEqual(over("start", 1500, eased(0, 0, 0.5)), { easing: { start: 0.75, end: 0 }, bounce: 0.25 });
    // None of one leaves the other, and one with room is left out.
    assert.deepEqual(over("bounce", 0, eased(0, 0.5, 0)), { easing: { start: 0, end: 0.5 } });
    assert.deepEqual(over("end", 0, eased(0, 0, 0.5)), { easing: { start: 0, end: 0 } });
    assert.deepEqual(over("start", 500, eased(0, 0, 0.5)), { easing: { start: 0.25, end: 0 } });
    // One that moves nothing takes none, nor one over as it starts.
    const list = [eased(0, 0, 0), eased(0, 0), animation("b", "1", { duration: 1, bounce: 0 })];
    assert.deepEqual(list.map(takesBounce), [true, false, false]);
    assert.equal(over("bounce", 500, eased(0, 0)), null);
});

test("a text plays by word or by letter, waiting between them and going as it did", () => {
    const by = (id: string, textUnit: AnimationTextUnit) => animation(id, "1", { textUnit });
    const list = [
        by("a", "together"),
        by("b", { word: { delay: { part: 0.1 } } }),
        by("c", { letter: { delay: { time: 500 }, backwards: true } }),
        animation("d", "2"),
    ];
    const units = textUnitsOf(list);
    assert.deepEqual(units.map(textUnitKind), ["together", "word", "letter"]);
    assert.deepEqual(units.map(textUnitPace), [
        null,
        { delay: { part: 0.1 } },
        { delay: { time: 500 }, backwards: true },
    ]);
    // None for one on no text.
    const said = (change: ReturnType<typeof textBy>) => changeCommands(list, change);
    const patched = (textUnit: AnimationTextUnit) => [
        { patchAnimations: { ids: ["a", "b", "c"], patch: { textUnit } } },
    ];
    assert.deepEqual(said(textBy("letter")), patched({ letter: {} }));
    assert.deepEqual(said(textBy("word", { part: 0.5 })), patched({ word: { delay: { part: 0.5 } } }));
    assert.deepEqual(said(textBy("together")), patched("together"));
    // Each by what it plays by, and none for one that plays all of it together.
    for (const backwards of [true, false])
        assert.deepEqual(said(textBackwards(backwards)), [
            { patchAnimations: { ids: ["b"], patch: { textUnit: { word: { backwards } } } } },
            { patchAnimations: { ids: ["c"], patch: { textUnit: { letter: { backwards } } } } },
        ]);
});

test("a shape selected picks none of its animations", () => {
    const list = [animation("a", "1"), animation("b", "2"), animation("c", "1")];
    assert.deepEqual(ids(pickedAnimations(shown(list))), []);
    assert.deepEqual(ids(pickedAnimations(shown(list, { selected: ["1"] }))), []);
    assert.deepEqual(ids(pickedAnimations(shown(list, { selected: ["1"], picked: ["c"] }))), ["c"]);
    assert.deepEqual(ids(pickedAnimations(withPicked(shown(list), ["c", "b"]))), ["b", "c"]);
    assert.deepEqual(pickedAnimations(shown(list, { selected: ["1"], picked: ["a"], editable: false })), []);
    assert.deepEqual(pickedAnimations(null), []);
});

test("picks bring the shapes they play on, for another to be added to", () => {
    const list = [animation("a", "1"), animation("b", "2"), animation("c", "1")];
    const before = shown(list, { selected: ["3"] });
    const both = withPicked(before, ["c", "a", "gone"]);
    assert.deepEqual([both.picked, both.selected], [["a", "c"], ["1"]]);
    const none = withPicked(both, []);
    assert.deepEqual([none.picked, none.selected], [[], []]);
});

test("a pick changes the animations picked, and adds one to a shape selected", () => {
    // Whatever the shape has: none, one or several.
    const list = [animation("a", "1"), animation("b", "2"), animation("c", "2")];
    const preset = { class: "entrance", key: "wipe" } as const;
    const add = (...shapes: string[]) => ({ createAnimations: { shapes, preset, start: "onClick" } });
    for (const menu of ["animation", "addAnimation"] as const) {
        for (const selected of [["1"], ["2"], ["9"], ["9", "1"]]) {
            const now = shown(list, { selected });
            assert.deepEqual(pickCommand(now, menu, preset), add(...selected), `${menu} ${selected}`);
            assert.deepEqual(changedAnimations(now, menu), []);
        }
        assert.equal(pickCommand(shown(list), menu, preset), null);
        assert.deepEqual(changedAnimations(null, menu), []);
    }
    // Add Animation adds to the shape of one picked too.
    const picks = withPicked(shown(list), ["c", "a"]);
    assert.deepEqual(pickCommand(picks, "animation", preset), { setAnimationPreset: { ids: ["a", "c"], preset } });
    assert.deepEqual(pickCommand(picks, "addAnimation", preset), add("1", "2"));
    assert.deepEqual(changedAnimations({ ...picks, editable: false }, "animation"), []);
});

test("Animation marks what the animations picked play, where that is one", () => {
    const fade = { class: "entrance", key: "fade" } as const;
    const wipe = { class: "entrance", key: "wipe" } as const;
    const { preset: _, ...custom } = animation("d", "3");
    const list = [
        animation("a", "1", { preset: { ...fade, variant: "x" } }),
        animation("b", "2"),
        animation("c", "2", { preset: wipe }),
        custom,
    ];
    const of = (...picked: string[]) => changedPreset(withPicked(shown(list), picked));
    assert.deepEqual(of("a"), fade);
    assert.deepEqual(of("a", "b"), fade);
    assert.deepEqual(of("c"), wipe);
    assert.equal(of("b", "c"), undefined);
    assert.equal(of("d"), undefined);
    // A shape's own aren't: a pick adds to them.
    assert.equal(changedPreset(shown(list, { selected: ["1"] })), undefined);
    assert.equal(changedPreset(null), undefined);
});

test("the color the animations picked bring, where each brings one", () => {
    const accent = { base: { scheme: "accent2" }, transforms: [{ tint: 0.4 }] } as const satisfies PaintColor;
    const red: PaintColor = { base: { sRgb: { r: 255, g: 0, b: 0 } }, transforms: [] };
    const list = [
        animation("a", "1", { color: accent }),
        animation("b", "2", { color: { ...accent } }),
        animation("c", "3", { color: red }),
        animation("d", "4"),
    ];
    const slide = shown(list, { colors: { a: "#f4b183", b: "#f4b183", c: "#ff0000" } });
    const of = (...picked: string[]) =>
        shownColor(
            slide,
            list.filter(({ id }) => picked.includes(id)),
        );
    // A theme's keeps its place in it, for the palette to ring.
    assert.deepEqual(of("a", "b"), { kind: "theme", slot: "accent2", transforms: accent.transforms, hex: "#f4b183" });
    assert.deepEqual(of("c"), { kind: "solid", hex: "#ff0000" });
    assert.deepEqual(of("a", "c"), { kind: "mixed" });
    assert.equal(of("a", "d"), null);
    assert.equal(of(), null);
    assert.deepEqual(shownColor(shown(list), [list[0]!]), { kind: "unknown" });
});

test("what becomes of the shapes of the animations picked after them", () => {
    const grey: PaintColor = { base: { sRgb: { r: 128, g: 128, b: 128 } }, transforms: [] };
    const list = [
        animation("a", "1", { afterEffect: { dim: grey } }),
        animation("b", "2", { afterEffect: { dim: { ...grey } } }),
        animation("c", "3", { afterEffect: "hide" }),
        // A sound, which has no shape to dim.
        animation("d", "4"),
    ];
    const slide = shown(list, { dims: { a: "#808080", b: "#808080" } });
    const of = (...picked: string[]) =>
        shownDim(
            slide,
            list.filter(({ id }) => picked.includes(id)),
        );
    assert.deepEqual(of("a", "b"), { kind: "solid", hex: "#808080" });
    assert.equal(of("a", "c"), null);
    assert.deepEqual(changeCommands(list, becoming("stay")), [
        { patchAnimations: { ids: ["a", "b", "c"], patch: { afterEffect: "stay" } } },
    ]);
});

test("some of a text's paragraphs don't recolor their shape", () => {
    const paragraph = (id: string, index: number, textBuild?: Animation["textBuild"]) =>
        animation(id, "1", {
            target: { shape: "1", name: "Shape 1", paragraphs: { first: index, last: index } },
            ...(textBuild && { textBuild }),
        });
    const by = { byParagraph: { level: 1 } };
    const built = shown([animation("s", "1", { textBuild: by }), paragraph("a", 0, by), paragraph("b", 1, by)]);
    const of = (slide: ShownAnimations, ...picked: string[]) => picksParagraphs({ ...slide, picked });
    assert.ok(of(built, "a"));
    assert.ok(of(built, "a", "b"));
    assert.ok(!of(built, "s", "a"));
    assert.ok(!of(built));
    // All of a text without a fill, but not one that plays on its own.
    assert.ok(!of(shown([paragraph("a", 0, by), paragraph("b", 1, by)]), "a", "b"));
    assert.ok(of(shown([paragraph("a", 0)]), "a"));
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

test("each text is built another way, and by its paragraphs from the last", () => {
    const built = (id: string, textBuild?: Animation["textBuild"]) => animation(id, id, textBuild && { textBuild });
    const by = (level: number, backwards?: boolean) => ({
        byParagraph: { level, ...(backwards !== undefined && { backwards }) },
    });
    const list = [built("a", "whole"), built("b", by(1)), built("c", by(1)), built("d", by(3, true)), built("picture")];
    const said = (change: AnimationTextBuildChange) =>
        textBuildCommands(list, change).map(
            (command) => "setAnimationTextBuild" in command && command.setAnimationTextBuild,
        );
    assert.deepEqual(said(buildTextBy("allAtOnce")), [{ ids: ["a", "b", "c", "d"], build: "allAtOnce" }]);
    // By their paragraphs already, they are built as they were.
    assert.deepEqual(said(buildTextBy("byParagraph")), [
        { ids: ["a", "b", "c"], build: by(1) },
        { ids: ["d"], build: by(3, true) },
    ]);
    for (const backwards of [true, false])
        assert.deepEqual(said(buildTextBackwards(backwards)), [
            { ids: ["a"], build: "whole" },
            { ids: ["b", "c"], build: by(1, backwards) },
            { ids: ["d"], build: by(3, backwards) },
        ]);
    assert.deepEqual(textBuildCommands([built("picture")], buildTextBy("asOneObject")), []);
});

test("a text goes on by itself, or on clicks again, in its order", () => {
    const by = (level: number, backwards: boolean, advanceAfter?: number): Animation["textBuild"] => ({
        byParagraph: { level, backwards, ...(advanceAfter !== undefined && { advanceAfter }) },
    });
    assert.deepEqual(buildTextAfter(500)(by(2, true)!), by(2, true, 500));
    assert.deepEqual(buildTextAfter(0)(by(1, false, 500)!), by(1, false, 0));
    assert.deepEqual(buildTextAfter(null)(by(2, true, 500)!), by(2, true));
    assert.deepEqual(buildTextBackwards(true)(by(1, false, 500)!), by(1, true, 500));
    assert.deepEqual(buildTextBy("byParagraph")(by(1, true, 500)!), by(1, true, 500));
    assert.equal(buildTextAfter(500)("allAtOnce"), "allAtOnce");
});

test("a text comes in by deeper levels, in its order and on its clicks", () => {
    const by = (level: number) => ({ byParagraph: { level, backwards: true, advanceAfter: 500 } });
    for (const level of ANIMATION_TEXT_LEVELS) assert.deepEqual(buildTextLevel(level)(by(2)), by(level));
    assert.equal(buildTextLevel(2)("whole"), "whole");
});

test("a text's shape plays with it, or stays out, where it has a fill or a line", () => {
    const text = (id: string, textBuild: Animation["textBuild"], withShape?: boolean) =>
        animation(id, id, { ...(textBuild && { textBuild }), ...(withShape !== undefined && { withShape }) });
    const by = { byParagraph: { level: 1 } };
    const list = [
        text("a", by, true),
        text("b", by, false),
        text("c", "allAtOnce", true),
        text("bare", by),
        text("whole", "whole"),
        text("picture", undefined),
    ];
    for (const withShape of [true, false])
        assert.deepEqual(textShapeCommands(list, withShape), [
            { setAnimationTextBuild: { ids: ["a", "b"], build: by, withShape } },
            { setAnimationTextBuild: { ids: ["c"], build: "allAtOnce", withShape } },
        ]);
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

test("what a selection is of on a slide", () => {
    const on = (selection: object): UDocSelection =>
        ({ presentation: { shapes: { container: { slide: "s1" }, selection } } }) as UDocSelection;
    const shapes = (...ids: string[]) => ({ slide: "s1", shapes: ids, animations: [] });
    assert.deepEqual(slideSelection(on({ shapes: ["1", "2"] })), shapes("1", "2"));
    assert.deepEqual(slideSelection(on({ shapeText: ["1", {}] })), shapes("1"));
    assert.equal(slideSelection(on({ shapes: [] })), null);
    const animations = (...ids: string[]): UDocSelection => ({ presentation: { animations: { slide: "s1", ids } } });
    assert.deepEqual(slideSelection(animations("a", "b")), { slide: "s1", shapes: [], animations: ["a", "b"] });
    assert.equal(slideSelection(animations()), null);
    assert.equal(slideSelection({ presentation: "none" }), null);
    assert.equal(slideSelection({ presentation: { slides: { ids: ["s1"] } } }), null);
    const notes = { presentation: { shapes: { container: { notes: "s1" }, selection: { shapes: ["1"] } } } };
    assert.equal(slideSelection(notes as UDocSelection), null);
    assert.equal(slideSelection(null), null);
});

test("an edit that makes animations says which", () => {
    const edited = (outcome: object) => ({ presentation: { animationEdited: { slide: "s1", outcome } } }) as never;
    assert.deepEqual(editedAnimations(edited({ animationsInserted: { ids: ["a", "b"] } })), ["a", "b"]);
    assert.deepEqual(editedAnimations(edited({ animationPropertiesUpdated: { ids: ["c"] } })), ["c"]);
    assert.deepEqual(editedAnimations(edited({ animationsReplaced: { ids: ["d"] } })), ["d"]);
    assert.deepEqual(editedAnimations(edited({ animationsDeleted: { ids: ["a"] } })), []);
    // Those that played it before go along the path drawn for it as well.
    const preset: AnimationPreset = { class: "path", key: "custom" };
    const switched = [{ setAnimationPreset: { ids: ["a", "b"], preset } }];
    assert.deepEqual(playedAnimations(switched, [edited({ animationsReplaced: { ids: ["c", "b"] } })]), [
        "a",
        "b",
        "c",
    ]);
    const made = [{ createAnimations: { shapes: ["1"], preset, start: "onClick" as const } }];
    assert.deepEqual(playedAnimations(made, [edited({ animationsInserted: { ids: ["d"] } })]), ["d"]);
});

test("a path is drawn from the first shape it moves", () => {
    const list = [animation("a", "1"), animation("b", "2"), animation("c", "2")];
    const outlines = { "1": [], "2": [], "3": [] };
    const now = shown(list, { selected: ["3", "1"], outlines });
    assert.equal(drawnFor(now, "animation")?.shape, "3");
    assert.equal(drawnFor(now, "addAnimation")?.shape, "3");
    // One is changed where it is picked, and another added to its shape.
    const picks = withPicked(now, ["c", "b"]);
    assert.equal(drawnFor(picks, "animation")?.shape, "2");
    assert.equal(drawnFor(picks, "addAnimation")?.shape, "2");
    for (const none of [
        null,
        shown(list, { outlines }),
        shown(list, { selected: ["3"] }),
        shown(list, { selected: ["3"], outlines, editable: false }),
    ]) {
        assert.equal(drawnFor(none, "addAnimation"), null);
    }
    // It is drawn for something else once what it moves changes, and only then.
    const said = (next: ShownAnimations, picked: string[] = []) => drawnFor({ ...next, picked }, "animation")?.said;
    assert.equal(said(now), said({ ...now, list: list.slice(1) }));
    assert.notEqual(said(now), said({ ...now, selected: ["3"] }));
    assert.notEqual(said(now), said({ ...now, slide: "s2" }));
    assert.equal(said(now, ["b"]), said({ ...now, selected: ["2"] }, ["b"]));
    assert.notEqual(said(now, ["b", "c"]), said({ ...now, list: list.slice(0, 2) }, ["b", "c"]));
});

const line = (x: number, y: number): Path => ({ segments: [{ moveTo: { x: 0, y: 0 } }, { lineTo: { x, y } }] });
const moving = (id: string, shape: string, path: Path, said: Partial<Animation> = {}): Animation =>
    animation(id, shape, {
        class: "path",
        motion: { end: { x: 0, y: 0 }, extent: { x0: 0, y0: 0, x1: 0, y1: 0 }, path },
        ...said,
    });

test("the paths of one click that go the same way from one shape are drawn as one", () => {
    const [right, down] = [line(0.25, 0), line(0, 0.25)];
    const paths = motionPaths([
        moving("a", "1", right),
        animation("b", "1", { start: "withPrevious" }),
        // A text's paragraphs go with their shape.
        moving("c", "1", right, { start: "withPrevious" }),
        moving("d", "1", down, { start: "withPrevious" }),
        moving("e", "2", right, { start: "withPrevious" }),
        // The next click takes it the same way again.
        moving("f", "1", right),
        // One along several paths has none to show.
        animation("g", "2", { motion: { end: { x: 0, y: 0 }, extent: { x0: 0, y0: 0, x1: 0, y1: 0 } } }),
    ]);
    assert.deepEqual(paths, [
        { shape: "1", ids: ["a", "c"], path: right },
        { shape: "1", ids: ["d"], path: down },
        { shape: "1", ids: ["f"], path: right },
        { shape: "2", ids: ["e"], path: right },
    ]);
});

test("paths are reversed each its own way, and only where all have one", () => {
    const [right, down] = [line(0.25, 0), line(0, 0.25)];
    const back = (x: number, y: number): Path => ({ segments: [{ moveTo: { x, y } }, { lineTo: { x: 0, y: 0 } }] });
    const list = [moving("a", "1", right), moving("b", "2", down), moving("c", "3", right)];
    assert.deepEqual(reverseCommands(list), [
        { patchAnimations: { ids: ["a", "c"], patch: { path: back(0.25, 0) } } },
        { patchAnimations: { ids: ["b"], patch: { path: back(0, 0.25) } } },
    ]);
    assert.deepEqual(reverseCommands([...list, animation("d", "4")]), []);
    assert.deepEqual(reverseCommands([]), []);
});

test("a move goes on or back a place in its sequence, and stops at its ends", () => {
    const list = [
        ...["a", "b", "c", "d"].map((id) => animation(id, id)),
        animation("e", "1", { trigger: "9" }),
        animation("f", "1", { trigger: "9" }),
    ];
    const to = (moved: string[], step: number) => {
        const command = moveCommand(list, moved, step);
        return command && "reorderAnimations" in command ? command.reorderAnimations : null;
    };
    assert.deepEqual(to(["b"], 1), { ids: ["b"], to: 2 });
    assert.deepEqual(to(["b"], -1), { ids: ["b"], to: 0 });
    assert.deepEqual(to(["b", "c"], 1), { ids: ["b", "c"], to: 2 });
    assert.deepEqual(to(["c"], -list.length), { ids: ["c"], to: 0 });
    assert.deepEqual(to(["b"], list.length), { ids: ["b"], to: 3 });
    assert.equal(to(["a"], -1), null);
    assert.equal(to(["d"], 1), null);
    assert.equal(to(["e"], -1), null);
    assert.deepEqual(to(["e"], 1), { ids: ["e"], to: 1 });
    assert.equal(to([], 1), null);
});

test("a timing bar runs from an animation's start to its last turn's end", () => {
    const until = (id: string, said: Partial<Animation>) => {
        const { totalDuration: _, ...endless } = animation(id, "4", said);
        return endless;
    };
    const { spans, scale } = animationSpans([
        animation("a", "1", { begin: 0 }),
        // Whatever makes it longer than one turn.
        animation("b", "2", { begin: 500, duration: 1000, totalDuration: 3000 }),
        until("c", { begin: 200, repeats: "untilNextClick" }),
        { ...until("d", { begin: 4000 }), duration: undefined },
        animation("e", "5"),
        until("f", { begin: 4200, autoReverse: true, repeats: "untilSlideEnds" }),
    ] as Animation[]);
    assert.deepEqual(Object.fromEntries(spans), {
        a: { begin: 0, end: 500 },
        b: { begin: 500, end: 3500 },
        c: { begin: 200, end: null },
        d: { begin: 4000, end: null },
        f: { begin: 4200, end: null },
    });
    // Room for one turn of those nothing ends, there and back, past where they start.
    assert.equal(scale, 5200);
    // Short ones aren't drawn as long as a second is.
    assert.equal(animationSpans([animation("a", "1", { begin: 0 })]).scale, 1000);
});

test("a paragraph placed has marks of its own, and one that isn't is its shape's", () => {
    const of = (id: string, paragraph: number, said: Partial<Animation> = {}) =>
        animation(id, "1", {
            target: { shape: "1", name: "Body", paragraphs: { first: paragraph, last: paragraph } },
            ...said,
        });
    const list = [
        animation("a", "1", { start: "withPrevious" }),
        of("b", 0),
        of("c", 1),
        of("d", 1, { start: "withPrevious" }),
        of("e", 2, { start: "withPrevious" }),
        of("f", 0),
    ];
    const at = { x: 10, y: 10 };
    const paragraphs = {
        "1": [
            { text: "One", at },
            { text: "Two", at },
            { text: "", at: null },
        ],
    };
    assert.deepEqual(animationMarks(list, paragraphs).get("1"), [
        { click: 0, paragraph: null, ids: ["a"] },
        { click: 1, paragraph: 0, ids: ["b"] },
        { click: 2, paragraph: 1, ids: ["c", "d"] },
        { click: 2, paragraph: null, ids: ["e"] },
        { click: 3, paragraph: 0, ids: ["f"] },
    ]);
    // Without their places, one for each click.
    assert.deepEqual(
        animationMarks(list)
            .get("1")!
            .map(({ click, ids }) => [click, ids.join("")]),
        [
            [0, "a"],
            [1, "b"],
            [2, "cde"],
            [3, "f"],
        ],
    );
});

test("what an animation plays on is called by its text, its name, or its kind", () => {
    const on = shown([], {
        shapes: {
            "1": { text: "Revenue is up", name: "Title 1", kind: "shape" },
            "2": { text: "", name: "Picture 4", kind: "picture" },
            "3": { text: "", name: "", kind: "connector" },
            "4": { text: "One Two", name: "Content 2", kind: "shape" },
            "5": { text: "A long line ".repeat(8).trim(), name: "Note", kind: "shape" },
            "6": { text: "Card", name: "Rectangle 1", kind: "shape" },
            "7": { text: "Card", name: "Rectangle 2", kind: "shape" },
            "8": { text: "Copy", name: "Note", kind: "shape" },
            "9": { text: "Copy", name: "Note", kind: "shape" },
        },
        paragraphs: {
            "4": [
                { text: "One", at: null },
                { text: "", at: null },
            ],
        },
    });
    assert.deepEqual(
        ["1", "2", "3", "gone"].map((id) => shapeLabel(on, id, i18n)),
        ["Revenue is up", "Picture 4", "Line", "Shape"],
    );
    const paragraph = (first: number, last = first) =>
        animation("a", "4", { target: { shape: "4", name: "Content 2", paragraphs: { first, last } } });
    const said = (one: Animation) => [animationTarget(on, one, i18n), animationPlace(on, one, i18n)];
    assert.deepEqual(said(animation("a", "1")), ["Revenue is up", "Title 1"]);
    assert.deepEqual(said(animation("a", "2")), ["Picture 4", null]);
    assert.deepEqual(said(animation("a", "3")), ["Line", null]);
    assert.deepEqual(said(paragraph(0, 1)), ["One", "Content 2, Paragraphs 1–2"]);
    assert.deepEqual(said(paragraph(1)), ["Paragraph 2", "Content 2, Paragraph 2"]);
    const { target: _, ...shapeless } = animation("a", "1");
    assert.deepEqual(said(shapeless), ["No shape", null]);
    // Two that say the same are told apart, where their names do.
    assert.deepEqual(
        ["6", "7", "8", "9"].map((id) => shapeLabel(on, id, i18n)),
        ["Card (Rectangle 1)", "Card (Rectangle 2)", "Copy", "Copy"],
    );
    // A trigger's is short enough for a menu.
    assert.equal(i18n.t(triggerLabel(on, "1", i18n)), "On Click of Revenue is up");
    assert.equal(i18n.t(triggerLabel(on, "5", i18n)), "On Click of A long line A long line A long line A lo…");
    assert.equal(secondsLabel(1250, "en"), "1.25s");
});

test("a row says how long a turn takes and how often, one for a time how long in all", () => {
    const said = (duration: number | null, repeats: Animation["repeats"]) => lastingLabel(duration, repeats, i18n);
    assert.equal(said(2000, { times: 1 }), "2s");
    assert.equal(said(2000, { times: 3 }), "2s ×3");
    assert.equal(said(2000, "untilSlideEnds"), "2s ∞");
    assert.equal(said(2000, { for: 7500 }), "2s for 7.5s");
    // One that takes no time to speak of: what it plays for in all.
    assert.equal(said(null, { for: 7500 }), "7.5s");
    assert.equal(said(null, { times: 1 }), "");
    assert.equal(i18n.t(repeatLabel({ for: 7500 }, "en")), "For 7.5s");
    assert.equal(i18n.t(repeatLabel({ times: 1 }, "en")), "(none)");
});

test("a shape that plays an animation can be picked to, though others can't", () => {
    const on = shown([], { clickable: ["1", "2"] });
    assert.deepEqual(triggersFor(on, []), ["1", "2"]);
    assert.deepEqual(triggersFor(on, [animation("a", "1", { trigger: "7" })]), ["1", "2", "7"]);
});
