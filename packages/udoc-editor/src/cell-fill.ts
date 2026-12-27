// More Fill Options…, at the foot of a workbook's Fill Color menu: the Fill
// dialog over the selected cells, opening on the active cell's fill as it
// draws. A cell takes no fill, a color, a gradient or one of Excel's patterns, its
// colors as they show; it holds no picture. A gradient is stretched over the
// cell: linear, or rectangular, out from the point its four edges close on.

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
import { createFillDialog } from "./components/FillDialog.js";
import type { EditHost } from "./edit-client.js";
import type { I18n } from "./i18n/index.js";
import { mapThemeColors } from "./paint.js";
import { editState } from "./state.js";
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

/** A path gradient spreads from the cell's center unless it names another point. */
const CENTER: PaintRelativeRect = { left: 0.5, top: 0.5, right: 0.5, bottom: 0.5 };

/** The Excel pattern each preset of {@link PATTERNS} stands for. */
const PATTERN_OF = new Map(Object.entries(PATTERNS).map(([pattern, preset]) => [preset, pattern as GridPatternType]));

/** An sRGB color as the dialog's: a drawing color, and its `#rrggbb`. */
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

/** The cell's fill as the dialog opens on it, null where it has no such fill. */
function shownOf(fill: ResolvedGridFill | null): ShownFill | null {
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

/** A dialog color, sRGB as a flat target's are, as a workbook's: opaque. */
function gridColor(color: PaintColor): GridColor {
    const { r, g, b } = "sRgb" in color.base ? color.base.sRgb : { r: 0, g: 0, b: 0 };
    return { value: { rgb: 0xff000000 + ((r << 16) | (g << 8) | b) }, tint: 0 };
}

/** The dialog's fill as a cell's: a color as a solid pattern, as Excel writes one. */
function gridFillOf(fill: PaintFill): GridFill | null {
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

/** The Fill dialog over the selected cells. */
export interface CellFill {
    /** Open it over the cells selected. */
    open(): Promise<void>;
    destroy(): void;
}

/** The Fill dialog over `host`'s selected cells, its words in `i18n`. */
export function createCellFill(host: EditHost, i18n: I18n): CellFill {
    const dialog = createFillDialog(host, i18n);
    dialog.mount(host.root);
    return {
        async open() {
            const state = host.store.getState();
            const address = state.activeCell?.reference;
            const shown = address ? shownOf(await host.edit.cellFill(state.currentPlane, address)) : null;
            dialog.open({
                title: i18n.t("fill.formatCells"),
                theme: mapThemeColors(editState(state).themePalette),
                shown,
                kinds: ["none", "solid", "gradient", "pattern"],
                patterns: Object.values(PATTERNS),
                flat: true,
                stretched: true,
                apply: async (choice) => {
                    if (!choice || (typeof choice === "object" && "file" in choice)) return;
                    const fill = gridFillOf(choice);
                    if (!fill && choice !== "none") return;
                    const edit = { family: "worksheet", kind: "setCellFill", fill } as const;
                    await host.commit(() => host.client.executeOnSelection(edit));
                },
            });
        },
        destroy: () => dialog.destroy(),
    };
}
