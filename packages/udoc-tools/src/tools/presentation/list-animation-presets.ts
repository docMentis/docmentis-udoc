import * as z from "zod";

import { animationName, animationOptionName } from "../../animations.ts";
import { colorName } from "../../paint.ts";
import { defineTool } from "../../tool.ts";
import { CLASSES, PARTS } from "./animations.ts";
import { settingOutput, settingRead } from "./settings.ts";

/** The animations there are, as PowerPoint's gallery and its More Effects list them. */
export const presentationListAnimationPresets = defineTool({
    name: "list_animation_presets",
    description:
        "Lists what a shape can play, by PowerPoint's names: the entrances, emphases, exits and motion paths " +
        "create_animations, replace_animations and set_animation_preset take, each with its options. They're the " +
        "same in every presentation, so list them once. create_animations names the common ones itself. The path " +
        "`custom` is one of your own, which goes with a `path` and which set_animation_preset doesn't take.",
    input: z.strictObject({
        class: z.enum(CLASSES).optional().describe("The class to list. Absent for all four."),
    }),
    output: z.object({
        classes: z.array(
            z.object({
                class: z.enum(CLASSES),
                presets: z.array(
                    z.object({
                        name: z.string(),
                        options: z
                            .array(z.string())
                            .optional()
                            .describe(
                                "Its options, the one it plays unless told first. Absent where it comes one way.",
                            ),
                        playsOn: z
                            .enum(["text", "fill", "outline"])
                            .optional()
                            .describe("What a shape is to have to play it. Absent for one any shape plays."),
                        color: z
                            .string()
                            .optional()
                            .describe("The color it brings unless given another. Absent for one that takes none."),
                        setting: settingOutput
                            .optional()
                            .describe("What its effect is set to unless told. Absent for one with nothing to set."),
                    }),
                ),
            }),
        ),
    }),
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session, { class: only }) => {
        const presets = session.presentation.animationPresets();
        return {
            classes: CLASSES.filter((of) => only === undefined || of === only).map((of) => ({
                class: of,
                presets: presets
                    .filter((preset) => preset.class === of)
                    .map((preset) => ({ ...preset, color: preset.color && colorName(preset.color, () => undefined) }))
                    .map((preset) => ({
                        name: animationName(preset),
                        ...(preset.variants.length > 0
                            ? { options: preset.variants.map((variant) => animationOptionName(preset, variant)) }
                            : {}),
                        ...(preset.part !== "shape" ? { playsOn: PARTS[preset.part] } : {}),
                        ...(preset.color !== undefined ? { color: preset.color } : {}),
                        ...(preset.parameter ? { setting: settingRead(preset.parameter) } : {}),
                    })),
            })),
        };
    },
});
