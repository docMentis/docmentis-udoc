// What the Animation tab, the Animation Panel and the marks on the slide make of
// a slide's animations: which of them are picked, what those agree on, the
// clicks they play at, and the edits written. Apart from the controls.
import { clickNumbers, resolvedColorDisplay, reversedPath } from "@docmentis/udoc-ui/internal";
import type { PaintDisplay } from "@docmentis/udoc-ui/internal";
import type {
    Animation,
    AnimationAfterEffect,
    AnimationCommand,
    AnimationEasing,
    AnimationId,
    AnimationPatch,
    AnimationPreset,
    AnimationRepeats,
    AnimationStart,
    AnimationTextBuild,
    AnimationTextPace,
    AnimationTextUnit,
    AnimationTextUnitDelay,
    PaintColor,
    Path,
    UDocSelection,
} from "@docmentis/udoc-wasm";
import type { AnimationOption } from "./animation-gallery.js";
import type { ShownAnimations, SlideSelection } from "./worker/protocol.js";

/** The shortest and longest an animation takes, in milliseconds. */
export const ANIMATION_DURATION_RANGE = { min: 10, max: 59_000 } as const;

/** The least and most time an animation waits, in milliseconds. */
export const ANIMATION_DELAY_RANGE = { min: 0, max: 59_000 } as const;

/** What an animation can start on. */
export const ANIMATION_STARTS: readonly AnimationStart[] = ["onClick", "withPrevious", "afterPrevious"];

/** How many times an animation can be made to play, as PowerPoint offers it. */
export const ANIMATION_REPEAT_COUNTS = [1, 2, 3, 4, 5, 10] as const;

/** How often one can be made to play, as PowerPoint offers it. */
export const ANIMATION_REPEATS: readonly AnimationRepeats[] = [
    ...ANIMATION_REPEAT_COUNTS.map((times) => ({ times })),
    "untilNextClick",
    "untilSlideEnds",
];

/** The least and most times one can be typed to play. */
export const ANIMATION_REPEAT_RANGE = { min: 1, max: 1000 } as const;

/** The shortest and longest one can be typed to play again and again for, in milliseconds. */
export const ANIMATION_REPEAT_TIME_RANGE = { min: 10, max: 3_600_000 } as const;

/** How a shape's text can play its animation, as PowerPoint's Effect Options have
 *  it. Built by its paragraphs, those of the first level start on a click. */
export const ANIMATION_TEXT_BUILDS = {
    asOneObject: "whole",
    allAtOnce: "allAtOnce",
    byParagraph: { byParagraph: { level: 1 } },
} as const satisfies Record<string, AnimationTextBuild>;

/** Which of {@link ANIMATION_TEXT_BUILDS} those of `animations` that build a text
 *  build it as, undefined where they differ or none does. A text built by
 *  paragraphs of deeper levels is built by paragraph too. */
export function agreedTextBuild(animations: readonly Animation[]): keyof typeof ANIMATION_TEXT_BUILDS | undefined {
    const built = animations.filter(({ textBuild }) => textBuild !== undefined);
    return agreed(built, ({ textBuild }) =>
        textBuild === "whole" ? "asOneObject" : textBuild === "allAtOnce" ? "allAtOnce" : "byParagraph",
    );
}

/** How a text built as `held` is to be built. */
export type AnimationTextBuildChange = (held: AnimationTextBuild) => AnimationTextBuild;

/** The change that has a text built as `kind` of {@link ANIMATION_TEXT_BUILDS} says.
 *  One built by its paragraphs goes on as it is, whatever their levels, order and
 *  clicks. */
export function buildTextBy(kind: keyof typeof ANIMATION_TEXT_BUILDS): AnimationTextBuildChange {
    return (held) => (kind === "byParagraph" && typeof held === "object" ? held : ANIMATION_TEXT_BUILDS[kind]);
}

/** How many levels of paragraphs a text can be built by, PowerPoint's Group Text. */
export const ANIMATION_TEXT_LEVELS = [1, 2, 3, 4, 5] as const;

/** The change that has each paragraph of a text's first `level` levels come in on its
 *  own, and those under them with the one before, where it is built by them. */
export function buildTextLevel(level: number): AnimationTextBuildChange {
    return (held) => (typeof held === "object" ? { byParagraph: { ...held.byParagraph, level } } : held);
}

/** The change that has a text's last paragraph come first, or its first, as
 *  `backwards` says, where it is built by them. */
