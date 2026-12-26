import * as z from "zod";

import { inOneStep } from "../../edit.ts";
import { defineTool } from "../../tool.ts";
import {
    ANIMATION_ERRORS,
    START,
    animationsAnswer,
    animationsNow,
    editAnimations,
    editableAnimations,
    presetInput,
    presetNamed,
    shapesPlay,
    slideId,
} from "./animations.ts";
import { pathGiven, pathWith } from "./paths.ts";

/** Shapes that play one animation and nothing else: the engine's `replaceAnimations`. */
export const presentationReplaceAnimations = defineTool({
    name: "replace_animations",
    description:
        "Has shapes on a slide play one animation and nothing else, as one step to undo, as a pick of PowerPoint's " +
        "Animation gallery does: the first animation of each takes `preset`, keeping its place, its start, its delay " +
        "and how its text comes in, with the preset's own time, and its others are deleted. A shape that played " +
        "none is animated last. create_animations adds one beside those a shape has. Returns the animations.",
    input: z.strictObject({
        slide: slideId,
        shapes: z.array(z.string()).min(1).describe("The ids of the shapes, as read_slides gives them."),
        preset: presetInput,
        path: pathGiven,
        start: START.default("onClick").describe(
            "What starts the first of the shapes that played none: `onClick`, `withPrevious` or `afterPrevious`, as " +
                "create_animations takes it. The others of them start with it.",
        ),
    }),
    output: animationsNow,
    errors: [...ANIMATION_ERRORS, "no_shape", "no_preset", "no_part", "no_path"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, shapes, preset: given, path: way, start }) => {
        editableAnimations(session, slide);
        const { preset, info } = presetNamed(session, given);
        const path = pathWith(session, preset, way);
        const ids = shapesPlay(session, slide, shapes, info);
        return inOneStep(session, () => {
            const now = editAnimations(session, slide, { replaceAnimations: { shapes: ids, preset, start } });
            if (path) editAnimations(session, slide, { patchAnimations: { ids: now, patch: { path } } });
            return animationsAnswer(session, slide, now);
        });
    },
});
