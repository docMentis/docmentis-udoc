import { parseSource, textRangeOf } from "@docmentis/udoc-editor";
import type {
    OverlaySource,
    PageRect,
    PageView,
    SearchMatch,
    SearchQuad,
    TextSource,
    UDocBase,
    UDocSearchScope,
} from "@docmentis/udoc-editor";
import { h } from "../dom.js";

/** The overlay a citation's highlight is drawn in. */
const OVERLAY = "udoc-demo:citation";

/** How long a highlight shows before it fades, and how long it takes to fade. */
const SHOWN_MS = 2500;
const FADE_MS = 600;

/** The most matches of a part whose place is read, to find the one the source names. */
const CHECKED = 200;

/** How far, in CSS px, a highlight stands out from its text, and how round its corners are. */
const PAD = 3;
const RADIUS = 3;

/**
 * How near the edges of lines one under another are to be made one, as a
 * share of the shorter line's height: a step less than this would read as a
 * notch, not as where a line ends.
 */
const SNAP = 0.5;

const SVG = "http://www.w3.org/2000/svg";

/** A point on a page, in its own points, or on screen, in CSS px. */
interface Point {
    readonly x: number;
    readonly y: number;
}

/** A shape a highlight draws on a page: its corners, in the page's own points, in order round it. */
interface Shape {
    readonly page: number;
    readonly points: readonly Point[];
}

/** A line's characters, in a regular expression: any but those that end a line or a paragraph. */
const IN_LINE = "[^\\n\\v\\f\\x{2028}\\x{2029}]";

/** Ends the highlight showing, if one is. */
let ending: (() => void) | undefined;

/**
 * What {@link showSource} found: the text as it was cited; where it is, an
 * edit having changed it since; or nothing of it.
 */
export type Shown = "cited" | "changed" | "gone";

/** A text read beside a source's, in its story: its own source, and the line of it nearest the source's text. */
export interface Neighbor {
    readonly source: string;
    readonly text: string;
}

/**
 * Show the person `parts` of the text `source` names, in `editor`: each found
 * where the source says it is, or where it's said once if edits have moved
 * it; the first brought into view, and all highlighted for a moment. A part an
 * edit has changed is found by what's left of it, and what the document says
 * there now is highlighted. Where no part is found, where the text was is
 * marked and brought into view: where the text read `after` it in its story
 * starts, or where the text read `before` it ends, else its slide or page.
 * Demo code, on the editor's public API: `find`, `searchMatchSelection`,
 * `goToRect` and an overlay. A slide's speaker notes, which the editor's search doesn't reach,
 * are shown in its notes panel, on their slide, unchecked and unhighlighted.
 */
export async function showSource(
    editor: UDocBase,
    source: string,
    parts: readonly string[],
    around: { readonly before?: Neighbor | undefined; readonly after?: Neighbor | undefined } = {},
): Promise<Shown> {
    const where = parseSource(source);
    if (where === undefined) return "gone";
    const scope = scopeOf(editor, where);
    const found: SearchMatch[] = [];
    let changed = false;
    for (const part of parts) {
        const text = part.trim();
        const cited = await locate(editor, text, where, where.start ?? 0, scope);
        const match = cited?.match ?? (await locateChanged(editor, text, where, scope));
        if (match !== undefined) found.push(match);
        changed ||= cited === undefined;
    }
    const [first] = found;
    if (first !== undefined) {
        highlight(
            editor,
            found.flatMap(({ quads }) => quads),
        );
        await bringIntoView(editor, first);
        return changed ? "changed" : "cited";
    }
    if (where.notes === true && showNotes(editor, where)) return "cited";
    await showPlace(editor, where, around);
    return "gone";
}

/** Bring `match` into view, centered: its lines on the page it starts on. */
async function bringIntoView(editor: UDocBase, match: SearchMatch): Promise<void> {
    const onPage = match.quads.filter(({ page }) => page === match.page);
    if (onPage.length > 0) await editor.goToRect(match.page, bounds(onPage), { scrollAlignment: "center" });
    else editor.goToPage(match.page);
}

