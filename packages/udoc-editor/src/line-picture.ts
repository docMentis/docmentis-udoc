// A line as it draws, its paint aside — its weight, dashes, compound bands, caps,
// joins and arrowheads — as an SVG in `currentColor`: what the Line Options dialog
// masks its preview with, and its buttons and menus picture their choices by. The
// lengths and shapes are the engine's (`line_style`, `compound_bands` and
// `head_path`), so a picture shows what the line will. Pure.
import type {
    PaintCompoundLine,
    PaintLine,
    PaintLineEnd,
    PaintLineEndSize,
    PaintPresetDash,
} from "@docmentis/udoc-wasm";

/** How a line draws, its paint aside. */
export type LineLook = Pick<PaintLine, "width" | "cap" | "compound" | "dash" | "join" | "headEnd" | "tailEnd">;

/** How a line of `look` turns its corners. One that doesn't say rounds them. */
export function joinOf({ join }: Partial<LineLook>): "miter" | "round" | "bevel" {
    return typeof join === "object" && join ? "miter" : (join ?? "round");
}

/** Each preset's dashes and gaps, in widths of the line. */
const DASHES: Record<PaintPresetDash, readonly number[]> = {
    solid: [],
    dot: [1, 3],
    dash: [4, 3],
    largeDash: [8, 3],
    dashDot: [4, 3, 1, 3],
    largeDashDot: [8, 3, 1, 3],
    largeDashDotDot: [8, 3, 1, 3, 1, 3],
    systemDash: [3, 1],
    systemDot: [1, 1],
    systemDashDot: [3, 1, 1, 1],
    systemDashDotDot: [3, 1, 1, 1, 1, 1],
};

/** The bands each compound line draws, as stretches of its width from the outside in. */
const BANDS: Record<PaintCompoundLine, readonly (readonly [from: number, to: number])[]> = {
    single: [[0, 1]],
    double: [
        [0, 1 / 3],
        [2 / 3, 1],
    ],
    thickThin: [
        [0, 0.6],
        [0.8, 1],
    ],
    thinThick: [
        [0, 0.2],
        [0.4, 1],
    ],
    triple: [
        [0, 1 / 6],
        [2 / 6, 4 / 6],
        [5 / 6, 1],
    ],
};

/** How far an arrowhead of each size reaches, in widths of the line. */
const REACH: Record<PaintLineEndSize, number> = { small: 2, medium: 3, large: 5 };

/** The width an arrowhead is no smaller than one for, in points. */
const LEAST_HEADED = 2;

/** How much wider an open arrow spreads than a filled one of its size. */
const OPEN_SPREAD = 2 / Math.sqrt(3);

/** The dashes and gaps `look` draws, in widths of the line: none for a solid one.
 *  A round cap's dash holds its two caps, and a square one's on a preset. */
function dashesOf({ dash, cap }: Partial<LineLook>): number[] {
    if (!dash) return [];
    const preset = "preset" in dash;
    const ratios = preset ? DASHES[dash.preset] : dash.custom.flatMap((stop) => [stop.dash, stop.space]);
    if (cap !== "round" && !(cap === "square" && preset)) return [...ratios];
    const held = ratios.map((ratio, index) => (index % 2 ? ratio + 1 : ratio - 1));
    return held.some((ratio) => ratio < 0) ? [] : held;
}

/** An arrowhead on a line `pen` wide that ends at `x`, `y` going `way`: 1 to the
 *  right, -1 to the left. With it, how much of the line it covers, and how far it
 *  reaches past the end. */
function headOf(end: PaintLineEnd | null | undefined, pen: number, way: 1 | -1) {
    const base = Math.max(pen, LEAST_HEADED);
    const long = base * REACH[end?.length ?? "medium"];
    const half = (base * REACH[end?.width ?? "medium"]) / 2;
    const filled = (covers: number, past: number, body: (x: number, y: number) => string) => ({ covers, past, body });
    /** A closed outline through `points`, each how far back from the end, and across. */
    const outline = (points: readonly (readonly [number, number])[]) => (x: number, y: number) =>
        `<path fill="currentColor" d="M${points.map(([back, across]) => `${x - way * back} ${y + across}`).join("L")}Z"/>`;
    switch (end?.kind ?? "none") {
        case "none":
            return null;
        case "triangle":
            return filled(
                long,
                0,
                outline([
                    [0, 0],
                    [long, -half],
                    [long, half],
                ]),
            );
        case "stealth":
            return filled(
                long,
                0,
                outline([
                    [0, 0],
                    [long, -half],
                    [long * 0.7, 0],
                    [long, half],
                ]),
            );
        case "diamond":
            return filled(
                long / 2,
                long / 2,
                outline([
                    [-long / 2, 0],
                    [0, -half],
                    [long / 2, 0],
                    [0, half],
                ]),
            );
        case "oval":
            return filled(
                long / 2,
                long / 2,
                (x, y) => `<ellipse fill="currentColor" cx="${x}" cy="${y}" rx="${long / 2}" ry="${half}"/>`,
            );
        case "arrow": {
            // Set back by its miter, so its point is the line's end.
            const spread = half * OPEN_SPREAD;
            const miter = (pen / 2) * (Math.hypot(long, spread) / spread);
            const at = (x: number, back: number) => x - way * (miter + back);
            return filled(
                (pen * long) / (2 * spread),
                0,
                (x, y) =>
                    `<path fill="none" stroke="currentColor" stroke-width="${pen}" stroke-linecap="round" ` +
                    `d="M${at(x, long)} ${y - spread}L${at(x, 0)} ${y}L${at(x, long)} ${y + spread}"/>`,
            );
        }
    }
}

/**
 * `look` drawn in a box `width` by `height`, in points: across its middle, or
 * `closed`, around it, with no ends for an arrowhead.
 */
export function linePicture(look: Partial<LineLook>, width: number, height: number, closed = false): string {
    const pen = look.width ?? 0.75;
    const { cap } = look;
    const dashes = dashesOf(look).map((ratio) => ratio * pen);
    const stroke =
        `fill="none" stroke="currentColor" stroke-linecap="${!cap || cap === "flat" ? "butt" : cap}" ` +
        `stroke-linejoin="${joinOf(look)}"` +
        (dashes.length ? ` stroke-dasharray="${dashes.join(" ")}"` : "");
    const [start, end] = closed ? [null, null] : [headOf(look.headEnd, pen, -1), headOf(look.tailEnd, pen, 1)];
    const past = cap && cap !== "flat" ? pen / 2 : 0;
    const left = 1 + Math.max(past, start?.past ?? 0);
    const right = width - 1 - Math.max(past, end?.past ?? 0);
    const y = height / 2;
    const bands = BANDS[look.compound ?? "single"].map(([from, to]) => {
        const across = pen * ((from + to) / 2 - 0.5);
        const inset = 1 + pen / 2 + across;
        const d = closed
            ? `M${inset} ${inset}H${width - inset}V${height - inset}H${inset}Z`
            : `M${left + (start?.covers ?? 0)} ${y + across}H${right - (end?.covers ?? 0)}`;
        return `<path ${stroke} stroke-width="${pen * (to - from)}" d="${d}"/>`;
    });
    return (
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">` +
        `${bands.join("")}${start?.body(left, y) ?? ""}${end?.body(right, y) ?? ""}</svg>`
    );
}
