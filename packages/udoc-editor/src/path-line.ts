// A motion path as it is drawn over its slide: a dashed line with a dot where it
// starts and an arrow where it ends, and its shape's outline where it is taken. Both
// the paths a slide has and the one being drawn on it look so.
import type { Path, Point, Size } from "@docmentis/udoc-wasm";
import { pathEnd, pathHeading, pathStart } from "@docmentis/udoc-ui/internal";

const SVG_NS = "http://www.w3.org/2000/svg";

/** An arrow's length and half its width, in CSS px. */
const ARROW = { long: 9, wide: 4.5 } as const;

/** How far short of the end of a path its arrow stops, clear of a handle there. */
const ARROW_GAP = 7;

/** Where a path is drawn from. */
export interface PathPlace {
    /** The box of its shape, by its corners, and the middle of it, in CSS px from
     *  the slide's corner. */
    readonly outline: readonly Point[];
    readonly middle: Point;
    /** The slide, in CSS px. */
    readonly slide: Size;
}

/** What of a path is drawn besides its line. */
export interface PathLook {
    /** Whether a handle, or a knob, is on its end. */
    readonly held: boolean;
    /** Where its shape's outline is, as an offset the path goes, if it shows. */
    readonly ghost: Point | null;
}

/** The elements of one path. */
export interface PathLine {
    /** From the back. */
    readonly els: readonly SVGElement[];
    /** Draw `path` from `place`, or for null nothing, and say its `d`. */
    show(path: Path | null, place: PathPlace, look: PathLook): string;
}

/** An SVG element. */
export function svg<K extends keyof SVGElementTagNameMap>(
    tag: K,
    className: string,
    attributes: Readonly<Record<string, string>> = {},
): SVGElementTagNameMap[K] {
    const el = document.createElementNS(SVG_NS, tag);
    if (className) el.setAttribute("class", className);
    for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
    return el;
}

/** The layer over a slide paths are drawn in. The panel says the same to a screen
 *  reader, and by the keyboard. */
export const pathLayer = (): SVGSVGElement => svg("svg", "udoc-motion-paths", { "aria-hidden": "true" });

const pair = ({ x, y }: Point): string => `${x.toFixed(2)} ${y.toFixed(2)}`;

/** `points` as the ring of a path's `d`. */
export const ring = (points: readonly Point[]): string => `M${points.map(pair).join("L")}Z`;

/** `path` as a `d`, each point where `on` has it. */
function drawnPath(path: Path, on: (point: Point) => Point): string {
    const at = (...points: Point[]): string => points.map((point) => pair(on(point))).join(" ");
    return path.segments
        .map((segment) => {
            if (segment === "close") return "Z";
            if ("moveTo" in segment) return `M${at(segment.moveTo)}`;
            if ("lineTo" in segment) return `L${at(segment.lineTo)}`;
            if ("quadTo" in segment) return `Q${at(segment.quadTo.control, segment.quadTo.end)}`;
            const { control1, control2, end } = segment.cubicTo;
            return `C${at(control1, control2, end)}`;
        })
        .join("");
}

/** The place a path is drawn from: a shape of the outline `corners`, in the page's
 *  points, on a slide `width` by `height` CSS px, `scale` of them a point. */
export function pathPlace(corners: readonly Point[], { width, height }: Size, scale: number): PathPlace {
    const outline = corners.map(({ x, y }) => ({ x: x * scale, y: y * scale }));
    const middle = {
        x: outline.reduce((sum, { x }) => sum + x, 0) / outline.length,
        y: outline.reduce((sum, { y }) => sum + y, 0) / outline.length,
    };
    return { outline, middle, slide: { width, height } };
}

/** Where the offset `x`, `y` of a path from `place` is, in CSS px from the slide's
 *  corner. */
export function placed({ middle, slide }: PathPlace, { x, y }: Point): Point {
    return { x: middle.x + x * slide.width, y: middle.y + y * slide.height };
}

/** The offset of a path from `place` that the pointer of `e` is at, over `layer`. */
export function offsetAt(
    layer: SVGSVGElement,
    { middle, slide }: PathPlace,
    e: { readonly clientX: number; readonly clientY: number },
): Point {
    const corner = layer.getBoundingClientRect();
    return {
        x: (e.clientX - corner.left - middle.x) / slide.width,
        y: (e.clientY - corner.top - middle.y) / slide.height,
    };
}

/** The elements of a path, drawing nothing yet. */
export function createPathLine(): PathLine {
    const ghost = svg("path", "udoc-motion-path__ghost");
    const halo = svg("path", "udoc-motion-path__halo");
    const line = svg("path", "udoc-motion-path__line");
    const start = svg("circle", "udoc-motion-path__start", { r: "3.5" });
    const arrow = svg("path", "udoc-motion-path__arrow");
    return {
        els: [ghost, halo, line, start, arrow],
        show(path, place, look) {
            const from = placed(place, path ? pathStart(path) : { x: 0, y: 0 });
            start.setAttribute("cx", from.x.toFixed(2));
            start.setAttribute("cy", from.y.toFixed(2));
            const d = path ? drawnPath(path, (point) => placed(place, point)) : "";
            for (const stroke of [halo, line]) stroke.setAttribute("d", d);
            const { outline, middle } = place;
            const taken = look.ghost && placed(place, look.ghost);
            const away = taken && outline.map(({ x, y }) => ({ x: x + taken.x - middle.x, y: y + taken.y - middle.y }));
            ghost.setAttribute("d", away ? ring(away) : "");
            arrow.setAttribute("d", path ? arrowOf(path, place, look.held) : "");
            return d;
        },
    };
}

/** The arrow at the end of `path`, as a `d`. */
function arrowOf(path: Path, place: PathPlace, held: boolean): string {
    const to = placed(place, pathEnd(path));
    const heading = pathHeading(path, place.slide);
    const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
    const back = held ? ARROW_GAP : 0;
    const fromTip = (along: number, aside: number): Point => ({
        x: to.x - (back + along) * cos - aside * sin,
        y: to.y - (back + along) * sin + aside * cos,
    });
    return ring([fromTip(0, 0), fromTip(ARROW.long, ARROW.wide), fromTip(ARROW.long, -ARROW.wide)]);
}
