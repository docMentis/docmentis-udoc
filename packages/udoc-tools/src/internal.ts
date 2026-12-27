// Internal API — for the docMentis packages built on this one, not for hosts.
// The editor's Animation tab calls the transitions and the animations by the
// names the tools do, counts the clicks they play at alike, reads a shape's text as
// they do, and changes a motion path on its slide as they do.
export { animationName, animationOptionName, clickNumbers } from "./animations.ts";
export {
    comesHome,
    pathBounds,
    pathCloses,
    pathEnd,
    pathHandles,
    pathHeading,
    pathStart,
    pathThrough,
    reversedPath,
    steppedTo,
    stretchedPath,
    thinned,
    turnedPath,
} from "./motion-path.ts";
export type { PathHandle } from "./motion-path.ts";
export { anyShape } from "./shapes.ts";
export { blocksOf, bodyStory, oneLine, paragraphText, readText } from "./text.ts";
export { TRANSITION_SECTIONS, transitionOf } from "./transitions.ts";
export type { SlideTransitionEffect, TransitionOption, TransitionPreset, TransitionSection } from "./transitions.ts";
