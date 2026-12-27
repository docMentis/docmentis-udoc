// What the Animation tab, the Animation Pane and the marks on the slide make of
// a slide's animations: which of them they act on, what those agree on, the
// clicks they play at, and the edits written. Apart from the controls.
import { clickNumbers, resolvedColorDisplay, reversedPath } from "@docmentis/udoc-ui/internal";
import type { PaintDisplay } from "@docmentis/udoc-ui/internal";
import type {
    Animation,
    AnimationCommand,
    AnimationId,
    AnimationPatch,
    AnimationPreset,
    AnimationRepeats,
    AnimationStart,
    AnimationTextBuild,
    Path,
    UDocSelection,
} from "@docmentis/udoc-wasm";
import type { AnimationOption } from "./animation-gallery.js";
import type { ShownAnimations, SlideShapes } from "./worker/protocol.js";

/** The shortest and longest an animation takes, in milliseconds. */
export const ANIMATION_DURATION_RANGE = { min: 10, max: 59_000 } as const;

/** The least and most time an animation waits, in milliseconds. */
export const ANIMATION_DELAY_RANGE = { min: 0, max: 59_000 } as const;

/** What an animation can start on. */
export const ANIMATION_STARTS: readonly AnimationStart[] = ["onClick", "withPrevious", "afterPrevious"];

/** How often an animation can be made to play, as PowerPoint offers it. */
export const ANIMATION_REPEATS: readonly AnimationRepeats[] = [
    ...[1, 2, 3, 4, 5, 10].map((times) => ({ times })),
    "untilNextClick",
    "untilSlideEnds",
];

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

/** The shapes of a slide `selection` is of — those picked, or the one whose text
 *  or cells are — or null for a selection of anything else. */
