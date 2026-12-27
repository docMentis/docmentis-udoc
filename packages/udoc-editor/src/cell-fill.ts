// A workbook cell's fill as the Format panel edits it. A cell takes no fill, a
// color, a gradient or one of Excel's patterns, its colors as they show; it holds
// no picture. A gradient is stretched over the cell: linear, or rectangular, out
// from the point its four edges close on. Pure.

import type {
    GridColor,
    GridFill,
    GridPatternType,
    PaintColor,
    PaintFill,
    PaintPresetPattern,
    PaintRelativeRect,
    PaintSRgbColor,
    ResolvedGridFill,
} from "@docmentis/udoc-wasm";
import type { FillOptions } from "./fill-edit.js";
import type { ShownFill } from "./worker/protocol.js";

/**
 * Excel's patterns, in its Pattern Style gallery's order, each as the preset
 * tiling the same 8×8 bitmap — `darkGray`'s and `lightTrellis`'s shifted a
 * pixel or three — so a swatch shows what the cell draws.
 */
const PATTERNS: Partial<Record<GridPatternType, PaintPresetPattern>> = {
    darkGray: "pct70",
    mediumGray: "pct50",
    lightGray: "pct25",
    gray125: "pct20",
    gray0625: "pct10",
    darkHorizontal: "darkHorizontal",
    darkVertical: "darkVertical",
    darkDown: "darkDownwardDiagonal",
    darkUp: "darkUpwardDiagonal",
    darkGrid: "smallCheckerBoard",
    darkTrellis: "trellis",
    lightHorizontal: "lightHorizontal",
    lightVertical: "lightVertical",
    lightDown: "lightDownwardDiagonal",
    lightUp: "lightUpwardDiagonal",
    lightGrid: "smallGrid",
    lightTrellis: "pct30",
};

/** What a cell's fill is. */
export const CELL_FILL: FillOptions = {
    kinds: ["none", "solid", "gradient", "pattern"],
    patterns: Object.values(PATTERNS),
    flat: true,
    stretched: true,
};

/** A path gradient spreads from the cell's center unless it names another point. */
const CENTER: PaintRelativeRect = { left: 0.5, top: 0.5, right: 0.5, bottom: 0.5 };

/** The Excel pattern each preset of {@link PATTERNS} stands for. */
const PATTERN_OF = new Map(Object.entries(PATTERNS).map(([pattern, preset]) => [preset, pattern as GridPatternType]));

/** An sRGB color as the panel's: a drawing color, and its `#rrggbb`. */
function shownColor({ r, g, b }: PaintSRgbColor): { color: PaintColor; hex: string } {
    const hex = `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
    return { color: { base: { sRgb: { r, g, b } }, transforms: [] }, hex };
}

/**
 * A path gradient's edges as the inset rectangle a drawing's names: Excel places
 * each edge from the cell's left or top, `DrawingML` insets it from its own side.
 * The one turn undoes itself, so it goes both ways.
 */
function inset({ left, top, right, bottom }: PaintRelativeRect): PaintRelativeRect {
    return { left, top, right: 1 - right, bottom: 1 - bottom };
}

/** A cell's fill as the panel shows it, null where it has no such fill. */
export function shownCellFill(fill: ResolvedGridFill | null): ShownFill | null {
    if (!fill) return null;
    if (fill === "none") return { fill, colors: [] };
    if ("gradient" in fill) {
        const { kind, degree, stops, ...edges } = fill.gradient;
        const colors = stops.map(([, color]) => shownColor(color));
        return {
            fill: {
                gradient: {
                    stops: stops.map(([position], index) => ({ position, color: colors[index]!.color })),
                    shade:
                        kind === "path"
                            ? { path: { kind: "rect", fillTo: inset(edges) } }
                            : { linear: { angle: degree, scaled: true } },
                    tileRect: null,
                    flip: "none",
                    rotateWithShape: true,
                },
            },
            colors: colors.map((color) => color.hex),
        };
    }
    if ("solid" in fill) {
        const { color, hex } = shownColor(fill.solid);
        return { fill: { solid: color }, colors: [hex] };
    }
    if ("pattern" in fill) {
        const preset = PATTERNS[fill.pattern.pattern];
        const foreground = shownColor(fill.pattern.foreground);
        const background = shownColor(fill.pattern.background);
        if (!preset) return null;
        return {
            fill: { pattern: { preset, foreground: foreground.color, background: background.color } },
            colors: [foreground.hex, background.hex],
        };
    }
    return null;
}

/** A color of the panel's, sRGB as a flat target's are, as a workbook's: opaque. */
function gridColor(color: PaintColor): GridColor {
    const { r, g, b } = "sRgb" in color.base ? color.base.sRgb : { r: 0, g: 0, b: 0 };
    return { value: { rgb: 0xff000000 + ((r << 16) | (g << 8) | b) }, tint: 0 };
}

/** The panel's fill as a cell's: a color as a solid pattern, as Excel writes one. */
export function gridFillOf(fill: PaintFill): GridFill | null {
    if (typeof fill !== "object") return null;
    if ("solid" in fill) return { pattern: { pattern: "solid", foreground: gridColor(fill.solid) } };
    if ("gradient" in fill) {
        const { stops, shade } = fill.gradient;
        const path = "path" in shade;
        return {
            gradient: {
                kind: path ? "path" : "linear",
                degree: "linear" in shade ? shade.linear.angle : 0,
                ...(path ? inset(shade.path.fillTo ?? CENTER) : { left: 0, top: 0, right: 0, bottom: 0 }),
                stops: stops.map(({ position, color }) => ({ position, color: gridColor(color) })),
            },
        };
    }
    if ("pattern" in fill) {
        const pattern = PATTERN_OF.get(fill.pattern.preset);
        if (!pattern) return null;
        return {
            pattern: {
                pattern,
                foreground: gridColor(fill.pattern.foreground),
                background: gridColor(fill.pattern.background),
            },
        };
    }
    return null;
}
