// What an edit of a slide's animations did, for the worker that ran it and the
// controls that asked for it: apart from both, as neither can import the other's.
import type { AnimationCommand, AnimationId, UDocOutcome } from "@docmentis/udoc-wasm";

/** The animations an edit said it made or changed: those there now, where it built
 *  a text otherwise or put one in place of others. None where it did neither. */
export function editedAnimations(outcome: UDocOutcome): readonly AnimationId[] {
    if (!("presentation" in outcome)) return [];
    const edited = outcome.presentation;
    if (!("animationEdited" in edited)) return [];
    const did = edited.animationEdited.outcome;
    if ("animationsInserted" in did) return did.animationsInserted.ids;
    if ("animationsReplaced" in did) return did.animationsReplaced.ids;
    return "animationPropertiesUpdated" in did ? did.animationPropertiesUpdated.ids : [];
}

/** The animations `commands`, which did `outcomes`, leave playing what they said:
 *  those they made or changed, and those that played it before. One an edit put
 *  another in place of may be among them, gone from the slide. */
export function playedAnimations(
    commands: readonly AnimationCommand[],
    outcomes: readonly UDocOutcome[],
): AnimationId[] {
    const said = commands.flatMap((command) => ("setAnimationPreset" in command ? command.setAnimationPreset.ids : []));
    return [...new Set([...said, ...outcomes.flatMap(editedAnimations)])];
}
