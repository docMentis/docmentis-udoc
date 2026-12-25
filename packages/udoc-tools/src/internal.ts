// Internal API — for the docMentis packages built on this one, not for hosts.
// The editor's Animation tab calls the transitions and the animations by the
// names the tools do, and counts the clicks they play at alike.
export { animationName, animationOptionName, clickNumbers } from "./animations.ts";
export { TRANSITION_SECTIONS, transitionOf } from "./transitions.ts";
export type { SlideTransitionEffect, TransitionOption, TransitionPreset, TransitionSection } from "./transitions.ts";
