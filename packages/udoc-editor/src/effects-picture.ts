// A sample shape under its effects, as an SVG: what the Effects dialog previews.
// Each is cast as the engine casts it (`effect_filters`, `glow_cast`,
// `inner_shadow_cast`, `reflection_cast` and `soft_edge_mask`), so the picture
// shows what the shape will. Pure.
import type { PaintEffectList, PaintReflectionEffect, PaintRectAlign } from "@docmentis/udoc-wasm";
import { colorOpacity } from "./opacity.js";

/** The `#rrggbb` the sample is filled with, and those its shadow's and glow's colors paint as. */
export interface EffectColors {
    fill: string;
    shadow: string;
    glow: string;
}

/** The sample's size, in points, and how far it is from the picture's top. */
const SAMPLE = { width: 160, height: 56, top: 20 };

/** The point of its box a shadow or a reflection is anchored at, as fractions of it. */
const ANCHORS: Record<PaintRectAlign, readonly [x: number, y: number]> = {
    topLeft: [0, 0],
    top: [0.5, 0],
    topRight: [1, 0],
    left: [0, 0.5],
    center: [0.5, 0.5],
    right: [1, 0.5],
    bottomLeft: [0, 1],
    bottom: [0.5, 1],
    bottomRight: [1, 1],
};

/** How far `distance` along `direction` is, across and down. */
function offsetOf({ distance, direction }: { distance: number; direction: number }): [number, number] {
    const radians = (direction * Math.PI) / 180;
    return [distance * Math.cos(radians), distance * Math.sin(radians)];
}

/** Where a shadow or a reflection of the box `x`, `y`, `width` by `height` is cast. */
function castOf(
    cast: Pick<PaintReflectionEffect, "alignment" | "distance" | "direction" | "scaleX" | "scaleY" | "skewX" | "skewY">,
    x: number,
    y: number,
    width: number,
    height: number,
) {
    const [across, down] = ANCHORS[cast.alignment];
    const [ax, ay] = [x + width * across, y + height * down];
    const [dx, dy] = offsetOf(cast);
    const shear = (degrees: number) => Math.tan((degrees * Math.PI) / 180);
    const { scaleX: sx, scaleY: sy } = cast;
    const matrix = [sx, sy * shear(cast.skewY), sx * shear(cast.skewX), sy, 0, 0].join(" ");
    const edges = [y, y + height].map((edge) => ay + dy + sy * (edge - ay));
    return {
        transform: `translate(${ax + dx} ${ay + dy}) matrix(${matrix}) translate(${-ax} ${-ay})`,
        top: Math.min(...edges),
        bottom: Math.max(...edges),
    };
}

/** The sample under `effects`, in a box `width` by `height`, in points. */
export function effectsPicture(effects: PaintEffectList, colors: EffectColors, width: number, height: number): string {
    const { outerShadow, innerShadow, glow, reflection, softEdge } = effects;
    const { width: w, height: h, top: y } = SAMPLE;
    const x = (width - w) / 2;
    const box = `x="${x}" y="${y}" width="${w}" height="${h}"`;
    const defs: string[] = [`<clipPath id="face"><rect ${box}/></clipPath>`];
    /** The attribute blurring what it's on by `deviation`. */
    const blurred = (id: string, deviation: number): string => {
        defs.push(
            `<filter id="${id}" x="-4" y="-4" width="9" height="9" color-interpolation-filters="sRGB">` +
                `<feGaussianBlur stdDeviation="${deviation}"/></filter>`,
        );
        return `filter="url(#${id})"`;
    };
    /** The attribute showing what it's on through `body`, white what shows. */
    const masked = (id: string, body: string): string => {
        defs.push(
            `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}">${body}</mask>`,
        );
        return `mask="url(#${id})"`;
    };

    // The shape's edges as they are softened: less a band as wide as the edge
    // eats into it, then blurred. The other effects are cast from what is left.
    let soft = "";
    if (softEdge) {
        const eaten = `<rect ${box} fill="#fff" stroke="#000" stroke-width="${softEdge * 1.76}" stroke-linejoin="round"/>`;
        soft = masked("soft", `<g ${blurred("edge", softEdge * 0.38)}>${eaten}</g>`);
    }

    let shape = "";
    if (outerShadow) {
        const { transform } = castOf(outerShadow, x, y, w, h);
        shape +=
            `<g ${blurred("shadow", outerShadow.blurRadius / 3)} opacity="${colorOpacity(outerShadow.color)}">` +
            `<g transform="${transform}"><rect ${box} fill="${colors.shadow}" ${soft}/></g></g>`;
    }
    if (glow) {
        const eaten = (softEdge ?? 0) * 0.88;
        const [wide, tall] = [w, h].map((side) => Math.max(0, side - 2 * eaten));
        const around = `x="${x + eaten}" y="${y + eaten}" width="${wide}" height="${tall}"`;
        const deviation = Math.hypot(glow.radius / 6, (softEdge ?? 0) * 0.38);
        shape +=
            `<rect ${around} fill="${colors.glow}" stroke="${colors.glow}" stroke-width="${glow.radius}" ` +
            `stroke-linejoin="round" ${blurred("glow", deviation)} opacity="${colorOpacity(glow.color)}"/>`;
    }
    let face = `<rect ${box} fill="${colors.fill}"/>`;
    if (innerShadow) {
        // All but the shape, moved away from the edges it falls inside.
        const [dx, dy] = offsetOf(innerShadow);
        face +=
            `<g clip-path="url(#face)"><path fill-rule="evenodd" fill="${colors.shadow}" ` +
            `opacity="${colorOpacity(innerShadow.color)}" ${blurred("inner", innerShadow.blurRadius / 3)} ` +
            `d="M${-width} ${-height}H${2 * width}V${2 * height}H${-width}ZM${x - dx} ${y - dy}h${w}v${h}h${-w}Z"/></g>`;
    }
    shape += `<g ${soft}>${face}</g>`;
    let picture = shape;
    if (reflection) {
        const { transform, top, bottom } = castOf(reflection, x, y, w, h);
        defs.push(
            `<linearGradient id="ramp" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${top}" y2="${bottom}">` +
                `<stop offset="${reflection.startPosition}" stop-color="#fff" stop-opacity="${reflection.startAlpha}"/>` +
                `<stop offset="${reflection.endPosition}" stop-color="#fff" stop-opacity="${reflection.endAlpha}"/>` +
                `</linearGradient>`,
        );
        const fade = masked("fade", `<rect width="${width}" height="${height}" fill="url(#ramp)"/>`);
        picture =
            `<g ${fade}><g ${blurred("reflection", reflection.blurRadius / 3)}>` +
            `<g transform="${transform}">${shape}</g></g></g>${shape}`;
    }
    return (
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">` +
        `<defs>${defs.join("")}</defs>${picture}</svg>`
    );
}
