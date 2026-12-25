import * as z from "zod";

import { defineTool } from "../../tool.ts";
import {
    ANIMATION_ERRORS,
    animationIds,
    animationsNamed,
    animationsOf,
    editAnimations,
    editableAnimations,
    slideId,
} from "./animations.ts";

/** Animations, taken off a slide: the engine's `deleteAnimations`. */
export const presentationDeleteAnimations = defineTool({
    name: "delete_animations",
    description:
        "Deletes animations, as one step to undo; the shapes stay, on the slide from the start. The rest keep their " +
        "starts, so one that started with or after a deleted one goes by the one before it now. A paragraph's " +
        "deleted leaves the other paragraphs of its text each on its own. Returns how many it deleted.",
    input: z.strictObject({ slide: slideId, animations: animationIds }),
    output: z.object({ deleted: z.int().min(0).describe("How many it deleted.") }),
    errors: ANIMATION_ERRORS,
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, animations }) => {
        const { list } = animationsOf(session, slide);
        const ids = animationsNamed(list, animations).map(({ id }) => id);
        // All of them go together from a slide whose animations are fixed.
        if (ids.length < list.length) editableAnimations(session, slide);
        return { deleted: editAnimations(session, slide, { deleteAnimations: { ids } }).length };
    },
});
