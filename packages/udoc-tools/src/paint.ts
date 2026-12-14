import type {
    PaintColor,
    PaintFill,
    PaintGradientFill,
    PaintPresetPattern,
    PaintRelativeRect,
    PaintSchemeColor,
} from "@docmentis/udoc-wasm";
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

// ---- A fill ----------------------------------------------------------------

/** DrawingML's preset patterns, by the names a pattern fill takes. */
export const PATTERNS = [
    "pct5",
    "pct10",
    "pct20",
    "pct25",
    "pct30",
    "pct40",
    "pct50",
    "pct60",
    "pct70",
    "pct75",
    "pct80",
    "pct90",
    "horizontal",
    "vertical",
    "lightHorizontal",
    "lightVertical",
    "darkHorizontal",
    "darkVertical",
    "narrowHorizontal",
    "narrowVertical",
    "dashedHorizontal",
    "dashedVertical",
    "cross",
    "downwardDiagonal",
    "upwardDiagonal",
    "lightDownwardDiagonal",
    "lightUpwardDiagonal",
    "darkDownwardDiagonal",
    "darkUpwardDiagonal",
    "wideDownwardDiagonal",
    "wideUpwardDiagonal",
    "dashedDownwardDiagonal",
    "dashedUpwardDiagonal",
    "diagonalCross",
    "smallCheckerBoard",
    "largeCheckerBoard",
    "smallGrid",
    "largeGrid",
    "dottedGrid",
    "smallConfetti",
    "largeConfetti",
    "horizontalBrick",
    "diagonalBrick",
    "solidDiamond",
    "openDiamond",
    "dottedDiamond",
    "plaid",
    "sphere",
    "weave",
    "divot",
    "shingle",
    "wave",
    "trellis",
    "zigZag",
] as const satisfies readonly PaintPresetPattern[];

/** How a gradient runs: along a line, or out from a point in circles or in rectangles. */
export type GradientType = "linear" | "radial" | "rectangular";

/** Every way a gradient runs. */
export const GRADIENTS: readonly GradientType[] = ["linear", "radial", "rectangular"];

/** The points a radial or rectangular gradient spreads from, each as the inset rectangle closing on it. */
export const FROM = {
    center: { left: 0.5, top: 0.5, right: 0.5, bottom: 0.5 },
    topLeft: { left: 0, top: 0, right: 1, bottom: 1 },
    topRight: { left: 1, top: 0, right: 0, bottom: 1 },
    bottomLeft: { left: 0, top: 1, right: 1, bottom: 0 },
    bottomRight: { left: 1, top: 1, right: 0, bottom: 0 },
} as const satisfies Record<string, PaintRelativeRect>;

/** A point a radial or rectangular gradient spreads from. */
export type From = keyof typeof FROM;

/** A gradient, as a fill takes one. */
export interface Gradient {
    type: GradientType;
    angle?: number | undefined;
    from?: From | undefined;
    stops: { color: string; position: number }[];
}

/** A fill, as the tools take one and a read gives it: `none`, a color, a gradient, a pattern or a picture. */
export type Fill =
    | string
    | { gradient: Gradient }
    | { pattern: { pattern: PaintPresetPattern; color: string; background: string } }
    | { picture: { data: string; mimeType: string } };

/** What a fill takes beside a color, as the thing it fills can hold. */
export interface FillKinds {
    /** `none`, for no fill. */
    readonly none?: boolean;
    /** The gradients it takes, if any. */
    readonly gradients?: readonly GradientType[];
    /** The patterns it takes, if any. */
    readonly patterns?: readonly PaintPresetPattern[];
    /** A picture, stretched over it. */
    readonly picture?: boolean;
}

/** A gradient running `types`' ways, as a fill takes it. */
function gradientOf(types: readonly GradientType[]) {
    return z.strictObject({
        type: z
            .enum(types as [GradientType, ...GradientType[]])
            .describe(
                "How it runs: `linear`, along a line; `radial`, out from a point in circles; `rectangular`, out " +
                    "from a point in rectangles.",
            ),
        angle: z
            .number()
            .min(0)
            .max(360)
            .optional()
            .describe(
                "A linear gradient's direction, in degrees clockwise: 0 runs left to right, 90 top to bottom, the " +
                    "default.",
            ),
        from: z
            .enum(Object.keys(FROM) as [From, ...From[]])
            .optional()
            .describe("Where a radial or rectangular gradient spreads from: its `center`, the default, or a corner."),
        stops: z
            .array(
                z.strictObject({
                    color,
                    position: z
                        .number()
                        .min(0)
                        .max(100)
                        .describe("Where the color stands along it, in percent: 0 at its start, 100 at its end."),
                }),
            )
            .min(2)
            .max(10)
            .describe("Its colors, each where it stands, from 2 to 10 of them."),
    });
}

/** A pattern of `patterns`, as a fill takes it. */
function patternOf(patterns: readonly PaintPresetPattern[]) {
    return z.strictObject({
        pattern: z.enum(patterns as [PaintPresetPattern, ...PaintPresetPattern[]]).describe("The pattern."),
        color: color.describe("Its ink."),
        background: color.describe("What it's drawn over."),
    });
}

