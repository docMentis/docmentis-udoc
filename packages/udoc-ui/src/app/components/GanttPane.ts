import { cssPxPerPt } from "../../geometry.js";
import type { ContentPadding, PageGap, PageViewsFrame, RgbColor } from "../../geometry.js";
import { subscribeSelector } from "../../framework/index.js";
import type { Store } from "../../framework/index.js";
import type { WorkerClient } from "../../worker/WorkerClient.js";
import type { ViewerClient } from "../../worker/ViewerClient.js";
import type { Action } from "../actions.js";
import type { UIState } from "../state.js";
import { renderZoom, viewDpi } from "../state.js";
import type { I18n } from "../i18n/index.js";
import { DRAG_THRESHOLD, createBrandingLink, placeBrandingLink } from "./Canvas.js";
import { GuideBands, scheduleText } from "./GuideBands.js";
import { ResizeCover } from "./ResizeCover.js";
import { SCROLLBAR_THICKNESS_PX, createScrollbar, thumbPlacement } from "./Scrollbar.js";

/** The plane a schedule's Gantt is: the table is the first, the Gantt the
 *  second. */
const GANTT_PLANE = 1;

/** No room around the Gantt: its rows stand where the table's do. */
const GANTT_PADDING: ContentPadding = { top: { px: 0 }, right: { px: 0 }, bottom: { px: 0 }, left: { px: 0 } };
const GANTT_GAP: PageGap = { horizontal: 0, vertical: 0 };

/** The timescale's zoom a schedule opens at, points a day — the engine's —
 *  and the least and most a Ctrl+wheel zooms it to. */
const DEFAULT_DAY_WIDTH = 20;
const MIN_DAY_WIDTH = 0.25;
const MAX_DAY_WIDTH = 200;

/** The table's width, CSS px: at most this share of the panes at first, at
 *  least the narrowest a splitter leaves either pane. */
const TABLE_SHARE = 0.55;
const MIN_PANE = 40;
/** How far an arrow key on the splitter moves it, CSS px. */
const RESIZE_STEP = 20;

/** CSS px of a wheel tick that counts lines rather than pixels. */
const WHEEL_LINE_PX = 16;

/**
 * A schedule's Gantt pane, beside its table: a second viewer of the engine's,
 * on the Gantt's plane, under its timescale band. It shows the rows the
 * table shows: the store's vertical scroll and zoom are the canvas's, which
 * a wheel or the vertical bar here moves, and the bar is the only one, at
 * the far right. It scrolls sideways on its own, and Ctrl+wheel zooms its
 * timescale about the pointer. A splitter on its left edge sets how wide the
 * table is.
 */