/**
 * Show where the text `where` names was, now that none of it is found, with
 * a caret's mark brought into view and highlighted for a moment: where the
 * text read `after` it now starts, else where the text read `before` it ends,
 * where either is still there; else its slide or page, where the source names
 * one, unmarked.
 */
async function showPlace(
    editor: UDocBase,
    where: TextSource,
    { before, after }: { readonly before?: Neighbor | undefined; readonly after?: Neighbor | undefined },
): Promise<void> {
    for (const [neighbor, ends] of [
        [after, false],
        [before, true],
    ] as const) {
        const near = neighbor && parseSource(neighbor.source);
        if (neighbor === undefined || near === undefined) continue;
        const found = await locate(editor, neighbor.text.trim(), near, near.start ?? 0, scopeOf(editor, near));
        const quad = ends ? found?.match.quads.at(-1) : found?.match.quads[0];
        if (quad === undefined) continue;
        const mark = caret(quad, ends);
        highlight(editor, [mark]);
        return editor.goToRect(mark.page, bounds([mark]), { scrollAlignment: "center" });
    }
    const page = where.slide ?? where.page;
    if (page !== undefined) editor.goToPage(page - 1);
}

/** A quad as thin as a caret, at the side of `quad` its text starts on, or with `ends` the side it ends on. */
function caret(quad: SearchQuad, ends: boolean): SearchQuad {
    // Its corners top-left, top-right, bottom-right, bottom-left, as its text runs.
    const [top, bottom] = ends ? [quad.points[1], quad.points[2]] : [quad.points[0], quad.points[3]];
    return { page: quad.page, points: [top, top, bottom, bottom] };
}

/** Show `where`'s slide, its notes panel open: where its speaker notes are. False for a source on no slide. */
function showNotes(editor: UDocBase, { slide }: TextSource): boolean {
    if (editor.docType !== "presentation" || slide === undefined) return false;
    editor.goToPage(slide - 1);
    editor.openNotesPanel();
    return true;
}

/** A match of a text, with where in its story it starts: none in a PDF's text, which no story holds. */
interface Found {
    readonly match: SearchMatch;
    readonly start?: number;
}

/**
 * The match of `query` that `where` names: in its story, the one nearest
 * `near`, an offset in it; else, where the text has moved to another story or
 * has none, as a PDF's hasn't, the first on its page or slide, or the only
 * one. `query` is text, found fuzzily, or with `regex` a regular expression.
 */
async function locate(
    editor: UDocBase,
    query: string,
    where: TextSource,
    near: number,
    scope: UDocSearchScope | undefined,
    regex = false,
): Promise<Found | undefined> {
    if (!query) return undefined;
    const matches = await editor.find(query, {
        ...(regex ? { regex } : { fuzzy: true }),
        ...(scope !== undefined ? { scope } : {}),
    });
    if (where.story !== undefined) {
        let nearest: Found | undefined;
        let distance = Infinity;
        for (const match of matches.slice(0, CHECKED)) {
            const range = textRangeOf(await editor.searchMatchSelection(match));
            if (range?.story !== where.story) continue;
            const off = Math.abs(range.start - near);
            if (off < distance) [nearest, distance] = [{ match, start: range.start }, off];
        }
        if (nearest !== undefined) return nearest;
    }
    const page = (where.slide ?? where.page ?? 0) - 1;
    const match = matches.find((match) => match.page === page) ?? (matches.length === 1 ? matches[0] : undefined);
    return match && { match };
}

/**
 * Where `part`, a line the document no longer says whole, is now that an edit
 * has changed it: the most of its start and the most of its end the document
 * still says, each found as {@link locate} finds a text, and what the line
 * says between them now; with only its start left, from there to the line's
 * end, and with only its end, from the line's start. Undefined where less
 * than half of it is left: a word or two of it found elsewhere, as in another
 * line that starts alike, isn't where it was.
 */
