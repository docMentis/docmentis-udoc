// What the parts of a shape's 3-D, its material and its light are chosen from, by name.
import { NONE, pointsChoices } from "./effects-edit.js";
import type { EffectChoice } from "./effects-edit.js";
import { BEVELS, CAMERAS, LIGHTS, MATERIALS } from "./three-d-edit.js";
import type { ThreeDPart } from "./three-d-edit.js";

const BEVEL_CHOICES = [NONE, ...BEVELS.map((value) => ({ value, label: `bevel.${value}` as const }))];
const CAMERA_CHOICES = [NONE, ...CAMERAS.map((value) => ({ value, label: `camera.${value}` as const }))];
const MATERIAL_CHOICES = MATERIALS.map((value) => ({ value, label: `material.${value}` as const }));
const LIGHT_CHOICES = LIGHTS.map((value) => ({ value, label: `light.${value}` as const }));

/** `choices`, and Custom where that is the `value`. */
function orCustom(choices: readonly EffectChoice[], value: string | null): readonly EffectChoice[] {
    return value === "custom" ? [...choices, { value, label: "animationPanel.custom" }] : choices;
}

/** What `part` is chosen from where it is `value`: that too, where it is no usual one. */
export function threeDChoices(part: ThreeDPart, value: string | null = null): readonly EffectChoice[] {
    switch (part) {
        case "bevel":
            return BEVEL_CHOICES;
        case "rotation":
            return orCustom(CAMERA_CHOICES, value);
        case "depth":
            return pointsChoices([6, 12, 24, 36, 72, 144], value);
        case "contour":
            return pointsChoices([1, 2, 3, 6], value);
    }
}

/** What a material is chosen from where it is `value`. */
export function materialChoices(value: string | null): readonly EffectChoice[] {
    return orCustom(MATERIAL_CHOICES, value);
}

/** What a light is chosen from where it is `value`. */
export function lightChoices(value: string | null): readonly EffectChoice[] {
    return orCustom(LIGHT_CHOICES, value);
}
