// A shape's effects as the Format panel and the Effects menu edit them: what each is
// chosen from, what it starts as, and its one shadow, outer or inner. Pure.
import type { Message } from "@docmentis/udoc-ui/internal";
import type {
    PaintColor,
    PaintEffectList,
    PaintInnerShadowEffect,
    PaintOuterShadowEffect,
    PaintReflectionEffect,
} from "@docmentis/udoc-wasm";
import type { MessageKey } from "./i18n/index.js";

/** The shadow turned on: PowerPoint's Offset: Bottom Right. */
export const SHADOW: PaintOuterShadowEffect = {
    blurRadius: 4,
    distance: 3,
    direction: 45,
    scaleX: 1,
    scaleY: 1,
    skewX: 0,
    skewY: 0,
    alignment: "topLeft",
    rotateWithShape: false,
    color: { base: { sRgb: { r: 0, g: 0, b: 0 } }, transforms: [{ alpha: 0.4 }] },
};

/** The reflection turned on: PowerPoint's Half Reflection: Touching. */
export const REFLECTION: PaintReflectionEffect = {
    blurRadius: 0.5,
    startAlpha: 0.5,
    endAlpha: 0.003,
    startPosition: 0,
    endPosition: 0.55,
    distance: 0,
    direction: 90,
    fadeDirection: 90,
    scaleX: 1,
    scaleY: -1,
    skewX: 0,
    skewY: 0,
    alignment: "bottomLeft",
    rotateWithShape: false,
};

/** The effects the Format panel has a section of, in its order, and what each is called. */
export const EFFECT_PARTS = [
    { part: "shadow", label: "effects.shadow" },
    { part: "glow", label: "effects.glow" },
    { part: "reflection", label: "effects.reflection" },
    { part: "softEdges", label: "effects.softEdges" },
] as const satisfies readonly { part: string; label: MessageKey }[];

/** One of the effects a shape has. */
export type EffectPart = (typeof EFFECT_PARTS)[number]["part"];

/** One of what an effect is chosen from: its value, and its name. */
export interface EffectChoice {
    value: string;
    label: Message<MessageKey>;
}

const NONE: EffectChoice = { value: "none", label: "effects.none" };

/** What each effect is chosen from but None: a shadow's kinds, a reflection's
 *  sizes, as shares of its shape's height, and the others' in points. */
const CHOICES: Readonly<Record<EffectPart, readonly EffectChoice[]>> = {
    shadow: [
        { value: "outer", label: "effects.outer" },
        { value: "inner", label: "effects.inner" },
    ],
    glow: [5, 8, 11, 18].map(pointsChoice),
    reflection: [
        { value: "0.35", label: "effects.tight" },
        { value: "0.55", label: "effects.half" },
        { value: "0.9", label: "effects.full" },
    ],
    softEdges: [1, 2.5, 5, 10, 25, 50].map(pointsChoice),
};

function pointsChoice(points: number): EffectChoice {
    return { value: String(points), label: ["format.points", { points: Math.round(points * 100) / 100 }] };
}

/** A size as the value it is chosen by, to what the format keeps of one. */
function sizeValue(size: number): string {
    return String(Math.round(size * 10_000) / 10_000);
}

/** What `effects` have for `part`, as the value it is chosen by: its size, where
 *  that is no usual one, and `preset` for a shadow that is one of the format's old
 *  presets, neither outer nor inner. */
export function effectChoice(part: EffectPart, effects: PaintEffectList): string {
    switch (part) {
        case "shadow":
            if (effects.outerShadow) return "outer";
            if (effects.innerShadow) return "inner";
            return effects.presetShadow ? "preset" : "none";
        case "glow":
            return effects.glow ? sizeValue(effects.glow.radius) : "none";
        case "reflection":
            return effects.reflection ? sizeValue(effects.reflection.endPosition) : "none";
        case "softEdges":
            return effects.softEdge === null ? "none" : sizeValue(effects.softEdge);
    }
}

/** What `part` is chosen from where it is `value`: that too, where it is no usual one. */
export function effectChoices(part: EffectPart, value: string | null = null): EffectChoice[] {
    const usual = [NONE, ...CHOICES[part]];
    if (value === null || usual.some((each) => each.value === value)) return usual;
    if (value === "preset") return [...usual, { value, label: "animationPane.custom" }];
    const own: EffectChoice =
        part === "reflection"
            ? { value, label: ["format.percent", { percent: Math.round(Number(value) * 100) }] }
            : pointsChoice(Number(value));
    const next = usual.findIndex((each) => Number(each.value) > Number(value));
    return next < 0 ? [...usual, own] : [...usual.slice(0, next), own, ...usual.slice(next)];
}

/** `effects` with `part` as the choice of `value`, the rest of one they have kept: a
 *  glow turned on is in `accent`. */
export function withEffect(
    effects: PaintEffectList,
    part: EffectPart,
    value: string,
    accent: PaintColor,
): PaintEffectList {
    const isOn = value !== "none";
    switch (part) {
        case "shadow": {
            const shadow = shadowOf(effects) ?? SHADOW;
            return {
                ...effects,
                presetShadow: null,
                outerShadow: value === "outer" ? shadow : null,
                innerShadow: value === "inner" ? innerOf(shadow) : null,
            };
        }
        case "glow":
            return { ...effects, glow: isOn ? { color: accent, ...effects.glow, radius: Number(value) } : null };
        case "reflection": {
            const reflection = effects.reflection ?? REFLECTION;
            return { ...effects, reflection: isOn ? { ...reflection, endPosition: Number(value) } : null };
        }
        case "softEdges":
            return { ...effects, softEdge: isOn ? Number(value) : null };
    }
}

/** The one shadow `effects` have, the outer where there are both, as an outer one:
 *  null for none. */
export function shadowOf({ outerShadow, innerShadow }: PaintEffectList): PaintOuterShadowEffect | null {
    return outerShadow ?? (innerShadow && { ...SHADOW, ...innerShadow });
}

/** What `shadow` is inside a shape's edges, which has no size and doesn't turn. */
function innerOf({ blurRadius, distance, direction, color }: PaintOuterShadowEffect): PaintInnerShadowEffect {
    return { blurRadius, distance, direction, color };
}

/** `effects` with the shadow they have changed to `shadow`, any other kept. */
export function withShadow(effects: PaintEffectList, shadow: PaintOuterShadowEffect): PaintEffectList {
    return effectChoice("shadow", effects) === "inner"
        ? { ...effects, innerShadow: innerOf(shadow) }
        : { ...effects, outerShadow: shadow };
}

/** `shadow` at `size` of its shape's width, as tall for it as it was. */
export function resizedShadow(shadow: PaintOuterShadowEffect, size: number): PaintOuterShadowEffect {
    const { scaleX, scaleY } = shadow;
    return { ...shadow, scaleX: size, scaleY: scaleX === 0 ? size : (scaleY * size) / scaleX };
}
