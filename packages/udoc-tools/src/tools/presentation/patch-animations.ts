import * as z from "zod";

import { defineTool } from "../../tool.ts";
import {
    ANIMATION_ERRORS,
    START,
    STARTS,
    animationIds,
    animationsAnswer,
    animationsNamed,
    animationsNow,
    editAnimations,
    editableAnimations,
    noColor,
    patchOf,
    properties,
    slideId,
} from "./animations.ts";

/** What the tool sets of animations, each left as it is where it's absent. */
const fields = { start: START.optional().describe(STARTS), ...properties };

/** When, how long and in what color animations play: the engine's `patchAnimations`. */
export const presentationPatchAnimations = defineTool({
    name: "patch_animations",
    description:
        "Sets when animations play, as one step to undo, as the Timing group of PowerPoint's Animations tab does: " +
        "what starts each, how long it waits, how long it takes and how often it plays; and the color of those that " +
        "bring one. What isn't given stays as it was. Returns the animations.",
    input: z
        .strictObject({ slide: slideId, animations: animationIds, ...fields })
        .refine((given: object) => Object.keys(fields).some((key) => key in given), {
            message: `Give at least one property to set: ${Object.keys(fields).join(", ")}.`,
        }),
    output: animationsNow,
    errors: [...ANIMATION_ERRORS, "no_color"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, animations, ...given }) => {
        const named = animationsNamed(editableAnimations(session, slide), animations);
        const without = given.color !== undefined ? named.filter(({ color }) => !color) : [];
        if (without.length > 0) {
            const which = without.map(({ id }) => `\`${id}\``).join(", ");
            throw noColor(without.length === 1 ? `Animation ${which} has` : `Animations ${which} have`);
        }
        const ids = named.map(({ id }) => id);
        editAnimations(session, slide, { patchAnimations: { ids, patch: patchOf(given) } });
        return animationsAnswer(session, slide, ids);
    },
});
