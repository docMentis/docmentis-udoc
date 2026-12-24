// The Fill dialog: one place to pick a fill — none, a color, a gradient (linear,
// radial, rectangular or along its shape's outline), a preset pattern, or a
// picture, stretched or tiled — for whatever holds one: a slide's background, a
// shape's interior or its line, a cell. A line's has the rest of its look beside
// its fill. It edits a copy, shown in its preview: the target stays as it is
// until Apply, or another of the footer's actions, gives it what was chosen, in
// one undo step. Cancel, ✕, Escape and a click outside leave it as it was. A
// modal on the page-settings dialog's styles, mounted once and opened per target.

import type {
    PaintBlipFill,
    PaintColor,
    PaintFill,
    PaintGradientFill,
    PaintPathShade,
    PaintPresetPattern,
    PaintRelativeRect,
    PaintTile,
} from "@docmentis/udoc-wasm";
import {
    applyPaintBar,
    buildOpacityInput,
    buildPaintPanel,
    createButton,
    createDropdownButton,
    createSegmentButton,
    displayToActivePaint,
    ICON_ADD,
    ICON_CLEAR,
    ICON_FILL,
    ICON_REMOVE,
    on,
    paintSwatch,
    resolvedColorDisplay,
} from "@docmentis/udoc-ui/internal";
import type { DropdownButton, SegmentButton, ThemeSwatch, UIShellHost } from "@docmentis/udoc-ui/internal";
import type { I18n, MessageKey } from "../i18n/index.js";
import { linePicture } from "../line-picture.js";
import type { LineLook } from "../line-picture.js";
import { colorOpacity, pictureOpacity, pictureWithOpacity, withOpacity } from "../opacity.js";
import { drawingColorOf, paintToDrawingColor } from "../paint.js";
import { stretchedPicture } from "../slide-shape.js";
import type { ShownFill } from "../worker/protocol.js";
import { columns, numberField, numberIn, row, unitLabel } from "./dialog-rows.js";
import { createLineRows } from "./LineRows.js";

/** A picture to bring in from `file`, which `fill` paints once it names it. */
export interface PictureChoice {
    file: File;
    fill: PaintBlipFill;
}

/** What the dialog gives its target: a fill, or a picture to bring in with it. */
export type FillChoice = PaintFill | PictureChoice;

/** A kind of fill the dialog offers. */
export type FillKind = "none" | "solid" | "gradient" | "pattern" | "picture";

/** What the dialog is opened over: the target, as it shows now and as the fill chosen goes to it. */
export interface FillTarget {
    /** The dialog's heading: Format Background. */
    title: string;
    /** The theme's colors, for the color pickers. */
    theme: readonly ThemeSwatch[];
    /** What the target shows now, which the dialog opens on. */
    shown: ShownFill | null;
    /** The kinds of fill it takes: the dialog offers these alone. */
    kinds: readonly FillKind[];
    /** The presets its Pattern gallery offers, in order: PowerPoint's 48 where absent. */
    patterns?: readonly PaintPresetPattern[];
    /** Whether its colors are plain ones, as a workbook cell's are: a theme color
     *  picked as the color it shows, as the cell's Fill Color menu picks one, not
     *  a reference to the theme, and none see-through. */
    flat?: boolean;
    /** Whether a gradient is laid out over a square stretched onto it, as a
     *  cell's is: its angle runs corner to corner at 45° whatever its shape, and
     *  it ramps along a line or out in rectangles alone. */
    stretched?: boolean;
    /** Whether it can be turned, as a shape can: its gradient turns with it or not. */
    rotates?: boolean;
    /** The rest of the look of a target that's a line, to edit beside its fill, and
     *  whether it has ends, for arrowheads. */
    line?: { look: LineLook; hasEnds: boolean };
    /** Give the target the fill chosen, and a line the look. */
    apply(choice: FillChoice, look: LineLook | null): Promise<void>;
    /** Give every target of its kind the fill chosen: Apply to All, shown when given. */
    applyToAll?(choice: FillChoice): Promise<void>;
    /** Take the target's own fill away, so it shows the one it inherits: Reset Background. */
    reset?: { label: string; run(): Promise<void> };
}

/** A color the dialog shows and writes: the model's, and the `#rrggbb` it paints as. */
interface Paint {
    color: PaintColor;
    hex: string;
}

/** A gradient's stop: a color at a position, in percent. */
interface Stop extends Paint {
    position: number;
}

/** The kinds, in the order the dialog offers them. */
const KINDS: readonly { value: FillKind; label: MessageKey }[] = [
    { value: "none", label: "paint.noFill" },
    { value: "solid", label: "fill.solid" },
    { value: "gradient", label: "fill.gradient" },
    { value: "pattern", label: "fill.pattern" },
    { value: "picture", label: "fill.picture" },
];

/** How a gradient runs: along a line, or out from a point in circles, in
 *  rectangles, or in its shape's outline. */
type GradientType = "linear" | PaintPathShade;

/** The ways a gradient runs, in the order the dialog offers them. */
const TYPES = [
    { value: "linear", label: "fill.linear" },
    { value: "circle", label: "fill.radial" },
    { value: "rect", label: "fill.rectangular" },
    { value: "shape", label: "fill.path" },
] as const satisfies readonly { value: GradientType; label: string }[];

const BLACK: Paint = { color: { base: { sRgb: { r: 0, g: 0, b: 0 } }, transforms: [] }, hex: "#000000" };
const WHITE: Paint = { color: { base: { sRgb: { r: 255, g: 255, b: 255 } }, transforms: [] }, hex: "#ffffff" };

/** The fewest and the most stops a gradient takes. */
const MIN_STOPS = 2;
const MAX_STOPS = 10;

/** The least and the most a tiled picture is scaled to, in percent. */
const MIN_SCALE = 1;
const MAX_SCALE = 1000;

/** The heaviest line the preview shows as heavy as it is, in points. */
const MAX_SHOWN_WEIGHT = 12;

/** A CSS pixel, in points. */
const POINTS_PER_PX = 0.75;

/** The checks a see-through color is shown over, as the opacity strip's is. */
const CHECKS = "repeating-conic-gradient(#c4c4c4 0% 25%, #fff 0% 50%) 0 0 / 8px 8px";

/** A radial gradient spreads from the target's center. */
const CENTER = { left: 0.5, top: 0.5, right: 0.5, bottom: 0.5 };

/** A picture tiled from the target's top left corner, at its own size. */
const TILE: PaintTile = { offsetX: 0, offsetY: 0, scaleX: 1, scaleY: 1, flip: "none", align: "topLeft" };

