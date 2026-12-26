// A motion path drawn through points, turned, stretched or walked the other way: what
// a person does to one on its slide, and an agent's tools, make of it. A path is as
// the engine gives one, `AnimationMotion.path`: offsets from where its shape stands,
// in fractions of the slide, in the order it is walked. Each function gives a new path
// back.
import type { Path, PathSegment, Point, Rect, Size } from "@docmentis/udoc-wasm";

/** The least a path is made to go, in points: one that goes nowhere is none. */
const LEAST = 1;

/** How far apart, in fractions of the slide, a path's ends are where it closes. */
const NEAR = 1e-3;

/** How far from the start, in parts of a path's width or height, a side of its box
 *  is for a drag to stretch it by: nearer, a little of a drag would be a lot. */
const LEVERAGE = 0.2;

/** A side or a corner of a path's box, as the compass has them. */
export type PathHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

const HANDLES: readonly PathHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** One line or curve, from where the one before left off. */
interface Edge {
    readonly from: Point;
    readonly controls: readonly Point[];
    readonly to: Point;
}

/** What a path goes along without a jump. */
interface Piece {
    readonly start: Point;
    readonly edges: readonly Edge[];
    /** Whether it says that it closes, and by a line of its own or, where it had
     *  come back already, by none. */
    readonly closes: "line" | "touch" | null;
}

function piecesOf(path: Path): Piece[] {
    const pieces: { start: Point; edges: Edge[]; closes: Piece["closes"] }[] = [];
    let at: Point = { x: 0, y: 0 };
    const go = (controls: readonly Point[], to: Point): void => {
        const last = pieces.at(-1);
        const piece = last && last.closes === null ? last : { start: at, edges: [], closes: null };
        if (piece !== last) pieces.push(piece);
        piece.edges.push({ from: at, controls, to });
        at = to;
    };
    for (const segment of path.segments) {
        if (segment === "close") {
            const piece = pieces.at(-1);
            if (!piece || piece.closes !== null) continue;
            const { start } = piece;
            const touches = at.x === start.x && at.y === start.y;
            if (!touches) go([], start);
            piece.closes = touches ? "touch" : "line";
        } else if ("moveTo" in segment) {
            at = segment.moveTo;
            pieces.push({ start: at, edges: [], closes: null });
        } else if ("lineTo" in segment) go([], segment.lineTo);
        else if ("quadTo" in segment) go([segment.quadTo.control], segment.quadTo.end);
        else go([segment.cubicTo.control1, segment.cubicTo.control2], segment.cubicTo.end);
    }
    return pieces.filter(({ edges }) => edges.length > 0);
}

/** `path` with every point of it moved by `to`. */
function mapped(path: Path, to: (point: Point) => Point): Path {
    const segments = path.segments.map((segment): PathSegment => {
        if (segment === "close") return segment;
        if ("moveTo" in segment) return { moveTo: to(segment.moveTo) };
        if ("lineTo" in segment) return { lineTo: to(segment.lineTo) };
        if ("quadTo" in segment) {
            return { quadTo: { control: to(segment.quadTo.control), end: to(segment.quadTo.end) } };
        }
        const { control1, control2, end } = segment.cubicTo;
        return { cubicTo: { control1: to(control1), control2: to(control2), end: to(end) } };
    });
    return { segments };
}

/** Where `path` starts. */
export function pathStart(path: Path): Point {
    return piecesOf(path)[0]?.start ?? { x: 0, y: 0 };
}

/** Where `path` ends: where it started, for one that closes. */
export function pathEnd(path: Path): Point {
    return piecesOf(path).at(-1)?.edges.at(-1)?.to ?? { x: 0, y: 0 };
}

/** Whether `path` comes back to where it starts. */
export function pathCloses(path: Path): boolean {
    const [start, end] = [pathStart(path), pathEnd(path)];
    return Math.abs(start.x - end.x) < NEAR && Math.abs(start.y - end.y) < NEAR;
}

/** Whether `path` sets out from somewhere else and ends where its shape stands, as
 *  one that led away does once it is walked the other way. */
