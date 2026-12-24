// A drawing paint's opacity, which a color carries as its alpha transforms and a
// picture as an effect: read the way the engine resolves them, and set in place of
// them. Pure — `paint.ts` edits the selection with what this builds.
import type { PaintBlipEffect, PaintBlipFill, PaintColor, PaintColorTransform, PaintFill } from "@docmentis/udoc-wasm";

function isAlpha(transform: PaintColorTransform): boolean {
    return (
        typeof transform === "object" && ("alpha" in transform || "alphaOff" in transform || "alphaMod" in transform)
    );
}

/** The opacity `color` paints with, `0` to `1`: its alpha transforms in order,
 *  over opaque. */
export function colorOpacity(color: PaintColor): number {
    let opacity = 1;
    for (const transform of color.transforms) {
        if (typeof transform !== "object") continue;
        if ("alpha" in transform) opacity = transform.alpha;
        else if ("alphaMod" in transform) opacity *= transform.alphaMod;
        else if ("alphaOff" in transform) opacity += transform.alphaOff;
    }
    return Math.min(1, Math.max(0, opacity));
}

/** `color` at `opacity`, in place of the alpha transforms it had. Opaque states
 *  none, as a color with no alpha transform is. */
export function withOpacity(color: PaintColor, opacity: number): PaintColor {
    const transforms = color.transforms.filter((transform) => !isAlpha(transform));
    return { ...color, transforms: opacity < 1 ? [...transforms, { alpha: opacity }] : transforms };
}

/** The share of a picture's opacity `effect` keeps, or null for one that isn't of it. */
function opacityKept(effect: PaintBlipEffect): number | null {
    return typeof effect === "object" && "alphaModulateFixed" in effect ? effect.alphaModulateFixed.amount : null;
}

/** The opacity the picture `blip` paints at, `0` to `1`. */
export function pictureOpacity({ blip }: PaintBlipFill): number {
    const opacity = blip.effects.reduce((kept, effect) => kept * (opacityKept(effect) ?? 1), 1);
    return Math.min(1, Math.max(0, opacity));
}

/** `picture` at `opacity`, its other effects kept. */
export function pictureWithOpacity(picture: PaintBlipFill, opacity: number): PaintBlipFill {
    const effects = picture.blip.effects.filter((effect) => opacityKept(effect) === null);
    if (opacity < 1) effects.unshift({ alphaModulateFixed: { amount: opacity } });
    return { ...picture, blip: { ...picture.blip, effects } };
}

/** The opacity `fill` paints with, or null for a fill with no one color or
 *  picture to carry it: no fill, a gradient or a pattern. */
export function fillOpacity(fill: PaintFill): number | null {
    if (typeof fill !== "object") return null;
    if ("solid" in fill) return colorOpacity(fill.solid);
    return "blip" in fill ? pictureOpacity(fill.blip) : null;
}

/** `fill` at `opacity`, or as it is for a fill with nothing to carry it. */
export function fillWithOpacity(fill: PaintFill, opacity: number): PaintFill {
    if (typeof fill !== "object") return fill;
    if ("solid" in fill) return { solid: withOpacity(fill.solid, opacity) };
    return "blip" in fill ? { blip: pictureWithOpacity(fill.blip, opacity) } : fill;
}

/**
 * What a new shape paints a side with, from what was last specified for it: its
 * `color` at its `opacity`, an opacity alone taking `defaultColor`. Null with
 * neither specified, for the document's own default.
 */
export function specifiedFill(
    color: PaintColor | null,
    opacity: number | null,
    defaultColor: PaintColor,
): PaintFill | null {
    if (!color && opacity === null) return null;
    return { solid: withOpacity(color ?? defaultColor, opacity ?? colorOpacity(color ?? defaultColor)) };
}