/** The angles a linear gradient's tiles offer, the way each runs: clockwise from left to right. */
const ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/** How far each key moves a stop, in percent. */
const STOP_KEYS: Partial<Record<string, number>> = {
    ArrowLeft: -1,
    ArrowDown: -1,
    ArrowRight: 1,
    ArrowUp: 1,
    PageDown: -10,
    PageUp: 10,
    Home: -100,
    End: 100,
};

/** The points a radial or rectangular gradient spreads from, each as the inset rectangle closing on it. */
const DIRECTIONS = [
    { label: "fill.fromCenter", fillTo: CENTER },
    { label: "fill.fromTopLeft", fillTo: { left: 0, top: 0, right: 1, bottom: 1 } },
    { label: "fill.fromTopRight", fillTo: { left: 1, top: 0, right: 0, bottom: 1 } },
    { label: "fill.fromBottomLeft", fillTo: { left: 0, top: 1, right: 1, bottom: 0 } },
    { label: "fill.fromBottomRight", fillTo: { left: 1, top: 1, right: 0, bottom: 0 } },
] as const;

/**
 * Each preset's 8×8 hatch: a byte per row, the bottom row first, bit 7 the
 * leftmost pixel, a set bit the foreground. The engine's own table
 * (`PaintPresetPattern::hatch`), so a swatch shows what the target will.
 */
const HATCH: Record<PaintPresetPattern, readonly number[]> = {
    pct5: [0x00, 0x00, 0x00, 0x08, 0x00, 0x00, 0x00, 0x80],
    pct10: [0x00, 0x08, 0x00, 0x80, 0x00, 0x08, 0x00, 0x80],
    pct20: [0x00, 0x22, 0x00, 0x88, 0x00, 0x22, 0x00, 0x88],
    pct25: [0x22, 0x88, 0x22, 0x88, 0x22, 0x88, 0x22, 0x88],
    pct30: [0x11, 0xaa, 0x44, 0xaa, 0x11, 0xaa, 0x44, 0xaa],
    pct40: [0x15, 0xaa, 0x55, 0xaa, 0x51, 0xaa, 0x55, 0xaa],
    pct50: [0x55, 0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55, 0xaa],
    pct60: [0x55, 0xbb, 0x55, 0xee, 0x55, 0xbb, 0x55, 0xee],
    pct70: [0xdd, 0x77, 0xdd, 0x77, 0xdd, 0x77, 0xdd, 0x77],
    pct75: [0xff, 0xdd, 0xff, 0x77, 0xff, 0xdd, 0xff, 0x77],
    pct80: [0xff, 0xfe, 0xff, 0xef, 0xff, 0xfe, 0xff, 0xef],
    pct90: [0x7f, 0xff, 0xff, 0xff, 0xf7, 0xff, 0xff, 0xff],
    horizontal: [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff],
    vertical: [0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80],
    lightHorizontal: [0x00, 0x00, 0x00, 0xff, 0x00, 0x00, 0x00, 0xff],
    lightVertical: [0x88, 0x88, 0x88, 0x88, 0x88, 0x88, 0x88, 0x88],
    darkHorizontal: [0x00, 0x00, 0xff, 0xff, 0x00, 0x00, 0xff, 0xff],
    darkVertical: [0xcc, 0xcc, 0xcc, 0xcc, 0xcc, 0xcc, 0xcc, 0xcc],
    narrowHorizontal: [0x00, 0xff, 0x00, 0xff, 0x00, 0xff, 0x00, 0xff],
    narrowVertical: [0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55],
    dashedHorizontal: [0x00, 0x00, 0x00, 0x0f, 0x00, 0x00, 0x00, 0xf0],
    dashedVertical: [0x08, 0x08, 0x08, 0x08, 0x80, 0x80, 0x80, 0x80],
    cross: [0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0xff],
    largeGrid: [0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0xff],
    downwardDiagonal: [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80],
    upwardDiagonal: [0x80, 0x40, 0x20, 0x10, 0x08, 0x04, 0x02, 0x01],
    lightDownwardDiagonal: [0x11, 0x22, 0x44, 0x88, 0x11, 0x22, 0x44, 0x88],
    lightUpwardDiagonal: [0x88, 0x44, 0x22, 0x11, 0x88, 0x44, 0x22, 0x11],
    darkDownwardDiagonal: [0x99, 0x33, 0x66, 0xcc, 0x99, 0x33, 0x66, 0xcc],
    darkUpwardDiagonal: [0x99, 0xcc, 0x66, 0x33, 0x99, 0xcc, 0x66, 0x33],
    wideDownwardDiagonal: [0x83, 0x07, 0x0e, 0x1c, 0x38, 0x70, 0xe0, 0xc1],
    wideUpwardDiagonal: [0xc1, 0xe0, 0x70, 0x38, 0x1c, 0x0e, 0x07, 0x83],
    dashedDownwardDiagonal: [0x00, 0x00, 0x11, 0x22, 0x44, 0x88, 0x00, 0x00],
    dashedUpwardDiagonal: [0x00, 0x00, 0x88, 0x44, 0x22, 0x11, 0x00, 0x00],
    diagonalCross: [0x81, 0x42, 0x24, 0x18, 0x18, 0x24, 0x42, 0x81],
    smallCheckerBoard: [0x99, 0x66, 0x66, 0x99, 0x99, 0x66, 0x66, 0x99],
    largeCheckerBoard: [0x0f, 0x0f, 0x0f, 0x0f, 0xf0, 0xf0, 0xf0, 0xf0],
    smallGrid: [0x88, 0x88, 0x88, 0xff, 0x88, 0x88, 0x88, 0xff],
    dottedGrid: [0x00, 0x80, 0x00, 0x80, 0x00, 0x80, 0x00, 0xaa],
    smallConfetti: [0x04, 0x20, 0x01, 0x10, 0x02, 0x40, 0x08, 0x80],
    largeConfetti: [0x8d, 0x0c, 0xc0, 0xd8, 0x1b, 0x03, 0x30, 0xb1],
    horizontalBrick: [0x08, 0x08, 0x08, 0xff, 0x80, 0x80, 0x80, 0xff],
    diagonalBrick: [0x81, 0x42, 0x24, 0x18, 0x08, 0x04, 0x02, 0x01],
    solidDiamond: [0x00, 0x10, 0x38, 0x7c, 0xfe, 0x7c, 0x38, 0x10],
    openDiamond: [0x01, 0x82, 0x44, 0x28, 0x10, 0x28, 0x44, 0x82],
    dottedDiamond: [0x00, 0x22, 0x00, 0x08, 0x00, 0x22, 0x00, 0x80],
    plaid: [0xf0, 0xf0, 0xf0, 0xf0, 0x55, 0xaa, 0x55, 0xaa],
    sphere: [0xf8, 0xf8, 0x98, 0x77, 0x8f, 0x8f, 0x89, 0x77],
    weave: [0x51, 0x22, 0x14, 0x88, 0x45, 0x22, 0x54, 0x88],
    divot: [0x80, 0x01, 0x80, 0x00, 0x10, 0x08, 0x10, 0x00],
    shingle: [0x01, 0x01, 0x02, 0x0c, 0x30, 0x48, 0x84, 0x03],
    wave: [0xc0, 0x25, 0x18, 0x00, 0xc0, 0x25, 0x18, 0x00],
    trellis: [0x99, 0xff, 0x66, 0xff, 0x99, 0xff, 0x66, 0xff],
    zigZag: [0x18, 0x24, 0x42, 0x81, 0x18, 0x24, 0x42, 0x81],
};