export function buildTextBackwards(backwards: boolean): AnimationTextBuildChange {
    return (held) => (typeof held === "object" ? { byParagraph: { ...held.byParagraph, backwards } } : held);
}

/** The change that has a text's paragraphs come in by themselves, each `after`
 *  milliseconds behind those before it, or each on a click for null, where it is
 *  built by them. */
export function buildTextAfter(after: number | null): AnimationTextBuildChange {
    return (held) => {
        if (typeof held === "string") return held;
        const { advanceAfter: _, ...clicked } = held.byParagraph;
        return { byParagraph: after === null ? clicked : { ...clicked, advanceAfter: after } };
    };
}

/** The commands that build the texts `animations` play another way. */
export type AnimationTextEdit = (animations: readonly Animation[]) => AnimationCommand[];

/** The commands that make `change` of the texts `animations` build, one for each way
 *  they are to be built. */
export function textBuildCommands(
    animations: readonly Animation[],
    change: AnimationTextBuildChange,
): AnimationCommand[] {
    return textBuildsOf(animations, change).map((setAnimationTextBuild) => ({ setAnimationTextBuild }));
}

/** The commands that have the shapes whose text `animations` build play with it, or
 *  stay out, as `withShape` says: those that have a fill or a line to play. */
export function textShapeCommands(animations: readonly Animation[], withShape: boolean): AnimationCommand[] {
    const texts = animations.filter((animation) => animation.withShape !== undefined);
    return textBuildsOf(texts, (held) => held).map((built) => ({ setAnimationTextBuild: { ...built, withShape } }));
}

/** Those of `animations` that build a text, by what `change` makes of how they do. */
function textBuildsOf(
    animations: readonly Animation[],
    change: AnimationTextBuildChange,
): { ids: AnimationId[]; build: AnimationTextBuild }[] {
    const builds = new Map<string, { ids: AnimationId[]; build: AnimationTextBuild }>();
    for (const { id, textBuild } of animations) {
        if (textBuild === undefined) continue;
        const build = change(textBuild);
        const key = JSON.stringify(build);
        const same = builds.get(key);
        if (same) same.ids.push(id);
        else builds.set(key, { ids: [id], build });
    }
    return [...builds.values()];
}

/** What `selection` selects of a slide — shapes, one whose text or cells are, or
 *  animations — or null for a selection of anything else. */
export function slideSelection(selection: UDocSelection | null): SlideSelection | null {
    if (!selection || !("presentation" in selection)) return null;
    const on = selection.presentation;
    if (on === "none") return null;
    if ("animations" in on) {
        const { slide, ids } = on.animations;
        return ids.length > 0 ? { slide, shapes: [], animations: [...ids] } : null;
    }
    if (!("shapes" in on) || !("slide" in on.shapes.container)) return null;
    const { container, selection: within } = on.shapes;
    const shapes =
        "shapes" in within ? within.shapes : ["shapeText" in within ? within.shapeText[0] : within.shapeTable[0]];
    return shapes.length > 0 ? { slide: container.slide, shapes: [...shapes], animations: [] } : null;
}

/** The shapes `animations` play on, each once. */
export function shapesOf(animations: readonly Animation[]): string[] {
    return [...new Set(animations.flatMap(({ target }) => target?.shape ?? []))];
}

/** The shapes a click on which can be made to play `animations` of `shown`, beside
 *  the one that does. */
export function triggersFor(shown: ShownAnimations, animations: readonly Animation[]): readonly string[] {
    const own = animations.flatMap(({ trigger }) => trigger ?? []);
    return [...new Set([...shown.clickable, ...own])];
}

/** `shown` with the animations `ids` picked in it, as it is read once they are
 *  selected. */
export function withPicked(shown: ShownAnimations, ids: readonly AnimationId[]): ShownAnimations {
    const picks = shown.list.filter(({ id }) => ids.includes(id));
    return { ...shown, picked: picks.map(({ id }) => id), selected: shapesOf(picks) };
}

/** The animations picked, which are all the controls act on: a shape selected picks
 *  none of its own. None of a slide whose animations aren't edited one by one. */
export function pickedAnimations(shown: ShownAnimations | null): readonly Animation[] {
    return shown?.editable ? shown.list.filter(({ id }) => shown.picked.includes(id)) : [];
}

/** The menus that are the gallery: Animation, and Add Animation, the tab's and the
 *  Animation Panel's. */
export type GalleryMenu = "animation" | "addAnimation";

