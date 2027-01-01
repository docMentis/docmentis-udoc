// A fill as the Format panel edits it: read from what a target shows into a state
// that holds every kind's own, so that picking another kind starts from the color
// there was, and given back as the target takes it; what the fills of several
// agree on; and the CSS images the panel draws gradients and patterns with. Pure.
import type {
    PaintBlipFill,
    PaintColor,
    PaintFill,
    PaintGradientFill,
    PaintPathShade,
    PaintPresetPattern,
    PaintRelativeRect,
} from "@docmentis/udoc-wasm";
import type { ThemeSwatch } from "@docmentis/udoc-ui/internal";
import { accentPaint, atOpacity, BLACK, cssOf, recolored, themePaint, WHITE } from "./components/paint-fields.js";
import type { Paint } from "./components/paint-fields.js";
import { colorOpacity, withOpacity } from "./opacity.js";
import { drawingColorOf } from "./paint.js";
import type { ShownFill } from "./worker/protocol.js";

/** A kind of fill the panel offers. */
export type FillKind = "none" | "solid" | "gradient" | "pattern" | "picture";

/** What the fills of a kind of target are. */
export interface FillOptions {
    /** The kinds of fill it takes: the panel offers these alone. */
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
    /** Whether it is a line's. */
    line?: boolean;
}

/** A gradient's stop: a color at a position, in percent. */
export interface Stop extends Paint {
    position: number;
}

/** How a gradient runs: along a line, or out from a point in circles, in
 *  rectangles, or in its shape's outline. */
export type GradientType = "linear" | PaintPathShade;

/** The point a radial gradient spreads from: the target's center. */
export const CENTER: PaintRelativeRect = { left: 0.5, top: 0.5, right: 0.5, bottom: 0.5 };

/** A fill being edited: the kind it is, and what each kind is or starts as. */
export interface FillState {
    kind: FillKind;
    solid: Paint;
    type: GradientType;
    /** A linear gradient's line, and the rectangle another spreads from: as they
     *  were read, exactly, until picked anew. */
    linear: { angle: number; scaled: boolean };
    fillTo: PaintRelativeRect | null;
    /** How the gradient is laid out and turns. */
    layout: Omit<PaintGradientFill, "stops" | "shade">;
    /** In position order, as the engine keeps them. */
    stops: readonly Stop[];
    preset: PaintPresetPattern;
    foreground: Paint;
    background: Paint;
    /** None until one is chosen. */
    picture: PaintBlipFill | null;
}

/** The parts of a {@link FillState} that `shown` says, or null for none. */
export function stateOf({ fill, colors }: ShownFill): Partial<FillState> | null {
    const kind = kindOf(fill);
    if (!kind) return null;
    const paint = (color: PaintColor, index: number): Paint => ({ color, hex: colors[index] ?? WHITE.hex });
    if (typeof fill !== "object") return { kind };
    if ("solid" in fill) return { kind, solid: paint(fill.solid, 0) };
    if ("gradient" in fill) {
        const { stops, shade, ...layout } = fill.gradient;
        return {
            kind,
            stops: stops.map((stop, index) => ({ ...paint(stop.color, index), position: stop.position * 100 })),
            layout,
            ...("linear" in shade
                ? { type: "linear", linear: shade.linear }
                : { type: shade.path.kind, fillTo: shade.path.fillTo }),
        };
    }
    if ("pattern" in fill) {
        const { preset, foreground, background } = fill.pattern;
        return { kind, preset, foreground: paint(foreground, 0), background: paint(background, 1) };
    }
    return { kind, ...("blip" in fill ? { picture: fill.blip } : {}) };
}

/**
 * The state a target showing `shown` is edited from. A kind it doesn't show starts
 * from its color, set against the theme's text or background color, whichever
 * shows on it; with no color shown, from the theme's text color on its background,
 * and a solid from its first accent, or a line's from the text's. A see-through
 * color leads a gradient at its opacity, throughout, and any other kind opaque.
 */
export function seedFill(shown: ShownFill | null, theme: readonly ThemeSwatch[], options: FillOptions): FillState {
    const { patterns = GALLERY, flat = false, stretched = false, line = false } = options;
    const dark = themePaint(theme, "tx1", BLACK, flat);
    const light = themePaint(theme, "bg1", WHITE, flat);
    const against = (paint: Paint) => recolored(paint, isLight(paint.hex) ? dark : light);
    const state = shown && stateOf(shown);
    const { solid, stops, foreground } = state ?? {};
    const lead = solid ?? stops?.[0] ?? foreground;
    const first = atOpacity(lead ?? dark, 1);
    return {
        kind: "solid",
        solid: lead ? first : line ? dark : accentPaint(theme, flat),
        type: "linear",
        // A straight line shows nothing of a gradient that runs across it, so a
        // line's runs aslant, along one that lies either way.
        linear: { angle: line ? 45 : 90, scaled: stretched },
        fillTo: CENTER,
        layout: { tileRect: null, flip: "none", rotateWithShape: true },
        stops: [
            { ...(solid ?? first), position: 0 },
            { ...against(solid ?? first), position: 100 },
        ],
        preset: patterns[0]!,
        foreground: first,
        background: against(first),
        picture: null,
        ...state,
    };
}

