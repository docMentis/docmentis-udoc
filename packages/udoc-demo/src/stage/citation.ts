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

/** Ends the highlight showing, if one is. */
let ending: (() => void) | undefined;

/**
 * Show the person `parts` of the text `source` names, in `editor`: each found
 * where the source says it is, or where it's said once if edits have moved
 * it; the first brought into view, and all highlighted for a moment. Demo code,
 * on the editor's public API: `find`, `searchMatchSelection`, `goToRect` and an
 * overlay.
 *
 * Resolves false where no part is found: the document no longer says it.
 */
export async function showSource(editor: UDocBase, source: string, parts: readonly string[]): Promise<boolean> {
    const where = parseSource(source);
    if (where === undefined) return false;
    const scope = scopeOf(editor, where);
    const found: SearchMatch[] = [];
    for (const part of parts) {
        const match = await locate(editor, part.trim(), where, scope);
        if (match !== undefined) found.push(match);
    }
    const [first] = found;
    if (first === undefined) return false;
    highlight(
        editor,
        found.flatMap(({ quads }) => quads),
    );
    const onPage = first.quads.filter(({ page }) => page === first.page);
    if (onPage.length > 0) await editor.goToRect(first.page, bounds(onPage), { scrollAlignment: "center" });
    else editor.goToPage(first.page);
    return true;
}

/**
 * The match of `part` that `where` names: in its story, the one nearest the
 * range it gives; else, where the text has moved to another story or has
 * none, as a PDF's hasn't, the first on its page or slide, or the only one.
 */
async function locate(
    editor: UDocBase,
    part: string,
    where: TextSource,
    scope: UDocSearchScope | undefined,
): Promise<SearchMatch | undefined> {
    if (!part) return undefined;
    const matches = await editor.find(part, { fuzzy: true, ...(scope !== undefined ? { scope } : {}) });
    if (where.story !== undefined) {
        let nearest: SearchMatch | undefined;
        let distance = Infinity;
        for (const match of matches.slice(0, CHECKED)) {
            const range = textRangeOf(await editor.searchMatchSelection(match));
            if (range?.story !== where.story) continue;
            const off = Math.abs(range.start - (where.start ?? 0));
            if (off < distance) [nearest, distance] = [match, off];
        }
        if (nearest !== undefined) return nearest;
    }
    const page = (where.slide ?? where.page ?? 0) - 1;
    return matches.find((match) => match.page === page) ?? (matches.length === 1 ? matches[0] : undefined);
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

/** Highlight `quads` in `editor` for a moment, ending the highlight before. */
function highlight(editor: UDocBase, quads: readonly SearchQuad[]): void {
    ending?.();
    let fading = false;
    const draw: OverlaySource = (frame) =>
        quads.flatMap((quad, index) => {
            const view = frame.views.find(({ index: page }) => page === quad.page);
            if (view === undefined) return [];
            const box = onScreen(view, frame.scale, quad.points);
            return [
                {
                    key: `quad:${index}`,
                    x: box.x,
                    y: box.y,
                    create: () => h("div", { class: "citation-highlight" }),
                    update: (el: HTMLElement) => {
                        el.style.width = `${box.width}px`;
                        el.style.height = `${box.height}px`;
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
 * Where `points`, in the page's own points, stand on screen on page `view`,
 * shown at `scale` CSS px a point and turned as it's shown: the box around
 * them, in CSS px.
 */
function onScreen(
    view: PageView,
    scale: number,
    points: readonly { x: number; y: number }[],
): { x: number; y: number; width: number; height: number } {
    // The page's own size, in points, before it's turned.
    const turned = view.rotation % 2 === 1;
    const width = (turned ? view.height : view.width) / scale;
    const height = (turned ? view.width : view.height) / scale;
    const xs: number[] = [];
    const ys: number[] = [];
    for (const { x, y } of points) {
        const [across, down] =
            view.rotation === 1
                ? [height - y, x]
                : view.rotation === 2
                  ? [width - x, height - y]
                  : view.rotation === 3
                    ? [y, width - x]
                    : [x, y];
        xs.push(view.x + across * scale);
        ys.push(view.y + down * scale);
    }
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** The rect around `quads`, in their page's own points. */
function bounds(quads: readonly SearchQuad[]): PageRect {
    const xs = quads.flatMap(({ points }) => points.map(({ x }) => x));
    const ys = quads.flatMap(({ points }) => points.map(({ y }) => y));
    return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