/** The animations a pick of `menu` changes: those picked, for Animation. With none,
 *  it adds one to the shapes selected, as Add Animation always does. */
export function changedAnimations(shown: ShownAnimations | null, menu: GalleryMenu): readonly Animation[] {
    return menu === "animation" ? pickedAnimations(shown) : [];
}

/** The preset those a pick of Animation changes all play, or undefined where it adds,
 *  or they differ or are custom ones. */
export function changedPreset(shown: ShownAnimations | null): Pick<AnimationPreset, "class" | "key"> | undefined {
    return agreed(
        changedAnimations(shown, "animation"),
        ({ preset }) => preset && { class: preset.class, key: preset.key },
    );
}

/** The edit a pick of `preset` in `menu` is: the animations it changes play that, or
 *  the shapes selected play it too, on a click, beside what they have. Null with
 *  nothing selected. */
export function pickCommand(
    shown: ShownAnimations,
    menu: GalleryMenu,
    preset: AnimationPreset,
): AnimationCommand | null {
    const ids = changedAnimations(shown, menu).map(({ id }) => id);
    if (ids.length > 0) return { setAnimationPreset: { ids, preset } };
    if (shown.selected.length === 0) return null;
    return { createAnimations: { shapes: [...shown.selected], preset, start: "onClick" } };
}

/** What the color `animations`, some of `shown`, bring shows as: null where one
 *  brings none. */
export function shownColor(shown: ShownAnimations | null, animations: readonly Animation[]): PaintDisplay | null {
    return colorDisplay(animations, ({ color }) => color, shown?.colors);
}

/** What the color `animations`, some of `shown`, dim their shapes to shows as: null
 *  where one dims its to none. */
export function shownDim(shown: ShownAnimations | null, animations: readonly Animation[]): PaintDisplay | null {
    const dim = ({ afterEffect }: Animation) => (typeof afterEffect === "object" ? afterEffect.dim : undefined);
    return colorDisplay(animations, dim, shown?.dims);
}

/** What the color `read` finds in each of `animations` shows as, one of `hexes`: null
 *  where it finds none in one. */
function colorDisplay(
    animations: readonly Animation[],
    read: (animation: Animation) => PaintColor | undefined,
    hexes: Readonly<Record<AnimationId, string>> = {},
): PaintDisplay | null {
    if (animations.length === 0 || animations.some((animation) => !read(animation))) return null;
    const color = agreed(animations, read);
    if (!color) return { kind: "mixed" };
    const hex = hexes[animations[0]!.id];
    return hex ? resolvedColorDisplay(color, hex) : { kind: "unknown" };
}

/** Whether what is picked of `shown` is some of a text's paragraphs, which don't
 *  play what recolors their shape: all of a text built by them does. */
export function picksParagraphs(shown: ShownAnimations): boolean {
    const picks = pickedAnimations(shown);
    const leaves = (shape: string): boolean =>
        shown.list.some(
            ({ id, target, textBuild }) =>
                textBuild !== undefined && target?.shape === shape && !shown.picked.includes(id),
        );
    return (
        picks.length > 0 &&
        picks.every(({ target, textBuild }) => target?.paragraphs && (textBuild === undefined || leaves(target.shape)))
    );
}

/** What a path drawn on `shown` for `menu` would move: the shape it is drawn from,
 *  the first of them, and all it depends on, for one drawn meanwhile to end once
 *  that is no longer so. Null where there is none on show. */
export function drawnFor(
    shown: ShownAnimations | null,
    menu: GalleryMenu,
): { readonly shape: string; readonly said: string } | null {
    if (!shown?.editable) return null;
    const changed = changedAnimations(shown, menu);
    const shape = (changed.length > 0 ? shapesOf(changed) : shown.selected)[0];
    if (shape === undefined || !shown.outlines[shape]) return null;
    const ids = changed.map(({ id }) => id);
    return { shape, said: JSON.stringify([shown.slide, ids, ids.length > 0 ? [] : shown.selected]) };
}

/** What `read` says of each of `animations`, where they all agree, else
 *  undefined. */
export function agreed<T>(animations: readonly Animation[], read: (animation: Animation) => T): T | undefined {
    const [first, ...rest] = animations;
    if (!first) return undefined;
    const value = read(first);
    const said = JSON.stringify(value);
    return rest.every((other) => JSON.stringify(read(other)) === said) ? value : undefined;
}