/** The fill `state` is, as its target takes it: null for a picture not yet chosen. */
export function fillOf(state: FillState): ShownFill | null {
    switch (state.kind) {
        case "none":
            return { fill: "none", colors: [] };
        case "solid":
            return solidFill(state.solid);
        case "gradient": {
            const { stops, type, linear, fillTo, layout } = state;
            return {
                fill: {
                    gradient: {
                        stops: stops.map(({ position, color }) => ({ position: position / 100, color })),
                        shade: type === "linear" ? { linear } : { path: { kind: type, fillTo } },
                        ...layout,
                    },
                },
                colors: stops.map(({ hex }) => hex),
            };
        }
        case "pattern": {
            const { preset, foreground, background } = state;
            return {
                fill: { pattern: { preset, foreground: foreground.color, background: background.color } },
                colors: [foreground.hex, background.hex],
            };
        }
        case "picture":
            return state.picture && { fill: { blip: state.picture }, colors: [] };
    }
}

/** A fill of `paint` alone. */
export function solidFill({ color, hex }: Paint): ShownFill {
    return { fill: { solid: color }, colors: [hex] };
}

/** The color a solid fill is, null for any other. */
export function solidOf(shown: ShownFill | null): Paint | null {
    if (!shown || typeof shown.fill !== "object" || !("solid" in shown.fill)) return null;
    return { color: shown.fill.solid, hex: shown.colors[0] ?? WHITE.hex };
}

/** The kind `fill` is: null for its group's, which is the group's to say, and for
 *  its slide's background, which the panel doesn't offer. */
function kindOf(fill: PaintFill): FillKind | null {
    if (typeof fill !== "object") return fill === "none" ? "none" : null;
    if ("solid" in fill) return "solid";
    if ("gradient" in fill) return "gradient";
    return "pattern" in fill ? "pattern" : "picture";
}

/** What all of `values` are, or null where they differ or there are none. */
export function shared<T>([first, ...others]: readonly T[]): T | null {
    const said = JSON.stringify(first);
    return first !== undefined && others.every((other) => JSON.stringify(other) === said) ? first : null;
}

/**
 * The kind the fills `each` are edited as: theirs, where they are all alike or are
 * all solid colors, whose color and opacity change apart; else null, for picking
 * one to give them all the same.
 */
export function sharedKind(each: readonly (ShownFill | null)[]): FillKind | null {
    const first = each[0];
    if (!first) return null;
    return each.every(solidOf) || shared(each) ? kindOf(first.fill) : null;
}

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
export const GALLERY: readonly PaintPresetPattern[] = [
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
export function hatchImage(preset: PaintPresetPattern, foreground: string, background: string): string {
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
 * unit square and stretched over what shows it. Without `rect`, `stops` run along
 * `angle` corner to corner, as the engine lays the axis. With it, they ramp out
 * in rectangles from the point `rect` closes on to the rectangle about it that
 * just covers the square: four sides, each ramping straight out from it, their
 * edges crisp so that they meet with neither a seam nor an overlap.
 */
export function stretchedImage(stops: readonly Stop[], angle: number, rect: PaintRelativeRect | null): string {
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
export function focusOf(rect: PaintRelativeRect): [number, number] {
    return [(rect.left + 1 - rect.right) / 2, (rect.top + 1 - rect.bottom) / 2];
}

/**
 * The color a gradient of `stops` has at `position`, so a stop added there
 * leaves it as it was: the stop's own where one color runs through it, a
 * theme's kept, else the mix of the stops either side.
 */
export function colorAt(stops: readonly Stop[], position: number): Paint {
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
export function rampOf(stops: readonly Stop[]): string {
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

/** Whether `#rrggbb` is light: past the middle in perceived brightness. */
function isLight(hex: string): boolean {
    const rgb = parseInt(hex.slice(1), 16);
    return 0.299 * (rgb >> 16) + 0.587 * ((rgb >> 8) & 0xff) + 0.114 * (rgb & 0xff) > 127.5;
}
