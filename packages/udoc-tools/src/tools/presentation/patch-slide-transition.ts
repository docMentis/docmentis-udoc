import type { TransitionPatch } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { DURATION, milliseconds } from "./timing.ts";
import { numbered, slidesNamed } from "./slides.ts";
import { EFFECTS, effectPatch, transitionRead, transitionReadOf } from "./transition.ts";

/** The most time a slide stays before the show moves on by itself, in seconds: just short of a day. */
const LONGEST_STAY = 86_399;

/** What the tool sets of a transition, each left as it is where it's absent. */
const fields = {
    effect: z
        .enum(EFFECTS)
        .optional()
        .describe(
            "What it plays, by PowerPoint's name: `none` shows the slide at once. `morph` moves what two slides share.",
        ),
    option: z
        .string()
        .optional()
        .describe(
            "Which of the effect's options, given with `effect`: the side it comes from, such as `fromRight` or " +
                "`fromTop`, or `left`, `in`, `horizontal`, `throughBlack` and the like, as PowerPoint's Effect " +
                "Options have it. One the effect hasn't is refused, naming those it has. Absent for its first.",
        ),
    duration: DURATION.optional().describe(
        "How long it takes, in seconds. Absent with an `effect` for the time PowerPoint gives that effect.",
    ),
    advanceOnClick: z.boolean().optional().describe("Whether a click moves the show on past the slide."),
    advanceAfter: z
        .union([z.number().min(0).max(LONGEST_STAY), z.literal("never")])
        .optional()
        .describe(
            "After how many seconds the show moves on by itself, or `never`. The slide's animations that wait for a " +
                "click then start by themselves, spread over that time.",
        ),
};

/** How a slide show arrives at slides and moves on: the engine's `patchSlideTransition`. */
export const presentationPatchSlideTransition = defineTool({
    name: "patch_slide_transition",
    description:
        "Sets how a slide show arrives at slides and moves on past them, as one step to undo, as the editor's " +
        "Animation tab and PowerPoint's Transitions tab do: the transition's effect and which of its options, how " +
        "long it takes, whether a click moves on, and after how long the show moves on by itself. What isn't given " +
        "stays as it was, a sound it plays too. For the whole presentation alike, give every slide. The slide " +
        "transitions as the show arrives at it, not as it leaves. Returns each slide's transition now.",
    input: z
        .strictObject({
            slides: z.array(z.string()).min(1).describe("The ids of the slides, as get_structure gives them."),
            ...fields,
        })
        .refine((given: object) => Object.keys(fields).some((key) => key in given), {
            message: `Give at least one property to set: ${Object.keys(fields).join(", ")}.`,
        }),
    output: z.object({
        slides: z.array(
            z.object({
                n: z.int().min(1).describe("Its number."),
                id: z.string().describe("Its id."),
                transition: transitionRead.optional(),
            }),
        ),
    }),
    errors: ["no_slide", "no_option"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slides, effect, option, duration, advanceOnClick, advanceAfter }) => {
        const ids = slidesNamed(session, slides);
        if (option !== undefined && effect === undefined) {
            throw new ToolError("no_option", "An `option` is one of an `effect`'s: give the effect with it.");
        }
        const patch: TransitionPatch = {
            ...(effect !== undefined ? effectPatch(effect, option) : {}),
            ...(duration !== undefined ? { duration: milliseconds(duration) } : {}),
            ...(advanceOnClick !== undefined ? { advanceOnClick } : {}),
            ...(advanceAfter !== undefined
                ? { advanceAfterTime: advanceAfter === "never" ? "never" : { after: milliseconds(advanceAfter) } }
                : {}),
        };
        session.execute({ presentation: { editSlide: { command: { patchSlideTransition: { ids, patch } } } } });
        return {
            slides: numbered(session, ids).map((slide) => {
                const transition = transitionReadOf(session, slide.id);
                return { ...slide, ...(transition ? { transition } : {}) };
            }),
        };
    },
});