export function selectedSlideShapes(selection: UDocSelection | null): SlideShapes | null {
    if (!selection || !("presentation" in selection)) return null;
    const on = selection.presentation;
    if (on === "none" || !("shapes" in on) || !("slide" in on.shapes.container)) return null;
    const { container, selection: within } = on.shapes;
    const shapes =
        "shapes" in within ? within.shapes : ["shapeText" in within ? within.shapeText[0] : within.shapeTable[0]];
    return shapes.length > 0 ? { slide: container.slide, shapes: [...shapes] } : null;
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

/** The animations the controls act on: those `picked`, or else all those of the
 *  shapes selected. None of a slide whose animations aren't edited one by one. */
export function actedAnimations(shown: ShownAnimations | null, picked: readonly AnimationId[]): readonly Animation[] {
    if (!shown?.editable) return [];
    const picks = shown.list.filter(({ id }) => picked.includes(id));
    if (picks.length > 0) return picks;
    return shown.list.filter(({ target }) => target && shown.selected.includes(target.shape));
}

/** What the animations the controls act on play: null where there are none, and
 *  undefined where they differ, as they do beside a shape selected that plays
 *  nothing, or are custom ones. */
export function shownPreset(
    shown: ShownAnimations | null,
    picked: readonly AnimationId[],
): Pick<AnimationPreset, "class" | "key"> | null | undefined {
    const animations = actedAnimations(shown, picked);
    if (animations.length === 0) return null;
    const animated = shapesOf(animations);
    if (shown?.selected.some((shape) => !animated.includes(shape))) return undefined;
    return agreed(animations, ({ preset }) => preset && { class: preset.class, key: preset.key });
}

/** What the color `animations`, some of `shown`, bring shows as: null where one
 *  brings none. */
export function shownColor(shown: ShownAnimations | null, animations: readonly Animation[]): PaintDisplay | null {
    if (animations.length === 0 || animations.some(({ color }) => !color)) return null;
    const color = agreed(animations, (animation) => animation.color);
    if (!color) return { kind: "mixed" };
    const hex = shown?.colors[animations[0]!.id];
    return hex ? resolvedColorDisplay(color, hex) : { kind: "unknown" };
}

/** Whether what is `picked` of `shown` is some of a text's paragraphs, which don't
 *  play what recolors their shape: all of a text built by them does. */
export function picksParagraphs(shown: ShownAnimations | null, picked: readonly AnimationId[]): boolean {
    const picks = shown?.list.filter(({ id }) => picked.includes(id)) ?? [];
    const leaves = (shape: string): boolean =>
        shown!.list.some(
            ({ id, target, textBuild }) => textBuild !== undefined && target?.shape === shape && !picked.includes(id),
        );
    return (
        picks.length > 0 &&
        picks.every(({ target, textBuild }) => target?.paragraphs && (textBuild === undefined || leaves(target.shape)))
    );
}

/** The edit that has the animations `picked` of `shown` play `preset`, or, with
 *  none picked, the shapes selected play it and nothing else: on a click, those
 *  that played nothing. */
export function pickCommand(
    shown: ShownAnimations,
    picked: readonly AnimationId[],
    preset: AnimationPreset,
): AnimationCommand {
    const ids = shown.list.map(({ id }) => id).filter((id) => picked.includes(id));
    return ids.length > 0
        ? { setAnimationPreset: { ids, preset } }
        : { replaceAnimations: { shapes: [...shown.selected], preset, start: "onClick" } };
}

/** What a pick of the gallery does: has what is acted on play it, or adds it to
 *  the shapes selected. */
export type GalleryMenu = "pickAnimation" | "addAnimation";

/** What a path drawn on `shown` for `menu` would move: the shape it is drawn from,
 *  the first of them, and all it depends on, for one drawn meanwhile to end once
 *  that is no longer so. Null where there is none on show. */
export function drawnFor(
    shown: ShownAnimations | null,
    picked: readonly AnimationId[],
    menu: GalleryMenu,
): { readonly shape: string; readonly said: string } | null {
    if (!shown?.editable) return null;
    const picks = menu === "pickAnimation" ? shown.list.filter(({ id }) => picked.includes(id)) : [];
    const shape = picks.length > 0 ? shapesOf(picks)[0] : shown.selected[0];
    if (shape === undefined || !shown.outlines[shape]) return null;
    const ids = picks.map(({ id }) => id);
    return { shape, said: JSON.stringify([shown.slide, ids, ids.length > 0 ? [] : shown.selected]) };
}

const sameShapes = (a: readonly string[], b: readonly string[]): boolean =>
    a.length === b.length && a.every((shape) => b.includes(shape));

/** The picks that stand once `next` is read after `before`: all of them, but
 *  none once other shapes than theirs are selected, or another slide shows. */
export function picksKept(
    picked: readonly AnimationId[],
    before: ShownAnimations | null,
    next: ShownAnimations | null,
): readonly AnimationId[] {
    if (picked.length === 0) return picked;
    if (!next || (before && before.slide !== next.slide)) return [];
    if (!before || sameShapes(before.selected, next.selected)) return picked;
    const theirs = shapesOf(next.list.filter(({ id }) => picked.includes(id)));
    return sameShapes(theirs, next.selected) ? picked : [];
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
    for (const { id, begin, duration, repeats } of list) {
        if (begin === undefined) continue;
        const turns = typeof repeats === "string" ? null : repeats.times;
        const end = duration === undefined || turns === null ? null : begin + duration * turns;
        spans.set(id, { begin, end });
        scale = Math.max(scale, end ?? begin + (duration ?? LEAST_SCALE));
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

/** The edits that give each of `animations`, all of one preset, its option
 *  `option`: one, but where a preset has two things to choose and they differ in
 *  the other, which each keeps. */
export function optionCommands(animations: readonly Animation[], option: AnimationOption): AnimationCommand[] {
    const sets = new Map<string, { ids: AnimationId[]; preset: AnimationPreset }>();
    for (const { id, preset } of animations) {
        if (!preset) continue;
        const variant = option.pick(preset.variant);
        const set = sets.get(variant) ?? { ids: [], preset: { class: preset.class, key: preset.key, variant } };
        set.ids.push(id);
        sets.set(variant, set);
    }
    return [...sets.values()].map((set) => ({ setAnimationPreset: set }));
}
