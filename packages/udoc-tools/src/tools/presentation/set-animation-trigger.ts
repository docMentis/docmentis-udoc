import * as z from "zod";

import { defineTool } from "../../tool.ts";
import {
    ANIMATION_ERRORS,
    animationIds,
    animationsAnswer,
    animationsNamed,
    animationsNow,
    editAnimations,
    editableAnimations,
    slideId,
} from "./animations.ts";
import { shapeOn } from "./shapes.ts";

/** What plays animations, a click on a shape or the show moving on: the engine's `setAnimationTrigger`. */
export const presentationSetAnimationTrigger = defineTool({
    name: "set_animation_trigger",
    description:
        "Has a click on a shape play animations, wherever the show is on the slide, or has the show play them as " +
        "it moves on again, as one step to undo, as PowerPoint's Trigger does: a button that shows its answer, " +
        "say. They go after those it plays already, in the order given, each keeping its start; the click plays " +
        "the first whatever that is. Returns the animations.",
    input: z.strictObject({
        slide: slideId,
        animations: animationIds,
        trigger: z
            .string()
            .optional()
            .describe("The id of the shape to click, on the same slide. Absent for the show to play them."),
    }),
    output: animationsNow,
    errors: [...ANIMATION_ERRORS, "no_shape"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, animations, trigger }) => {
        const ids = animationsNamed(editableAnimations(session, slide), animations).map(({ id }) => id);
        if (trigger !== undefined) shapeOn(session, slide, trigger);
        const by = trigger !== undefined ? { trigger } : {};
        editAnimations(session, slide, { setAnimationTrigger: { ids, ...by } });
        return animationsAnswer(session, slide, ids);
    },
});
