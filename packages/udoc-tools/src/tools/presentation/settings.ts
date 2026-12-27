// What an animation's effect is set to, as an agent sets and is told it: a font by its
// name, a size, an angle or a transparency as PowerPoint's Effect Options count them.
import type { Animation, AnimationParameter } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../error.ts";

const STYLES = ["bold", "italic", "underline"] as const;

/** A setting, one of its keys, its values what `font`, `size`, `angle` and `part` take. */
const settingOf = (font: z.ZodString, size: z.ZodNumber, angle: z.ZodNumber, part: z.ZodNumber) =>
    z
        .strictObject({
            font: font.describe("For `changeFont`: the font, by its name."),
            fontSize: size.describe("For `changeFontSize`: how large the text becomes, in percent of its own size."),
            fontStyle: z
                .array(z.enum(STYLES))
                .describe("For `changeFontStyle`: all the text is to be, whatever it was. Empty for plain."),
            scale: z
                .strictObject({ width: size, height: size })
                .describe("For `growShrink`: how large the shape becomes, in percent of its own size."),
            rotation: angle.describe(
                "For `spin`: how far it turns, in degrees clockwise; less than 0 for counterclockwise.",
            ),
            transparency: part.describe("For `transparency`: how much shows through, in percent."),
        })
        .partial();

/** The setting of an effect, as the tools give one: a file's can be past what they take. */
export const settingOutput = settingOf(z.string(), z.number(), z.number(), z.number());

/** The setting of an effect, as the tools take one. */
export const settingInput = settingOf(
    z.string().trim().min(1),
    z.number().min(1).max(1000),
    z.number().min(-3600).max(3600),
    z.number().min(0).max(100),
).refine((given: object) => Object.keys(given).length === 1, {
    message: `Give one setting, the preset's own: ${Object.keys(settingOutput.shape).join(", ")}.`,
});

/** The key of a setting: what of an effect it sets. */
type Kind = keyof typeof settingOutput.shape;

/** An effect's setting as a tool is given it, or gives it. */
export type SettingGiven = z.output<typeof settingInput>;

/** `part` of one in percent, without what arithmetic adds to it. */
export const percent = (part: number): number => Math.round(part * 1e4) / 100;

/** `parameter`, as the tools take one. */
export function settingRead(parameter: AnimationParameter): SettingGiven {
    if ("font" in parameter) return parameter;
    if ("rotation" in parameter) return parameter;
    if ("fontSize" in parameter) return { fontSize: percent(parameter.fontSize) };
    if ("transparency" in parameter) return { transparency: percent(parameter.transparency) };
    if ("scale" in parameter) {
        const { width, height } = parameter.scale;
        return { scale: { width: percent(width), height: percent(height) } };
    }
    return { fontStyle: STYLES.filter((style) => parameter.fontStyle[style]) };
}

/** `setting`, as the engine takes it. */
export function parameterOf(setting: SettingGiven): AnimationParameter {
    const { font, fontSize, fontStyle, scale, rotation, transparency } = setting;
    if (font !== undefined) return { font };
    if (fontSize !== undefined) return { fontSize: fontSize / 100 };
    if (fontStyle !== undefined) {
        const [bold, italic, underline] = STYLES.map((style) => fontStyle.includes(style)) as [
            boolean,
            boolean,
            boolean,
        ];
        return { fontStyle: { bold, italic, underline } };
    }
    if (scale !== undefined) return { scale: { width: scale.width / 100, height: scale.height / 100 } };
    return rotation !== undefined ? { rotation } : { transparency: transparency! / 100 };
}

/** What `setting`, or an animation's `parameter`, sets. */
const kindOf = (setting: object | undefined): Kind | undefined => setting && (Object.keys(setting)[0] as Kind);

/**
 * Checks that what brings `parameter`, `name` naming it, takes `setting`.
 * Rejects with a `no_setting` `ToolError` where it has another of its own to
 * set, or none.
 */
export function checkSetting(setting: SettingGiven, parameter: Animation["parameter"], name: string): void {
    const [given, own] = [kindOf(setting)!, kindOf(parameter)];
    if (given === own) return;
    throw new ToolError(
        "no_setting",
        `${name} has no \`${given}\` to set: ${own ? `its \`setting\` is \`${own}\`` : "it has no `setting`"}. ` +
            "list_animation_presets gives each preset that has one its `setting`.",
    );
}