/** The presets PowerPoint offers, in its gallery's order: six rows of eight. */
const GALLERY: readonly PaintPresetPattern[] = [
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
    "lightDownwardDiagonal",
    "lightUpwardDiagonal",
    "darkDownwardDiagonal",
    "darkUpwardDiagonal",
    "wideDownwardDiagonal",
    "wideUpwardDiagonal",
    "lightVertical",
    "lightHorizontal",
    "narrowVertical",
    "narrowHorizontal",
    "darkVertical",
    "darkHorizontal",
    "dashedDownwardDiagonal",
    "dashedUpwardDiagonal",
    "dashedHorizontal",
    "dashedVertical",
    "smallConfetti",
    "largeConfetti",
    "zigZag",
    "wave",
    "diagonalBrick",
    "horizontalBrick",
    "weave",
    "plaid",
    "divot",
    "dottedGrid",
    "dottedDiamond",
    "shingle",
    "trellis",
    "sphere",
    "smallGrid",
    "largeGrid",
    "smallCheckerBoard",
    "largeCheckerBoard",
    "openDiamond",
    "solidDiamond",
];

/** A preset's hatch in `foreground` over `background`, as a CSS image one hatch cell wide. */
function hatchImage(preset: PaintPresetPattern, foreground: string, background: string): string {
    let lit = "";
    HATCH[preset].forEach((bits, row) => {
        for (let x = 0; x < 8; x++) if (bits & (0x80 >> x)) lit += `M${x} ${7 - row}h1v1h-1z`;
    });
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" shape-rendering="crispEdges">` +
        `<rect width="8" height="8" fill="${background}"/><path d="${lit}" fill="${foreground}"/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/**
 * A gradient as a stretched target draws it, as a CSS image: laid out over the
 * unit square and stretched over the preview. Without `rect`, `stops` run along
 * `angle` corner to corner, as the engine lays the axis. With it, they ramp out
 * in rectangles from the point `rect` closes on to the rectangle about it that
 * just covers the square: four sides, each ramping straight out from it, their
 * edges crisp so that they meet with neither a seam nor an overlap.
 */
function stretchedImage(stops: readonly Stop[], angle: number, rect: PaintRelativeRect | null): string {
    const ramp = stops.map((stop) => `<stop offset="${stop.position / 100}" stop-color="${cssOf(stop)}"/>`).join("");
    const gradient = (id: string, x1: number, y1: number, x2: number, y2: number) =>
        `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${ramp}</linearGradient>`;
    let body: string;
    if (rect) {
        const [fx, fy] = focusOf(rect);
        const [x, y] = [Math.max(fx, 1 - fx), Math.max(fy, 1 - fy)];
        body =
            gradient("t", fx, fy, fx, fy - y) +
            gradient("b", fx, fy, fx, fy + y) +
            gradient("l", fx, fy, fx - x, fy) +
            gradient("r", fx, fy, fx + x, fy) +
            `<path d="M${fx} ${fy}L${fx - x} ${fy - y}H${fx + x}Z" fill="url(#t)"/>` +
            `<path d="M${fx} ${fy}L${fx - x} ${fy + y}H${fx + x}Z" fill="url(#b)"/>` +
            `<path d="M${fx} ${fy}L${fx - x} ${fy - y}V${fy + y}Z" fill="url(#l)"/>` +
            `<path d="M${fx} ${fy}L${fx + x} ${fy - y}V${fy + y}Z" fill="url(#r)"/>`;
    } else {
        const radians = (angle * Math.PI) / 180;
        const [ux, uy] = [Math.cos(radians), Math.sin(radians)];
        const half = (Math.abs(ux) + Math.abs(uy)) / 2;
        body =
            gradient("g", 0.5 - ux * half, 0.5 - uy * half, 0.5 + ux * half, 0.5 + uy * half) +
            `<rect width="1" height="1" fill="url(#g)"/>`;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" preserveAspectRatio="none" shape-rendering="crispEdges">${body}</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 0 0 / 100% 100% no-repeat`;
}

/** The point an inset rectangle closes on, as fractions of the area across and down. */
function focusOf(rect: PaintRelativeRect): [number, number] {
    return [(rect.left + 1 - rect.right) / 2, (rect.top + 1 - rect.bottom) / 2];
}

/**
 * The color a gradient of `stops` has at `position`, so a stop added there
 * leaves it as it was: the stop's own where one color runs through it, a
 * theme's kept, else the mix of the stops either side.
 */
function colorAt(stops: readonly Stop[], position: number): Paint {
    const next = stops.findIndex((stop) => stop.position > position);
    const after = stops[next];
    const before = stops[(after ? next : stops.length) - 1];
    if (!before) return after!;
    if (!after) return before;
    const t = (position - before.position) / (after.position - before.position);
    const [from, to] = [colorOpacity(before.color), colorOpacity(after.color)];
    if (t === 0 || (before.hex === after.hex && from === to)) return before;
    const channel = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16);
    const mix = (at: number) => Math.round(channel(before.hex, at) * (1 - t) + channel(after.hex, at) * t);
    const hex = `#${[1, 3, 5].map((at) => mix(at).toString(16).padStart(2, "0")).join("")}`;
    return { color: withOpacity(drawingColorOf(hex), from * (1 - t) + to * t), hex };
}

/**
 * A gradient's stops as a CSS color ramp. CSS fades a color out as it mixes it
 * in, where the engine, as PowerPoint, mixes the colors and the opacities apart,
 * so between stops of two opacities the ramp says the mix at steps.
 */
function rampOf(stops: readonly Stop[]): string {
    const steps = stops.flatMap((stop, index) => {
        const next = stops[index + 1];
        if (!next || colorOpacity(stop.color) === colorOpacity(next.color)) return [stop];
        const between = Array.from({ length: 15 }, (_, i) => {
            const position = stop.position + ((next.position - stop.position) * (i + 1)) / 16;
            return { ...colorAt([stop, next], position), position };
        });
        return [stop, ...between];
    });
    return steps.map((step) => `${cssOf(step)} ${step.position}%`).join(", ");
}

