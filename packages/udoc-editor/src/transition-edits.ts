// What the Animation tab writes in the transition of a deck's slides, apart from
// the controls it writes them from.
import type { UDocCommand } from "@docmentis/udoc-ui";
import type { Transition, TransitionEffect, TransitionPatch } from "@docmentis/udoc-wasm";
import type { SlideTransitionEffect } from "./edit-client.js";
import type { TransitionPreset } from "./transition-gallery.js";

/** The shortest and longest a transition takes, in milliseconds. */
export const DURATION_RANGE = { min: 10, max: 59_000 } as const;

/** The least and most time a slide stays before the show moves on by itself, in
 *  milliseconds: up to a day. */
export const ADVANCE_RANGE = { min: 0, max: 86_399_000 } as const;

/** Write `patch` in the transition of the slides `ids`, in one undo step. */
export function patchSlideTransition(ids: string[], patch: TransitionPatch): UDocCommand {
    return { presentation: { editSlide: { command: { patchSlideTransition: { ids, patch } } } } };
}

/** The patch giving a slide the effect `effect`, and nothing else. */
export function effectPatch(effect: SlideTransitionEffect): TransitionPatch {
    return { effect: { set: effect as TransitionEffect } };
}

/** The patch a first pick of `preset` in the gallery writes, `null` for None: its
 *  effect as PowerPoint picks it, taking its own time. */
export function pickPatch(preset: TransitionPreset | null): TransitionPatch {
    if (!preset) return { effect: "none" };
    return { ...effectPatch(preset.options[preset.initial]!.effect), duration: preset.duration };
}

/** The patch giving a slide the effect of `transition`, with its options and its
 *  time, and nothing of how the show moves on. */
export function playedPatch({ effect, duration }: Transition): TransitionPatch {
    if (!effect) return { effect: "none" };
    return { ...effectPatch(effect), ...(typeof duration === "number" && { duration }) };
}

/** The patch giving a slide all that the controls show of `transition`, `null`
 *  for none — what Apply to All Slides writes. */
export function wholePatch(transition: Transition | null): TransitionPatch {
    const after = transition?.advanceAfterTime;
    return {
        ...(transition ? playedPatch(transition) : { effect: "none" }),
        advanceOnClick: transition?.advanceOnClick !== false,
        advanceAfterTime: typeof after === "number" ? { after } : "never",
    };
}

/** `milliseconds` as a seconds field shows them: to the hundredth. */
export function secondsText(milliseconds: number): string {
    return String(Math.round(milliseconds / 10) / 100);
}

/** The milliseconds a seconds field holding `text` says, kept within `range`, or
 *  null where it says none. */
export function millisecondsIn(text: string, range: { readonly min: number; readonly max: number }): number | null {
    const seconds = Number(text);
    if (text.trim() === "" || !Number.isFinite(seconds)) return null;
    return Math.min(range.max, Math.max(range.min, Math.round(seconds * 100) * 10));
}