export function comesHome(path: Path): boolean {
    const end = pathEnd(path);
    return Math.abs(end.x) < NEAR && Math.abs(end.y) < NEAR && !pathCloses(path);
}

/** Which way `path` is going as it ends on `slide`, in radians clockwise from the
 *  right. */
export function pathHeading(path: Path, slide: Size): number {
    const edge = piecesOf(path).at(-1)?.edges.at(-1);
    if (!edge) return 0;
    const off = (point: Point): Point => ({
        x: (edge.to.x - point.x) * slide.width,
        y: (edge.to.y - point.y) * slide.height,
    });
    // A control on the end says nothing of the way there.
    const from = [...edge.controls]
        .reverse()
        .map(off)
        .find(({ x, y }) => Math.hypot(x, y) > LEAST / 10);
    const { x, y } = from ?? off(edge.from);
    return Math.atan2(y, x);
}

/** The points between `a` and `d` where the curve by `b` and `c` turns back, along
 *  one axis, as how far along it they are. */
function turnsOf(a: number, b: number, c: number, d: number): number[] {
    const [square, linear, constant] = [d - 3 * c + 3 * b - a, 2 * (c - 2 * b + a), b - a];
    const root = Math.sqrt(linear * linear - 4 * square * constant);
    // A curve that is as good as a parabola turns once.
    const at =
        Math.abs(square) < 1e-12
            ? [-constant / linear]
            : [(-linear + root) / (2 * square), (-linear - root) / (2 * square)];
    return at.filter((t) => t > 0 && t < 1);
}