/** What `paint` paints as, its opacity too, as a CSS `#rrggbbaa`. */
function cssOf({ color, hex }: Paint): string {
    const alpha = Math.round(colorOpacity(color) * 255);
    return `${hex}${alpha.toString(16).padStart(2, "0")}`;
}

/** `paint` at `opacity`. */
function atOpacity<T extends Paint>(paint: T, opacity: number): T {
    return { ...paint, color: withOpacity(paint.color, opacity) };
}

/** `paint` in the color `picked`, at the opacity it had. */
function recolored<T extends Paint>(paint: T, { color, hex }: Paint): T {
    return atOpacity({ ...paint, color, hex }, colorOpacity(paint.color));
}

/** A number as a field shows it, to a tenth: it holds the exact one until another is typed. */
function shownNumber(value: number): string {
    return String(Math.round(value * 10) / 10);
}

/** Whether `#rrggbb` is light: past the middle in perceived brightness. */
function isLight(hex: string): boolean {
    const rgb = parseInt(hex.slice(1), 16);
    return 0.299 * (rgb >> 16) + 0.587 * ((rgb >> 8) & 0xff) + 0.114 * (rgb & 0xff) > 127.5;
}

/** A theme slot's color, as the pickers give it, or `fallback` where the theme has none. */
function themePaint(theme: readonly ThemeSwatch[], slot: string, fallback: Paint, flat: boolean): Paint {
    const swatch = theme.find((each) => each.slot === slot);
    if (!swatch) return fallback;
    const color = flat
        ? drawingColorOf(swatch.hex)
        : paintToDrawingColor({ kind: "theme", slot, hex: swatch.hex, transforms: [] });
    return color ? { color, hex: swatch.hex } : fallback;
}

/** A footer button in the page-settings dialog's secondary style. */
function secondaryButton(label: string): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "udoc-page-modal__secondary";
    button.textContent = label;
    return button;
}

/** Build the Fill dialog, mounted once and opened over a target by `open`. Its
 *  colors are among those `host`'s ribbon keeps as picked lately. */