/** Whether `animation` takes any time, so that it can take another: Appear is
 *  over as it starts. One that nothing ends can be given an end. */
export function takesTime({ duration }: Animation): boolean {
    return duration === undefined || duration >= ANIMATION_DURATION_RANGE.min;
}

/** The times of an animation a field sets. */
export interface AnimationTime {
    readonly range: { readonly min: number; readonly max: number };
    /** What `animation` says, null for none. */
    read(animation: Animation): number | null;
    patch(milliseconds: number): AnimationPatch;
}

export const ANIMATION_DURATION: AnimationTime = {
    range: ANIMATION_DURATION_RANGE,
    read: (animation) => (takesTime(animation) ? (animation.duration ?? null) : null),
    patch: (duration) => ({ duration }),
};

export const ANIMATION_DELAY: AnimationTime = {
    range: ANIMATION_DELAY_RANGE,
    read: (animation) => animation.delay,
    patch: (delay) => ({ delay }),
};

/** What a change sets of an animation, or null for one it leaves as it is. */
export type AnimationChange = (
    animation: Animation,
) => Pick<AnimationPatch, "afterEffect" | "autoReverse" | "bounce" | "easing" | "parameter" | "textUnit"> | null;

/** The edits that `change` makes to `animations`: one for all it sets alike. */
export function changeCommands(animations: readonly Animation[], change: AnimationChange): AnimationCommand[] {
    const sets = new Map<string, { ids: AnimationId[]; patch: AnimationPatch }>();
    for (const animation of animations) {
        const patch = change(animation);
        if (!patch) continue;
        const key = JSON.stringify(patch);
        const ids = sets.get(key)?.ids ?? [];
        ids.push(animation.id);
        sets.set(key, { ids, patch });
    }
    return [...sets.values()].map((set) => ({ patchAnimations: set }));
}

/** Whether `animation` plays its shape's sound or video. */
export function playsMedia({ class: of }: Animation): boolean {
    return of === "mediaCall" || of === "verb";
}

/** Whether `animation` can speed up as it starts, slow down as it ends and play back
 *  again: one that takes time, but to play a sound or a video. */
export function takesEasing(animation: Animation): boolean {
    return animation.duration !== undefined && takesTime(animation) && !playsMedia(animation);
}

/** Whether `animation` can bounce as it ends: one that moves, turns or sizes its shape. */
export function takesBounce(animation: Animation): boolean {
    return animation.bounce !== undefined && takesEasing(animation);
}

/** A part of an animation's time it is eased for: it speeds up from its `start`, and
 *  slows down to its `end` or has a `bounce` there. */
export type AnimationEasedPart = keyof AnimationEasing | "bounce";

/** How long `animation` is eased for `at` that part of its time, in milliseconds. */
export function easedFor({ bounce, duration = 0, easing }: Animation, at: AnimationEasedPart): number {
    return ((at === "bounce" ? bounce : easing?.[at]) ?? 0) * duration;
}

/** The change that has an animation eased `at` that part of its time for
 *  `milliseconds`, or for all it takes where that is less. What it does at the other
 *  end gives way where the two are longer than that, and slowing down and bouncing take
 *  each other's place. None for one that can't. */
export function easedOver(at: AnimationEasedPart, milliseconds: number): AnimationChange {
    return (animation) => {
        if (!(at === "bounce" ? takesBounce : takesEasing)(animation)) return null;
        const { bounce = 0, easing = { start: 0, end: 0 } } = animation;
        const part = Math.min(1, milliseconds / animation.duration!);
        const left = (held: number) => Math.min(held, 1 - part);
        const replaced = (held: number) => (part > 0 ? 0 : held);
        const [eased, bounced] = {
            start: [{ start: part, end: left(easing.end) }, left(bounce)] as const,
            end: [{ start: left(easing.start), end: part }, replaced(bounce)] as const,
            bounce: [{ start: left(easing.start), end: replaced(easing.end) }, part] as const,
        }[at];
        return { easing: eased, ...(bounced === bounce ? {} : { bounce: bounced }) };
    };
}

/** What can become of a shape once its animation has played, beside its dimming to a
 *  color: it stays as it is, or goes, then or on the next click. */
export const ANIMATION_AFTER_EFFECTS = ["stay", "hide", "hideOnNextClick"] as const satisfies AnimationAfterEffect[];

/** The change that has `afterEffect` become of an animation's shape: none of one that
 *  plays on none, or plays a sound or a video. */
