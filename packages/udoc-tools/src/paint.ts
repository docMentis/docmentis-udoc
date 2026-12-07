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
