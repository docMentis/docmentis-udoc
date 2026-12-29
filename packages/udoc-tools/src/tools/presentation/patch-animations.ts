import type { Animation, AnimationId, Path, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { inOneStep } from "../../edit.ts";
import type { ToolError } from "../../error.ts";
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
    noBounce,
    noColor,
    noText,
    patchOf,
    properties,
    slideId,
} from "./animations.ts";
import { CUSTOM, isCustom, noPath, pathDrawn, pathInput } from "./paths.ts";
import { checkSetting } from "./settings.ts";

/** What the tool sets of animations, each left as it is where it's absent. */
const fields = {
    start: START.optional().describe(STARTS),
    ...properties,
    path: pathInput
        .optional()
        .describe("Another path, for those that move their shape, whose preset is then `custom`."),
};

/** When, how long, in what color, how much and along what path animations play: the engine's `patchAnimations`. */
export const presentationPatchAnimations = defineTool({
    name: "patch_animations",
    description:
        "Sets when animations play, as one step to undo, as the Timing group of PowerPoint's Animations tab does: " +
        "what starts each, how long it waits, how long it takes, how it speeds up and slows down, whether it plays " +
        "back again, how often it plays and whether it is rewound; whether a text plays it by word or by letter; whether " +
        "its shape dims or goes after it; the color of those that bring one; how much the " +
        "effect of those that say so does, such as how far one spins; and the path of those that move their shape. " +
        "What isn't given stays as it was. Returns the animations.",
    input: z
        .strictObject({ slide: slideId, animations: animationIds, ...fields })
        .refine((given: object) => Object.keys(fields).some((key) => key in given), {
            message: `Give at least one property to set: ${Object.keys(fields).join(", ")}.`,
        }),
    output: animationsNow,
    errors: [...ANIMATION_ERRORS, "no_text", "no_bounce", "no_color", "no_setting", "no_path"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, animations, path, ...given }) => {
        const named = animationsNamed(editableAnimations(session, slide), animations);
        const silent = given.textUnit ? named.filter(({ textUnit }) => textUnit === undefined) : [];
        if (silent.length > 0) {
            const which = silent.map(({ id }) => `\`${id}\``).join(", ");
            throw noText(silent.length === 1 ? `Animation ${which} plays` : `Animations ${which} play`);
        }
        const stiff = given.easing?.bounce ? named.filter(({ bounce }) => bounce === undefined) : [];
        if (stiff.length > 0) {
            const which = stiff.map(({ id }) => `\`${id}\``).join(", ");
            throw noBounce(stiff.length === 1 ? `Animation ${which} doesn't` : `Animations ${which} don't`);
        }
        const without = given.color !== undefined ? named.filter(({ color }) => !color) : [];
        if (without.length > 0) {
            const which = without.map(({ id }) => `\`${id}\``).join(", ");
            throw noColor(without.length === 1 ? `Animation ${which} has` : `Animations ${which} have`);
        }
        if (given.setting)
            for (const { id, parameter } of named) checkSetting(given.setting, parameter, `Animation \`${id}\``);
        const still = path ? named.filter((animation) => animation.class !== "path") : [];
        if (still.length > 0) throw movesNone(still);
        const going = path && pathDrawn(session, path);
        const patch = patchOf(given);
        return inOneStep(session, () => {
            const ids = going ? goAlong(session, slide, named, going) : named.map(({ id }) => id);
            if (Object.keys(patch).length > 0) editAnimations(session, slide, { patchAnimations: { ids, patch } });
            return animationsAnswer(session, slide, ids);
        });
    },
});

/**
 * Has `animations`, all of which move their shapes, go along `going`, and
 * gives the ids they then have. One that went the way of another preset is a
 * `custom` one from then on, and takes as long as it took.
 */
function goAlong(session: WasmSession, slide: string, animations: readonly Animation[], going: Path): AnimationId[] {
    const others = animations.filter(({ preset }) => !preset || !isCustom(preset));
    const took = new Map<number, AnimationId[]>();
    for (const { id, duration } of others) {
        if (duration !== undefined) took.set(duration, [...(took.get(duration) ?? []), id]);
    }
    const now = animations.map(({ id }) => id);
    if (others.length > 0) {
        const ids = others.map(({ id }) => id);
        now.push(...editAnimations(session, slide, { setAnimationPreset: { ids, preset: CUSTOM } }));
    }
    for (const [duration, ids] of took) {
        editAnimations(session, slide, { patchAnimations: { ids, patch: { duration } } });
    }
    const ids = [...new Set(now)];
    editAnimations(session, slide, { patchAnimations: { ids, patch: { path: going } } });
    return ids;
}

/** The `ToolError` a `path` meets in animations that move no shape. */
function movesNone(animations: readonly Animation[]): ToolError {
    const which = animations.map(({ id }) => `\`${id}\``).join(", ");
    return noPath(
        `${animations.length === 1 ? `Animation ${which} moves its shape` : `Animations ${which} move their shapes`} ` +
            "nowhere, so there is no path to change. With the preset `custom` of the class `path` and a `path`, " +
            "replace_animations has a shape go along one instead of what it plays, and create_animations beside it.",
    );
}