export function becoming(afterEffect: AnimationAfterEffect): AnimationChange {
    return ({ afterEffect: held }) => (held === undefined ? null : { afterEffect });
}

/** What an animation can play a text by: all of it together, its words or its letters. */
export const ANIMATION_TEXT_UNITS = ["together", "word", "letter"] as const;

export type AnimationTextUnitKind = (typeof ANIMATION_TEXT_UNITS)[number];

/** The longest one word or letter can be typed to wait after the one before, in
 *  milliseconds. */
export const ANIMATION_TEXT_UNIT_TIME = 59_000;

/** What that wait steps by, in seconds. */
export const TEXT_UNIT_STEP = 0.05;

/** What `unit` plays a text by. */
export function textUnitKind(unit: AnimationTextUnit): AnimationTextUnitKind {
    return unit === "together" ? unit : "word" in unit ? "word" : "letter";
}

/** What those of `animations` that play on a text play it by, each: none for ones that
 *  play on none. */
export function textUnitsOf(animations: readonly Animation[]): AnimationTextUnit[] {
    return animations.flatMap(({ textUnit }) => textUnit ?? []);
}

/** How `unit` goes through the words or letters of a text, null for all together. */
export function textUnitPace(unit: AnimationTextUnit): AnimationTextPace | null {
    if (unit === "together") return null;
    return "word" in unit ? unit.word : unit.letter;
}

/** The change that has an animation play its text by `kind`, waiting `delay` between
 *  them, or as long as it does. */
export function textBy(kind: AnimationTextUnitKind, delay?: AnimationTextUnitDelay): AnimationChange {
    const waits = delay ? { delay } : {};
    return ({ textUnit }) => {
        if (textUnit === undefined) return null;
        return { textUnit: kind === "together" ? kind : kind === "word" ? { word: waits } : { letter: waits } };
    };
}

/** The change that has an animation play its words or letters from the last to the
 *  first, or from the first, as `backwards` says. One that plays all of its text
 *  together has no way to go. */
export function textBackwards(backwards: boolean): AnimationChange {
    return ({ textUnit }) => {
        if (textUnit === undefined || textUnit === "together") return null;
        return { textUnit: "word" in textUnit ? { word: { backwards } } : { letter: { backwards } } };
    };
}

/** When an animation plays after its click, in milliseconds: from `begin` to `end`,
 *  null for one played until something else ends it. */
export interface AnimationSpan {
    readonly begin: number;
    readonly end: number | null;
}

/** The least the timing bars are drawn to the scale of, in milliseconds. */
const LEAST_SCALE = 1_000;

/** When each animation of `list` plays, but one that doesn't say, and the time the
 *  bars drawing them all stand for: the longest one's end, those with none ending
 *  past where one turn of them does. */
export function animationSpans(list: readonly Animation[]): {
    readonly spans: ReadonlyMap<AnimationId, AnimationSpan>;
    readonly scale: number;
} {
    const spans = new Map<AnimationId, AnimationSpan>();
    let scale = LEAST_SCALE;
    for (const { id, begin, duration = LEAST_SCALE, autoReverse, totalDuration } of list) {
        if (begin === undefined) continue;
        const end = totalDuration === undefined ? null : begin + totalDuration;
        spans.set(id, { begin, end });
        scale = Math.max(scale, end ?? begin + (autoReverse ? duration * 2 : duration));
    }
    return { spans, scale };
}

/** A mark of a shape: the click its animations play at, or null for those a
 *  shape's click plays, and the paragraph of its text they are of, or null for the
 *  whole shape. */
export interface AnimationMark {
    readonly click: number | null;
    readonly paragraph: number | null;
    readonly ids: readonly AnimationId[];
}

/** The marks of each shape animated, in the order its animations play: one for all
 *  that play at a click, and for a shape some of whose `paragraphs` are placed, one
 *  for each of those. */
export function animationMarks(
    list: readonly Animation[],
    paragraphs: ShownAnimations["paragraphs"] = {},
): ReadonlyMap<string, readonly AnimationMark[]> {
    const clicks = clickNumbers(list);
    const marks = new Map<string, { click: number | null; paragraph: number | null; ids: AnimationId[] }[]>();
    for (const { id, trigger, target } of list) {
        if (!target) continue;
        const click = trigger === undefined ? clicks.get(id)! : null;
        const first = target.paragraphs?.first;
        const paragraph = first !== undefined && paragraphs[target.shape]?.[first]?.at ? first : null;
        const own = marks.get(target.shape) ?? [];
        marks.set(target.shape, own);
        const mark = own.find((other) => other.click === click && other.paragraph === paragraph);
        if (mark) mark.ids.push(id);
        else own.push({ click, paragraph, ids: [id] });
    }
    return marks;
}

