import type { Animation, AnimationPresetInfo } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { animationName } from "../../animations.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import {
    ANIMATION_ERRORS,
    animationIds,
    animationsAnswer,
    animationsNamed,
    animationsNow,
    editAnimations,
    editableAnimations,
    presetInput,
    presetNamed,
    shapesPlay,
    slideId,
} from "./animations.ts";
import { isCustom, noPath } from "./paths.ts";

/** Another preset, or another option, on animations: the engine's `setAnimationPreset`. */
export const presentationSetAnimationPreset = defineTool({
    name: "set_animation_preset",
    description:
        "Has animations play something else, or the same another way, such as from another side, as one step to " +
        "undo. Each keeps what it plays on, its place, its start, its delay and how often it plays, and takes the " +
        "preset's own time. For a text that comes in by paragraph, give all its animations, or some to change " +
        "those paragraphs alone. Returns the animations.",
    input: z.strictObject({ slide: slideId, animations: animationIds, preset: presetInput }),
    output: animationsNow,
    errors: [...ANIMATION_ERRORS, "no_shape", "no_preset", "no_part", "no_path"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, animations, preset: given }) => {
        const list = editableAnimations(session, slide);
        const named = animationsNamed(list, animations);
        const { preset, info } = presetNamed(session, given);
        if (isCustom(preset)) {
            throw noPath(
                "`custom` goes along a `path`, which this tool doesn't take: patch_animations gives one to animations " +
                    "that move their shape, and replace_animations has a shape go along one instead of what it plays.",
            );
        }
        const shapes = named.flatMap(({ target }) => target?.shape ?? []);
        shapesPlay(session, slide, shapes, info);
        checkParagraphs(list, named, info);
        const ids = named.map(({ id }) => id);
        const now = editAnimations(session, slide, { setAnimationPreset: { ids, preset } });
        return animationsAnswer(session, slide, now);
    },
});

/**
 * Checks that none of `named` is some of a text's paragraphs where `info`
 * recolors their shape, which plays on the shape as one: all of a text built
 * by its paragraphs does. Rejects with a `no_part` `ToolError` otherwise.
 */
function checkParagraphs(list: readonly Animation[], named: readonly Animation[], info: AnimationPresetInfo): void {
    if (info.part !== "fill" && info.part !== "line") return;
    const some = named.find(({ target, textBuild }) => {
        if (!target?.paragraphs) return false;
        const built = list.filter((other) => other.textBuild !== undefined && other.target?.shape === target.shape);
        return textBuild === undefined || built.some((other) => !named.includes(other));
    });
    if (some) {
        throw new ToolError(
            "no_part",
            `\`${animationName(info)}\` recolors a shape, not a paragraph of its text, which animation \`${some.id}\` ` +
                "plays on. Give all the animations of that text, or animate the shape.",
        );
    }
}
