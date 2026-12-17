import { EMPTY_SELECTION_CAPABILITIES, cssPxPerPt } from "../../geometry.js";
import type {
    ContentPadding,
    PageGap,
    PageViewsFrame,
    RgbColor,
    SelectionBox,
    SelectionState,
} from "../../geometry.js";
import type { TimescaleUnit } from "@docmentis/udoc-wasm";
import { subscribeSelector } from "../../framework/index.js";
import type { Store } from "../../framework/index.js";
import type { WorkerClient } from "../../worker/WorkerClient.js";
import type { ViewerClient } from "../../worker/ViewerClient.js";
import type { Action } from "../actions.js";
import type { UIState } from "../state.js";
import { projectLayoutOf, renderZoom, viewDpi } from "../state.js";
import type { I18n } from "../i18n/index.js";
import { DRAG_THRESHOLD, createBrandingLink, placeBrandingLink } from "./Canvas.js";
import { GuideBands, scheduleText } from "./GuideBands.js";
import { ResizeCover } from "./ResizeCover.js";
import { SCROLLBAR_THICKNESS_PX, createScrollbar, thumbPlacement } from "./Scrollbar.js";
import { SelectionLayer } from "./SelectionLayer.js";

/** The plane a schedule's Gantt is: the table is the first, the Gantt the
 *  second. */
const GANTT_PLANE = 1;

/** No room around the Gantt: its rows stand where the table's do. */
const GANTT_PADDING: ContentPadding = { top: { px: 0 }, right: { px: 0 }, bottom: { px: 0 }, left: { px: 0 } };
const GANTT_GAP: PageGap = { horizontal: 0, vertical: 0 };

/** The timescale's zoom a schedule opens at, points a day — the engine's —
 *  and the least and most a Ctrl+wheel zooms it to. */
const DEFAULT_DAY_WIDTH = 20;
const MIN_DAY_WIDTH = 0.05;
const MAX_DAY_WIDTH = 960;

/** The View tab's Timescale settings, finest first: the zoom each sets,
 *  points a day, at which the timescale's lower tier counts in its unit —
 *  the engine's finest pair whose lower cells are 16 points wide at least,
 *  years alone below quarters. */
export const TIMESCALE_ZOOMS: Readonly<Record<TimescaleUnit, number>> = {
    hour: 480,
    day: DEFAULT_DAY_WIDTH,
    week: 5,
    month: 1.2,
    quarter: 0.4,
    year: 0.12,
};

/** The table's width, CSS px: at most this share of the panes at first, at
 *  least the narrowest a splitter leaves either pane. */
const TABLE_SHARE = 0.55;
const MIN_PANE = 40;
/** How far an arrow key on the splitter moves it, CSS px. */
const RESIZE_STEP = 20;
/** How far in from the pane's left edge a bar scrolled to starts, CSS px. */
const BAR_MARGIN = 32;

/** CSS px of a wheel tick that counts lines rather than pixels. */
const WHEEL_LINE_PX = 16;

