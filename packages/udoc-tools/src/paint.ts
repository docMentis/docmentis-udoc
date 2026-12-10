import type { PaintColor, PaintSchemeColor } from "@docmentis/udoc-wasm";
import * as z from "zod";

/** The theme's colors a color can name, which change as the theme does. */
const THEME_COLORS = [
    "text1",
    "text2",
    "background1",
    "background2",
    "accent1",
    "accent2",
    "accent3",
    "accent4",
    "accent5",
    "accent6",
    "hyperlink",
] as const satisfies readonly PaintSchemeColor[];

const COLOR = new RegExp(`^(#[0-9a-fA-F]{6}|${THEME_COLORS.join("|")})$`, "u");

/** A color, `#RRGGBB` or a theme's, as a tool's input takes one. */
export const color = z
    .string()
    .regex(COLOR, { message: `A color is \`#RRGGBB\` or a theme's: ${THEME_COLORS.join(", ")}.` });

/** How a color is given, said in a description. */
export const COLORS =
    "`#RRGGBB`, or one of the theme's, which change as it does: `text1`, `text2`, `background1`, " +
    "`background2`, `accent1` to `accent6` and `hyperlink`.";

/** `given`, `#RRGGBB` or a theme's color's name, as a paint's color. */
export function paint(given: string): PaintColor {
    const hex = /^#([0-9a-f]{6})$/iu.exec(given);
    if (!hex) return { base: { scheme: given as PaintSchemeColor }, transforms: [] };
    const rgb = Number.parseInt(hex[1]!, 16);
    return { base: { sRgb: { r: rgb >> 16, g: (rgb >> 8) & 0xff, b: rgb & 0xff } }, transforms: [] };
}

/**
 * `color` as the tools take a color, as a read gives it: a theme's by name,
 * and one in RGB as `#RRGGBB`, as they are; else, a theme's shaded or
 * tinted, say, the `#RRGGBB` `resolve` says it paints as. Undefined where it
 * can't say.
 */
export function colorName(color: PaintColor, resolve: (color: PaintColor) => string | undefined): string | undefined {
    const { base, transforms } = color;
    if (transforms.length === 0) {
        if ("scheme" in base && (THEME_COLORS as readonly string[]).includes(base.scheme)) return base.scheme;
        if ("sRgb" in base) return `#${[base.sRgb.r, base.sRgb.g, base.sRgb.b].map(hexByte).join("")}`;
    }
    return resolve(color)?.toUpperCase();
}

/** `value`, 0 to 255, as two hex digits. */
function hexByte(value: number): string {
    return Math.round(value).toString(16).padStart(2, "0").toUpperCase();
}
