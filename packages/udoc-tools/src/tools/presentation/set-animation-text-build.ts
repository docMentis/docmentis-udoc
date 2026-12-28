import * as z from "zod";

import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import {
    ANIMATION_ERRORS,
    BACKWARDS,
    BUILDS,
    LEVELS,
    TEXT_BUILDS,
    WITH_SHAPE,
    animationIds,
    animationsAnswer,
    animationsNamed,
    animationsNow,
    buildOf,
    editAnimations,
    editableAnimations,
    slideId,
    textAdvanceAfter,
} from "./animations.ts";

/** How shapes' text comes in, whole or paragraph by paragraph: the engine's `setAnimationTextBuild`. */
export const presentationSetAnimationTextBuild = defineTool({
    name: "set_animation_text_build",
    description:
        "Sets how the text of the shapes that animations play on plays them, as one step to undo, as PowerPoint's " +
        "Effect Options do: with its shape as one, all its paragraphs at once, or one by one, on clicks or by themselves. By " +
        "paragraph, the shape's own fill and outline come first where it has any, unless `textWithShape` is false. Built " +
        "another way, the text's animations are made again from the first of them, which keeps its place, its start and " +
        "what it plays; a paragraph written later plays as the one before it. Returns the animations, one for each paragraph where it's built so.",
    input: z.strictObject({
        slide: slideId,
        animations: animationIds.describe(
            "The ids of the animations, as read_animations gives them: one of each text is enough.",
        ),
        textBuild: z.enum(TEXT_BUILDS).describe(BUILDS),
        textLevel: z.int().min(1).max(9).optional().describe(LEVELS),
        textBackwards: z.boolean().optional().describe(BACKWARDS),
        textAdvanceAfter,
        textWithShape: z.boolean().optional().describe(WITH_SHAPE),
    }),
    output: animationsNow,
    errors: [...ANIMATION_ERRORS, "no_text"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, animations, textWithShape: withShape, ...given }) => {
        const named = animationsNamed(editableAnimations(session, slide), animations);
        const without = named.find((animation) => animation.textBuild === undefined);
        if (without) {
            throw new ToolError(
                "no_text",
                without.target?.paragraphs
                    ? `Animation \`${without.id}\` plays on a paragraph of its own, not with the rest of its text: ` +
                          "replace_animations animates the shape as one first."
                    : `Animation \`${without.id}\` plays on a shape without text.`,
            );
        }
        const ids = named.map(({ id }) => id);
        const build = buildOf(given);
        const now = editAnimations(session, slide, {
            setAnimationTextBuild: { ids, build, ...(withShape !== undefined ? { withShape } : {}) },
        });
        return animationsAnswer(session, slide, now);
    },
});
