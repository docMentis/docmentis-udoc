import { EMPTY_SELECTION_CAPABILITIES, cssPxPerPt } from "../../geometry.js";
import type {
    ContentPadding,
    PageGap,
    PageViewsFrame,
    RgbColor,
    SelectionBox,
    SelectionState,
} from "../../geometry.js";
import type { ProjectView, TimescaleUnit } from "@docmentis/udoc-wasm";
import { subscribeSelector } from "../../framework/index.js";
import type { Store } from "../../framework/index.js";
import type { WorkerClient } from "../../worker/WorkerClient.js";
import type { ViewerClient } from "../../worker/ViewerClient.js";
import type { Action } from "../actions.js";
import type { UIState } from "../state.js";
import { projectViewOf, renderZoom, timescalePlaneOf, viewDpi } from "../state.js";
import type { I18n, MessageKey } from "../i18n/index.js";
import { DRAG_THRESHOLD, ZOOM_CLICK_STEP, createBrandingLink, placeBrandingLink } from "./Canvas.js";
import { GuideBands, scheduleText } from "./GuideBands.js";
import { ResizeCover } from "./ResizeCover.js";
import { SCROLLBAR_THICKNESS_PX, createScrollbar, thumbPlacement } from "./Scrollbar.js";
import { SelectionLayer } from "./SelectionLayer.js";

/** The plane a schedule's Gantt is, which it opens beside its table. */
const GANTT_PLANE = 1;

/** What names the pane in each view it shows in. */
const LABELS: Readonly<Partial<Record<ProjectView, MessageKey>>> = {
    task: "shell.regionGantt",
    taskUsage: "command.projectTaskUsageView",
    resourceUsage: "command.projectResourceUsageView",
    resourceHistogram: "command.projectResourceHistogramView",
};

/** A day, in milliseconds. */
const DAY = 86_400_000;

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

/** Where `frame`'s timescale counts from: the day its first cell starts on,
 *  where that stands, and how wide a day is, in document points. Null where it
 *  paints fewer than two cells. */
function timescaleOf(frame: PageViewsFrame): { day: number; x: number; dayWidth: number } | null {
    const [first, next] = (frame.guide?.type === "timescale" && frame.guide.tiers.at(-1)) || [];
    if (!first || !next) return null;
    const day = Date.parse(`${first.date}Z`) / DAY;
    const width = (next.start - first.start) / frame.scale;
    return {
        day,
        x: frame.scroll.x + first.start / frame.scale,
        dayWidth: width / (Date.parse(`${next.date}Z`) / DAY - day),
    };
}

/**
 * The pane under a timescale beside a schedule's table, its Gantt or, in a
 * usage view, the grid of its rows' work: a second viewer of the
 * engine's, on the plane of either. It shows the rows the table shows: the
 * store's vertical scroll and zoom are the canvas's, which a wheel or the
 * vertical bar here moves, and the bar is the only one, at the far right. It
 * scrolls sideways on its own, and Ctrl+wheel zooms its timescale about the
 * pointer. Going from one view to the other, it keeps its days where they are.
 * A press selects rows as a press on the table does: the table shows them, and
 * the Gantt frames their bars and marks their arrows. Under the pan tool a
 * drag moves the pane across and the rows up and down; under the zoom tool a
 * click zooms the timescale in about the point (Alt out), and a sweep fits the
 * days it spans to the pane's width. A divider between the
 * two, a column of its own, sets how wide the table is. Page Layout, which
 * shows the sheets of paper the schedule prints on, and a view that is a table
 * alone hide the pane and the divider, and the others' Normal brings them back
 * as they were.
 */