/** A picture, as a fill takes it. */
const picture = z.strictObject({
    data: z.string().describe("The picture's bytes, in base64."),
    mimeType: z.string().describe("Its type, such as `image/png` or `image/jpeg`."),
});

/**
 * A fill as a tool takes it, of the kinds `kinds` says beside a color: one
 * shape for every fill the tools set, so what a read gives passes back.
 */
export function fillInput(kinds: FillKinds): z.ZodType<Fill> {
    const { none, gradients, patterns, picture: pictured } = kinds;
    const others = [
        ...(none ? ["`none`, for no fill"] : []),
        ...(gradients ? ["`{ gradient }`"] : []),
        ...(patterns ? ["`{ pattern }`"] : []),
        ...(pictured ? ["`{ picture }`, stretched over it"] : []),
    ];
    const last = others.pop();
    const or = last === undefined ? "" : ` Or ${[...others, `${others.length > 0 ? "or " : ""}${last}`].join("; ")}.`;
    return z
        .union([
            color,
            ...(none ? [z.literal("none")] : []),
            ...(gradients ? [z.strictObject({ gradient: gradientOf(gradients) })] : []),
            ...(patterns ? [z.strictObject({ pattern: patternOf(patterns) })] : []),
            ...(pictured ? [z.strictObject({ picture })] : []),
        ])
        .describe(`What fills it: a color, ${COLORS}${or}`) as z.ZodType<Fill>;
}

/** A fill as a read gives it. */
export const fillRead = z
    .union([z.string(), z.object({ gradient: gradientOf(GRADIENTS) }), z.object({ pattern: patternOf(PATTERNS) })])
    .describe(
        "What fills it, as the tools take a fill: `none`, a color, `{ gradient }` or `{ pattern }`, a theme's " +
            "color shaded or tinted as the `#RRGGBB` it shows. Where it can't be said so, the kind it is: " +
            "`gradient`, `pattern` or `picture`.",
    );

/**
 * `fill`, of any kind but a picture, which a call taking its bytes brings in,
 * as a drawing's fill.
 */
export function paintFill(fill: Exclude<Fill, { picture: unknown }>): PaintFill {
    if (fill === "none") return "none";
    if (typeof fill === "string") return { solid: paint(fill) };
    if ("pattern" in fill) {
        const { pattern, color: ink, background } = fill.pattern;
        return { pattern: { preset: pattern, foreground: paint(ink), background: paint(background) } };
    }
    return { gradient: gradientFill(fill.gradient) };
}

/** `gradient` as a drawing's, its stops in order. */
function gradientFill({ type, angle, from, stops }: Gradient): PaintGradientFill {
    return {
        stops: [...stops]
            .sort((a, b) => a.position - b.position)
            .map((stop) => ({ position: stop.position / 100, color: paint(stop.color) })),
        shade:
            type === "linear"
                ? { linear: { angle: angle ?? 90, scaled: false } }
                : { path: { kind: type === "radial" ? "circle" : "rect", fillTo: FROM[from ?? "center"] } },
        tileRect: null,
        flip: "none",
        rotateWithShape: true,
    };
}

/** The point `rect`, a gradient's inset rectangle, closes on, where it's one a fill names. */
export function fromOf(rect: PaintRelativeRect): From | undefined {
    const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
    return (Object.keys(FROM) as From[]).find((from) => {
        const at = FROM[from];
        return (
            near(at.left, rect.left) &&
            near(at.top, rect.top) &&
            near(at.right, rect.right) &&
            near(at.bottom, rect.bottom)
        );
    });
}

/** `fraction`, of a gradient's length, as a percent, to a hundredth. */
export function percent(fraction: number): number {
    return Math.round(fraction * 10_000) / 100;
}

/**
 * `fill`, a drawing's, as a read gives it, its colors named by `resolve`:
 * where it can't be said as the tools take it, the kind it is. Undefined for
 * a group's, which its group fills.
 */
export function readFill(
    fill: PaintFill,
    resolve: (color: PaintColor) => string | undefined,
): z.output<typeof fillRead> | undefined {
    if (fill === "none") return "none";
    if (fill === "group") return undefined;
    if ("solid" in fill) return colorName(fill.solid, resolve);
    if ("blip" in fill) return "picture";
    if ("pattern" in fill) {
        const { preset, foreground, background } = fill.pattern;
        const ink = colorName(foreground, resolve);
        const behind = colorName(background, resolve);
        return ink && behind ? { pattern: { pattern: preset, color: ink, background: behind } } : "pattern";
    }
    const { stops, shade } = fill.gradient;
    const colors = stops.map((stop) => colorName(stop.color, resolve));
    if (colors.some((named) => named === undefined)) return "gradient";
    const read = stops.map((stop, i) => ({ color: colors[i]!, position: percent(stop.position) }));
    if ("linear" in shade) return { gradient: { type: "linear", angle: shade.linear.angle, stops: read } };
    const from = fromOf(shade.path.fillTo ?? FROM.center);
    if (shade.path.kind === "shape" || !from) return "gradient";
    return { gradient: { type: shade.path.kind === "circle" ? "radial" : "rectangular", from, stops: read } };
}
