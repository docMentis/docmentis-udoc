// How the thumbnails draw a deck's slide binding places, as the canvas draws
// one around its slide: a tall [ and ] around the cards each holds, 5px clear
// of them, a run around another 5px further out on every side, and each run's
// binding bar on its opening bracket's top-left corner, a run's bar stacked
// over those of the runs inside it beginning at the same card, its brackets
// reaching up to it. The strip makes room for them: between cards, for the
// bars and the brackets' ends, and at its sides, for the outermost brackets.

import type { SlideBindingRun } from "./state.js";

/** How far outside the cards it holds a run's brackets stand, CSS px, where no
 *  run stands inside it, as the canvas's stand outside a slide. */
export const BRACKET_GAP = 5;
/** How much further out a run's brackets stand for each ring of runs inside
 *  it, CSS px. */
export const BRACKET_STEP = 5;
/** How far a bracket's ends reach in towards what it holds, CSS px. */
export const BRACKET_TICK = 5;
/** A bracket's stroke, CSS px, as the styles draw it, and the stronger one of
 *  a binding place that stands out. */
export const BRACKET_STROKE = 1.5;
export const BRACKET_STROKE_CURRENT = 2;
/** A binding bar's height, as the canvas's, and the gap between two stacked
 *  bars, CSS px. */
export const BAR_H = 18;
export const BAR_GAP = 2;
/** The least room kept clear past a bracket's end or a bar, CSS px. */
export const ROOM = 4;

/** Whether `run` holds slides, which brackets go around — an empty one holds
 *  none, and is marked in the gap where it stands. */
export function holdsSlides(run: SlideBindingRun): boolean {
    return run.start < run.end;
}

/** Whether `inner` stands inside `outer`: within its slides, and deeper, or a
 *  part of a choice inside its choice. */
function inside(inner: SlideBindingRun, outer: SlideBindingRun): boolean {
    if (inner === outer || inner.start < outer.start || inner.end > outer.end) return false;
    return inner.depth > outer.depth || (inner.depth === outer.depth && inner.part && !outer.part);
}

/** How many rings of runs stand inside each run that holds slides, by id: 0
 *  for one with none inside it, else one more than the most inside any one
 *  inside it. */
export function bindingRings(runs: readonly SlideBindingRun[]): Map<string, number> {
    const held = runs.filter(holdsSlides);
    const rings = new Map<string, number>();
    const ring = (run: SlideBindingRun): number => {
        const known = rings.get(run.id);
        if (known !== undefined) return known;
        const value = held
            .filter((other) => inside(other, run))
            .reduce((most, other) => Math.max(most, ring(other) + 1), 0);
        rings.set(run.id, value);
        return value;
    };
    for (const run of held) ring(run);
    return rings;
}

/** How far outside its cards the brackets of a run with `ring` rings inside
 *  it stand. */
export function bracketGap(ring: number): number {
    return BRACKET_GAP + BRACKET_STEP * ring;
}

/** The room above page `page`'s card that the runs beginning at it take: the
 *  innermost's bracket top and every one's bar stacked over it; 0 for none. */
export function roomAbove(runs: readonly SlideBindingRun[], rings: ReadonlyMap<string, number>, page: number): number {
    const beginning = runs.filter((run) => holdsSlides(run) && run.start === page);
    if (beginning.length === 0) return 0;
    const innermost = Math.min(...beginning.map((run) => bracketGap(rings.get(run.id) ?? 0)));
    return innermost + beginning.length * BAR_H + (beginning.length - 1) * BAR_GAP + ROOM;
}

/** The room below page `page`'s card that the runs ending at it take: the
 *  outermost's bracket bottom; 0 for none. */
export function roomBelow(runs: readonly SlideBindingRun[], rings: ReadonlyMap<string, number>, page: number): number {
    const ending = runs.filter((run) => holdsSlides(run) && run.end === page + 1);
    if (ending.length === 0) return 0;
    return Math.max(...ending.map((run) => bracketGap(rings.get(run.id) ?? 0))) + ROOM;
}

/** The empty runs standing at `gap`, before the page at that index, in order. */
export function emptiesAt(runs: readonly SlideBindingRun[], gap: number): SlideBindingRun[] {
    return runs.filter((run) => !run.part && !holdsSlides(run) && run.start === gap);
}

/** The room the empty runs standing at `gap` take, each a mark with its label. */
export function roomForEmpties(runs: readonly SlideBindingRun[], gap: number): number {
    return emptiesAt(runs, gap).length * (BAR_H + 2 * ROOM);
}

/** How far from the strip's sides the cards stand so the outermost brackets
 *  fit, CSS px; 0 where no run holds slides. */
export function sideRoom(rings: ReadonlyMap<string, number>): number {
    if (rings.size === 0) return 0;
    return bracketGap(Math.max(...rings.values())) + ROOM;
}

/** Where the bars of runs beginning at one card stand, from their brackets'
 *  tops, `tops`, innermost first: the innermost's bottom on its bracket's top,
 *  and each around it there too, unless the bar inside it stands in the way,
 *  then stacked just over that bar. The bottom of each, in order. */
export function stackBars(tops: readonly number[]): number[] {
    const bottoms: number[] = [];
    for (const top of tops) {
        const below = bottoms.at(-1);
        bottoms.push(below === undefined ? top : Math.min(top, below - BAR_H - BAR_GAP));
    }
    return bottoms;
}

/** Where a binding bar's bottom-left corner stands on the opening bracket
 *  whose top-left corner — the middle of its stroke — is `corner`, the
 *  bracket drawn stronger where `current`: covering its top tick, its left
 *  edge on the bracket's and its bottom on the tick's. */
export function coveringTick(corner: { x: number; y: number }, current: boolean): { x: number; y: number } {
    const half = (current ? BRACKET_STROKE_CURRENT : BRACKET_STROKE) / 2;
    return { x: corner.x - half, y: corner.y + half };
}