async function locateChanged(
    editor: UDocBase,
    part: string,
    where: TextSource,
    scope: UDocSearchScope | undefined,
): Promise<SearchMatch | undefined> {
    const words = [...part.matchAll(/\S+/g)].map(({ index, 0: word }) => ({ start: index, end: index + word.length }));
    const most = words.length - 1;
    const start = where.start ?? 0;
    // Each with how much of the part it is.
    const head = await longest(most, async (count) => {
        const end = words[count - 1]!.end;
        const found = await locate(editor, part.slice(0, end), where, start, scope);
        return found && { ...found, kept: end };
    });
    const from = head?.start ?? start;
    const tail = await longest(most, async (count) => {
        const at = words[words.length - count]!.start;
        const found = await locate(editor, part.slice(at), where, from + at, scope);
        return found && { ...found, kept: part.length - at };
    });
    const kept = (head?.kept ?? 0) + (tail?.kept ?? 0);
    if (kept === 0 || kept * 2 < part.length) return undefined;
    // What the document says at each, as it says it, which the regular expression takes as it is.
    const [said, ending] = [head, tail].map((found) => found && escapeRegex(found.match.context[1]));
    const pattern =
        said !== undefined && ending !== undefined
            ? `${said}${IN_LINE}*?${ending}`
            : (said ?? "") + `${IN_LINE}*` + (ending ?? "");
    const line = await locate(editor, pattern, where, (head ?? tail)!.start ?? start, scope, true);
    if (line !== undefined) return line.match;
    // Its start and its end aren't in one line now: what's left of it the longer.
    return (tail === undefined || (head !== undefined && head.kept >= tail.kept) ? head : tail)?.match;
}

/**
 * What `probe` gives for the largest count of words, from 1 to `most`, it
 * gives anything for, as it gives something for each count below one it
 * does: as a text's start is there where a longer start of it is.
 */
async function longest<T>(most: number, probe: (count: number) => Promise<T | undefined>): Promise<T | undefined> {
    let [low, high] = [1, most];
    let best: T | undefined;
    while (low <= high) {
        const count = (low + high) >> 1;
        const found = await probe(count);
        if (found === undefined) high = count - 1;
        else [best, low] = [found, count + 1];
    }
    return best;
}