export function createGanttPane(i18n: I18n, client: WorkerClient) {
    const el = document.createElement("div");
    el.className = "udoc-ui__viewport-grid udoc-ui__gantt";
    el.setAttribute("role", "region");
    el.setAttribute("aria-label", i18n.t("shell.regionGantt"));

    const splitter = document.createElement("div");
    splitter.className = "udoc-ui__gantt-splitter";
    splitter.setAttribute("role", "separator");
    splitter.setAttribute("aria-orientation", "vertical");
    splitter.setAttribute("aria-label", i18n.t("gantt.resizeHandle"));
    splitter.tabIndex = 0;

    const band = (kind: string): HTMLCanvasElement => {
        const c = document.createElement("canvas");
        c.className = `udoc-ui__band udoc-ui__band--${kind}`;
        return c;
    };
    const layer = (kind: string): HTMLElement => {
        const div = document.createElement("div");
        div.className = `udoc-ui__band-layer udoc-ui__band-layer--${kind}`;
        return div;
    };
    const bandCorner = band("corner");
    const bandTop = band("top");
    const bandLeft = band("left");
    const layers = { top: layer("top"), left: layer("left"), pane: layer("pane") };

    const host = document.createElement("div");
    host.className = "udoc-ui__gantt-host";
    const canvas = document.createElement("canvas");
    canvas.className = "udoc-ui__gantt-canvas";
    // Its own horizontal bar; the vertical one is the store's.
    const track = document.createElement("div");
    track.className = "udoc-ui__scrollbar udoc-ui__scrollbar--x";
    const thumb = document.createElement("div");
    thumb.className = "udoc-ui__scrollbar-thumb";
    track.appendChild(thumb);
    // The attribution link over the mark the engine paints in the Gantt's
    // corner: a schedule's goes there, at the view's bottom-right.
    const brandingLink = createBrandingLink(i18n);
    host.append(canvas, track, brandingLink);
    el.append(bandCorner, bandTop, bandLeft, layers.top, layers.left, host, layers.pane, splitter);
    const resizeCover = new ResizeCover(canvas);

    const bands = new GuideBands(el, bandCorner, bandTop, bandLeft, layers, scheduleText(i18n));
    bands.layout("timescale");
    const vScrollbar = createScrollbar("y");

    const viewer: ViewerClient = client.addViewer(canvas);
    viewer.setPageBorder(null);
    viewer.setSpacing(GANTT_PADDING, GANTT_GAP);
    viewer.setScrollbarSize(0);

    let store: Store<UIState, Action> | null = null;
    /** The table the splitter sizes, beside the pane. */
    let table: HTMLElement | null = null;
    const cleanups: Array<() => void> = [];

    // The pane's size (CSS px) as last measured, and whether it shows.
    let width = 0;
    let height = 0;
    let shown = false;
    // Its own scroll across the timescale (document points), adopted from the
    // frames it paints, and the latest frame.
    let scrollX = 0;
    let frame: PageViewsFrame | null = null;
    // The timescale's zoom, points a day.
    let dayWidth = DEFAULT_DAY_WIDTH;
    // The table's width, CSS px, as the splitter left it; `null` until the
    // schedule's first frame says how wide its table is.
    let tableWidth: number | null = null;
    // Whether the schedule's Gantt has been sent where it opens.
    let opened = false;

    /** Whether the pane shows in `state`: a schedule open. */
    function showsIn(state: UIState): boolean {
        return state.status === "ready" && state.docType === "project";
    }

    /** CSS px per document point at the view's zoom. */
    function scale(state: UIState): number {
        return renderZoom(state) * cssPxPerPt(viewDpi(state));
    }

    /** Send the pane's view to its viewer: the table's scroll down and zoom,
     *  its own scroll across — no area while it is hidden, which stops it
     *  painting. */
    function sendViewport(): void {
        if (!store) return;
        const state = store.getState();
        viewer.setViewport({
            scrollX,
            scrollY: state.scrollY,
            zoom: renderZoom(state),
            dpr: globalThis.devicePixelRatio || 1,
            width: shown ? width : 0,
            height: shown ? height : 0,
        });
    }

    /** The scroll across the Gantt allows, document points: its width past
     *  the pane's. */
    function maxScrollX(): number {
        if (!frame) return 0;
        return Math.max(0, frame.scrollSize.width - width / frame.scale);
    }

    function scrollTo(x: number): void {
        const next = Math.min(Math.max(0, x), maxScrollX());
        if (next === scrollX) return;
        scrollX = next;
        sendViewport();
        renderScrollbar();
    }

    /** Commit the canvas's CSS box to the size its backing store was painted
     *  at, on the device-pixel grid, once the worker has painted it there. */
    function commitCanvasSize(cssW: number, cssH: number): void {
        const dpr = globalThis.devicePixelRatio || 1;
        canvas.style.width = `${Math.max(1, Math.round(cssW * dpr)) / dpr}px`;
        canvas.style.height = `${Math.max(1, Math.round(cssH * dpr)) / dpr}px`;
        resizeCover.sync();
    }

    /** The horizontal bar's thumb, CSS px, or null with nothing to scroll.
     *  Its track stops short of the vertical bar's corner. */
    function scrollbarGeometry(): { trackPx: number; thumbPx: number; thumbStartPx: number; travelPx: number } | null {
        const max = maxScrollX();
        if (!frame || max * frame.scale <= 0.5) return null;
        const trackPx = width - SCROLLBAR_THICKNESS_PX;
        if (trackPx < 2 * SCROLLBAR_THICKNESS_PX) return null;
        const fraction = Math.min(1, width / frame.scale / frame.scrollSize.width);
        return { trackPx, ...thumbPlacement(trackPx, fraction, scrollX, max) };
    }

    function renderScrollbar(): void {
        const g = scrollbarGeometry();
        track.style.display = g ? "" : "none";
        if (!g) return;
        track.style.width = `${g.trackPx}px`;
        thumb.style.width = `${g.thumbPx}px`;
        thumb.style.transform = `translateX(${g.thumbStartPx}px)`;
    }

    /** Zoom the timescale by `factor` about `x`, CSS px across the pane: the
     *  date there stays there, as every x along the Gantt scales with it. */
    function zoomTimescale(factor: number, x: number): void {
        if (!store) return;
        const next = Math.min(MAX_DAY_WIDTH, Math.max(MIN_DAY_WIDTH, dayWidth * factor));
        if (next === dayWidth) return;
        const ratio = next / dayWidth;
        dayWidth = next;
        const at = x / scale(store.getState());
        // Not clamped to the frame's width, which the next frame scales too.
        scrollX = Math.max(0, (scrollX + at) * ratio - at);
        client.project.setDayWidth(next);
        sendViewport();
    }

    const onWheel = (ev: WheelEvent) => {
        ev.preventDefault();
        if (!store) return;
        const lines = ev.deltaMode === 1 ? WHEEL_LINE_PX : ev.deltaMode === 2 ? height : 1;
        if (ev.ctrlKey || ev.metaKey) {
            zoomTimescale(Math.exp(-ev.deltaY * lines * 0.002), ev.clientX - host.getBoundingClientRect().left);
            return;
        }
        const perPt = scale(store.getState());
        // Shift turns a wheel sideways, as across a sheet.
        const dx = (ev.shiftKey ? ev.deltaY : ev.deltaX) * lines;
        const dy = ev.shiftKey ? 0 : ev.deltaY * lines;
        if (dx !== 0) scrollTo(scrollX + dx / perPt);
        if (dy !== 0) store.dispatch({ type: "SCROLL_BY", dx: 0, dy: dy / perPt });
    };

    const onThumbDown = (ev: PointerEvent) => {
        ev.preventDefault();
        ev.stopPropagation();
        const g = scrollbarGeometry();
        if (!g || g.travelPx <= 0) return;
        const startX = ev.clientX;
        const startScroll = scrollX;
        const max = maxScrollX();
        thumb.setPointerCapture(ev.pointerId);
        const onMove = (e: PointerEvent) => scrollTo(startScroll + ((e.clientX - startX) / g.travelPx) * max);
        const onUp = () => {
            thumb.removeEventListener("pointermove", onMove);
            thumb.removeEventListener("pointerup", onUp);
            thumb.removeEventListener("pointercancel", onUp);
        };
        thumb.addEventListener("pointermove", onMove);
        thumb.addEventListener("pointerup", onUp);
        thumb.addEventListener("pointercancel", onUp);
    };
    // A press on the track, off the thumb, pages toward it.
    const onTrackDown = (ev: PointerEvent) => {
        if (ev.target !== track || !frame) return;
        ev.preventDefault();
        const g = scrollbarGeometry();
        if (!g) return;
        const at = ev.clientX - track.getBoundingClientRect().left;
        scrollTo(scrollX + (width / frame.scale) * 0.9 * (at > g.thumbStartPx + g.thumbPx / 2 ? 1 : -1));
    };

    /** Scroll the Gantt, laid out at last, to where it opens: its work, from
     *  the Monday of the week before its first bar, past any status date its
     *  timescale reaches back to — unless the reader scrolled it first. */
    function openGantt(): void {
        opened = true;
        const generation = store?.getState().docGeneration;
        void client.project.ganttOpening().then((x) => {
            if (x === null || store?.getState().docGeneration !== generation || scrollX !== 0) return;
            scrollTo(x);
        });
    }

    /** Make the table `next` CSS px wide, leaving each pane its narrowest. */
    function setTableWidth(next: number): void {
        const container = el.parentElement;
        const most = container ? container.clientWidth - MIN_PANE : Infinity;
        tableWidth = Math.round(Math.max(MIN_PANE, Math.min(most, next)));
        applyTableWidth();
    }

    /** Size the table as the splitter left it while a schedule shows, and
     *  hand it back to its own layout otherwise. */
    function applyTableWidth(): void {
        if (!table) return;
        const width = shown && tableWidth !== null ? `${tableWidth}px` : "";
        table.style.flex = width ? `0 0 ${width}` : "";
        splitter.setAttribute("aria-valuenow", String(tableWidth ?? 0));
    }

    const onSplitterDown = (ev: PointerEvent) => {
        if (ev.button !== 0 || !table) return;
        ev.preventDefault();
        const startX = ev.clientX;
        const startWidth = table.getBoundingClientRect().width;
        let dragging = false;
        el.classList.add("udoc-ui__gantt--resizing");
        splitter.setPointerCapture(ev.pointerId);
        const onMove = (e: PointerEvent) => {
            if (!dragging && Math.abs(e.clientX - startX) <= DRAG_THRESHOLD) return;
            dragging = true;
            setTableWidth(startWidth + (e.clientX - startX));
        };
        const onUp = () => {
            splitter.removeEventListener("pointermove", onMove);
            splitter.removeEventListener("pointerup", onUp);
            splitter.removeEventListener("pointercancel", onUp);
            el.classList.remove("udoc-ui__gantt--resizing");
        };
        splitter.addEventListener("pointermove", onMove);
        splitter.addEventListener("pointerup", onUp);
        splitter.addEventListener("pointercancel", onUp);
    };
    const onSplitterKey = (ev: KeyboardEvent) => {
        if ((ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") || !table) return;
        ev.preventDefault();
        setTableWidth(table.getBoundingClientRect().width + (ev.key === "ArrowRight" ? RESIZE_STEP : -RESIZE_STEP));
    };

    function listen<K extends keyof HTMLElementEventMap>(
        target: HTMLElement,
        type: K,
        listener: (ev: HTMLElementEventMap[K]) => void,
        options?: AddEventListenerOptions,
    ): void {
        target.addEventListener(type, listener, options);
        cleanups.push(() => target.removeEventListener(type, listener, options));
    }

    /** Mount the pane in `container`, after `beside`, the table — the
     *  canvas's grid — whose width the splitter sets. */
    function mount(container: HTMLElement, beside: HTMLElement, s: Store<UIState, Action>): void {
        store = s;
        table = beside;
        container.appendChild(el);
        vScrollbar.mount(host, s);

        listen(host, "wheel", onWheel, { passive: false });
        listen(thumb, "pointerdown", onThumbDown);
        listen(track, "pointerdown", onTrackDown);
        listen(splitter, "pointerdown", onSplitterDown);
        listen(splitter, "keydown", onSplitterKey);

        const applyShown = (state: UIState) => {
            shown = showsIn(state);
            el.style.display = shown ? "" : "none";
            applyTableWidth();
        };
        applyShown(s.getState());
        cleanups.push(subscribeSelector(s, showsIn, () => applyShown(s.getState())));

        const measure = () => {
            const rect = host.getBoundingClientRect();
            width = rect.width;
            height = rect.height;
            if (width > 0 && height > 0 && canvas.style.width === "") commitCanvasSize(width, height);
            sendViewport();
            renderScrollbar();
        };
        const resizeObserver = new ResizeObserver(measure);
        resizeObserver.observe(host);
        cleanups.push(() => resizeObserver.disconnect());

        // The table's scroll down and the view's zoom: the rows it shows.
        cleanups.push(
            subscribeSelector(
                s,
                (state) => ({ y: state.scrollY, zoom: renderZoom(state), dpi: viewDpi(state) }),
                () => sendViewport(),
                { equality: (a, b) => a.y === b.y && a.zoom === b.zoom && a.dpi === b.dpi },
            ),
        );

        // Each schedule opened: its Gantt, from its first day, at the
        // engine's zoom, beside its table as wide as it is — up to a share of
        // the panes. Its viewer joined the session with no view, so it is
        // sent one.
        cleanups.push(
            subscribeSelector(
                s,
                (state) => (showsIn(state) ? state.docGeneration : null),
                (generation) => {
                    if (generation === null) return;
                    scrollX = 0;
                    frame = null;
                    dayWidth = DEFAULT_DAY_WIDTH;
                    tableWidth = null;
                    opened = false;
                    applyTableWidth();
                    void viewer.goToPlane(GANTT_PLANE);
                    // The brand decal goes in the Gantt's corner, clear of the
                    // bars over the pane's right and bottom edges.
                    viewer.setBrandingInset(SCROLLBAR_THICKNESS_PX);
                    sendViewport();
                },
            ),
        );
        // The table's width, once its first frame says it.
        cleanups.push(
            subscribeSelector(
                s,
                (state) => (showsIn(state) && state.viewSettled ? state.scrollSize.width * scale(state) : null),
                (tablePx) => {
                    if (tablePx === null || tableWidth !== null) return;
                    const panes = el.parentElement?.clientWidth ?? 0;
                    setTableWidth(Math.min(Math.ceil(tablePx), panes * TABLE_SHARE));
                },
            ),
        );

        cleanups.push(
            viewer.onPageViews((next) => {
                frame = next;
                if (next.fresh) scrollX = next.scroll.x;
                bands.render(next.guide, null, next.scale);
                renderScrollbar();
                if (!opened && next.plane === GANTT_PLANE) openGantt();
            }),
        );
        cleanups.push(viewer.onBrandingRect((rect) => placeBrandingLink(brandingLink, rect)));
        cleanups.push(
            viewer.onResized(({ width: w, height: h, frame: copy }) => {
                commitCanvasSize(w, h);
                if (copy) resizeCover.show(copy);
            }),
        );
    }

    /** Lay the Gantt on `color`, the canvas's ground, as the table is. */
    function setBackdrop(color: RgbColor): void {
        viewer.setBackdrop(color);
    }

    /** Color the timescale band as the table's is. */
    function setGuideColors(palette: Parameters<GuideBands["setColors"]>[0]): void {
        bands.setColors(palette);
    }

    function destroy(): void {
        for (const off of cleanups) off();
        cleanups.length = 0;
        vScrollbar.destroy();
        resizeCover.destroy();
        bands.destroy();
        if (table) table.style.flex = "";
        el.remove();
    }

    return { el, mount, setBackdrop, setGuideColors, destroy };
}