/** A path drawn over a slide: the way a shape goes, and the animations that take it
 *  there. */
export interface DrawnPath {
    readonly shape: string;
    readonly ids: readonly AnimationId[];
    readonly path: Path;
}

/** The paths the shapes of `list` move along. Those of one click that go the same
 *  way, as the paragraphs of a text do, are one. */
export function motionPaths(list: readonly Animation[]): readonly DrawnPath[] {
    const paths = new Map(list.flatMap(({ id, motion }) => (motion?.path ? [[id, motion.path] as const] : [])));
    return [...animationMarks(list)].flatMap(([shape, marks]) =>
        marks.flatMap(({ ids }) => {
            const ways = new Map<string, { ids: AnimationId[]; path: Path }>();
            for (const id of ids) {
                const path = paths.get(id);
                if (!path) continue;
                const said = JSON.stringify(path);
                const way = ways.get(said) ?? { ids: [], path };
                way.ids.push(id);
                ways.set(said, way);
            }
            return [...ways.values()].map((way) => ({ shape, ...way }));
        }),
    );
}

/** The edits that have each of `animations` go its path from the end to the start:
 *  one for those that go the same way. None where one goes along no path. */
export function reverseCommands(animations: readonly Animation[]): AnimationCommand[] {
    const ways = new Map<string, { ids: AnimationId[]; path: Path }>();
    for (const { id, motion } of animations) {
        if (!motion?.path) return [];
        const said = JSON.stringify(motion.path);
        const way = ways.get(said) ?? { ids: [], path: reversedPath(motion.path) };
        way.ids.push(id);
        ways.set(said, way);
    }
    return [...ways.values()].map(({ ids, path }) => ({ patchAnimations: { ids, patch: { path } } }));
}

/** The animations of `list` in the sequence `id` is in. */
export function sequenceOf(list: readonly Animation[], id: AnimationId): readonly Animation[] {
    const found = list.find((animation) => animation.id === id);
    return found ? list.filter(({ trigger }) => trigger === found.trigger) : [];
}

/**
 * The edit that moves `ids` as one before the animation `before` of their
 * sequence, or past its last for null — or null where that leaves the order as it
 * is. Those of `ids` in another sequence than the first stay where they are.
 */
export function reorderCommand(
    list: readonly Animation[],
    ids: readonly AnimationId[],
    before: AnimationId | null,
): AnimationCommand | null {
    const first = list.find(({ id }) => ids.includes(id));
    if (!first) return null;
    const sequence = sequenceOf(list, first.id).map(({ id }) => id);
    const moved = sequence.filter((id) => ids.includes(id));
    const drop = before === null ? sequence.length : sequence.indexOf(before);
    if (drop < 0) return null;
    // Where it lands among those that stay.
    const to = sequence.slice(0, drop).filter((id) => !moved.includes(id)).length;
    const rest = sequence.filter((id) => !moved.includes(id));
    const after = [...rest.slice(0, to), ...moved, ...rest.slice(to)];
    return after.every((id, index) => id === sequence[index]) ? null : { reorderAnimations: { ids: moved, to } };
}

/** The edit that moves `ids` as one `step` places on in their sequence, or back for
 *  one below 0, or null where they are at its end already. */
export function moveCommand(
    list: readonly Animation[],
    ids: readonly AnimationId[],
    step: number,
): AnimationCommand | null {
    const first = list.find(({ id }) => ids.includes(id));
    if (!first) return null;
    const sequence = sequenceOf(list, first.id).map(({ id }) => id);
    const moved = sequence.filter((id) => ids.includes(id));
    const at = step < 0 ? sequence.indexOf(moved[0]!) : sequence.indexOf(moved[moved.length - 1]!) + 1;
    return reorderCommand(list, ids, sequence[Math.max(0, at + step)] ?? null);
}

/** The edit that gives `animations`, all of one preset, its option `option`. */
export function optionCommand(animations: readonly Animation[], { variant }: AnimationOption): AnimationCommand {
    const { class: of, key } = animations[0]!.preset!;
    return { setAnimationPreset: { ids: animations.map(({ id }) => id), preset: { class: of, key, variant } } };
}