/** `text` as a regular expression that matches it, as the engine's `regex-lite` reads one. */
function escapeRegex(text: string): string {
    return text.replace(/[\\.+*?()|[\]{}^$#&\-~]/g, "\\$&");
}

/** The pages to search for a source on its slide or page: a deck's slide, a PDF's page; elsewhere all. */
function scopeOf(editor: UDocBase, { page, slide }: TextSource): UDocSearchScope | undefined {
    if (editor.docType === "presentation" && slide !== undefined) {
        return { presentation: { slides: { start: slide - 1, end: slide } } };
    }
    if (editor.docType === "portable" && page !== undefined) {
        return { portable: { pages: { start: page - 1, end: page } } };
    }
    return undefined;
}

/**
 * Highlight `quads` in `editor` for a moment, ending the highlight before: a
 * shape around each run of lines, as a selection of text is drawn, not a box
 * a line.
 */
function highlight(editor: UDocBase, quads: readonly SearchQuad[]): void {
    ending?.();
    let fading = false;
    const draw: OverlaySource = (frame) =>
        outlines(quads, PAD / frame.scale).flatMap(({ page, points }, index) => {
            const view = frame.views.find(({ index }) => index === page);
            if (view === undefined) return [];
            const corners = points.map((point) => onScreen(view, frame.scale, point));
            const xs = corners.map(({ x }) => x);
            const ys = corners.map(({ y }) => y);
            const [x, y] = [Math.min(...xs), Math.min(...ys)];
            const path = rounded(
                corners.map((corner) => ({ x: corner.x - x, y: corner.y - y })),
                RADIUS,
            );
            return [
                {
                    key: `shape:${index}`,
                    x,
                    y,
                    create: () => {
                        const el = h("div", { class: "citation-highlight" });
                        const svg = document.createElementNS(SVG, "svg");
                        svg.append(document.createElementNS(SVG, "path"));
                        el.append(svg);
                        return el;
                    },
                    update: (el: HTMLElement) => {
                        el.style.width = `${Math.max(...xs) - x}px`;
                        el.style.height = `${Math.max(...ys) - y}px`;
                        el.querySelector("path")!.setAttribute("d", path);
                        el.classList.toggle("fading", fading);
                    },
                },
            ];
        });
    editor.setOverlay(OVERLAY, draw);
    let timer = setTimeout(() => {
        fading = true;
        // The same source again, drawn again, fades the elements it keeps.
        editor.setOverlay(OVERLAY, draw);
        timer = setTimeout(end, FADE_MS);
    }, SHOWN_MS);
    const end = () => {
        clearTimeout(timer);
        ending = undefined;
        editor.removeOverlay(OVERLAY);
    };
    ending = end;
}

/**
 * The shapes that highlight `quads`, their corners in their page's own points:
 * on each page, one around each run of lines one under the next, as a
 * selection of text is drawn. A line is the quads side by side on it, each
 * grown by `pad` all round; each line's box reaches to meet the next's halfway
 * between them, and edges of lines one under another that nearly line up do.
 */
function outlines(quads: readonly SearchQuad[], pad: number): Shape[] {
    const pages = new Map<number, PageRect[]>();
    for (const quad of quads) {
        const { x0, y0, x1, y1 } = bounds([quad]);
        const boxes = pages.get(quad.page) ?? [];
        boxes.push({ x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad });
        pages.set(quad.page, boxes);
    }
    return [...pages].flatMap(([page, boxes]) =>
        runs(lines(boxes))
            .map((run) => ({ page, points: outline(run) }))
            .filter(({ points }) => points.length >= 3),
    );
}

/** `boxes` joined into lines, top to bottom: boxes at one height, near each other across, are a line. */
function lines(boxes: readonly PageRect[]): PageRect[] {
    const lines: PageRect[] = [];
    for (const box of [...boxes].sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) {
        const index = lines.findIndex((line) => sameLine(line, box));
        if (index < 0) lines.push(box);
        else lines[index] = join(lines[index]!, box);
    }
    return lines;
}

/** `lines`, top to bottom, in runs: each line in a run under the one before, near it and across from it. */
function runs(lines: readonly PageRect[]): PageRect[][] {
    const runs: PageRect[][] = [];
    for (const line of lines) {
        const run = runs.find((run) => follows(run.at(-1)!, line));
        if (run === undefined) runs.push([line]);
        else run.push(line);
    }
    return runs;
}

/** Whether `a` and `b` are on one line: more than half the shorter's height shared, and no more than a line's height apart across. */
function sameLine(a: PageRect, b: PageRect): boolean {
    const shared = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    const apart = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1);
    return shared > Math.min(height(a), height(b)) / 2 && apart <= Math.max(height(a), height(b));
}

/** Whether `below` is the line after `above`: lower, no further below it than a line's height, and across from it. */
function follows(above: PageRect, below: PageRect): boolean {
    const gap = below.y0 - above.y1;
    const across = Math.min(above.x1, below.x1) - Math.max(above.x0, below.x0);
    return below.y0 > above.y0 && below.y1 > above.y1 && gap <= Math.max(height(above), height(below)) && across > 0;
}

/**
 * The corners of the shape around `run`, lines one under the next, clockwise
 * from its top left: down its right side, then back up its left. Each line's
 * box meets the next's halfway between them.
 */
function outline(run: readonly PageRect[]): Point[] {
    const lefts = lineUp(run, ({ x0 }) => x0, Math.min);
    const rights = lineUp(run, ({ x1 }) => x1, Math.max);
    const last = run.length - 1;
    const tops = run.map(({ y0 }, i) => (i === 0 ? y0 : (run[i - 1]!.y1 + y0) / 2));
    const bottoms = run.map(({ y1 }, i) => (i === last ? y1 : (y1 + run[i + 1]!.y0) / 2));
    const side = (xs: number[]) =>
        xs.flatMap((x, i) => [
            { x, y: tops[i]! },
            { x, y: bottoms[i]! },
        ]);
    return corners([...side(rights), ...side(lefts).reverse()]);
}

/**
 * The `edge` of each of `run`'s lines, one under the next, where each near the
 * one before, as {@link SNAP} has it, made one edge with it: the furthest out
 * of them, as `outermost` picks it. Lines that end about alike line up, not
 * step by a hair.
 */
function lineUp(
    run: readonly PageRect[],
    edge: (line: PageRect) => number,
    outermost: (...values: number[]) => number,
): number[] {
    const edges = run.map(edge);
    const near = (i: number) =>
        Math.abs(edges[i]! - edges[i - 1]!) < Math.min(height(run[i]!), height(run[i - 1]!)) * SNAP;
    let start = 0;
    for (let i = 1; i <= run.length; i++) {
        if (i < run.length && near(i)) continue;
        edges.fill(outermost(...edges.slice(start, i)), start, i);
        start = i;
    }
    return edges;
}

/** `points`, a polygon's whose sides run across or down, without the repeats and those partway along a side. */
function corners(points: readonly Point[]): Point[] {
    const distinct = points.filter((point, i) => i === 0 || !same(point, points[i - 1]!));
    const n = distinct.length;
    return distinct.filter((point, i) => {
        const before = distinct[(i + n - 1) % n]!;
        const after = distinct[(i + 1) % n]!;
        return !(before.x === point.x && point.x === after.x) && !(before.y === point.y && point.y === after.y);
    });
}

/** The SVG path of the polygon `points`, each corner rounded to `radius`, or less where a side is short. */
function rounded(points: readonly Point[], radius: number): string {
    const n = points.length;
    const at = ({ x, y }: Point) => `${x.toFixed(2)},${y.toFixed(2)}`;
    const path = points.map((point, i) => {
        const before = points[(i + n - 1) % n]!;
        const after = points[(i + 1) % n]!;
        const r = Math.min(radius, distance(point, before) / 2, distance(point, after) / 2);
        return `${i === 0 ? "M" : "L"}${at(toward(point, before, r))}Q${at(point)} ${at(toward(point, after, r))}`;
    });
    return `${path.join("")}Z`;
}

/** Where `point`, in its page's own points, stands on screen on page `view`, shown at `scale` CSS px a point and turned as it's shown. */
function onScreen(view: PageView, scale: number, { x, y }: Point): Point {
    // The page's own size, in points, before it's turned.
    const turned = view.rotation % 2 === 1;
    const width = (turned ? view.height : view.width) / scale;
    const height = (turned ? view.width : view.height) / scale;
    const [across, down] =
        view.rotation === 1
            ? [height - y, x]
            : view.rotation === 2
              ? [width - x, height - y]
              : view.rotation === 3
                ? [y, width - x]
                : [x, y];
    return { x: view.x + across * scale, y: view.y + down * scale };
}

function join(a: PageRect, b: PageRect): PageRect {
    return {
        x0: Math.min(a.x0, b.x0),
        y0: Math.min(a.y0, b.y0),
        x1: Math.max(a.x1, b.x1),
        y1: Math.max(a.y1, b.y1),
    };
}

function height({ y0, y1 }: PageRect): number {
    return y1 - y0;
}

function same(a: Point, b: Point): boolean {
    return a.x === b.x && a.y === b.y;
}

function distance(a: Point, b: Point): number {
    return Math.hypot(b.x - a.x, b.y - a.y);
}

/** The point `length` from `from` toward `to`. */
function toward(from: Point, to: Point, length: number): Point {
    const ratio = length / distance(from, to);
    return { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio };
}

/** The rect around `quads`, in their page's own points. */
function bounds(quads: readonly SearchQuad[]): PageRect {
    const xs = quads.flatMap(({ points }) => points.map(({ x }) => x));
    const ys = quads.flatMap(({ points }) => points.map(({ y }) => y));
    return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
