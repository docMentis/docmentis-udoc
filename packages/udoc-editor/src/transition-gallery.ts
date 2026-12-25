// The transitions PowerPoint's gallery offers, as the Animation tab words them:
// each with the options it is offered with, every one a whole effect and how long
// it takes. Apart from the controls that show them. The transitions themselves,
// and what a slide's own is matched against, are udoc-tools', whose tools give an
// agent the same ones.
import { TRANSITION_SECTIONS as SECTIONS, transitionOf as presetOf } from "@docmentis/udoc-ui/internal";
import type { SlideTransitionEffect } from "@docmentis/udoc-ui/internal";
import type { MessageKey } from "./i18n/index.js";

/** One of a transition's options: its name, and the effect and the time a slide
 *  takes from it. */
export interface TransitionOption {
    readonly label: MessageKey;
    readonly effect: SlideTransitionEffect;
    /** How long it takes when it is picked, in milliseconds. */
    readonly duration: number;
}

/** One transition of the gallery. */
export interface TransitionPreset {
    readonly label: MessageKey;
    /** Its options in PowerPoint's order, the first the one it is picked with,
     *  and alone where it has none to choose between. */
    readonly options: readonly [TransitionOption, ...TransitionOption[]];
}

/** A group of the gallery. */
export interface TransitionSection {
    readonly label: MessageKey;
    readonly presets: readonly TransitionPreset[];
}

/** What an option is called: as its transition where it is the one way it comes,
 *  and a cut that shows nothing between the slides None. */
const optionLabel = (transition: string, name: string | undefined): MessageKey =>
    (name === undefined
        ? `transition.${transition}`
        : name === "none"
          ? "transition.none"
          : `transitionOption.${name}`) as MessageKey;

/** The gallery, but for None, which stands ahead of it. */
export const TRANSITION_SECTIONS: readonly TransitionSection[] = SECTIONS.map((section) => ({
    label: `transitionSection.${section.name}` as MessageKey,
    presets: section.presets.map(({ name, options: [first, ...rest] }) => {
        const worded = (option: typeof first): TransitionOption => ({
            label: optionLabel(name, option.name),
            effect: option.effect,
            duration: option.duration,
        });
        return { label: `transition.${name}` as MessageKey, options: [worded(first), ...rest.map(worded)] };
    }),
}));

/** The gallery's transitions as worded, by udoc-tools' own. */
const WORDED = new Map(
    SECTIONS.flatMap((section, at) =>
        section.presets.map((preset, index) => [preset, TRANSITION_SECTIONS[at]!.presets[index]!] as const),
    ),
);

/**
 * The gallery's transition that plays `effect`, and which of its options that
 * is — null for one the gallery offers no way to pick, a wheel of four spokes.
 * Null for an effect the gallery doesn't have.
 */
export function transitionOf(
    effect: SlideTransitionEffect,
): { preset: TransitionPreset; option: TransitionOption | null } | null {
    const found = presetOf(effect);
    if (!found) return null;
    const preset = WORDED.get(found.preset)!;
    return { preset, option: found.option && preset.options[found.preset.options.indexOf(found.option)]! };
}