export function createFillDialog(host: Pick<UIShellHost, "recentPaint" | "pushRecent">, i18n: I18n) {
    const el = document.createElement("div");
    el.className = "udoc-page-modal udoc-fill-dialog";
    el.style.display = "none";

    const backdrop = document.createElement("div");
    backdrop.className = "udoc-page-modal__backdrop";

    const dialog = document.createElement("div");
    dialog.className = "udoc-page-modal__dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    // Focusable, to take the focus a redrawn control leaves behind.
    dialog.tabIndex = -1;

    const header = document.createElement("div");
    header.className = "udoc-page-modal__header";
    const heading = document.createElement("h2");
    heading.className = "udoc-page-modal__heading";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "udoc-page-modal__close";
    closeBtn.setAttribute("aria-label", i18n.t("common.close"));
    closeBtn.title = i18n.t("common.close");
    closeBtn.innerHTML = ICON_CLEAR;
    header.append(heading, closeBtn);

    const body = document.createElement("div");
    body.className = "udoc-page-modal__body";
    // The fill over its checks, which a line's look masks both.
    const preview = document.createElement("div");
    preview.className = "udoc-fill-dialog__preview";
    preview.setAttribute("aria-hidden", "true");
    const checks = document.createElement("div");
    checks.style.background = CHECKS;
    const swatch = document.createElement("div");
    checks.append(swatch);
    preview.append(checks);
    // The kind's own rows, below the kinds and the preview: what a change redraws.
    const rows = document.createElement("div");
    rows.className = "udoc-fill-dialog__rows";
    const lineRows = createLineRows(i18n, paintPreview);
    const panes = document.createElement("div");
    panes.className = "udoc-fill-dialog__panes";
    panes.append(rows, lineRows.el);

    const footer = document.createElement("div");
    footer.className = "udoc-page-modal__footer";
    const start = document.createElement("div");
    start.className = "udoc-fill-dialog__start";
    const resetBtn = secondaryButton("");
    const allBtn = secondaryButton(i18n.t("fill.applyToAll"));
    start.append(resetBtn, allBtn);
    const cancelBtn = secondaryButton(i18n.t("common.cancel"));
    const applyBtn = document.createElement("button");
    applyBtn.type = "button";
    applyBtn.className = "udoc-page-modal__apply";
    applyBtn.textContent = i18n.t("fill.apply");
    footer.append(start, cancelBtn, applyBtn);

    dialog.append(header, body, footer);
    el.append(backdrop, dialog);

    // --- state ---
    let target: FillTarget | null = null;
    let kind: FillKind = "solid";
    let solid: Paint = WHITE;
    let type: GradientType = "linear";
    // A linear gradient's line, and the rectangle another spreads from: what it
    // was opened on, exactly, until picked anew.
    let linear = { angle: 90, scaled: false };
    let fillTo: PaintRelativeRect | null = CENTER;
    // How the gradient is laid out and turns, kept as it was opened on.
    let layout: Omit<PaintGradientFill, "stops" | "shade"> = { tileRect: null, flip: "none", rotateWithShape: true };
    // In position order, as the engine keeps them.
    let stops: Stop[] = [];
    // The stop the stop row edits.
    let selected = 0;
    let preset: PaintPresetPattern = GALLERY[0]!;
    let foreground: Paint = BLACK;
    let background: Paint = WHITE;
    // The picture: the one the target shows, or one chosen since it opened, whose
    // fill names none until it's brought in.
    let picture: { fill: PaintBlipFill; file: File | null } | null = null;
    let pictureUrl: string | null = null;
    // The color dropdowns of the body as last drawn, destroyed as it's drawn again.
    let dropdowns: Array<{ destroy(): void }> = [];

    /** The fill the dialog shows, as the target takes it: none for a picture not yet chosen. */
    function choice(): FillChoice | null {
        switch (kind) {
            case "none":
                return "none";
            case "solid":
                return { solid: solid.color };
            case "gradient":
                return {
                    gradient: {
                        stops: stops.map((stop) => ({ position: stop.position / 100, color: stop.color })),
                        shade: type === "linear" ? { linear } : { path: { kind: type, fillTo } },
                        ...layout,
                    },
                };
            case "pattern":
                return { pattern: { preset, foreground: foreground.color, background: background.color } };
            case "picture":
                if (!picture) return null;
                return picture.file ? { file: picture.file, fill: picture.fill } : { blip: picture.fill };
        }
    }

    /**
     * Seed the state from what the target shows. A kind it doesn't show starts
     * from its color, set against the theme's text or background color, whichever
     * shows on it; with no color shown, from the theme's text color on its
     * background, and a solid from the background, or a line's from the text's. A
     * see-through color leads a
     * gradient at its opacity, throughout, and any other kind opaque. A kind it
     * doesn't take shows as no color.
     */
    function seed(opened: FillTarget): void {
        const { shown, theme, kinds: takes, patterns, flat = false, stretched = false, line } = opened;
        const dark = themePaint(theme, "tx1", BLACK, flat);
        const light = themePaint(theme, "bg1", WHITE, flat);
        const against = (paint: Paint) => recolored(paint, isLight(paint.hex) ? dark : light);
        const paint = (color: PaintColor, index: number): Paint => ({ color, hex: shown?.colors[index] ?? WHITE.hex });
        const fill = typeof shown?.fill === "object" ? shown.fill : null;
        kind = shown?.fill === "none" && takes.includes("none") ? "none" : "solid";
        solid = line ? dark : light;
        type = "linear";
        // A straight line shows nothing of a gradient that runs across it, so a
        // line's runs aslant, along one that lies either way.
        linear = { angle: line ? 45 : 90, scaled: stretched };
        fillTo = CENTER;
        layout = { tileRect: null, flip: "none", rotateWithShape: true };
        selected = 0;
        preset = (patterns ?? GALLERY)[0]!;
        let lead = dark;
        if (fill && "solid" in fill) {
            solid = lead = paint(fill.solid, 0);
        } else if (fill && "gradient" in fill && takes.includes("gradient")) {
            kind = "gradient";
            const { stops: shownStops, shade, ...rest } = fill.gradient;
            stops = shownStops.map((stop, index) => ({
                ...paint(stop.color, index),
                position: stop.position * 100,
            }));
            if ("linear" in shade) linear = shade.linear;
            else ({ kind: type, fillTo } = shade.path);
            layout = rest;
            solid = lead = atOpacity(stops[0]!, 1);
        } else if (fill && "pattern" in fill && takes.includes("pattern")) {
            kind = "pattern";
            preset = fill.pattern.preset;
            foreground = paint(fill.pattern.foreground, 0);
            background = paint(fill.pattern.background, 1);
            solid = lead = atOpacity(foreground, 1);
        } else if (fill && "blip" in fill && takes.includes("picture")) {
            kind = "picture";
            picture = { fill: fill.blip, file: null };
            if (shown?.picture) pictureUrl = URL.createObjectURL(shown.picture);
        }
        if (kind !== "gradient") {
            stops = [
                { ...lead, position: 0 },
                { ...against(lead), position: 100 },
            ];
        }
        if (kind !== "pattern") {
            foreground = atOpacity(lead, 1);
            background = against(foreground);
        }
    }

    /** A color dropdown of the color `shown` is, picking another into `onPick`. */
    function colorDropdown(label: string, shown: () => Paint, onPick: (paint: Paint) => void): DropdownButton {
        const channel = () => (target?.line ? "stroke" : "fill");
        const dd = createDropdownButton(
            { icon: paintSwatch(ICON_FILL, { kind: "solid", hex: shown().hex }), label, field: true },
            {
                menuLabel: label,
                onOpen: () =>
                    buildPaintPanel(dd.menu, {
                        i18n,
                        variant: "fill",
                        theme: target?.theme ?? null,
                        recent: host.recentPaint[channel()],
                        active: displayToActivePaint(resolvedColorDisplay(shown().color, shown().hex)),
                        stroke: null,
                        none: false,
                        onPick: (spec) => {
                            dd.controller.close();
                            if (spec.kind !== "none") host.pushRecent(channel(), spec.hex);
                            const color =
                                spec.kind === "none"
                                    ? null
                                    : target?.flat
                                      ? drawingColorOf(spec.hex)
                                      : paintToDrawingColor(spec);
                            if (color && spec.kind !== "none") onPick({ color, hex: spec.hex });
                        },
                    }),
            },
        );
        return dd;
    }

    /** A {@link colorDropdown} of the body as drawn, gone as it's drawn again. */
    function colorButton(label: string, paint: Paint, onPick: (paint: Paint) => void): HTMLElement {
        const dd = colorDropdown(label, () => paint, onPick);
        dropdowns.push(dd);
        return dd.el;
    }

    /** An opacity's row, showing `value`, another going to `onInput`. */
    function opacityInput(value: number, onInput: (opacity: number) => void) {
        const input = buildOpacityInput({ i18n, value, onInput });
        return { ...input, el: row(i18n.t("command.annotationOpacity"), input.el) };
    }

    /** Whether the fill turns as its shape does, `turns`, another going to `onChange`. */
    function rotateCheck(turns: boolean, onChange: (turns: boolean) => void) {
        const el = document.createElement("label");
        el.className = "udoc-page-modal__check";
        const input = document.createElement("input");
        input.type = "checkbox";
        input.checked = turns;
        on(input, "change", () => onChange(input.checked));
        el.append(input, i18n.t("fill.rotateWithShape"));
        return { el, input };
    }

    /**
     * The gradient spreading from the point `rect` closes on, as a CSS image: in
     * circles out to its farthest corner, as the engine draws a point inside,
     * else in rectangles, the outline of the area previewed being one too.
     */
    function pathImage(rect: PaintRelativeRect): string {
        if (type !== "circle") return stretchedImage(stops, 0, rect);
        const [x, y] = focusOf(rect);
        return `radial-gradient(circle farthest-corner at ${x * 100}% ${y * 100}%, ${rampOf(stops)})`;
    }

    /** The gradient running along `along`, as a CSS image. */
    function linearImage(along: number): string {
        if (linear.scaled) return stretchedImage(stops, along, null);
        // `a:lin`'s 0° runs left to right, CSS's bottom to top.
        return `linear-gradient(${along + 90}deg, ${rampOf(stops)})`;
    }

    /** Paint the preview with the fill chosen: a picture's as large as it tiles. */
    function paintFill(): void {
        let css = "";
        let opacity = 1;
        let scale = 1;
        if (kind === "solid") css = cssOf(solid);
        else if (kind === "gradient") {
            css = type === "linear" ? linearImage(linear.angle) : pathImage(fillTo ?? CENTER);
        } else if (kind === "pattern") {
            css = `${hatchImage(preset, cssOf(foreground), cssOf(background))} 0 0 / 16px 16px`;
        } else if (kind === "picture" && picture && pictureUrl) {
            const { mode } = picture.fill;
            opacity = pictureOpacity(picture.fill);
            if ("tile" in mode) scale = mode.tile.scaleX;
            css = `url("${pictureUrl}") ${"tile" in mode ? "0 0 repeat" : "center / 100% 100% no-repeat"}`;
        }
        swatch.style.background = css;
        swatch.style.opacity = String(opacity);
        swatch.style.width = swatch.style.height = `${100 / scale}%`;
        swatch.style.transform = `scale(${scale})`;
        // No line has nothing of it to show, nor has a picture not yet chosen.
        checks.style.display =
            kind === "picture" ? (picture ? "" : "none") : kind === "none" && target?.line ? "none" : "";
    }

    /** Paint the preview, in a line's look, and let Apply give the fill only once there is one. */
    function paintPreview(): void {
        paintFill();
        const { line } = target ?? {};
        if (line) {
            const look = lineRows.look();
            const width = Math.min(look.width ?? 0.75, MAX_SHOWN_WEIGHT);
            const box = [preview.clientWidth * POINTS_PER_PX, preview.clientHeight * POINTS_PER_PX] as const;
            const mask = linePicture({ ...look, width }, ...box, !line.hasEnds);
            checks.style.mask = `url("data:image/svg+xml,${encodeURIComponent(mask)}") 0 0 / 100% 100% no-repeat`;
        } else checks.style.mask = "";
        const none = choice() === null;
        applyBtn.disabled = none;
        allBtn.disabled = none;
    }

    // The kinds a target takes, and the ways its gradient runs, made as it's opened.
    let kinds: SegmentButton<FillKind>;
    let types: SegmentButton<GradientType>;
    const typeRow = row(i18n.t("fill.type"));

    function offer({ kinds: takes, line, stretched }: FillTarget): void {
        kinds = createSegmentButton(
            KINDS.filter(({ value }) => takes.includes(value)).map(({ value, label }) => ({
                value,
                label: i18n.t(value === "none" && line ? "paint.noLine" : label),
            })),
            {
                label: i18n.t("fill.type"),
                onSelect: (picked) => {
                    kind = picked;
                    render();
                },
            },
        );
        types = createSegmentButton<GradientType>(
            TYPES.filter(({ value }) => !stretched || value === "linear" || value === "rect").map(
                ({ value, label }) => ({ value, label: i18n.t(label) }),
            ),
            { label: i18n.t("fill.type"), onSelect: pickType },
        );
        typeRow.lastElementChild!.replaceChildren(types.el);
        body.replaceChildren(kinds.el, preview, panes);
        lineRows.el.style.display = line ? "" : "none";
        dialog.classList.toggle("udoc-fill-dialog__dialog--line", line !== undefined);
        if (line) lineRows.open(line.look, line.hasEnds);
    }

    /** Lay the gradient over its target alone: the tile it was opened on was for the way it ran. */
    function untile(): void {
        layout = { ...layout, tileRect: null, flip: "none" };
    }

    function pickType(picked: GradientType): void {
        if (picked === type) return;
        type = picked;
        // An outline's runs in to the center, as PowerPoint's: it takes no direction.
        if (type === "shape") fillTo = CENTER;
        untile();
        drawGradient();
    }

    function solidRows(): HTMLElement[] {
        const label = i18n.t("fill.color");
        // The color leads the gradient and the pattern too, should they be picked next.
        const color = colorButton(label, solid, (paint) => {
            solid = recolored(solid, paint);
            foreground = recolored(foreground, paint);
            stops[0] = recolored(stops[0]!, paint);
            render();
        });
        if (target?.flat) return [row(label, color)];
        const opacity = opacityInput(colorOpacity(solid.color), (value) => {
            solid = atOpacity(solid, value);
            paintPreview();
        });
        opacity.setColor(solid.hex);
        return [columns(row(label, color), opacity.el)];
    }

    // The gradient's rows, made once and brought up to its state by
    // `drawGradient`: a redraw would take the stop being dragged from the pointer.

    /** A row of tiles, each the gradient run one way, picking one into `onPick`. */
    function directionTiles<T>(options: readonly { value: T; label: string }[], onPick: (value: T) => void) {
        const grid = document.createElement("div");
        grid.className = "udoc-fill-dialog__patterns";
        grid.setAttribute("role", "radiogroup");
        grid.setAttribute("aria-label", i18n.t("fill.direction"));
        const tiles = options.map(({ value, label }) => {
            const tile = document.createElement("button");
            tile.type = "button";
            tile.className = "udoc-fill-dialog__pattern";
            tile.setAttribute("role", "radio");
            tile.title = label;
            tile.setAttribute("aria-label", label);
            on(tile, "click", () => {
                onPick(value);
                drawGradient();
            });
            return { value, tile };
        });
        grid.append(...tiles.map(({ tile }) => tile));
        const draw = (image: (value: T) => string, picked: (value: T) => boolean) => {
            for (const { value, tile } of tiles) {
                tile.style.background = `${image(value)}, ${CHECKS}`;
                tile.setAttribute("aria-checked", String(picked(value)));
            }
        };
        return { grid, draw };
    }

    const angles = directionTiles(
        ANGLES.map((value) => ({ value, label: `${value}°` })),
        (angle) => (linear = { ...linear, angle }),
    );
    const angleInput = numberField(i18n.t("fill.angle"), linear.angle, 0, 359);
    on(angleInput, "change", () => {
        linear = { ...linear, angle: numberIn(angleInput, linear.angle) };
        drawGradient();
    });
    const angleRow = row(i18n.t("fill.direction"), angles.grid, angleInput, unitLabel("°"));

    // A radial or rectangular gradient spreads from a point, picked in place of the angle.
    const points = directionTiles<PaintRelativeRect>(
        DIRECTIONS.map((direction) => ({ value: direction.fillTo, label: i18n.t(direction.label) })),
        (picked) => {
            fillTo = picked;
            untile();
        },
    );
    const pointRow = row(i18n.t("fill.direction"), points.grid);

    // The stops along a bar of the ramp, a slider each: dragged, or moved by the
    // arrow keys, and taken away by Delete.
    const bar = document.createElement("div");
    bar.className = "udoc-fill-dialog__stops";
    // How far the pointer holds a stop from its center while it drags it.
    let grab = 0;
    /** The position under the pointer at `x`, unrounded, in percent. */
    const positionAt = (x: number) => {
        const { left, width } = bar.getBoundingClientRect();
        return ((x - left) / width) * 100;
    };
    const stopMarker = () => {
        const marker = document.createElement("button");
        marker.type = "button";
        marker.className = "udoc-fill-dialog__stop";
        marker.setAttribute("role", "slider");
        marker.setAttribute("aria-valuemin", "0");
        marker.setAttribute("aria-valuemax", "100");
        return marker;
    };
    on(bar, "pointerdown", (e) => {
        const held = stops[[...bar.children].indexOf(e.target as Element)];
        if (e.button !== 0 || !held) return;
        e.preventDefault();
        const at = positionAt(e.clientX);
        // A number typed and not yet entered is the fill's as it was, so first.
        (document.activeElement as HTMLElement | null)?.blur();
        selected = stops.indexOf(held);
        grab = at - held.position;
        bar.setPointerCapture(e.pointerId);
        drawGradient();
        focusStop();
    });
    on(bar, "pointermove", (e) => {
        if (bar.hasPointerCapture(e.pointerId)) moveStop(Math.round(positionAt(e.clientX) - grab));
    });
    on(bar, "focusin", (e) => {
        const focused = [...bar.children].indexOf(e.target as Element);
        if (focused < 0 || focused === selected) return;
        selected = focused;
        drawGradient();
    });
    on(bar, "keydown", (e) => {
        const step = STOP_KEYS[e.key];
        if (step !== undefined) moveStop(stops[selected]!.position + step);
        else if (e.key === "Delete" || e.key === "Backspace") removeStop();
        else return;
        e.preventDefault();
    });

    // Beside the bar, Add Stop and Remove Stop; below it, the selected stop's row.
    const stopColor = colorDropdown(
        i18n.t("fill.color"),
        () => stops[selected] ?? WHITE,
        (paint) => {
            stops[selected] = recolored(stops[selected]!, paint);
            drawGradient();
        },
    );
    const position = numberField(i18n.t("fill.position"), 0, 0, 100);
    on(position, "change", () => moveStop(numberIn(position, stops[selected]!.position)));
    const stopOpacity = opacityInput(1, (value) => {
        stops[selected] = atOpacity(stops[selected]!, value);
        drawGradient();
    });
    const remove = createButton({ icon: ICON_REMOVE, label: i18n.t("fill.removeStop") });
    on(remove, "click", removeStop);
    const add = createButton({ icon: ICON_ADD, label: i18n.t("fill.addStop") });
    // In the widest gap.
    on(add, "click", () => {
        const gap = (i: number) => stops[i + 1]!.position - stops[i]!.position;
        let at = 0;
        for (let i = 1; i < stops.length - 1; i++) if (gap(i) > gap(at)) at = i;
        addStop(stops[at]!.position + gap(at) / 2);
        drawGradient();
        focusStop();
    });
    const barRow = document.createElement("div");
    barRow.className = "udoc-fill-dialog__ramp";
    barRow.append(bar, add, remove);
    const colorRow = row("", stopColor.el);
    const stopRow = columns(colorRow, row(i18n.t("fill.position"), position, unitLabel("%")), stopOpacity.el);

    const rotate = rotateCheck(true, (turns) => (layout = { ...layout, rotateWithShape: turns }));

    const gradientRows = [typeRow, angleRow, pointRow, barRow, stopRow, rotate.el];

    function focusStop(): void {
        (bar.children[selected] as HTMLElement).focus();
    }

    /** Add a stop at `at`, in the color the gradient has there, and select it. */
    function addStop(at: number): void {
        const position = Math.min(100, Math.max(0, Math.round(at)));
        const stop = { ...colorAt(stops, position), position };
        const next = stops.findIndex((each) => each.position > position);
        selected = next < 0 ? stops.length : next;
        stops.splice(selected, 0, stop);
    }

    /** Take the selected stop away, unless the gradient needs it. */
    function removeStop(): void {
        if (stops.length <= MIN_STOPS) return;
        stops.splice(selected, 1);
        selected = Math.min(selected, stops.length - 1);
        drawGradient();
        focusStop();
    }

    /** Move the selected stop to `to`: past another, it takes its place in the order, and its number. */
    function moveStop(to: number): void {
        const stop = stops[selected]!;
        stop.position = Math.min(100, Math.max(0, to));
        stops.sort((a, b) => a.position - b.position);
        selected = stops.indexOf(stop);
        drawGradient();
    }

    /** Bring the gradient's rows and the preview up to the gradient as it stands. */
    function drawGradient(): void {
        types.select(type);
        angleRow.style.display = type === "linear" ? "" : "none";
        pointRow.style.display = type === "circle" || type === "rect" ? "" : "none";
        angleInput.value = shownNumber(linear.angle);
        if (type === "linear") angles.draw(linearImage, (each) => each === linear.angle);
        else {
            const from = fillTo ?? CENTER;
            points.draw(
                pathImage,
                (rect) =>
                    rect.left === from.left &&
                    rect.top === from.top &&
                    rect.right === from.right &&
                    rect.bottom === from.bottom,
            );
        }
        rotate.el.style.display = target?.rotates ? "" : "none";
        rotate.input.checked = layout.rotateWithShape ?? true;

        const focused = bar.contains(document.activeElement);
        while (bar.children.length < stops.length) bar.append(stopMarker());
        while (bar.children.length > stops.length) bar.lastElementChild!.remove();
        bar.style.background = `linear-gradient(90deg, ${rampOf(stops)}), ${CHECKS}`;
        stops.forEach((stop, index) => {
            const marker = bar.children[index] as HTMLElement;
            marker.style.left = `${stop.position}%`;
            marker.style.setProperty("--swatch-color", stop.hex);
            marker.classList.toggle("udoc-fill-dialog__stop--selected", index === selected);
            marker.title = i18n.t("fill.stop", { index: index + 1 });
            marker.setAttribute("aria-label", marker.title);
            marker.setAttribute("aria-valuenow", shownNumber(stop.position));
            marker.setAttribute("aria-valuetext", `${shownNumber(stop.position)}%`);
        });
        // The focus goes with the stop past another.
        if (focused) focusStop();

        const stop = stops[selected]!;
        colorRow.firstElementChild!.textContent = i18n.t("fill.stop", { index: selected + 1 });
        applyPaintBar(stopColor.trigger, { kind: "solid", hex: stop.hex });
        position.value = shownNumber(stop.position);
        stopOpacity.el.style.display = target?.flat ? "none" : "";
        stopOpacity.setColor(stop.hex);
        stopOpacity.setValue(colorOpacity(stop.color));
        remove.disabled = stops.length <= MIN_STOPS;
        add.disabled = stops.length >= MAX_STOPS;
        paintPreview();
    }

    function patternRows(): HTMLElement[] {
        const grid = document.createElement("div");
        grid.className = "udoc-fill-dialog__patterns";
        grid.setAttribute("role", "radiogroup");
        grid.setAttribute("aria-label", i18n.t("fill.pattern"));
        const cells = (target?.patterns ?? GALLERY).map((each, index) => {
            const cell = document.createElement("button");
            cell.type = "button";
            cell.className = "udoc-fill-dialog__pattern";
            cell.setAttribute("role", "radio");
            cell.setAttribute("aria-checked", String(each === preset));
            cell.title = i18n.t("fill.patternPreset", { index: index + 1 });
            cell.setAttribute("aria-label", cell.title);
            cell.style.backgroundImage = hatchImage(each, foreground.hex, background.hex);
            on(cell, "click", () => {
                preset = each;
                for (const other of cells) other.setAttribute("aria-checked", String(other === cell));
                paintPreview();
            });
            return cell;
        });
        grid.append(...cells);
        const foregroundLabel = i18n.t("fill.foreground");
        const backgroundLabel = i18n.t("fill.background");
        return [
            grid,
            row(
                foregroundLabel,
                colorButton(foregroundLabel, foreground, (paint) => {
                    foreground = paint;
                    render();
                }),
            ),
            row(
                backgroundLabel,
                colorButton(backgroundLabel, background, (paint) => {
                    background = paint;
                    render();
                }),
            ),
        ];
    }

    /** Fill with the picture in `file`: as the one before it was laid out and
     *  see-through, less its crop and its other effects. */
    function choosePicture(file: File): void {
        const { mode, rotateWithShape } = picture?.fill ?? stretchedPicture("");
        const fill = { ...stretchedPicture(""), mode, rotateWithShape };
        picture = { file, fill: pictureWithOpacity(fill, picture ? pictureOpacity(picture.fill) : 1) };
        if (pictureUrl) URL.revokeObjectURL(pictureUrl);
        pictureUrl = URL.createObjectURL(file);
        render();
    }

    function pictureRows(): HTMLElement[] {
        const choose = secondaryButton(i18n.t("fill.choosePicture"));
        on(choose, "click", () => {
            const input = document.createElement("input");
            input.type = "file";
            input.accept = "image/*";
            on(input, "change", () => {
                const file = input.files?.[0];
                if (file) choosePicture(file);
            });
            input.click();
        });
        const name = document.createElement("span");
        name.className = "udoc-fill-dialog__file";
        name.textContent = picture?.file?.name ?? "";
        const chosen = document.createElement("div");
        chosen.className = "udoc-page-modal__dims";
        chosen.append(choose, name);
        if (!picture) return [chosen];

        const { fill } = picture;
        const change = (changed: Partial<PaintBlipFill>) => {
            if (picture) picture = { ...picture, fill: { ...picture.fill, ...changed } };
        };
        const tile = "tile" in fill.mode ? fill.mode.tile : null;
        const layoutLabel = i18n.t("fill.layout");
        const modes = createSegmentButton(
            [
                { value: false, label: i18n.t("fill.stretch") },
                { value: true, label: i18n.t("fill.tile") },
            ],
            {
                label: layoutLabel,
                onSelect: (tiled) => {
                    if (tiled === (tile !== null)) return;
                    change({ mode: tiled ? { tile: TILE } : stretchedPicture("").mode });
                    render();
                },
            },
        );
        modes.select(tile !== null);
        const layoutRows = [row(layoutLabel, modes.el)];
        if (tile) {
            const scaleLabel = i18n.t("fill.scale");
            const scale = numberField(scaleLabel, Math.round(tile.scaleX * 100), MIN_SCALE, MAX_SCALE);
            on(scale, "change", () => {
                const scaled = numberIn(scale, tile.scaleX * 100) / 100;
                scale.value = String(Math.round(scaled * 100));
                change({ mode: { tile: { ...tile, scaleX: scaled, scaleY: scaled } } });
                paintPreview();
            });
            layoutRows.push(row(scaleLabel, scale, unitLabel("%")));
        }
        const opacity = opacityInput(pictureOpacity(fill), (value) => {
            if (picture) picture = { ...picture, fill: pictureWithOpacity(picture.fill, value) };
            paintPreview();
        });
        const rotate = rotateCheck(fill.rotateWithShape ?? true, (turns) => change({ rotateWithShape: turns }));
        return [chosen, columns(...layoutRows, opacity.el), ...(target?.rotates ? [rotate.el] : [])];
    }

    function rowsOf(kind: FillKind): HTMLElement[] {
        switch (kind) {
            case "none":
                return [];
            case "solid":
                return solidRows();
            case "gradient":
                return gradientRows;
            case "pattern":
                return patternRows();
            case "picture":
                return pictureRows();
        }
    }

    /** Draw the body for the state as it stands. */
    function render(): void {
        for (const dd of dropdowns) dd.destroy();
        dropdowns = [];
        kinds.select(kind);
        rows.replaceChildren(...rowsOf(kind));
        // No line has no look to give.
        lineRows.el.inert = kind === "none";
        if (kind === "gradient") drawGradient();
        else paintPreview();
        // A control redrawn under the focus takes it away with it: keep it in the
        // dialog, whose keys are its own, not the shell's behind it.
        if (target && !dialog.contains(document.activeElement)) dialog.focus();
    }

    /** Close the dialog and run `action` on the target it was opened over. */
    function act(action: (opened: FillTarget) => Promise<void> | undefined): void {
        const opened = target;
        close();
        if (opened) void action(opened);
    }

    on(applyBtn, "click", () => {
        const fill = choice();
        if (fill) act((opened) => opened.apply(fill, opened.line ? lineRows.look() : null));
    });
    on(allBtn, "click", () => {
        const fill = choice();
        if (fill) act((opened) => opened.applyToAll?.(fill));
    });
    on(resetBtn, "click", () => act((opened) => opened.reset?.run()));
    on(cancelBtn, "click", () => close());
    on(closeBtn, "click", () => close());
    on(backdrop, "click", () => close());

    function open(opened: FillTarget): void {
        target = opened;
        heading.textContent = opened.title;
        dialog.setAttribute("aria-label", opened.title);
        resetBtn.textContent = opened.reset?.label ?? "";
        resetBtn.style.display = opened.reset ? "" : "none";
        allBtn.style.display = opened.applyToAll ? "" : "none";
        offer(opened);
        seed(opened);
        // Shown first, as the preview draws a line at its own size.
        el.style.display = "";
        render();
        applyBtn.focus();
    }

    function close(): void {
        if (!target) return;
        target = null;
        for (const dd of dropdowns) dd.destroy();
        dropdowns = [];
        stopColor.controller.close();
        lineRows.close();
        picture = null;
        if (pictureUrl) URL.revokeObjectURL(pictureUrl);
        pictureUrl = null;
        el.style.display = "none";
    }

    // A key pressed in the dialog is its own, once its controls and their color
    // menus have had it: the shell's, past it, would delete the selection behind
    // it on Backspace. Escape closes it, as Cancel does.
    on(el, "keydown", (e) => {
        e.stopPropagation();
        if ((e as KeyboardEvent).key === "Escape") close();
    });

    function mount(parent: HTMLElement): void {
        parent.appendChild(el);
    }

    function destroy(): void {
        close();
        stopColor.destroy();
        lineRows.destroy();
        el.remove();
    }

    return { el, mount, open, close, destroy };
}

export type FillDialog = ReturnType<typeof createFillDialog>;
