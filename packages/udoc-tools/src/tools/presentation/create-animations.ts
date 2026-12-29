import type { AnimationPresetInfo, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { inOneStep } from "../../edit.ts";
import { defineTool } from "../../tool.ts";
import {
    ANIMATION_ERRORS,
    BACKWARDS,
    BUILDS,
    LEVELS,
    START,
    STARTS,
    TEXT_BUILDS,
    WITH_SHAPE,
    animationsAnswer,
    animationsNamed,
    animationsNow,
    buildOf,
    editAnimations,
    editableAnimations,
    noBounce,
    noColor,
    noText,
    patchOf,
    presetInput,
    presetNamed,
    properties,
    shapesPlay,
    slideId,
    textAdvanceAfter,
} from "./animations.ts";
import { pathGiven, pathWith } from "./paths.ts";
import { checkSetting } from "./settings.ts";

/** An animation on each of a slide's shapes: the engine's `createAnimations`, timed and built in the same step. */
export const presentationCreateAnimations = defineTool({
    name: "create_animations",
    description:
        "Animates shapes on a slide, as one step to undo, as PowerPoint's Add Animation does: an animation on each, " +
        "beside those it has, in the order given. The first starts on `start` and the others with it; give a shape " +
        "its own call to have it wait for its own click. For bullets that come in one by one, give the shape of " +
        "the text with `textBuild` `byParagraph`. For a click on a certain shape to play them, not the show's next, " +
        "set_animation_trigger after. They play last, unless `after` says where. A shape in a group is " +
        "animated with its whole group. Returns the animations, each with its id.",
    input: z.strictObject({
        slide: slideId,
        shapes: z
            .array(z.string())
            .min(1)
            .describe("The ids of the shapes, as read_slides gives them, in the order they're to play."),
        preset: presetInput,
        path: pathGiven,
        start: START.default("onClick").describe(STARTS),
        ...properties,
        textBuild: z.enum(TEXT_BUILDS).optional().describe(`${BUILDS} \`whole\` unless given.`),
        textLevel: z.int().min(1).max(9).optional().describe(LEVELS),
        textBackwards: z.boolean().optional().describe(BACKWARDS),
        textAdvanceAfter,
        textWithShape: z.boolean().optional().describe(WITH_SHAPE),
        after: z
            .string()
            .optional()
            .describe("The id of the animation they're to follow, in its sequence. Absent for the slide's last."),
    }),
    output: animationsNow,
    errors: [
        ...ANIMATION_ERRORS,
        "no_shape",
        "no_preset",
        "no_part",
        "no_text",
        "no_bounce",
        "no_color",
        "no_setting",
        "no_path",
    ],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (
        session,
        {
            slide,
            shapes,
            preset: given,
            start,
            path: way,
            textBuild,
            textLevel,
            textBackwards,
            textAdvanceAfter,
            textWithShape: withShape,
            after,
            ...played
        },
    ) => {
        const list = editableAnimations(session, slide);
        if (after !== undefined) animationsNamed(list, [after]);
        const { preset, info } = presetNamed(session, given);
        if (played.easing?.bounce && !info.bounces) throw noBounce(`\`${given.name}\` doesn't`);
        if (played.color !== undefined && !info.color) throw noColor(`\`${given.name}\` has`);
        if (played.setting) checkSetting(played.setting, info.parameter, `\`${given.name}\``);
        const path = pathWith(session, preset, way);
        const ids = shapesPlay(session, slide, shapes, info);
        if (played.textUnit) checkText(session, slide, ids, given.name, info.part);
        return inOneStep(session, () => {
            const placed = after !== undefined ? { after } : {};
            const made = editAnimations(session, slide, {
                createAnimations: { shapes: ids, preset, start, ...placed },
            });
            const patch = { ...patchOf(played), ...(path ? { path } : {}) };
            if (Object.keys(patch).length > 0) {
                editAnimations(session, slide, { patchAnimations: { ids: made, patch } });
            }
            if (textBuild === undefined) return animationsAnswer(session, slide, made);
            const build = buildOf({ textBuild, textLevel, textBackwards, textAdvanceAfter });
            const built = editAnimations(session, slide, {
                setAnimationTextBuild: { ids: made, build, ...(withShape !== undefined ? { withShape } : {}) },
            });
            return animationsAnswer(session, slide, [...made, ...built]);
        });
    },
});

/**
 * Checks that the preset `name`, which plays on `part` of a shape, plays on a text
 * in each of `shapes`, shapes of slide `slide`. Rejects with a `no_text`
 * `ToolError` where it doesn't.
 */
function checkText(
    session: WasmSession,
    slide: string,
    shapes: readonly string[],
    name: string,
    part: AnimationPresetInfo["part"],
): void {
    if (part === "fill" || part === "line") throw noText(`\`${name}\` plays`);
    const model = session.presentation.model.slide(slide);
    const silent = shapes.filter((id) => !model.animationParts([id]).includes("text"));
    if (silent.length > 0) throw noText(`On ${silent.map((id) => `\`${id}\``).join(", ")} it plays`);
}