/**
 * A schedule's Gantt pane, beside its table: a second viewer of the engine's,
 * on the Gantt's plane, under its timescale band. It shows the rows the
 * table shows: the store's vertical scroll and zoom are the canvas's, which
 * a wheel or the vertical bar here moves, and the bar is the only one, at
 * the far right. It scrolls sideways on its own, and Ctrl+wheel zooms its
 * timescale about the pointer. A press selects rows as a press on the table
 * does: the table shows them, and the Gantt frames their bars and marks their
 * arrows. A divider between the two, a column of its own, sets how wide the
 * table is. The print layout, which shows the sheets of paper the schedule
 * prints on, hides the pane and the divider, and Normal brings them back as
 * they were.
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
    // The selected rows, drawn as the table's are.
    const selectionHost = document.createElement("div");
    selectionHost.className = "udoc-ui__selection";
    const selection = new SelectionLayer(selectionHost);
    selection.setEditable(false);
    host.append(canvas, selectionHost, track, brandingLink);
    el.append(bandCorner, bandTop, bandLeft, layers.top, layers.left, host, layers.pane);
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
    /** Where the work opened, the x at the pane's middle and the zoom before a
     *  change that may move the timescale's start — a baseline's dates widen
     *  it — or zoom it while the pane is hidden, until the Gantt lays out
     *  again after it, when the pane goes back to the dates it showed. */
    let held: { opening: Promise<number | null>; middle: number; dayWidth: number } | null = null;
    // A press selecting rows: where it fell (CSS px in the pane), whether
    // Shift extends the run, and the point a drag last streamed. A finger's
    // selects on a tap alone.
    let press: {
        x: number;
        y: number;
        pointerId: number;
        extend: boolean;
        touch: boolean;
        last: { x: number; y: number } | null;
    } | null = null;
    // Whether the latest press in the panes was in the Gantt, where its bars
    // are already in sight: the rows it selects don't scroll the pane across.
    // One in the table, or a key, scrolls the focus row's bar into view.
    let pressedHere = false;

    /** Whether the pane shows in `state`: a schedule open in its normal layout. */
    function showsIn(state: UIState): boolean {
        return state.status === "ready" && projectLayoutOf(state) === "normal";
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
     *  engine lays the Gantt out again and scrolls it so the date there stays
     *  there, its scroll coming back in the next frame. */
    function zoomTimescale(factor: number, x: number): void {
        const next = Math.min(MAX_DAY_WIDTH, Math.max(MIN_DAY_WIDTH, dayWidth * factor));
        if (next === dayWidth) return;
        dayWidth = next;
        client.project.setDayWidth(viewer.index, next, x);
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
     *  timescale reaches back to — unless the reader scrolled it first. And
     *  read what its projects offer to compare against, loaded with it, and
     *  the columns its table can show. */
    function openGantt(): void {
        opened = true;
        const generation = store?.getState().docGeneration;
        void client.project.ganttOpening().then((x) => {
            if (x === null || store?.getState().docGeneration !== generation || scrollX !== 0) return;
            scrollTo(x);
        });
        void client.project.baselines().then((baselines) => {
            if (!store || store.getState().docGeneration !== generation) return;
            store.dispatch({ type: "SET_PROJECT_BASELINES", baselines });
        });
        void client.project.columns().then((columns) => {
            if (!store || store.getState().docGeneration !== generation) return;
            store.dispatch({ type: "SET_PROJECT_COLUMNS", columns });
        });
    }

    /** Zoom the timescale to the View tab's setting for `unit`, keeping the
     *  date at the pane's middle where it is. */
    function setTimescale(unit: TimescaleUnit): void {
        const zoom = () => zoomTimescale(TIMESCALE_ZOOMS[unit] / dayWidth, width / 2);
        if (shown) return zoom();
        keepDates(zoom);
        // Hidden, it paints no timescale to say its unit.
        store?.dispatch({ type: "SET_GANTT_TIMESCALE", unit });
    }

    /** The x at the pane's middle past its scroll, document points. */
    function halfAcross(): number {
        return frame ? width / frame.scale / 2 : 0;
    }

    /** Run `change`, which lays the Gantt out again and may move its
     *  timescale's start, keeping the dates the pane shows where they are —
     *  hidden, those it showed before the first change made since. */
    function keepDates(change: () => void): void {
        if (opened && (shown || held === null)) {
            held = { opening: client.project.ganttOpening(), middle: scrollX + halfAcross(), dayWidth };
        }
        change();
    }

    /** Scroll back to the dates `before` was showing, as far from where the
     *  work opens, once the Gantt has laid out again; a frame before that
     *  leaves it to the next. */
    function restoreDates(before: NonNullable<typeof held>): void {
        const generation = store?.getState().docGeneration;
        void Promise.all([before.opening, client.project.ganttOpening()]).then(([from, to]) => {
            if (to === null || held !== before) return;
            held = null;
            if (from === null || store?.getState().docGeneration !== generation) return;
            scrollTo(to + (before.middle - from) * (dayWidth / before.dayWidth) - halfAcross());
        });
    }

    /** `ev`'s point, local to the pane's canvas (CSS px). */
    function local(ev: MouseEvent): { x: number; y: number } {
        const rect = host.getBoundingClientRect();
        return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    }

    /** Select the rows from the press to `to`, in the Gantt's viewer. */
    function selectRows(to: { x: number; y: number }, dragging: boolean): void {
        if (!press) return;
        client.project.selectRows({ x: press.x, y: press.y }, to, press.extend, dragging, viewer.index);
    }

    const onPressDown = (ev: PointerEvent) => {
        // The bars and the decal's link take their own presses.
        if (ev.button !== 0 || ev.target !== canvas) return;
        ev.preventDefault();
        const at = local(ev);
        press = { ...at, pointerId: ev.pointerId, extend: ev.shiftKey, touch: ev.pointerType === "touch", last: null };
        host.setPointerCapture(ev.pointerId);
    };
    const onPressMove = (ev: PointerEvent) => {
        if (!press || ev.pointerId !== press.pointerId) return;
        const at = local(ev);
        if (press.touch) {
            if (Math.hypot(at.x - press.x, at.y - press.y) >= DRAG_THRESHOLD) press.last = at;
            return;
        }
        press.last = at;
        selectRows(at, true);
    };
    const onPressUp = (ev: PointerEvent) => {
        if (!press || ev.pointerId !== press.pointerId) return;
        // A finger that moved was no tap.
        if (!press.touch || press.last === null) selectRows(local(ev), false);
        press = null;
    };
    const onPressCancel = (ev: PointerEvent) => {
        if (!press || ev.pointerId !== press.pointerId) return;
        // A drag streamed as it went; a cancel ends it where it last stood.
        if (!press.touch && press.last) selectRows(press.last, false);
        press = null;
    };

    /** Scroll across to `bar`, the focus row's, where none of it shows: its
     *  start a little in from the pane's left edge. */
    function revealBar(bar: SelectionBox | null | undefined): void {
        if (!bar || !frame) return;
        const { x0, x1 } = bar.rect;
        if (x1 >= scrollX && x0 <= scrollX + width / frame.scale) return;
        scrollTo(x0 - BAR_MARGIN / frame.scale);
    }

    /** Adopt the selection as the pane's viewer projects it, scrolling across
     *  to the focus row's bar where the table or a key moved it. */
    function adoptSelection(state: SelectionState): void {
        const own = state.viewers.find((entry) => entry.viewer === viewer.index);
        if (state.localChanged && !state.dragging && !pressedHere) revealBar(own?.geometry.focus);
        selection.setState({
            local: own?.geometry ?? { objects: [], annotations: [], cells: [], text: [], caret: null, headers: null },
            peers: own?.peers ?? [],
            capabilities: EMPTY_SELECTION_CAPABILITIES,
            properties: null,
            slideSections: [],
            viewers: [],
            cellEntries: 0,
            selection: state.selection,
            dragging: state.dragging,
            localChanged: state.localChanged,
        });
    }

    /** Make the table `next` CSS px wide, leaving each pane its narrowest. */
    function setTableWidth(next: number): void {
        const container = el.parentElement;
        const most = container ? container.clientWidth - splitter.offsetWidth - MIN_PANE : Infinity;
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
        splitter.classList.add("udoc-ui__gantt-splitter--active");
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
            splitter.classList.remove("udoc-ui__gantt-splitter--active");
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
        // The divider is a column of its own, between the table and the pane.
        container.append(splitter, el);
        vScrollbar.mount(host, s);

        listen(host, "wheel", onWheel, { passive: false });
        listen(container, "pointerdown", (ev) => (pressedHere = el.contains(ev.target as Node)), { capture: true });
        listen(container, "keydown", () => (pressedHere = false), { capture: true });
        listen(host, "pointerdown", onPressDown);
        listen(host, "pointermove", onPressMove);
        listen(host, "pointerup", onPressUp);
        listen(host, "pointercancel", onPressCancel);
        listen(thumb, "pointerdown", onThumbDown);
        listen(track, "pointerdown", onTrackDown);
        listen(splitter, "pointerdown", onSplitterDown);
        listen(splitter, "keydown", onSplitterKey);

        const applyShown = (state: UIState) => {
            shown = showsIn(state);
            el.style.display = shown ? "" : "none";
            splitter.style.display = shown ? "" : "none";
            applyTableWidth();
        };
        applyShown(s.getState());
        cleanups.push(subscribeSelector(s, showsIn, () => applyShown(s.getState())));

        const measure = () => {
            // Hidden, it keeps the size it comes back at.
            if (shown) ({ width, height } = host.getBoundingClientRect());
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
                (state) => (state.status === "ready" && state.docType === "project" ? state.docGeneration : null),
                (generation) => {
                    if (generation === null) return;
                    scrollX = 0;
                    frame = null;
                    dayWidth = DEFAULT_DAY_WIDTH;
                    tableWidth = null;
                    opened = false;
                    held = null;
                    applyTableWidth();
                    void viewer.goToPlane(GANTT_PLANE);
                    // The brand decal goes in the Gantt's corner, clear of the
                    // bars over the pane's right and bottom edges.
                    viewer.setBrandingInset(SCROLLBAR_THICKNESS_PX);
                    sendViewport();
                },
            ),
        );
        // The table's width, once its first frame says it: the sheets' frames
        // say their own.
        cleanups.push(
            client.onPageViews((next) => {
                if (tableWidth !== null || next.plane !== 0 || !showsIn(s.getState())) return;
                const panes = el.parentElement?.clientWidth ?? 0;
                setTableWidth(Math.min(Math.ceil(next.scrollSize.width * next.scale), panes * TABLE_SHARE));
            }),
        );

        cleanups.push(
            viewer.onPageViews((next) => {
                frame = next;
                if (next.fresh) scrollX = next.scroll.x;
                bands.render(next.guide, null, next.scale);
                // The unit the timescale counts in below, which the View tab's
                // Timescale marks.
                if (next.guide?.type === "timescale" && store) {
                    const unit = next.guide.tiers.at(-1)?.[0]?.unit ?? null;
                    if (store.getState().ganttTimescale !== unit) store.dispatch({ type: "SET_GANTT_TIMESCALE", unit });
                }
                selection.render({ views: next.views, scale: next.scale });
                renderScrollbar();
                if (!opened && next.plane === GANTT_PLANE) openGantt();
                if (held && next.plane === GANTT_PLANE) restoreDates(held);
            }),
        );
        cleanups.push(viewer.onBrandingRect((rect) => placeBrandingLink(brandingLink, rect)));
        cleanups.push(client.onSelection(adoptSelection));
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
        splitter.remove();
        el.remove();
    }

    return { el, mount, setBackdrop, setGuideColors, keepDates, setTimescale, destroy };
}
