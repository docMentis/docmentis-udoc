// A shape's effects as the Effects dialog edits them: what each starts as, and its
// one shadow, outer or inner. Pure — the dialog edits a copy with what this builds.
import type {
    PaintEffectList,
    PaintInnerShadowEffect,
    PaintOuterShadowEffect,
    PaintReflectionEffect,
} from "@docmentis/udoc-wasm";

export const NO_EFFECTS: PaintEffectList = {
    blur: null,
    fillOverlay: null,
    glow: null,
    innerShadow: null,
    outerShadow: null,
    presetShadow: null,
    reflection: null,
    softEdge: null,
};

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

/** The effects all of `each` have: none of those they differ in. */
export function sharedEffects(each: readonly PaintEffectList[]): PaintEffectList {
    const [first = NO_EFFECTS, ...others] = each;
    const shared = (Object.keys(NO_EFFECTS) as (keyof PaintEffectList)[]).filter((key) =>
        others.every((other) => JSON.stringify(other[key]) === JSON.stringify(first[key])),
    );
    return { ...NO_EFFECTS, ...Object.fromEntries(shared.map((key) => [key, first[key]])) };
}

/** The shadow a shape casts: behind it, or inside its edges. */
export type ShadowKind = "none" | "outer" | "inner";

/** The shadow `effects` have, the outer where there are both, or null for one of
 *  the format's old presets, which is neither. */
export function shadowKind(effects: PaintEffectList): ShadowKind | null {
    if (effects.outerShadow) return "outer";
    if (effects.innerShadow) return "inner";
    return effects.presetShadow ? null : "none";
}

/** What `shadow` is inside a shape's edges, which has no size and doesn't turn. */
function innerOf({ blurRadius, distance, direction, color }: PaintOuterShadowEffect): PaintInnerShadowEffect {
    return { blurRadius, distance, direction, color };
}

/** `effects` with `shadow` as their one shadow, of `kind`. */
export function withShadowKind(
    effects: PaintEffectList,
    kind: ShadowKind,
    shadow: PaintOuterShadowEffect,
): PaintEffectList {
    return {
        ...effects,
        presetShadow: null,
        outerShadow: kind === "outer" ? shadow : null,
        innerShadow: kind === "inner" ? innerOf(shadow) : null,
    };
}

/** `effects` with the shadow they have changed to `shadow`, any other kept. */
export function withShadow(effects: PaintEffectList, shadow: PaintOuterShadowEffect): PaintEffectList {
    return shadowKind(effects) === "inner"
        ? { ...effects, innerShadow: innerOf(shadow) }
        : { ...effects, outerShadow: shadow };
}

/** `shadow` at `size` of its shape's width, as tall for it as it was. */
export function resizedShadow(shadow: PaintOuterShadowEffect, size: number): PaintOuterShadowEffect {
    const { scaleX, scaleY } = shadow;
    return { ...shadow, scaleX: size, scaleY: scaleX === 0 ? size : (scaleY * size) / scaleX };
}
