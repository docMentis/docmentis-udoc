import * as z from "zod";

import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import {
    ANIMATION_ERRORS,
    animationIds,
    animationRead,
    animationsNamed,
    animationsRead,
    editAnimations,
    editableAnimations,
    slideId,
} from "./animations.ts";

/** Animations, moved together in the order they play: the engine's `reorderAnimations`. */
export const presentationReorderAnimations = defineTool({
    name: "reorder_animations",
    description:
        "Moves animations together, in the order given, as one step to undo, as dragging them in the Animation Panel " +
        "does: the first takes place `to`, the others follow it, and the rest keep their order around them. Each " +
        "keeps its start, so one that starts with or after the one before it now goes by whichever that is: the " +
        "clicks they play at can change. Those moved together are all the show's, or all one shape's click's. " +
        "Returns every animation played with them, in the order they now play.",
    input: z.strictObject({
        slide: slideId,
        animations: animationIds.describe("The ids of the animations to move, in the order they're to play."),
        to: z
            .int()
            .min(1)
            .describe("The place, `n`, the first of them is to have. Past the last one's moves them to the end."),
    }),
    output: z.object({
        animations: z.array(animationRead).describe("The animations played with them, as read_animations gives them."),
    }),
    errors: [...ANIMATION_ERRORS, "other_trigger"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, animations, to }) => {
        const named = animationsNamed(editableAnimations(session, slide), animations);
        const [{ trigger }] = named as [(typeof named)[number]];
        const other = named.find((animation) => animation.trigger !== trigger);
        if (other) {
            throw new ToolError(
                "other_trigger",
                `Animation \`${other.id}\` isn't played by the same click as \`${named[0]!.id}\`: move each one's on ` +
                    "their own, or have one trigger play them all with set_animation_trigger.",
            );
        }
        const ids = named.map(({ id }) => id);
        editAnimations(session, slide, { reorderAnimations: { ids, to: to - 1 } });
        const { list } = session.presentation.model.slide(slide).animations();
        return {
            animations: animationsRead(session, slide, list).filter((animation) => animation.trigger === trigger),
        };
    },
});
