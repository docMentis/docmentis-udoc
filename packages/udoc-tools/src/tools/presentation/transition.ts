import type { Transition, TransitionEffect, TransitionPatch, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../error.ts";
import { TRANSITION_SECTIONS, transitionOf } from "../../transitions.ts";
import { folded, seconds } from "./timing.ts";

/** The gallery's transitions, by the names PowerPoint calls them. */
const PRESETS = new Map(TRANSITION_SECTIONS.flatMap(({ presets }) => presets).map((preset) => [preset.name, preset]));

/** The effects a slide can arrive by, by name: `none`, which shows it at once, then PowerPoint's gallery. */
export const EFFECTS = ["none", ...PRESETS.keys()] as [string, ...string[]];

/** A slide's transition as read: the fields patch_slide_transition takes. */
export interface TransitionRead {
    effect: string;
    option?: string;
    duration?: number;
    advanceOnClick: boolean;
    advanceAfter?: number;
}

/** A slide's transition, as read. */
export const transitionRead = z
    .object({
        effect: z
            .string()
            .describe(
                "What it plays, by PowerPoint's name: `none` for a slide that shows at once, `other` for one its " +
                    "gallery doesn't have.",
            ),
        option: z
            .string()
            .optional()
            .describe("Which of its options, such as `fromRight`. Absent for one that comes one way."),
        duration: z.number().optional().describe("How long it takes, in seconds."),
        advanceOnClick: z.boolean().describe("Whether a click moves the show on past the slide."),
        advanceAfter: z
            .number()
            .optional()
            .describe("After how many seconds the show moves on by itself. Absent where it doesn't."),
    })
    .describe(
        "How a slide show arrives at the slide and moves on past it, as patch_slide_transition takes it: its " +
            "layout's or slide master's transition where it has none of its own. Absent for one that shows at once " +
            "and moves on at a click.",
    );

/** The transition slide `id` arrives by. Undefined for one that shows at once and moves on at a click. */
export function transitionReadOf(session: WasmSession, id: string): TransitionRead | undefined {
    const transition: Transition | null | undefined = session.presentation.model.slide(id).transition();
    if (!transition) return undefined;
    const { effect, duration, advanceOnClick, advanceAfterTime } = transition;
    const found = effect ? transitionOf(effect) : null;
    const click = advanceOnClick !== false;
    if (!effect && click && typeof advanceAfterTime !== "number") return undefined;
    return {
        effect: effect ? (found?.preset.name ?? "other") : "none",
        ...(found?.option?.name !== undefined ? { option: found.option.name } : {}),
        ...(effect && typeof duration === "number" ? { duration: seconds(duration) } : {}),
        advanceOnClick: click,
        ...(typeof advanceAfterTime === "number" ? { advanceAfter: seconds(advanceAfterTime) } : {}),
    };
}

/**
 * The patch giving a slide the effect named `effect`, `option` of it, or the
 * first of its options, with the time PowerPoint gives a slide that takes it.
 * Rejects with a `no_option` `ToolError` naming the options there are.
 */
export function effectPatch(effect: string, option: string | undefined): TransitionPatch {
    const preset = PRESETS.get(effect);
    const options = preset?.options ?? [];
    const found =
        option === undefined ? options[0] : options.find(({ name }) => name && folded(name) === folded(option));
    if (option !== undefined && !found) {
        const names = options.flatMap(({ name }) => (name === undefined ? [] : [`\`${name}\``]));
        throw new ToolError(
            "no_option",
            names.length > 0
                ? `\`${effect}\` has no option \`${option}\`. Its options: ${names.join(", ")}.`
                : `\`${effect}\` comes one way, with no options.`,
        );
    }
    return found ? { effect: { set: found.effect as TransitionEffect }, duration: found.duration } : { effect: "none" };
}