/** The box `path` goes within. */
export function pathBounds(path: Path): Rect {
    const points = piecesOf(path).flatMap(({ start, edges }) => [
        start,
        ...edges.flatMap(({ from, controls, to }) => {
            if (controls.length === 0) return [to];
            const [b, c] = cubicControls(from, controls, to);
            const at = (t: number): Point => {
                const [i, j, k, l] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
                return {
                    x: i * from.x + j * b.x + k * c.x + l * to.x,
                    y: i * from.y + j * b.y + k * c.y + l * to.y,
                };
            };
            return [...turnsOf(from.x, b.x, c.x, to.x), ...turnsOf(from.y, b.y, c.y, to.y)].map(at).concat(to);
        }),
    ]);
    if (points.length === 0) return { x0: 0, y0: 0, x1: 0, y1: 0 };
    const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
    return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/** The two controls of the curve from `from` to `to` by `controls`, one or two. */
function cubicControls(from: Point, controls: readonly Point[], to: Point): [Point, Point] {
    const [one, two] = controls;
    if (one && two) return [one, two];
    const toward = (end: Point): Point => ({
        x: end.x + ((one!.x - end.x) * 2) / 3,
        y: end.y + ((one!.y - end.y) * 2) / 3,
    });
    return [toward(from), toward(to)];
}

/** `path` walked from its end to its start. One that closes still does. */
export function reversedPath(path: Path): Path {
    const segments = piecesOf(path)
        .reverse()
        .flatMap(({ start, edges, closes }): PathSegment[] => {
            const back = [...edges].reverse().map(({ from, controls }): PathSegment => {
                const [one, two] = controls;
                if (one && two) return { cubicTo: { control1: two, control2: one, end: from } };
                return one ? { quadTo: { control: one, end: from } } : { lineTo: from };
            });
            // The line that closed it now sets out, and the one that set out
            // closes it.
            const last = back.at(-1)!;
            if (closes === "line" && last !== "close" && "lineTo" in last) back.pop();
            return [{ moveTo: edges.at(-1)?.to ?? start }, ...back, ...(closes ? ["close" as const] : [])];
        });
    return { segments };
}

/** The point nearest `to` that is from `from` in one of the eight directions 45
 *  degrees apart on `slide`. */
export function steppedTo(from: Point, to: Point, slide: Size): Point {
    const [x, y] = [(to.x - from.x) * slide.width, (to.y - from.y) * slide.height];
    const angle = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * (Math.PI / 4);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const length = x * cos + y * sin;
    return { x: from.x + (length * cos) / slide.width, y: from.y + (length * sin) / slide.height };
}

/** How a path goes through its points: in lines, or curved, and whether it goes on
 *  from the last of them back to the first. */
export interface PathStyle {
    readonly curved?: boolean;
    readonly closed?: boolean;
}

/**
 * The path through `points`, of which one on the one before is left out, on `slide`.
 * One that is curved bends no further between two of them than they are apart.
 * Null for one that goes nowhere.
 */
export function pathThrough(points: readonly Point[], slide: Size, { curved, closed }: PathStyle = {}): Path | null {
    const apart = (a: Point, b: Point): number => Math.hypot((b.x - a.x) * slide.width, (b.y - a.y) * slide.height);
    const through = points.filter((point, index) => index === 0 || apart(points[index - 1]!, point) > LEAST / 10);
    // The way back is the closing one's own.
    if (closed && through.length > 1 && apart(through[0]!, through.at(-1)!) <= LEAST / 10) through.pop();
    const [start, ...rest] = through;
    if (!start || rest.every((point) => apart(start, point) < LEAST)) return null;
    const moved: PathSegment = { moveTo: start };
    if (!curved || rest.length === 1) {
        const lines = rest.map((point): PathSegment => ({ lineTo: point }));
        return { segments: [moved, ...lines, ...(closed ? ["close" as const] : [])] };
    }
    const count = through.length;
    /** The point `index` of them, going round one that closes. Past the ends of one
     *  that doesn't the way goes straight on. */
    const at = (index: number): Point => {
        if (closed) return through[(index + count) % count]!;
        const [end, next] = index < 0 ? [0, 1] : [count - 1, count - 2];
        if (index >= 0 && index < count) return through[index]!;
        return { x: 2 * through[end]!.x - through[next]!.x, y: 2 * through[end]!.y - through[next]!.y };
    };
    // A centripetal Catmull-Rom spline, which neither loops nor overshoots where
    // points far apart follow close ones.
    const curves = Array.from({ length: closed ? count : count - 1 }, (_, index): PathSegment => {
        const [a, b, c, d] = [at(index - 1), at(index), at(index + 1), at(index + 2)];
        const [before, own, after] = [Math.sqrt(apart(a, b)), Math.sqrt(apart(b, c)), Math.sqrt(apart(c, d))];
        const pulled = (near: Point, far: Point, back: Point, by: number): Point => {
            const [square, own2, both] = [by * by, own * own, 3 * by * (by + own)];
            const along = (axis: "x" | "y"): number =>
                (square * far[axis] - own2 * back[axis] + (2 * square + 3 * by * own + own2) * near[axis]) / both;
            return { x: along("x"), y: along("y") };
        };
        return { cubicTo: { control1: pulled(b, c, a, before), control2: pulled(c, b, d, after), end: c } };
    });
    return { segments: [moved, ...curves, ...(closed ? ["close" as const] : [])] };
}

/** A path as the points it goes through on `from` where it starts, where its shape
 *  stands unless it says, or, walked `backwards`, on the way there. */
export interface PathPoints extends PathStyle {
    readonly from?: Point;
    readonly points: readonly Point[];
    readonly backwards?: boolean;
}

const HOME: Point = { x: 0, y: 0 };

/** The path that `given` says, null for one that goes nowhere. */
export function pathOf({ from = HOME, points, backwards, ...style }: PathPoints, slide: Size): Path | null {
    const path = pathThrough([from, ...points], slide, style);
    return path && backwards ? reversedPath(path) : path;
}

/** How many points a path is said by at most, and how far from it, in points of the
 *  slide, they may first be where they are not its own. */
const SAID = { most: 50, by: 1 } as const;

/**
 * The points `path` goes through, as {@link pathOf} takes them: its own, for one
 * drawn through them, and for any other enough to go as it does. One that ends where
 * its shape stands is walked backwards from there. Null for one that jumps.
 */
export function pointsOf(path: Path, slide: Size): PathPoints | null {
    const [piece, ...more] = piecesOf(path);
    if (!piece || more.length > 0) return null;
    const { start, edges } = piece;
    const apart = (a: Point, b: Point): number => Math.hypot((b.x - a.x) * slide.width, (b.y - a.y) * slide.height);
    const away = apart(start, HOME) >= LEAST;
    if (away && apart(edges.at(-1)!.to, HOME) < LEAST) {
        const back = pointsOf(reversedPath(path), slide);
        return back && { ...back, backwards: true };
    }
    const closed = piece.closes !== null;
    const said = (points: readonly Point[], curved: boolean): PathPoints => ({
        ...(away ? { from: start } : {}),
        // The way back is the closing one's own.
        points: closed && points.length > 1 && apart(points.at(-1)!, start) < LEAST ? points.slice(0, -1) : points,
        ...(curved ? { curved } : {}),
        ...(closed ? { closed } : {}),
    });
    const ends = edges.map(({ to }) => to);
    const straight = edges.every(({ controls }) => controls.length === 0);
    if (ends.length <= SAID.most) {
        if (straight) return said(ends, false);
        const curve = said(ends, true);
        const drawn = pathOf(curve, slide);
        const same = drawn ? piecesOf(drawn)[0]!.edges : [];
        const alike = (edge: Edge, other: Edge): boolean =>
            edge.controls.length === other.controls.length &&
            [...edge.controls, edge.to].every(
                (point, index) => apart(point, [...other.controls, other.to][index]!) < LEAST / 2,
            );
        if (same.length === edges.length && edges.every((edge, index) => alike(edge, same[index]!))) return curve;
    }
    const along = [start, ...edges.flatMap((edge) => sampled(edge, apart))];
    let points = thinned(along, slide, SAID.by);
    for (let by = 2 * SAID.by; points.length > SAID.most; by *= 2) points = thinned(along, slide, by);
    return said(points.slice(1), false);
}

/** Points along `edge`, close enough together to go as it does, its end the last. */
function sampled({ from, controls, to }: Edge, apart: (a: Point, b: Point) => number): Point[] {
    if (controls.length === 0) return [to];
    const hull = [from, ...controls, to];
    const long = hull.slice(1).reduce((sum, point, index) => sum + apart(hull[index]!, point), 0);
    const count = Math.min(64, Math.max(8, Math.ceil(long / 4)));
    return Array.from({ length: count }, (_, index) => {
        const t = (index + 1) / count;
        // Halfway between ever fewer points, `t` of the way, until one is left.
        let points = hull;
        while (points.length > 1) {
            points = points.slice(1).map((b, at) => ({
                x: points[at]!.x + (b.x - points[at]!.x) * t,
                y: points[at]!.y + (b.y - points[at]!.y) * t,
            }));
        }
        return points[0]!;
    });
}

/** Those of `points`, a line drawn by hand, that it needs to stay within `by` points
 *  of `slide` of where it went. */
export function thinned(points: readonly Point[], slide: Size, by: number): Point[] {
    const [xs, ys] = [points.map(({ x }) => x * slide.width), points.map(({ y }) => y * slide.height)];
    const kept = new Set([0, points.length - 1]);
    const spans: [number, number][] = [[0, points.length - 1]];
    for (let span = spans.pop(); span; span = spans.pop()) {
        const [from, to] = span;
        const [dx, dy] = [xs[to]! - xs[from]!, ys[to]! - ys[from]!];
        const long = dx * dx + dy * dy;
        let [farthest, most] = [-1, by];
        for (let index = from + 1; index < to; index++) {
            const [x, y] = [xs[index]! - xs[from]!, ys[index]! - ys[from]!];
            const along = long === 0 ? 0 : Math.min(1, Math.max(0, (x * dx + y * dy) / long));
            const off = Math.hypot(x - along * dx, y - along * dy);
            if (off > most) [farthest, most] = [index, off];
        }
        if (farthest < 0) continue;
        kept.add(farthest);
        spans.push([from, farthest], [farthest, to]);
    }
    return points.filter((_, index) => kept.has(index));
}

/**
 * `path`, which doesn't close, turned and stretched as a whole about its start, so
 * that it ends at `end`, its shape on `slide` kept: with `steps`, in the direction
 * nearest that of the eight 45 degrees apart. One that {@link comesHome} still
 * does, and starts there instead. Null where that leaves it nowhere to go.
 */
export function turnedPath(path: Path, end: Point, slide: Size, steps = false): Path | null {
    if (comesHome(path)) {
        const away = turnedPath(reversedPath(path), end, slide, steps);
        return away && reversedPath(away);
    }
    const start = pathStart(path);
    const off = ({ x, y }: Point): Point => ({ x: (x - start.x) * slide.width, y: (y - start.y) * slide.height });
    const was = off(pathEnd(path));
    const now = off(steps ? steppedTo(start, end, slide) : end);
    const long = was.x ** 2 + was.y ** 2;
    if (Math.hypot(now.x, now.y) < LEAST || long === 0) return null;
    const along = (now.x * was.x + now.y * was.y) / long;
    const across = (now.y * was.x - now.x * was.y) / long;
    const turned = mapped(path, (point) => {
        const { x, y } = off(point);
        return {
            x: start.x + (along * x - across * y) / slide.width,
            y: start.y + (across * x + along * y) / slide.height,
        };
    });
    return pathCloses(turned) ? null : turned;
}

/** Where `handle` of the box `bounds` is, null along an axis it leaves alone. */
function handleAt(bounds: Rect, handle: PathHandle): { x: number | null; y: number | null } {
    return {
        x: handle.includes("w") ? bounds.x0 : handle.includes("e") ? bounds.x1 : null,
        y: handle.includes("n") ? bounds.y0 : handle.includes("s") ? bounds.y1 : null,
    };
}

/** The handles of the box around `path` that stretch it about its start: those of
 *  the sides that stand off it. */
export function pathHandles(path: Path): PathHandle[] {
    const [start, bounds] = [pathStart(path), pathBounds(path)];
    const pulls = (at: number | null, from: number, size: number): boolean =>
        at === null || Math.abs(at - from) > Math.max(size * LEVERAGE, NEAR);
    return HANDLES.filter((handle) => {
        const { x, y } = handleAt(bounds, handle);
        return pulls(x, start.x, bounds.x1 - bounds.x0) && pulls(y, start.y, bounds.y1 - bounds.y0);
    });
}

/**
 * `path` stretched about its start so that `handle` of its box, one of
 * {@link pathHandles}, is at `to`: with `keep`, as much across `slide` as down it.
 * Dragged past the start it is the other way round.
 */
export function stretchedPath(path: Path, handle: PathHandle, to: Point, slide: Size, keep = false): Path {
    const [start, bounds] = [pathStart(path), pathBounds(path)];
    const at = handleAt(bounds, handle);
    const long = { x: (bounds.x1 - bounds.x0) * slide.width, y: (bounds.y1 - bounds.y0) * slide.height };
    const pull = {
        x: at.x === null ? 0 : (at.x - start.x) * slide.width,
        y: at.y === null ? 0 : (at.y - start.y) * slide.height,
    };
    const drawn = { x: (to.x - start.x) * slide.width, y: (to.y - start.y) * slide.height };
    // Never down to nothing.
    const least = (by: number, size: number): number =>
        Math.abs(by) * size < LEAST ? (by < 0 ? -1 : 1) * Math.min(1, LEAST / size) : by;
    let by = {
        x: at.x === null ? 1 : least(drawn.x / pull.x, long.x),
        y: at.y === null ? 1 : least(drawn.y / pull.y, long.y),
    };
    if (keep) {
        const both = (drawn.x * pull.x + drawn.y * pull.y) / (pull.x ** 2 + pull.y ** 2);
        const alike = least(both, Math.max(long.x, long.y));
        by = { x: alike, y: alike };
    }
    return mapped(path, ({ x, y }) => ({ x: start.x + (x - start.x) * by.x, y: start.y + (y - start.y) * by.y }));
}