export function createGanttPane(i18n: I18n, client: WorkerClient) {
    const el = document.createElement("div");
    el.className = "udoc-ui__viewport-grid udoc-ui__gantt";
    el.setAttribute("role", "region");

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
    // The zoom tool's band, as the canvas's.
    const marquee = document.createElement("div");
    marquee.className = "udoc-ui__marquee";
    marquee.style.display = "none";
    host.append(canvas, selectionHost, marquee, track, brandingLink);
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

    // The pane's size (CSS px) as last measured, whether it shows, and the
    // plane it shows or last did.
    let width = 0;
    let height = 0;
    let shown = false;
    let plane = GANTT_PLANE;
    // Its own scroll across the timescale (document points), adopted from the
    // frames it paints, and the latest frame.
    let scrollX = 0;
    let frame: PageViewsFrame | null = null;
    // The timescale's zoom, points a day.
    let dayWidth = DEFAULT_DAY_WIDTH;
    // The day at the pane's left edge, as the reader left it: what the pane
    // goes back to where the timescale starts on another day — the other
    // view's, or a baseline's dates widen it — or was zoomed while hidden.
    let day: number | null = null;
    // Each table's width, CSS px, by its plane, as the splitter left it; the
    // table's first frame says how wide it is.
    const tableWidths = new Map<number, number>();
    // Whether the schedule's Gantt has been sent where it opens.
    let opened = false;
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
    // A press of the pan tool, where it last stood, or of the zoom tool, where
    // it fell, whether Alt zooms out, and whether it has moved past a click.
    let tool:
        | { kind: "pan"; pointerId: number; lastX: number; lastY: number }
        | { kind: "zoom"; pointerId: number; x: number; y: number; alt: boolean; moved: boolean }
        | null = null;
    // Whether the latest press in the panes was in the Gantt, where its bars
    // are already in sight: the rows it selects don't scroll the pane across.
    // One in the table, or a key, scrolls the focus row's bar into view.
    let pressedHere = false;

    /** The plane the pane shows in `state`: null where it is hidden. */
    function planeIn(state: UIState): number | null {
        return state.status === "ready" ? timescalePlaneOf(state) : null;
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

    function clampScrollX(x: number): number {
        return Math.min(Math.max(0, x), maxScrollX());
    }

    /** The day at `x`, in document points across the pane's page. */
    function dayAt(x: number): number | null {
        const from = frame && timescaleOf(frame);
        return from && from.day + (x - from.x) / from.dayWidth;
    }

    function scrollTo(x: number): void {
        const next = clampScrollX(x);
        if (next === scrollX) return;
        scrollX = next;
        day = dayAt(next);
        sendViewport();
        renderScrollbar();
    }

    /** Scroll to the day the reader left at the pane's left edge, where the
     *  latest frame paints another there. */
    function keepDay(): void {
        const from = frame && timescaleOf(frame);
        // One painted before the latest zoom shows none of the days it will.
        if (!frame || !from || Math.abs(from.dayWidth / dayWidth - 1) > 1e-6) return;
        day ??= dayAt(scrollX)!;
        const x = clampScrollX(from.x + (day - from.day) * dayWidth);
        // Within a pixel, which the engine may round the pane's width by.
        if (Math.abs(x - scrollX) * frame.scale <= 1) return;
        scrollX = x;
        sendViewport();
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
     *  engine lays the page out again and scrolls it so the date there stays
     *  there, its scroll coming back in the next frame. */
    function zoomTimescale(factor: number, x: number): void {
        const next = Math.min(MAX_DAY_WIDTH, Math.max(MIN_DAY_WIDTH, dayWidth * factor));
        if (next === dayWidth) return;
        dayWidth = next;
        if (shown && frame) {
            const across = x / frame.scale;
            const at = dayAt(scrollX + across);
            day = at === null ? null : at - across / next;
        }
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
     *  read what its projects offer to compare against, loaded with it. */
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
    }

    /** Zoom the timescale to the View tab's setting for `unit`, keeping the
     *  date at the pane's middle where it is, or hidden, at its left edge. */
    function setTimescale(unit: TimescaleUnit): void {
        zoomTimescale(TIMESCALE_ZOOMS[unit] / dayWidth, width / 2);
        // Hidden, it paints no timescale to say its unit.
        if (!shown) store?.dispatch({ type: "SET_GANTT_TIMESCALE", unit });
    }

    /** `ev`'s point, local to the pane's canvas (CSS px). */
    function local(ev: MouseEvent): { x: number; y: number } {
        const rect = host.getBoundingClientRect();
        return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    }

    /** Select the rows from the press to `to`, in the Gantt's viewer: a click,
     *  let go where it fell, lets go of the row that is the whole selection. */
    function selectRows(to: { x: number; y: number }, dragging: boolean, click = false): void {
        if (!press) return;
        client.project.selectRows({ x: press.x, y: press.y }, to, press.extend, dragging, click, viewer.index);
    }

    /** The canvas's cursor under the pointer tool: a hand to pan with, a lens
     *  to zoom with, else the arrow. */
    function applyCursor(state: UIState): void {
        const kind = state.pointerMode.kind;
        canvas.style.cursor = kind === "pan" ? "grab" : kind === "marqueeZoom" ? "zoom-in" : "";
    }

    /** Show the zoom tool's band between two points, CSS px in the pane. */
    function showMarquee(x0: number, y0: number, x1: number, y1: number): void {
        marquee.style.left = `${Math.min(x0, x1)}px`;
        marquee.style.top = `${Math.min(y0, y1)}px`;
        marquee.style.width = `${Math.abs(x1 - x0)}px`;
        marquee.style.height = `${Math.abs(y1 - y0)}px`;
        marquee.style.display = "block";
    }

    /** End a press of the zoom tool at `x`: a click zooms the timescale a step
     *  about it, and a sweep so the days it spans fill the pane, the first of
     *  them at its left edge. */
    function commitZoom(g: { x: number; alt: boolean; moved: boolean }, x: number): void {
        marquee.style.display = "none";
        if (!g.moved) {
            zoomTimescale(g.alt ? 1 / ZOOM_CLICK_STEP : ZOOM_CLICK_STEP, x);
            return;
        }
        const left = Math.min(g.x, x);
        const swept = Math.abs(x - g.x);
        if (swept < 1 || !frame) return;
        const first = dayAt(scrollX + left / frame.scale);
        zoomTimescale(width / swept, left);
        if (first !== null) day = first;
    }

    const onPressDown = (ev: PointerEvent) => {
        // The bars and the decal's link take their own presses.
        if (ev.button !== 0 || ev.target !== canvas || !store) return;
        ev.preventDefault();
        const at = local(ev);
        const mode = store.getState().pointerMode.kind;
        if (mode === "pan") {
            tool = { kind: "pan", pointerId: ev.pointerId, lastX: at.x, lastY: at.y };
            canvas.style.cursor = "grabbing";
        } else if (mode === "marqueeZoom") {
            tool = { kind: "zoom", pointerId: ev.pointerId, ...at, alt: ev.altKey, moved: false };
        } else {
            press = {
                ...at,
                pointerId: ev.pointerId,
                extend: ev.shiftKey,
                touch: ev.pointerType === "touch",
                last: null,
            };
        }
        host.setPointerCapture(ev.pointerId);
    };
    const onPressMove = (ev: PointerEvent) => {
        if (tool && ev.pointerId === tool.pointerId && store) {
            const at = local(ev);
            if (tool.kind === "pan") {
                const perPt = scale(store.getState());
                scrollTo(scrollX + (tool.lastX - at.x) / perPt);
                store.dispatch({ type: "SCROLL_BY", dx: 0, dy: (tool.lastY - at.y) / perPt });
                tool.lastX = at.x;
                tool.lastY = at.y;
            } else {
                if (Math.hypot(at.x - tool.x, at.y - tool.y) >= DRAG_THRESHOLD) tool.moved = true;
                if (tool.moved) showMarquee(tool.x, tool.y, at.x, at.y);
            }
            return;
        }
        if (!press || ev.pointerId !== press.pointerId) return;
        const at = local(ev);
        // Within the threshold it's still a click, which its release asserts.
        if (press.last === null && Math.hypot(at.x - press.x, at.y - press.y) < DRAG_THRESHOLD) return;
        press.last = at;
        if (!press.touch) selectRows(at, true);
    };
    const onPressUp = (ev: PointerEvent) => {
        if (tool && ev.pointerId === tool.pointerId) {
            if (tool.kind === "zoom") commitZoom(tool, local(ev).x);
            tool = null;
            if (store) applyCursor(store.getState());
            return;
        }
        if (!press || ev.pointerId !== press.pointerId) return;
        // A finger that moved was no tap; a press that didn't is a click.
        if (!press.touch || press.last === null) selectRows(local(ev), false, press.last === null);
        press = null;
    };
    const onPressCancel = (ev: PointerEvent) => {
        if (tool && ev.pointerId === tool.pointerId) {
            marquee.style.display = "none";
            tool = null;
            if (store) applyCursor(store.getState());
            return;
        }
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

    /** Make the table shown `next` CSS px wide, leaving each pane its
     *  narrowest. */
    function setTableWidth(next: number): void {
        if (!store) return;
        const container = el.parentElement;
        const most = container ? container.clientWidth - splitter.offsetWidth - MIN_PANE : Infinity;
        const width = Math.round(Math.max(MIN_PANE, Math.min(most, next)));
        tableWidths.set(store.getState().currentPlane, width);
        applyTableWidth();
    }

    /** Size the table shown as the splitter left it while the pane is beside
     *  it, and hand it back to its own layout otherwise. A view's first table
     *  keeps the other view's width until it has painted. */
    function applyTableWidth(): void {
        if (!table || !store) return;
        const width = shown ? tableWidths.get(store.getState().currentPlane) : undefined;
        if (shown && width === undefined && tableWidths.size > 0) return;
        table.style.flex = width === undefined ? "" : `0 0 ${width}px`;
        splitter.setAttribute("aria-valuenow", String(width ?? 0));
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

        // The view's plane, where it has one for the pane.
        const showPlane = (state: UIState) => {
            const next = planeIn(state);
            shown = next !== null;
            el.style.display = shown ? "" : "none";
            splitter.style.display = shown ? "" : "none";
            applyTableWidth();
            const view = projectViewOf(state);
            const label = view && LABELS[view];
            if (label) el.setAttribute("aria-label", i18n.t(label));
            if (next === null || next === plane) return;
            plane = next;
            frame = null;
            void viewer.goToPlane(plane);
            sendViewport();
        };
        showPlane(s.getState());
        cleanups.push(subscribeSelector(s, planeIn, () => showPlane(s.getState())));
        applyCursor(s.getState());
        cleanups.push(
            subscribeSelector(
                s,
                (state) => state.pointerMode,
                () => applyCursor(s.getState()),
            ),
        );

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
                    day = null;
                    tableWidths.clear();
                    opened = false;
                    applyTableWidth();
                    plane = planeIn(s.getState()) ?? GANTT_PLANE;
                    void viewer.goToPlane(plane);
                    // The brand decal goes in the pane's corner, clear of the
                    // bars over its right and bottom edges.
                    viewer.setBrandingInset(SCROLLBAR_THICKNESS_PX);
                    sendViewport();
                },
            ),
        );
        // A table's width, once its first frame says it: the sheets' frames
        // say their own.
        cleanups.push(
            client.onPageViews((next) => {
                if (!shown || next.plane !== s.getState().currentPlane || tableWidths.has(next.plane)) return;
                const panes = el.parentElement?.clientWidth ?? 0;
                setTableWidth(Math.min(Math.ceil(next.scrollSize.width * next.scale), panes * TABLE_SHARE));
            }),
        );

        cleanups.push(
            viewer.onPageViews((next) => {
                // One of the view it has left.
                if (next.plane !== plane) return;
                frame = next;
                if (next.fresh) scrollX = next.scroll.x;
                keepDay();
                bands.render(next.guide, null, next.scale);
                // The unit the timescale counts in below, which the View tab's
                // Timescale marks.
                if (next.guide?.type === "timescale" && store) {
                    const unit = next.guide.tiers.at(-1)?.[0]?.unit ?? null;
                    if (store.getState().ganttTimescale !== unit) store.dispatch({ type: "SET_GANTT_TIMESCALE", unit });
                }
                selection.render({ views: next.views, scale: next.scale });
                renderScrollbar();
                if (!opened && plane === GANTT_PLANE) openGantt();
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

    /** Lay the pane on `color`, the canvas's ground, as the table is. */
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

    return { el, mount, setBackdrop, setGuideColors, setTimescale, destroy };
}
