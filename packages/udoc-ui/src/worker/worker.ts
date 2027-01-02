// The render worker. It loads the WASM and hands a `WasmSession` the
// transferred OffscreenCanvas — from then on Rust owns the whole render path
// (canvas, dirty-rect compositor, scroll-blit, rasterization). The worker is a
// thin pump: it forwards resize/scroll/zoom and ticks render_frame() on rAF.
//
// A library, not an entry: each product's own worker entry calls
// `serveEngine` with the request handlers it adds to these, and bundles the
// two together, so a product's worker carries only the requests its UI sends.
//
// The DOM lib (not WebWorker) is loaded for this package, so the worker global
// is typed locally rather than pulling in conflicting WebWorker globals. Every
// API the worker actually touches lives in the DOM lib.

import { NoOpPerformanceCounter, PerformanceCounter } from "../performance/index.js";
import type { IPerformanceCounter, PerfEvent } from "../performance/index.js";
import { EMPTY_SELECTION_CAPABILITIES, cssPxPerPt, selectionEditKind } from "../geometry.js";
import type {
    DocumentLayout,
    Fit,
    Peer,
    PageRect,
    PeerPointer,
    PlaneInfo,
    Rect,
    ScrollMode,
    SelectionGeometry,
    Size,
    Viewport,
} from "../geometry.js";
import { createCanvasText } from "../fonts/canvas-text.js";
import { createFontPump } from "../fonts/pump.js";
import { defaultDpiForDocType, defaultFitForDocType, defaultScrollModeForDocType } from "./protocol.js";
import type {
    AnchorShift,
    BindingEntry,
    CallToolReply,
    ExtensionRequest,
    FormWidget,
    HistoryOp,
    ListedRevisionGroup,
    MediaFile,
    OfficeComment,
    PageAnnotations,
    PageComments,
    PrintSetup,
    ResizeAck,
    SelectedAnnotations,
    SelectionReport,
    SlideSectionRun,
    SlideShowPosition,
    ThumbnailFocusRequest,
    ViewerSelection,
    ThumbnailResult,
    WorkerOutbound,
    WorkerRequest,
    WorkerRequestEnvelope,
} from "./protocol.js";
import initEngine, {
    createFontFetchMemory,
    fetchFontBinaries,
    guessCsvDelimiter,
    startSession,
    validateWatermarks,
} from "@docmentis/udoc-wasm";
import type {
    Automation,
    BindingReport,
    CanvasText,
    FontLocation,
    GoogleFontFamily,
    PageImage,
    SlideBindingRange,
    PresentationPlaneKind,
    ProjectPrintSetup,
    RevisionDisplay,
    SheetState,
    SlideMasterSummary,
    SlideShowInput,
    SlideShowStatus,
    UrlFont,
    WasmSession,
} from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";
import { addFormatWasmFor, formatWasmUrl } from "@docmentis/udoc-wasm/format-wasm";
import type { FormatWasmLocation } from "@docmentis/udoc-wasm/format-wasm";
import { callTool, listTools, ToolError } from "@docmentis/udoc-tools";
import type { AcroForm, UDocCommand, UDocOutcome } from "@docmentis/udoc-wasm";
import { createLanes } from "./lanes.js";
import type { Job, Task } from "./lanes.js";
import { Selection } from "./selection.js";
import { slideSectionRuns } from "./slide-sections.js";
import { taggedSelectionEdit } from "./selection-edit-wire.js";
import { slideNumber } from "../slide-number.js";

interface WorkerScope {
    onmessage: ((ev: MessageEvent<EngineRequestEnvelope>) => void) | null;
    postMessage(message: WorkerOutbound, transfer?: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;

// Where the office-compatible fonts are, beside the binary `init` loaded —
// null until it has.
let fonts: FontLocation | null = null;
// The URL of the countries a region map draws where its file carries no
// geography, beside that binary too, as `init` gave it.
let geography: string | undefined;
// Where the format wasms are, beside that binary too, as `init` gave it: each
// loaded the first time a document opens or saves in a format the main wasm
// leaves out, or opens with a file in one embedded in it.
let formatWasms: FormatWasmLocation = {};
// The Google font families offered to every session, where the host's
// `googleFontFamilies` replaced the catalog `startSession` offers (`[]` with Google
// Fonts off); `undefined` keeps that catalog.
let googleFontFamilies: GoogleFontFamily[] | undefined;
// Where css2 is asked for a Google family's faces, as `init` gave it;
// `undefined` is Google's own.
let googleFontEndpoint: string | undefined;
// The browser's text stack, measuring and drawing a family nothing serves
// from the viewer's own installed copy — when `init` turned canvas fonts on
// and this browser can; `null` otherwise. Given to every session started.
let canvasText: CanvasText | null = null;
// The host's own fonts (`registerFonts`), offered to every session
// started after they were registered.
const hostLocalFonts: Uint8Array[] = [];
const hostUrlFonts: UrlFont[] = [];
let session: WasmSession | null = null;
/** The session's own viewer — the one it is built with, which every viewer
 *  verb names first. The host adds others beside it (`addViewer`). */
const VIEWER = 0;

/**
 * What the worker holds for one of the session's viewers: the canvas it paints
 * into and the view last pushed to Rust for it.
 */
interface ViewerHost {
    // The transferred canvas, held for the life of the worker. A canvas can
    // only be transferred once, so the main thread hands it over at mount and
    // every session after that is attached to this same one.
    canvas: OffscreenCanvas | null;
    // Last view pushed to Rust, so we only call resize() / set_view() on real
    // changes (the main thread sends a full Viewport each time).
    width: number;
    height: number;
    dpr: number;
    scrollX: number;
    scrollY: number;
    zoom: number;
    // How far, in document points, the engine has moved the view on each axis
    // — a running total. A page composed above the one in view (after a jump
    // past pages not composed yet) moves it, and the engine moves the view
    // with it; a relayout re-centres or re-clamps it; a go-to or a zoom the
    // client asked for moves it to where only the engine can place it. Each
    // report carries the total, and a viewport the client sends carries the
    // total of the report its scroll was read from, so `applyViewport` adds
    // the moves the client hadn't seen: its scroll was meant for the view
    // before them.
    anchorShift: AnchorShift;
    // A resize that hasn't been acked yet. Set when `applyViewport` resizes the
    // backing store; cleared (and posted) once the next frame has run, so the
    // main thread only grows the canvas's CSS box after the pixels behind it
    // are fresh.
    resizeAck: { width: number; height: number } | null;
    // The canvas's size (device px) at the resize ack last posted — the size
    // of the frame the page shows; `null` before the first.
    shownBacking: { width: number; height: number } | null;
    // Sequence number of the latest viewport message consumed (0 before any),
    // echoed in each pageViews report so the client can tell which frames
    // reflect its newest viewport.
    viewportSeq: number;
    // Seq last echoed in a pageViews frame — see the emit rule in `renderFrame`.
    emittedSeq: number;
}

/** A viewer painting into `canvas`, with no view pushed to Rust yet. */
function viewerHost(canvas: OffscreenCanvas | null): ViewerHost {
    return {
        canvas,
        width: Number.NaN,
        height: Number.NaN,
        dpr: Number.NaN,
        scrollX: Number.NaN,
        scrollY: Number.NaN,
        zoom: Number.NaN,
        anchorShift: { x: 0, y: 0 },
        resizeAck: null,
        shownBacking: null,
        viewportSeq: 0,
        emittedSeq: -1,
    };
}

/** The session's viewers, by index: its own, then each the host added. */
const viewers: ViewerHost[] = [viewerHost(null)];
/** Whether the host asked for formatting marks, which a viewer added later
 *  takes too. */
let formattingMarks = false;
/** How a schedule prints, which the host sets as each document opens. */
let printSetup: ProjectPrintSetup = { paper: "letter", timescale: "fitted" };

/**
 * Whether viewer `v` paints: the session's own always — a frame with no
 * document still acks a resize — and an added one only while the host shows it,
 * at a size of its own. A hidden pane sends an empty viewport and costs nothing.
 */
function painting(v: number): boolean {
    const host = viewers[v]!;
    return v === VIEWER || (host.canvas !== null && host.width > 0 && host.height > 0);
}

// Host presentation state that has to outlive a session.
//
// A session is now one document long, so everything the shell pushed before
// this document existed — and everything it pushes while one is open — has to
// be replayed into the next session. Recorded by message type and the viewer it
// names (latest wins) and replayed through this same handler, so a new sticky
// setting needs no second implementation here and cannot silently stop
// surviving an open.
const STICKY_REQUESTS: ReadonlySet<string> = new Set<WorkerRequest["type"]>([
    "setBackdrop",
    "setPageBorder",
    "setBrandingInset",
    "setSpacing",
    "setScrollbarSize",
    "setPageWidth",
    "setFit",
    "setDefaultFit",
    "setDpi",
    "setScrollMode",
    "setLayoutMode",
    "setPageRotation",
    "setFormattingMarks",
    "setUserInfo",
]);
const sticky = new Map<string, EngineRequestEnvelope>();

/** What `request` is recorded under in {@link sticky}: its type, and the viewer it names past the session's own. */
function stickyKey(request: EngineRequestEnvelope): string {
    const viewer = "viewer" in request ? request.viewer : undefined;
    return typeof viewer === "number" && viewer !== VIEWER ? `${request.type}:${viewer}` : request.type;
}

// Repaint timing. A real counter only while `setPerf` has it on; otherwise a
// no-op so the hot path stays branchless. The summary is posted to the main
// thread roughly once per second, then the window is reset.
let perf: IPerformanceCounter = new NoOpPerformanceCounter();
let perfReportAt = 0;
const PERF_REPORT_INTERVAL_MS = 1000;
// The report armed for when the current window is due, if any.
let perfReportTimer: ReturnType<typeof setTimeout> | null = null;
let rafId: number | null = null;

// The screen's CSS px per physical inch (`setDpi`), which the engine's scale
// is measured against — `null` for each doc type's default.
let dpi: number | null = null;

// Set on `open`, cleared on the first `setSpacing`: holds the opening paint
// until the host has applied this document's spacing. The padding is
// doc-type-specific and only known after `open`, so any frame that paints first
// (a `setFit` / `setViewport` arriving before `setSpacing`) would show the wrong
// padding, then flash to the correct one. Gating every `scheduleFrame` — not
// just the open handler's — guarantees the first painted frame is already
// correctly padded regardless of message order.
let awaitingSpacing = false;

// The fit every document opens with in place of its doc type's default — the
// host's, from `setDefaultFit`. `null` keeps the doc type's.
let defaultFit: Fit | null = null;
// The explicit zoom a document opens at while that fit is `none` — the host's,
// from `setDefaultZoom`.
let defaultZoom = 1;
// The scroll mode every document opens in in place of its doc type's default —
// the host's, from `setDefaultScrollMode`. `null` keeps the doc type's.
let defaultScrollMode: ScrollMode | null = null;
// What a word document's tracked changes show, the host's or the Review tab's,
// from `setRevisionDisplay`. `null` leaves each document to what it asks for (see
// `openingRevisionDisplay`).
let chosenRevisionDisplay: RevisionDisplay | null = null;

// Set if `render_frame` ever throws: the wasm session is then poisoned (an
// export that unwound on a JS throw leaked its `WasmRefCell` borrow, so every
// later frame would throw "recursive use of an object detected"). We stop
// ticking rAF instead of spinning a per-frame error loop; cleared on the next
// `attach`/`open` (a fresh session).
let renderPoisoned = false;

// The slide show playing, if one is — a deck's show, or a preview of one slide
// over the view — and its next frame: it draws on a canvas of its own, frame by
// frame as its status asks, apart from the viewers' frames.
let slideShow: "show" | "preview" | null = null;
let slideShowRafId: number | null = null;
let slideShowTimer: ReturnType<typeof setTimeout> | null = null;
// Set while a show starting waits for the fonts on order, its own token, and no
// frame is drawn; `null` once it plays.
let slideShowHold: object | null = null;
// Where the show was when the host was last told, so it is told only of a move.
let slideShowReported: SlideShowPosition | null = null;
// The show's new size, taken in by the frame drawn at it: a canvas resized
// apart from its frame would show cleared until the frame after.
let slideShowResize: Extract<SlideShowInput, { resize: unknown }> | null = null;
// The show's canvas and its size, device pixels, and a presenter view's copy
// of its slide, if one watches it: each frame's slide is copied onto it.
let slideShowSurface: { canvas: OffscreenCanvas; width: number; height: number } | null = null;
let slideShowMirror: { canvas: OffscreenCanvas; context: OffscreenCanvasRenderingContext2D; slide: Size } | null = null;

/**
 * A show of a document the engine's slide show doesn't play — a PDF's — which
 * the worker plays itself on the show's canvas: its pages a page at a time,
 * each centred on black, as large as fits, rasterized as a thumbnail is; and
 * past the last, black, as a deck's show ends. Its pages play nothing, so it
 * draws a frame only as an input moves it.
 */
interface PageShow {
    context: OffscreenCanvasRenderingContext2D;
    /** The page it shows, by its index, and how many the document has. */
    page: number;
    count: number;
    /** Whether it has gone past its last page, onto the black that ends it. */
    ended: boolean;
    /** Where it last drew a page on its canvas, device pixels: what a
     *  presenter view copies. */
    drawn: Rect | null;
}

// The page show playing, while the slide show playing is one.
let pageShow: PageShow | null = null;

/** The plane a page show's pages are on: a single-plane document's one. */
const PAGE_SHOW_PLANE = 0;

/** How long ahead of a frame due later its animation frame is asked for, ms. */
const SLIDE_SHOW_FRAME_AHEAD = 20;

/** How long a show starting waits at most for the fonts on order, ms. */
const SLIDE_SHOW_FONTS_WAIT = 1000;

/**
 * Draw the first frame of the show just started once the fonts on order have
 * landed — its first slide's among them, put on order as starting it composed
 * the slide — so the slide doesn't change as they do. One slower than
 * {@link SLIDE_SHOW_FONTS_WAIT} lands in the show as it plays.
 */
function playSlideShowInItsFonts(): void {
    const hold = {};
    slideShowHold = hold;
    const play = (): void => {
        if (slideShowHold !== hold) return;
        slideShowHold = null;
        scheduleSlideShowFrame(0);
    };
    void fetchFontOrders.settled().then(play);
    setTimeout(play, SLIDE_SHOW_FONTS_WAIT);
}

/**
 * Draw the slide show's next frame at `nextFrame` (ms, the worker's clock): on
 * the next animation frame for a moment due, after a wait for a later one — a
 * slide that moves on of itself — and none while the show waits for input, or
 * for its fonts.
 */
function scheduleSlideShowFrame(nextFrame: number | null): void {
    cancelSlideShowFrame();
    if (nextFrame === null || slideShowHold) return;
    const wait = nextFrame - performance.now() - SLIDE_SHOW_FRAME_AHEAD;
    if (wait > 0) {
        slideShowTimer = setTimeout(() => {
            slideShowTimer = null;
            slideShowRafId = requestAnimationFrame(drawSlideShowFrame);
        }, wait);
        return;
    }
    slideShowRafId = requestAnimationFrame(drawSlideShowFrame);
}

function cancelSlideShowFrame(): void {
    if (slideShowRafId !== null) cancelAnimationFrame(slideShowRafId);
    if (slideShowTimer !== null) clearTimeout(slideShowTimer);
    slideShowRafId = slideShowTimer = null;
}

/** Draw the slide show's frame at `now`, and ask for the next as it says. */
function drawSlideShowFrame(now: number): void {
    slideShowRafId = null;
    if (!session || slideShow === null) return;
    let status: SlideShowStatus;
    try {
        if (slideShowResize) {
            const { width, height } = slideShowResize.resize;
            if (pageShow) Object.assign(pageShow.context.canvas, { width, height });
            else session.slideShowInput(slideShowResize);
            if (slideShowSurface) Object.assign(slideShowSurface, { width, height });
        }
        slideShowResize = null;
        status = pageShow ? drawPageShow(session, pageShow) : session.renderSlideShowFrame(now);
        mirrorSlideShow();
    } catch {
        endSlideShowPlaying();
        return;
    }
    // A preview that waits for nothing has nothing more to play.
    if (slideShow === "preview" && (status.ended || status.nextFrame === null)) {
        endSlideShowPlaying();
        return;
    }
    reportSlideShow(status);
    scheduleSlideShowFrame(status.nextFrame);
}

/**
 * Copy the slide the show has just drawn onto the presenter view's canvas, if
 * one watches it: the slide's own rectangle of the show's surface — where the
 * show stands it, centred, as large as fits — onto the whole of the copy,
 * which has the slide's proportions. A page show's page is copied from where
 * it drew it, centred on the copy as large as fits: a PDF's pages may not all
 * have the proportions of its first, which the copy has.
 */
function mirrorSlideShow(): void {
    const surface = slideShowSurface;
    const mirror = slideShowMirror;
    if (!surface || !mirror) return;
    const { canvas, context } = mirror;
    if (pageShow) {
        const from = pageShow.drawn;
        if (!from) return;
        const to = centred(from, canvas);
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(surface.canvas, from.x, from.y, from.width, from.height, to.x, to.y, to.width, to.height);
        return;
    }
    const from = centred(mirror.slide, surface);
    context.drawImage(surface.canvas, from.x, from.y, from.width, from.height, 0, 0, canvas.width, canvas.height);
}

/** `size` centred on `box`, as large as fits. */
function centred(size: Size, box: Size): Rect {
    const scale = Math.min(box.width / size.width, box.height / size.height);
    const [width, height] = [size.width * scale, size.height * scale];
    return { x: (box.width - width) / 2, y: (box.height - height) / 2, width, height };
}

/** Tell the host where the show playing is, if it has moved. */
function reportSlideShow({ slide, step, ended }: SlideShowStatus): void {
    if (slideShow !== "show") return;
    const last = slideShowReported;
    if (last && last.slide === slide && last.step === step && last.ended === ended) return;
    slideShowReported = { slide, step, ended };
    scope.postMessage({ type: "slideShowStatus", slide, step, ended });
}

/** End the slide show or preview playing, and tell the host its canvas can
 *  come down. */
function endSlideShowPlaying(): void {
    stopSlideShow();
    scope.postMessage({ type: "slideShowEnded" });
}

/** Stop the slide show or preview, if one plays, without a word to the host. */
function stopSlideShow(): void {
    cancelSlideShowFrame();
    slideShowHold = null;
    slideShow = null;
    pageShow = null;
    slideShowReported = null;
    slideShowResize = null;
    slideShowSurface = slideShowMirror = null;
    session?.endSlideShow();
}

/**
 * A page show of `s` from page `page` on `canvas`, `width × height` device
 * pixels.
 *
 * @throws if `page` is past the document's last page, or `canvas` draws no 2D.
 */
function startPageShow(s: WasmSession, page: number, canvas: OffscreenCanvas, width: number, height: number): PageShow {
    const count = s.pageCount(VIEWER) ?? 0;
    if (page >= count) throw new Error(`engine worker: no page ${page} to show`);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("engine worker: the show's canvas draws no 2D");
    Object.assign(canvas, { width, height });
    return { context, page, count, ended: false, drawn: null };
}

/**
 * Take `input` into the page show, as a deck's show takes it: a click or the
 * next steps on, past the last page onto black; the previous steps back, from
 * the black onto the last page; and a page number goes there. Returns where
 * it is now, asking for a frame at once. A resize is its frame's.
 */
function stepPageShow(show: PageShow, input: SlideShowInput): SlideShowStatus {
    if (input === "previous") {
        if (show.ended) show.ended = false;
        else show.page = Math.max(0, show.page - 1);
    } else if (input === "next" || "click" in input) {
        if (show.page + 1 < show.count) show.page += 1;
        else show.ended = true;
    } else if ("goToSlide" in input) {
        show.page = input.goToSlide;
        show.ended = false;
    }
    return { slide: show.page, step: 0, nextFrame: 0, ended: show.ended };
}

/** Draw the page show's page on its canvas, centred on black, as large as
 *  fits — black alone past its last page — and return where it is. */
function drawPageShow(s: WasmSession, show: PageShow): SlideShowStatus {
    const { context } = show;
    const { width, height } = context.canvas;
    context.fillStyle = "#000";
    context.fillRect(0, 0, width, height);
    if (!show.ended) {
        const size = s.pageDisplaySize(PAGE_SHOW_PLANE, show.page);
        const scale = Math.min(width / size.width, height / size.height);
        // For the audience: the ephemeral annotations left out, as a print
        // leaves them.
        const raster = rasterPage(s, PAGE_SHOW_PLANE, show.page, scale, false);
        const x = Math.round((width - raster.width) / 2);
        const y = Math.round((height - raster.height) / 2);
        const rgba = new Uint8ClampedArray(raster.rgba);
        overPaper(rgba);
        context.putImageData(new ImageData(rgba, raster.width, raster.height), x, y);
        show.drawn = { x, y, width: raster.width, height: raster.height };
    }
    return { slide: show.page, step: 0, nextFrame: null, ended: show.ended };
}

/**
 * Lay `rgba`, a page's premultiplied pixels, over white paper, in place: a
 * PDF's raster is clear wherever the page paints nothing, which a canvas would
 * show through. Opaque, the pixels are what `ImageData` reads them as.
 */
function overPaper(rgba: Uint8ClampedArray): void {
    for (let i = 0; i < rgba.length; i += 4) {
        const clear = 255 - rgba[i + 3]!;
        if (clear === 0) continue;
        rgba[i] = rgba[i]! + clear;
        rgba[i + 1] = rgba[i + 1]! + clear;
        rgba[i + 2] = rgba[i + 2]! + clear;
        rgba[i + 3] = 255;
    }
}

/**
 * `raster`, a page's premultiplied pixels divided back out, in place, as
 * `ImageData` reads them: a PDF's raster is clear wherever the page paints
 * nothing, so what is translucent there would read too dark.
 */
function straightened(raster: ThumbnailResult): ThumbnailResult {
    const rgba = new Uint8ClampedArray(raster.rgba);
    for (let i = 0; i < rgba.length; i += 4) {
        const alpha = rgba[i + 3]!;
        if (alpha === 0 || alpha === 255) continue;
        rgba[i] = (rgba[i]! * 255) / alpha;
        rgba[i + 1] = (rgba[i + 1]! * 255) / alpha;
        rgba[i + 2] = (rgba[i + 2]! * 255) / alpha;
    }
    return raster;
}

/**
 * Schedule a paint on the next animation frame, coalescing multiple viewport
 * messages into one render. `render_frame` clears the whole dirty rect, so a
 * single frame always drains it — no need to reschedule.
 */
function scheduleFrame(): void {
    if (rafId !== null || !session || awaitingSpacing || renderPoisoned) return;
    rafId = requestAnimationFrame(() => {
        rafId = null;
        // Re-check at fire time, not just at schedule time: a frame scheduled
        // before `open` (e.g. the mount-time `setSpacing` painting an empty
        // session) can fire *after* open has set `awaitingSpacing` and
        // reconciled the new document at its provisional spacing — painting it
        // at the wrong gap/padding for one frame before the host's post-open
        // `setSpacing` lands. Holding here keeps the gate honest; that
        // `setSpacing` reschedules the paint.
        if (!awaitingSpacing) renderFrame();
        // Painted or held, the frame is no longer pending: background work,
        // which waits for it, may run.
        lanes.framed();
    });
}

/** Paint one frame in every viewer that paints. */
function renderFrame(): void {
    if (!session || renderPoisoned) return;
    for (let v = 0; v < viewers.length; v++) {
        if (painting(v)) renderViewerFrame(session, v);
        if (renderPoisoned) return;
    }
}

/** Paint one frame in viewer `v`, timing the session's own viewer's repaint and periodically reporting a summary. */
function renderViewerFrame(s: WasmSession, v: number): void {
    const host = viewers[v]!;
    // The frame's reconcile composes what the view needs, and a page composed
    // above the one in view moves the view with it.
    const viewBefore = s.viewState(v);
    let painted: boolean;
    try {
        if (!perf.enabled || v !== VIEWER) {
            painted = s.renderFrame(v);
        } else {
            const start = performance.now();
            painted = s.renderFrame(v);
            const now = performance.now();
            // Only count frames that actually painted — idle no-op frames are ~0ms
            // and would skew the average toward zero.
            if (painted) {
                perf.record("repaint", now - start);
                // Pull the engine's in-frame phase split (reconcile / record /
                // rasterize / composite) so the HUD shows where the time went.
                const t = s.frameTimings(VIEWER);
                perf.record("reconcile", t.reconcile);
                perf.record("record", t.record);
                perf.record("rasterize", t.rasterize);
                perf.record("composite", t.composite);
            }
            reportPerf();
        }
    } catch (err) {
        // A throw out of `render_frame` means a wasm export unwound on a JS
        // exception and leaked its `WasmRefCell` borrow: the session is now
        // poisoned and every later frame would throw "recursive use of an
        // object detected". Report it once and stop the rAF pump — there's no
        // recovery short of a fresh session (re-attach/open) — rather than
        // spinning an exception every frame.
        renderPoisoned = true;
        scope.postMessage({
            type: "renderError",
            message: err instanceof Error ? err.message : String(err),
        });
        return;
    }
    followView(s, v, viewBefore);
    // Before its views, which a host waiting for the plane to show waits for.
    if (v === VIEWER && painted && layoutAfterPaint) {
        layoutAfterPaint = false;
        scope.postMessage({ type: "composed", layout: layoutOf(s) });
    }
    if (painted || host.viewportSeq !== host.emittedSeq) emitPageViews(s, v, true);
    if (v === VIEWER && painted && backgroundAfterPaint) {
        backgroundAfterPaint = false;
        startBackground(s);
    } else if (v === VIEWER && painted) {
        // A grid composes ahead around its view, which this frame may have moved.
        composeAroundView(s);
    }
    // A plane switched to, or a document opened, composes in its first frame,
    // which places the selection it was shown with: a sheet's active cell. A
    // re-shape against fonts that landed places it again.
    // Posted whether or not it moved: an open's first paint waits on the
    // host's spacing, so this lands after the host has taken the document up,
    // which clears what it knew of the last one's selection.
    if (v === VIEWER && painted && selectionAfterPaint) {
        selectionAfterPaint = false;
        emitSelection(false);
    }
    // An added viewer's frame can compose the page its selection lies on —
    // the notes a press just wrote — so the selection it projects is posted
    // again once it has moved.
    if (v !== VIEWER && painted) emitMovedViewerSelection(s, v);
    // Ack any pending resize the frame's views didn't carry, now that the
    // backing store has been repainted at the new size — this is the main
    // thread's cue to commit the CSS size without scaling stale pixels. Fired
    // even on a no-op frame (e.g. no document open): there are no painted
    // pixels to stretch, and the canvas still needs to track the container.
    flushResizeAck(s, v);
}

/**
 * Post the perf summary and start the next window, once the current window has
 * run its length — or, before then, arm a report for when it will have: a
 * background step can be the last thing to happen for a while, and its time is
 * still worth seeing.
 */
function reportPerf(): void {
    const now = performance.now();
    const due = perfReportAt + PERF_REPORT_INTERVAL_MS - now;
    if (due > 0) {
        if (perfReportTimer === null) {
            perfReportTimer = setTimeout(() => {
                perfReportTimer = null;
                if (perf.enabled) reportPerf();
            }, due);
        }
        return;
    }
    scope.postMessage({ type: "perf", summary: perf.getSummary() });
    perf.reset();
    perfReportAt = now;
}

/**
 * A copy of viewer `v`'s frame for the resize ack it posts, where the frame
 * changes the canvas's size from the one the page shows — see
 * {@link ResizeAck.frame}. `null` where it keeps it (a document opened), and
 * for the first, before which the page shows nothing.
 */
function resizedFrame(v: number): ImageBitmap | null {
    const host = viewers[v]!;
    const canvas = host.canvas;
    if (!canvas) return null;
    const shown = host.shownBacking;
    host.shownBacking = { width: canvas.width, height: canvas.height };
    if (!shown || (shown.width === canvas.width && shown.height === canvas.height)) return null;
    if (canvas.width === 0 || canvas.height === 0) return null;
    const copy = new OffscreenCanvas(canvas.width, canvas.height);
    const ctx = copy.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(canvas, 0, 0);
    return copy.transferToImageBitmap();
}

/** Post viewer `v`'s pending resize ack (if any) so the main thread commits the CSS size. */
function flushResizeAck(s: WasmSession, v: number): void {
    const host = viewers[v]!;
    const ack = host.resizeAck;
    if (!ack) return;
    const frame = resizedFrame(v);
    scope.postMessage(
        { type: "resized", viewer: v, width: ack.width, height: ack.height, frame },
        frame ? [frame] : [],
    );
    host.resizeAck = null;
    // The brand decal is screen-fixed, so its CSS rect changes only with the
    // viewport — re-post it on the same beat as the resize ack so the host can
    // reposition the attribution click target over the freshly-placed mark.
    emitBrandingRects(s);
}

/** Each viewer's brand decal rect as last posted, JSON — so a rect is posted
 *  only as it changes. */
const postedBrandingRects = new Map<number, string>();

/**
 * Stream each viewer's brand decal CSS-px rect so the main thread can place
 * the attribution link over it. `null` where the viewer carries no decal, or
 * no viewport is known yet (the host hides the link there). The mark is
 * screen-fixed, and goes on one viewer — a schedule's Gantt, else the first —
 * so a viewer's rect changes only with a viewport, an inset, a plane or the
 * document: each is checked on those beats and on every frame, and posted as
 * it changes.
 */
function emitBrandingRects(s: WasmSession): void {
    for (let v = 0; v < viewers.length; v++) {
        const r = s.brandingRect(v);
        const rect = r.length === 4 ? { x: r[0]!, y: r[1]!, width: r[2]!, height: r[3]! } : null;
        const key = JSON.stringify(rect);
        if (postedBrandingRects.get(v) === key) continue;
        postedBrandingRects.set(v, key);
        scope.postMessage({ type: "brandingRect", viewer: v, rect });
    }
}

/**
 * JSON of the guide render list last posted on a frame — the change gate for
 * {@link refreshChrome}. The ruler counts its figures from the selection (its
 * "0" rides the text frame a caret edits), so a presence-only select can move
 * the guide with nothing painted; comparing against this posts a frame only when
 * it actually shifts. `null` before the first frame and for a doc with no chrome.
 */
let lastGuideKey: string | null = null;

/**
 * Stream the freshly-painted pages' viewport rects — plus the frame's
 * authoritative view metrics (zoom, clamped scroll, content extent) and the
 * viewport seq it reflects — to the main thread for the HTML overlay layer
 * and the view-state adoption (see {@link PageViewsReport}). Emitted on
 * painted frames (scroll/zoom/relayout), so a still document stops the
 * stream and overlays hold position — but also whenever the latest consumed
 * viewport seq hasn't been echoed yet, even from a no-op paint: the client
 * gates view-state adoption on a frame echoing its newest seq, so every seq
 * must come back exactly once or the adoption gate jams shut (e.g. a
 * setViewport that changes nothing visible after an open-time fit already
 * painted under the previous seq). `pageViewRects` returns a Float64Array in
 * JS memory (copied out of wasm), so its buffer is transferred, not cloned.
 * Empty (zero-length) frames still post — that's how the host clears overlays
 * when the last page scrolls off. Posted by the `frame` itself, it carries the
 * resize ack the frame owes (see {@link PageViewsReport.resized}).
 */
function emitPageViews(s: WasmSession, v: number, frame = false): void {
    const host = viewers[v]!;
    const ack = frame ? host.resizeAck : null;
    if (ack) host.resizeAck = null;
    const resized: ResizeAck | null = ack && { ...ack, frame: resizedFrame(v) };
    const rects = s.pageViewRects(v);
    // [zoom, scrollX, scrollY, scrollWidth, scrollHeight, currentPage,
    // scrollUsedWidth, scrollUsedHeight, scrollbarX, scrollbarY]; empty before open.
    // currentPage is -1 when no page is arranged; the scrollbar slots are 1 / 0.
    const state = s.viewState(v);
    host.emittedSeq = host.viewportSeq;
    // The guide render list (ruler / row-column headers) for this frame, pulled
    // beside the view state so the bands track scroll/zoom — and the selection,
    // whose text frame the ruler counts from. Already CSS px — the wasm boundary
    // divides out the dpr. `null` for a doc with no chrome; an added viewer's
    // is its own, a schedule's Gantt pane's timescale. The main viewer's JSON
    // is cached so a later presence-only select can tell whether the guide
    // moved (`refreshChrome`).
    const guide = s.guide(v) ?? null;
    if (v === VIEWER) lastGuideKey = guide === null ? null : JSON.stringify(guide);
    // The box this frame repainted ([x, y, w, h] CSS px, empty when it painted
    // nothing) — the developer repaint-area overlay's source. Four numbers on a
    // frame the host already receives, so it needs no toggle down here: whether
    // to draw is the host's call.
    const painted = s.paintedArea(v);
    scope.postMessage(
        {
            type: "pageViews",
            viewer: v,
            rects,
            repaintArea:
                painted.length === 4
                    ? { x: painted[0]!, y: painted[1]!, width: painted[2]!, height: painted[3]! }
                    : null,
            seq: host.viewportSeq,
            scale: state[0] ?? 1,
            scrollX: state[1] ?? 0,
            scrollY: state[2] ?? 0,
            anchorShift: host.anchorShift,
            scrollWidth: state[3] ?? 0,
            scrollHeight: state[4] ?? 0,
            currentPage: state[5] ?? -1,
            plane: s.currentPlane(v),
            scrollUsedWidth: state[6] ?? 0,
            scrollUsedHeight: state[7] ?? 0,
            scrollbarX: state[8] === 1,
            scrollbarY: state[9] === 1,
            guide,
            resized,
        },
        resized?.frame ? [rects.buffer, resized.frame] : [rects.buffer],
    );
    // The decal's rect moves with a viewport, and from viewer to viewer with a
    // plane or a document — see `emitBrandingRects`.
    emitBrandingRects(s);
}

/**
 * Republish the frame after a presence-only selection change that painted
 * nothing but can still move the view chrome the frame carries: the current page
 * the ruler and page-number control track (a pointer select pins the touched
 * page via `focus_page_at`), and — now that the ruler counts its figures from the
 * selection — the text frame its "0" sits on (entering / leaving / crossing a
 * text edit). Without this the chrome would keep tracking the old page and page
 * origin until the next scroll. The post-select frame carries the unchanged
 * viewport seq, so the client treats it as fresh: the ruler (`guide`) re-renders
 * and the page index adopts, while the scroll/zoom sync no-ops because nothing
 * moved. Gated on an actual change — the pinned page moved, or the guide render
 * list differs from the last posted one — so a marquee drag (re-selecting per
 * pointer move with neither changing) posts no frame. `beforePage`, when given,
 * is the `viewState` current-page slot (index 5) read before the select; omit it
 * for a change that cannot move the page (a keyboard caret move, a clear).
 */
function refreshChrome(s: WasmSession, beforePage?: number): void {
    const pageMoved = beforePage !== undefined && (s.viewState(VIEWER)[5] ?? -1) !== beforePage;
    const guide = s.guide(VIEWER) ?? null;
    const guideMoved = (guide === null ? null : JSON.stringify(guide)) !== lastGuideKey;
    if (pageMoved || guideMoved) emitPageViews(s, VIEWER);
}

/** The selection state a {@link SelectionReport} carries. */
type SelectionReportBody = Omit<SelectionReport, "type" | "localChanged" | "dragging">;

/**
 * The selection state last posted — the change gate for
 * {@link emitChangedSelection}. `null` before the first report.
 */
let lastSelection: SelectionReportBody | null = null;
/** How many requests editing or saving a workbook cell's entry this worker has
 *  read — what each selection report tells the host it has caught up with. */
let cellEntries = 0;

/**
 * Post the current selection state: the local geometry plus every peer's
 * projected selection (both empty without a session). Called after anything
 * that may change either: a select/clear request (`localChanged: true` — the
 * host's cue to broadcast presence), any edit / undo / redo / merge, and
 * open/close; a compose-ahead step and a presence merge go through
 * {@link emitChangedSelection}. `geometry` short-circuits the wasm read when
 * the caller already holds the fresh value (a select's return).
 */
function emitSelection(localChanged: boolean, geometry?: SelectionGeometry, dragging = false): void {
    postSelection(readSelection(geometry), localChanged, dragging);
}

/**
 * Post the selection state only when it changed — after a compose-ahead step,
 * or a presence merge, refresh or withdrawal. Newly composed pages can resolve
 * more of a selection — a peer's, or a host's by-id one naming a page this side
 * hadn't composed — and a presence merge most often carries a pointer and no
 * selection, but most of either change nothing, and an unchanged report would
 * still re-run every selection listener on the main thread (a PDF's annotation
 * read-back, a worker round trip of its own, among them) each time.
 */
function emitChangedSelection(): void {
    const selection = readSelection();
    if (JSON.stringify(selection) === JSON.stringify(lastSelection)) return;
    postSelection(selection, false);
}

/** The current selection state, read from the session. */
function readSelection(geometry?: SelectionGeometry): SelectionReportBody {
    const selection = session?.selection() ?? null;
    return {
        geometry: geometry ??
            session?.selectionGeometry(VIEWER) ?? {
                objects: [],
                annotations: [],
                cells: [],
                text: [],
                caret: null,
                headers: null,
            },
        peers: session?.peerSelectionGeometry(VIEWER) ?? [],
        capabilities: session?.selectionCapabilities() ?? EMPTY_SELECTION_CAPABILITIES,
        properties: session?.selectionProperties(VIEWER) ?? null,
        slideSections: selection ? Selection.slideSections(selection) : [],
        viewers: session ? viewerSelections(session) : [],
        cellEntries,
        selection,
    };
}

/**
 * The selection as each viewer the host added projects it onto the plane it
 * shows — nothing for one hidden, which draws nothing and would only cost a
 * projection with every report.
 */
function viewerSelections(s: WasmSession): ViewerSelection[] {
    const selections: ViewerSelection[] = [];
    for (let v = VIEWER + 1; v < viewers.length; v++) {
        selections.push(
            painting(v)
                ? { viewer: v, geometry: s.selectionGeometry(v), peers: s.peerSelectionGeometry(v) }
                : { viewer: v, geometry: EMPTY_SELECTION_GEOMETRY, peers: [] },
        );
    }
    return selections;
}

/**
 * Post the selection state again where added viewer `v` now projects it
 * otherwise than last posted — after a frame of its own composed the page it
 * lies on. Reads that one viewer's geometry, so a frame that moved nothing
 * costs a read.
 */
function emitMovedViewerSelection(s: WasmSession, v: number): void {
    const posted = lastSelection?.viewers.find((selection) => selection.viewer === v)?.geometry;
    if (JSON.stringify(s.selectionGeometry(v)) !== JSON.stringify(posted)) emitSelection(false);
}

/** Post `selection`, keeping it as the state {@link emitChangedSelection} compares against. */
function postSelection(selection: SelectionReportBody, localChanged: boolean, dragging = false): void {
    lastSelection = selection;
    scope.postMessage({ type: "selection", ...selection, dragging, localChanged });
}

/**
 * The peers last posted — the change gate for {@link emitPeers}. Empty before
 * the first report, as with no session.
 */
let lastPeers: Peer[] = [];

/**
 * Post the remote peers present, only when they changed. Called after anything
 * that may change them: a presence merge, refresh or withdrawal, and
 * open/close. Most merges carry a pointer or a selection of a peer already
 * present, and are posted nothing.
 */
function emitPeers(): void {
    const peers = session?.peers() ?? [];
    if (JSON.stringify(peers) === JSON.stringify(lastPeers)) return;
    lastPeers = peers;
    scope.postMessage({ type: "peers", peers });
}

/**
 * The peer pointers last posted — the change gate for {@link emitPeerPointers}.
 * Empty before the first report, as with no session.
 */
let lastPeerPointers: PeerPointer[] = [];

/**
 * Post every peer's pointer on the plane shown, only when they changed. Called
 * after anything that may change them: a presence merge, refresh or
 * withdrawal, a plane switch, and open/close. A merge carrying a selection or a
 * name changes no pointer, and is posted nothing.
 */
function emitPeerPointers(): void {
    const pointers = session?.peerPointers(VIEWER) ?? [];
    if (JSON.stringify(pointers) === JSON.stringify(lastPeerPointers)) return;
    lastPeerPointers = pointers;
    scope.postMessage({ type: "peerPointers", pointers });
}

/**
 * Post the current undo / redo availability so the host can enable or disable
 * its history controls. Called after anything that may change the edit history:
 * open (all-false), any committing edit (page edit, object move, undo, redo),
 * and a merge. Both false without a session.
 */
function emitHistory(bySelect = false): void {
    scope.postMessage({
        type: "history",
        canUndo: session?.canUndo() ?? false,
        canRedo: session?.canRedo() ?? false,
        ...(bySelect && { bySelect }),
    });
}

// --- message handling -----------------------------------------------------
//
// Touch the session one job at a time. `init` is async; serializing guarantees
// an `open`/`set_view` can't interleave with it (and, once a future GPU render
// path awaits mid-frame, can't trigger a concurrent `&mut self` borrow on the
// Rust session). Reference: docmentis-udoc-viewer worker `processQueue`.
//
// A job is usually one message, but not always: the font pump installs what it
// fetched as a job of its own, so that the *waiting* on the network happens
// outside the lanes while the `&mut self` calls stay inside them. That is the
// rule the lanes really enforce — one thing at a time on the session — and
// anything that would hold it across an `await` on the network does not belong
// in a handler.
//
// Two lanes (`lanes.ts`): a reader's requests run before background work, which
// comes from the tasks below, in order of priority — the font pump's installs,
// a Word document's body going into its edit log, the thumbnail strip's
// renders, compose-ahead, the sheet walk and formula binding — and waits, too,
// for a pending frame to paint and for the reader to have been quiet a moment.

/**
 * How long the reader must have been quiet before any background work takes a
 * step — a font install, the body's edit log, a thumbnail, compose-ahead, the
 * sheet walk, formula binding — in ms. Each of the reader's inputs can ask the
 * worker something — a hover hit-test, a pick, a keystroke's edit — and one that
 * lands behind a step waits out the whole step.
 * Longer than the gap between keystrokes, so typing doesn't render thumbnails
 * that its next keystroke's edit throws away.
 */
const BACKGROUND_QUIET_MS = 300;

/**
 * How many pages each compose-ahead step composes on a paged plane, and how
 * many rows on a worksheet's grid — whatever size of block the engine composes
 * them in, about 30 ms of composing on a large sheet. Kept small: composition
 * is synchronous, so a request that arrives during a step waits out the whole
 * step. Tune up for faster background fill, down for a quicker answer; each
 * step also costs a turn of the event loop, which a chain of them clamps to
 * 4 ms.
 */
const COMPOSE_BATCH = 2;
const COMPOSE_ROWS = 64;

/**
 * How many times a compose-ahead step on a grid asks for its rows at most,
 * passing over those already composed — the view's, which each frame composes —
 * to reach some that aren't. Rows already composed cost the engine a bit-check.
 */
const ROW_ASKS_PER_STEP = 256;

/** The font pump's installs, waiting their turn. */
const fontInstalls: Job[] = [];

const fontTask: Task = {
    // A family landing re-shapes every composed page against it, which on a
    // long document takes a few hundred ms: worth waiting for a pause for.
    quietMs: BACKGROUND_QUIET_MS,
    pending: () => fontInstalls.length > 0,
    take: () => fontInstalls.shift()!,
};

/**
 * How many rows of a Word document's body each step writes into its edit log — a
 * table's rows, or as much other text — a few ms of writing.
 */
const BODY_BATCH = 32;

/**
 * Whether the open Word document's body has rows left to write into its edit
 * log, which its first edit waits for: only where the session may edit.
 */
let bodyLeft = false;

const bodyTask: Task = {
    quietMs: BACKGROUND_QUIET_MS,
    // A caret says an edit is likely next. A document only read keeps no copy.
    pending: () => bodyLeft && lastSelection !== null && lastSelection.geometry.caret !== null,
    take: () => materializeBody,
};

/** The thumbnail strip's renders, queued and not yet run, by page: the plane
 *  the strip shows, the scale, and the request to answer. */
const thumbnails = new Map<number, { id: number | undefined; plane: number; scale: number }>();

/** The page the strip is centred on: the queued render nearest it runs first. */
let thumbnailFocus = 0;

const thumbnailTask: Task = {
    quietMs: BACKGROUND_QUIET_MS,
    pending: () => nextThumbnail() !== null,
    take: () => {
        const index = nextThumbnail()!;
        const { id, plane, scale } = thumbnails.get(index)!;
        thumbnails.delete(index);
        return () => renderQueuedThumbnail(id, plane, index, scale);
    },
};

/**
 * The page whose queued render runs next — the one nearest the focus, what the
 * reader is looking at — or `null` with none ready. A page of a flow document
 * that compose-ahead has yet to reach waits for it: its render would compose
 * every page up to it in one step.
 */
function nextThumbnail(): number | null {
    if (thumbnails.size === 0) return null;
    const composing = session !== null && composeAt !== null && session.pageCount(VIEWER) === undefined;
    const shown = composing ? session!.currentPlane(VIEWER) : -1;
    const composed = composing ? session!.firstUncomposedPage(VIEWER) : 0;
    let next: number | null = null;
    let best = Infinity;
    for (const [page, { plane }] of thumbnails) {
        const distance = Math.abs(page - thumbnailFocus);
        if (distance < best && (plane !== shown || page < composed)) {
            best = distance;
            next = page;
        }
    }
    return next;
}

/**
 * Where compose-ahead has reached, or `null` with nothing left for it to
 * compose: on a paged plane, the composed page count its last step left; on a
 * worksheet's grid, the next row it asks for.
 */
let composeAt: { pages: number } | { rows: number } | null = null;

const composeTask: Task = {
    quietMs: BACKGROUND_QUIET_MS,
    pending: () => composeAt !== null,
    take: () => composeAhead,
};

/** The next sheet the walk loads, by plane, or `null` with no walk. */
let walkFrom: number | null = null;

const walkTask: Task = {
    quietMs: BACKGROUND_QUIET_MS,
    pending: () => walkFrom !== null,
    take: () => walkSheet,
};

/**
 * How many of a workbook's formulas each binding step binds — each reference to
 * the sheet, row and column it names, so the first rename or delete of a sheet
 * doesn't bind them all at once — a few ms of parsing.
 */
const BIND_BATCH = 64;

/** Whether the open session may edit, so binds a workbook's formulas ahead: a viewer never does. */
let bindsFormulas = false;

/** Whether formula binding has steps left: the open workbook's loaded sheets may hold a formula not bound yet. */
let bindLeft = false;

const bindTask: Task = {
    quietMs: BACKGROUND_QUIET_MS,
    pending: () => bindLeft,
    take: () => bindFormulas,
};

const lanes = createLanes(
    {
        framePending: () => rafId !== null,
        now: () => performance.now(),
        schedule: (callback, ms) => {
            const timer = setTimeout(callback, ms);
            return () => clearTimeout(timer);
        },
        report: (error) => console.error("udoc: a worker job failed", error),
    },
    [
        timed("fontInstall", fontTask),
        timed("bodyMaterialization", bodyTask),
        timed("thumbnail", thumbnailTask),
        timed("composeAhead", composeTask),
        timed("sheetWalk", walkTask),
        timed("formulaBinding", bindTask),
    ],
);

/** `task`, each of its steps timed into the perf counter as `event` while the counter is on. */
function timed(event: PerfEvent, task: Task): Task {
    return {
        quietMs: task.quietMs,
        pending: () => task.pending(),
        take: () => {
            const step = task.take();
            return async () => {
                if (!perf.enabled) return step();
                const start = performance.now();
                try {
                    await step();
                } finally {
                    perf.record(event, performance.now() - start);
                    reportPerf();
                }
            };
        },
    };
}

/** A request as posted to the worker: one of the engine's own, or a product's. */
type EngineRequestEnvelope = WorkerRequestEnvelope | (ExtensionRequest & { readonly _id?: number });

/** What the engine worker lends a request handler a product adds to it. */
export interface EngineWorker {
    /** The open document's session, or null with none open. */
    readonly session: WasmSession | null;
    /** The session's viewer this worker drives, which every viewer verb on
     *  `session` names first. */
    readonly viewer: number;
    /**
     * Finish a committing edit just made on `session`, as the engine's own
     * edits finish: re-post the selection and the history, repaint, and return
     * the layout to reply with.
     */
    committed(session: WasmSession): DocumentLayout;
    /** Re-post the selection — after a setting changed what may be done to it. */
    selectionChanged(): void;
    /** Repaint on the next frame — after a setting changed what is drawn. */
    scheduleFrame(): void;
}

/** A request a product's worker answers beyond the engine's own. */
export interface WorkerHandler<R extends ExtensionRequest = ExtensionRequest> {
    /**
     * Whether the request is a setting rather than a question: recorded (latest
     * wins) and replayed into each new session, as the engine's own settings
     * are.
     */
    readonly sticky?: boolean;
    /** Answer `request`; what it returns, or resolves to, is the reply. */
    handle(request: R, worker: EngineWorker): unknown;
}

// The line of an empty placeholder's frame, for a product's handler to hand the
// engine — from here, as importing the UI would bundle it into the worker.
export { PLACEHOLDER_FRAME_DASH, PLACEHOLDER_FRAME_WIDTH } from "../placeholder-frame.js";
// A selection edit tagged for the open doc type, for a product's handler that
// edits the selection as the engine's own `executeOnSelection` does.
export { taggedSelectionEdit } from "./selection-edit-wire.js";
// What a selection allows and what it reflects, for a product's handler that
// reads the selection.
export { allowsTextEdit, drawingProperties } from "../geometry.js";
// What a shape says, as the tools read it, for a product's handler that names one
// by its text.
export { anyShape, blocksOf, bodyStory, oneLine, paragraphText, readText } from "@docmentis/udoc-tools/internal-worker";

/** A reply whose buffers move to the main thread rather than being copied. */
export class Transferring {
    constructor(
        readonly value: unknown,
        readonly transfer: Transferable[],
    ) {}
}

/** The requests the product serving the engine adds, by type. */
let handlers: Readonly<Record<string, WorkerHandler<never>>> = {};

const engineWorker: EngineWorker = {
    get session() {
        return session;
    },
    viewer: VIEWER,
    committed(s) {
        const layout = layoutOf(s);
        emitSelection(false);
        emitHistory();
        emitPlanes(s);
        scheduleFrame();
        startComposeAhead(s);
        return layout;
    },
    selectionChanged: () => emitSelection(false),
    scheduleFrame,
};

/**
 * Serve the engine on this worker: answer the engine's own requests and, by
 * type, `extra`'s. A product's worker entry calls this once.
 */
export function serveEngine(extra: Readonly<Record<string, WorkerHandler<never>>> = {}): void {
    handlers = extra;
    scope.onmessage = (ev: MessageEvent<EngineRequestEnvelope>) => {
        const request = ev.data;
        // Two hints, taken as they arrive rather than in turn: neither touches
        // the session, and what each says is about now. The reader's activity is
        // what the host reports of its inputs, and not the view requests: a
        // scroll is a run of inputs too, but the host also moves the view on its
        // own — a relayout re-clamping the scroll, the frame's view adopted
        // back — and none of that is the reader.
        if (request.type === "readerActivity") {
            lanes.active();
            return;
        }
        if (request.type === "thumbnailFocus") {
            thumbnailFocus = (request as ThumbnailFocusRequest).page;
            return;
        }
        enqueue(() => handle(request));
    };
}

/** Run `job` once the session is free, after the requests already waiting, before any background work. */
function enqueue(job: Job): void {
    lanes.request(job);
}

/**
 * The web-font pump. Kicking it starts fetches and returns — the waiting happens
 * on the event loop, and each batch installs as a job of its own, so nothing the
 * host sends ever waits behind a download. See `fonts/pump.ts`.
 */
/**
 * What the fulfiller remembers across orders: which css2 responses it has read,
 * and which woff2 files it has already handed the engine. Shared by both paths
 * that fetch — the pump below and `ensureFont` — because they fetch for the same
 * engine, and a file one of them installed is installed for the other too.
 *
 * One per worker, living as long as the worker: entry ids are minted from a
 * process-global counter and never reused, so a document change can only ever
 * miss in it, never hit the wrong font.
 */
const fontMemory = createFontFetchMemory();

const fetchFontOrders = createFontPump({
    session: () => session,
    // An install re-shapes what waited on its family: background work, after
    // what the reader asked for.
    enqueue: (job) => {
        fontInstalls.push(job);
        lanes.wake();
    },
    repaint: () => {
        scheduleFrame();
        // The show draws its slides as they now stand, though it waits for input.
        if (slideShow !== null) scheduleSlideShowFrame(0);
        fontsReshaped();
        // Text may sit elsewhere now; what the host placed by it is placed again.
        scope.postMessage({ type: "fontsRefreshed" });
        // So may the selection: a workbook's columns are as wide as its Normal
        // font's digits, and its rows as tall as their text.
        selectionAfterPaint = true;
    },
    fetch: (order) => fetchFontBinaries(order, fetch, fontMemory, googleFontEndpoint),
    fetchGeography,
    schedule: (callback, ms) => void setTimeout(callback, ms),
});

/**
 * A tool's wait for its layout to settle (`ToolContext.settle`): what its
 * composing put on order goes out, and once it has all landed and installed,
 * whether anything was on order. Its call steps aside meanwhile, so a scroll or
 * a keystroke never waits behind a download, and the pump installs as it does
 * for the view. Past `signal`, the call goes on without waiting more, and
 * what's in the air installs when it lands.
 */
function settleForTool(signal: AbortSignal): Promise<boolean> {
    fetchFontOrders();
    if (signal.aborted || !fetchFontOrders.busy()) return Promise.resolve(false);
    const quiet = new Promise<boolean>((resolve) => {
        void fetchFontOrders.settled().then(resolve);
        signal.addEventListener("abort", () => resolve(false), { once: true });
    });
    return lanes.release(quiet);
}

/**
 * The countries at `url`, for the pump — or nothing where they can't be
 * fetched, which the engine takes as the host having none: the maps stay blank.
 */
async function fetchGeography(url: string): Promise<Uint8Array> {
    try {
        const response = await fetch(url);
        if (response.ok) return new Uint8Array(await response.arrayBuffer());
    } catch {
        // Offline, CORS, a host serving no countries — all the same fact to the engine.
    }
    return new Uint8Array();
}

/** Run `job` on the session and resolve with what it returned. */
function onSession<T>(job: (live: WasmSession) => T): Promise<T | undefined> {
    return new Promise((resolve) => {
        enqueue(() => resolve(session ? job(session) : undefined));
    });
}

/**
 * Whether the document just opened has yet to paint: its first frame starts
 * its background work, so what it shows is on screen before any other part of
 * it composes or loads.
 */
let backgroundAfterPaint = false;

/**
 * Whether the selection was last reported before a frame composed the plane
 * just switched to, or the document just opened, or before fonts that landed
 * re-shaped it: the main viewer's next painted frame reports it again, placed
 * on the plane as composed.
 */
let selectionAfterPaint = false;

/**
 * Whether the host was last told the layout of the plane just switched to
 * before a frame composed it: the main viewer's next painted frame reports the
 * pages it has.
 */
let layoutAfterPaint = false;

/**
 * The open workbook's sheets loaded so far, by id: those whose tab colour the
 * engine can read, and the host has been told.
 */
const loadedSheets = new Set<string | undefined>();

/**
 * How many sheets the open workbook has, or `0` for any other document. Its
 * planes are their grids, in tab order, then their paper in the same order, so
 * a plane's sheet is `plane % sheetCount(s)`.
 */
function sheetCount(s: WasmSession): number {
    return s.docType() === "spreadsheet" ? s.planeCount() / 2 : 0;
}

/** The id of the sheet at tab position `sheet` of the open workbook. */
function sheetIdOf(s: WasmSession, sheet: number): string | undefined {
    return s.spreadsheet.model.root.sheetIdByIndex(sheet);
}

/** Load sheet `sheet` of the open workbook and tell the host of it, unless it has been. */
function loadSheetOnce(s: WasmSession, sheet: number): void {
    if (!loadedSheets.has(sheetIdOf(s, sheet))) loadSheet(s, sheet);
}

/** The plane that shows the sheet `s`'s selection is on — `null` for none, or a selection that isn't a workbook's. */
function selectedPlane(s: WasmSession): number | null {
    const selection = s.selection();
    if (!selection || !("spreadsheet" in selection) || typeof selection.spreadsheet === "string") return null;
    const on = selection.spreadsheet;
    const sheet = "cells" in on ? on.cells.sheet : on.drawingAnchors.sheet;
    for (let at = 0; at < sheetCount(s); at++) {
        if (sheetIdOf(s, at) === sheet) return s.spreadsheet.sheetPlane(VIEWER, at) ?? null;
    }
    return null;
}

/**
 * The sheet tabs the host was last told of ({@link emitPlanes}), as their
 * count, names, colours and visibility — `null` before it was told any.
 */
let rosterKey: string | null = null;

/** A document was just opened on `s`: drop the last one's background work, and start its own once it paints. */
function opened(s: WasmSession): void {
    stopBackground();
    backgroundAfterPaint = true;
    // What it opens with selected — a workbook's active cell — is reported
    // once the frame has placed it.
    selectionAfterPaint = true;
    rosterKey = null;
    // The open loaded the sheet it shows, and no other yet.
    const sheets = sheetCount(s);
    if (sheets > 0) loadedSheets.add(sheetIdOf(s, s.currentPlane(VIEWER) % sheets));
}

/**
 * Start the background work `s`'s document leaves: composing ahead, loading a
 * workbook's other sheets, and getting a Word document ready for its first edit.
 */
function startBackground(s: WasmSession): void {
    // A document still waiting for its password has nothing to compose yet;
    // `authenticate` opens it again.
    if (s.needsPassword()) return;
    if (s.docType() === "spreadsheet") {
        walkFrom = 0;
        bindsFormulas = s.entitlements().features.includes("editing");
        bindLeft = bindsFormulas;
    }
    bodyLeft = s.docType() === "wordprocessing" && s.entitlements().features.includes("editing");
    startComposeAhead(s);
}

/** Drop the open document's background work: compose-ahead, the sheet walk, formula binding and the body's edit log. */
function stopBackground(): void {
    backgroundAfterPaint = false;
    composeAt = null;
    walkFrom = null;
    bindsFormulas = false;
    bindLeft = false;
    bodyLeft = false;
    loadedSheets.clear();
}

/**
 * Compose ahead on `s`'s current plane, a step at a time, as background work,
 * until it is complete. Pages compose lazily, so an open, an edit or a sheet
 * switch only lays out the visible window; this fills in the rest — a paged
 * plane's pages, growing the page count and content extent (and the
 * scrollbar) the host is told of ({@link ComposedReport}), or a worksheet's
 * rows, so a scroll finds them laid out.
 */
function startComposeAhead(s: WasmSession): void {
    composeAgain(s);
    // Web families a document references aren't bundled; the engine renders
    // them in a stand-in and puts them on order. Kicked now, so the visible
    // window's fonts start downloading at once rather than a step later.
    fetchFontOrders();
}

/** Start compose-ahead on `s`'s current plane over: a grid from its first row, a paged plane from its composed pages. */
function composeAgain(s: WasmSession): void {
    composeAt = composesByRows(s) ? { rows: 0 } : { pages: s.firstUncomposedPage(VIEWER) };
    lanes.wake();
}

/**
 * A view setting laid the schedule `s` out again — its columns, their formats,
 * its baseline or its paper: paint it, and compose ahead after, which tells the
 * host how many sheets of paper Page Layout view now shows. One not painted yet
 * composes ahead once it has.
 */
function scheduleLaidOutAgain(s: WasmSession): void {
    scheduleFrame();
    if (!backgroundAfterPaint) composeAgain(s);
}

/** Have `s` print by `setup`, each field it leaves out as {@link printSetup} has
 *  it, and answer with them all. */
function printBy(s: WasmSession, { paper, timescale }: Partial<ProjectPrintSetup>): ProjectPrintSetup {
    const setup: ProjectPrintSetup = {
        paper: paper ?? printSetup.paper,
        timescale: timescale ?? printSetup.timescale,
    };
    if (s.docType() === "project") {
        s.project.setPrintSetup(setup);
        scheduleLaidOutAgain(s);
    }
    return setup;
}

/** Run `job`, one request's, with `s` printing by `setup`, and a schedule back by
 *  {@link printSetup} after, before anything paints. A deck's `layout` stays: each
 *  request sets its own, and nothing else reads it. */
function printingBy<T>(
    s: WasmSession,
    { layout = "slides", ...setup }: Partial<PrintSetup> = {},
    job: (s: WasmSession) => T,
): T {
    if (s.docType() === "presentation") s.presentation.setPrintSetup({ layout });
    if ((setup.paper ?? setup.timescale) === undefined) return job(s);
    printBy(s, setup);
    try {
        return job(s);
    } finally {
        printBy(s, {});
    }
}

/** Whether `s` shows a worksheet's grid, which composes by rows, rather than pages: a chartsheet, and a worksheet shown as Page Layout view's paper, compose by pages. */
function composesByRows(s: WasmSession): boolean {
    const plane = s.currentPlane(VIEWER);
    return plane < sheetCount(s) && !s.planeIsChartsheet(plane);
}

/**
 * Fonts landed and the document was re-shaped against them: a page break may
 * have moved, and a worksheet's composed rows were dropped, so compose ahead
 * again — once the document has painted, as after an open.
 */
function fontsReshaped(): void {
    if (!session || backgroundAfterPaint || session.docType() === undefined || session.needsPassword()) return;
    composeAgain(session);
}

/** Compose-ahead's next step, on a paged plane or a worksheet's grid. */
function composeAhead(): void {
    const at = composeAt;
    // Off before the step, so one that throws ends compose-ahead rather than
    // repeating.
    composeAt = null;
    if (!session || at === null) return;
    if ("rows" in at) composeRowsAhead(session, at.rows);
    else composePagesAhead(session, at.pages);
}

/** A paged plane's compose-ahead step: a few pages more, and the layout they grew posted. */
function composePagesAhead(s: WasmSession, at: number): void {
    // Something that owed the document a layout since may have left fewer.
    const from = Math.min(at, s.firstUncomposedPage(VIEWER));
    const layout = composeThrough(s, from, from + COMPOSE_BATCH - 1);
    // `complete` is the engine saying there is nothing left to compose. The
    // no-growth check is the safety net: a page that fails to compose is left
    // out and never reports complete, and without it compose-ahead would spin
    // on it forever.
    if (!layout.complete && layout.firstUncomposedPage > from) composeAt = { pages: layout.firstUncomposedPage };
    scope.postMessage({ type: "composed", layout });
}

/**
 * A worksheet grid's compose-ahead step, over the rows the engine names around
 * the view (`aheadRows`), from row `from` down: past the rows already composed
 * — the view's among them, which each frame composes with a view below — to
 * the next that aren't, which it composes. A grid's extent is known before its
 * rows are, so there is no layout to post. It ends at the last of those rows;
 * a frame that moves the view starts it over ({@link composeAroundView}), and
 * the engine releases the rows the view has left far behind.
 */
function composeRowsAhead(s: WasmSession, from: number): void {
    // [start, limit], both inclusive; undefined with no grid in view.
    const ahead = s.aheadRows(VIEWER);
    if (ahead?.length !== 2) return;
    const start = ahead[0]!;
    const limit = ahead[1]!;
    const before = s.composedRowCount(VIEWER);
    let row = Math.max(from, start);
    for (let asked = 0; asked < ROW_ASKS_PER_STEP && row <= limit; asked++) {
        s.updateLayout(VIEWER, { rows: { start: row, limit: Math.min(row + COMPOSE_ROWS - 1, limit) } });
        row += COMPOSE_ROWS;
        if (s.composedRowCount(VIEWER) !== before) break;
    }
    if (row <= limit) composeAt = { rows: row };
    // The rows just composed may name families nothing has asked for yet.
    fetchFontOrders();
}

/**
 * Start compose-ahead on a worksheet's grid over from the top of the rows
 * around its view, after a frame that may have moved the view — once
 * background work has started, and while the shown sheet is a grid.
 */
function composeAroundView(s: WasmSession): void {
    if (backgroundAfterPaint || s.needsPassword() || !composesByRows(s)) return;
    composeAgain(s);
}

/**
 * Compose `s`'s pages `start` through `pageLimit`, as an `updateLayout` request
 * or a paged compose-ahead step asks, and read its layout after, with
 * `complete`. A request asks from the first page — every page up to its
 * limit, and a worksheet's grid whole, which a pages scope covering it
 * composes: what a print or a page render needs. A compose-ahead step asks for
 * only the pages it adds, which a doc type with independent pages (PDF,
 * slides) composes alone.
 */
function composeThrough(s: WasmSession, start: number, pageLimit: number): DocumentLayout {
    // The pages composed are off-screen, so normally only the layout (page
    // count + extent) grows and no repaint is needed. But a fit derives its
    // zoom against the largest loaded page, so composing a larger page ahead
    // can shrink the fit zoom — changing the visible rendering even though the
    // new pages are off-screen. And a page composed above the one in view —
    // after a jump past pages not composed yet — moves it down the plane, and
    // the engine moves the view with it. Capture the scale and scroll across
    // the step and repaint only when one moved, so the frame hands the host
    // the scroll to adopt.
    const before = s.viewState(VIEWER);
    const complete = s.updateLayout(VIEWER, { pages: { start, limit: pageLimit } });
    const layout = { ...layoutOf(s), complete };
    followView(s, VIEWER, before);
    const after = s.viewState(VIEWER);
    // A peer's selection can reference a page this side hadn't composed yet;
    // newly composed pages may resolve more of it.
    emitChangedSelection();
    if (after[0] !== before[0] || after[1] !== before[1] || after[2] !== before[2]) scheduleFrame();
    // The pages just composed may name families nothing has asked for yet.
    // Without this the pump would only ever see what the *visible* window
    // ordered, and a family first used on page 40 would sit on order until the
    // next edit. A no-op when nothing is on order, which is the common case.
    fetchFontOrders();
    return layout;
}

/**
 * The sheet walk's next step: load the open workbook's next sheet not loaded
 * yet, in tab order — the one the open showed, and any shown since, already
 * are — and post its tab colour and kind, so each tab shows its colour, and the
 * host knows each chartsheet, before its sheet is first shown.
 */
function walkSheet(): void {
    let sheet = walkFrom;
    // Off before the step, as compose-ahead's is.
    walkFrom = null;
    if (!session || sheet === null) return;
    const count = sheetCount(session);
    while (sheet < count && loadedSheets.has(sheetIdOf(session, sheet))) sheet++;
    if (sheet >= count) return;
    loadSheet(session, sheet);
    if (sheet + 1 < count) walkFrom = sheet + 1;
}

/**
 * Formula binding's next step: bind up to {@link BIND_BATCH} more of the open
 * workbook's formulas on its loaded sheets, until none is left.
 */
function bindFormulas(): void {
    // Off before the step, as compose-ahead's is.
    bindLeft = false;
    if (!session) return;
    bindLeft = !session.spreadsheet.bindFormulas(BIND_BATCH);
}

/**
 * The next step of writing the open Word document's body into its edit log, up
 * to {@link BODY_BATCH} rows, until it is all there. An edit that comes first
 * writes the rest.
 */
function materializeBody(): void {
    // Off before the step, as compose-ahead's is.
    bodyLeft = false;
    if (!session) return;
    bodyLeft = !session.wordprocessing.materializeBody(BODY_BATCH);
}

/** Load sheet `sheet` of the open workbook, and post its tab colour, its kind and the plane it opens on. */
function loadSheet(s: WasmSession, sheet: number): void {
    s.spreadsheet.loadSheet(sheet);
    loadedSheets.add(sheetIdOf(s, sheet));
    // A sheet loaded brings its formulas to bind.
    if (bindsFormulas) bindLeft = true;
    scope.postMessage({
        type: "planeLoaded",
        sheet,
        color: tabColorHex(s, sheet),
        chartsheet: s.planeIsChartsheet(sheet),
        plane: s.spreadsheet.sheetPlane(VIEWER, sheet) ?? sheet,
    });
}

/** Render the strip's queued thumbnail of page `index` at `scale`, and answer request `id` with it. */
function renderQueuedThumbnail(id: number | undefined, plane: number, index: number, scale: number): void {
    if (!session) {
        reply(id, null);
        return;
    }
    try {
        const raster = straightened(rasterPage(session, plane, index, scale, true));
        reply(id, raster, undefined, [raster.rgba]);
    } catch (error) {
        reply(id, undefined, error);
    }
}

/** Answer every queued thumbnail render with nothing, and forget them. */
function dropThumbnails(): void {
    for (const { id } of thumbnails.values()) reply(id, null);
    thumbnails.clear();
}

/**
 * Rasterize page `index` of `plane` off the viewport: wholly separate from the
 * painted frame, so no repaint and no selection/history churn.
 */
function rasterPage(s: WasmSession, plane: number, index: number, scale: number, ephemeral: boolean): ThumbnailResult {
    return rasterOf(s.renderPageToRgba(plane, index, scale, ephemeral));
}

/**
 * `rect` of page `index` on `plane`, in the page's own space, where the page
 * shows it: turned as the page is, from its top left, as the engine exports one.
 */
function shownRect(s: WasmSession, plane: number, index: number, rect: PageRect): PageRect {
    // The pages the viewer turns are those it shows.
    if (plane !== s.currentPlane(VIEWER)) return rect;
    // It places a page, turned, once the page is composed.
    composeThrough(s, index, index);
    const [a = 1, b = 0, c = 0, d = 1] = s.pageToContent(VIEWER, index);
    const { width, height } = s.pageDisplaySize(plane, index);
    // A quarter turn's axes: one that runs backward runs from the far edge.
    const x = [rect.x0 * a + rect.y0 * c, rect.x1 * a + rect.y1 * c].map((at) => (a + c < 0 ? width + at : at));
    const y = [rect.x0 * b + rect.y0 * d, rect.x1 * b + rect.y1 * d].map((at) => (b + d < 0 ? height + at : at));
    return { x0: Math.min(...x), y0: Math.min(...y), x1: Math.max(...x), y1: Math.max(...y) };
}

/**
 * `img`'s pixels, moved out of the PageImage (so they aren't cloned) into a
 * standalone, transferable buffer — the binding copies them out of wasm
 * memory, and `slice()` detaches them, as the snapshot reads do — with the
 * wasm-side handle freed.
 */
function rasterOf(img: PageImage): ThumbnailResult {
    const width = img.width;
    const height = img.height;
    const rgba = img.takeData().slice().buffer;
    img.free();
    return { rgba, width, height };
}

/**
 * Where the cells `range` names stand: on the sheet shown for a range naming
 * none, and on a sheet that isn't shown, nowhere unless `anySheet` — an
 * overlay draws over the sheet shown only.
 */
function cellRectsOf(
    s: WasmSession,
    range: string,
    anySheet: boolean,
): ReturnType<WasmSession["spreadsheet"]["cellRects"]> {
    const measured = s.spreadsheet.cellRects(VIEWER, onShownSheet(s, range));
    const shown = s.planeName(s.currentPlane(VIEWER)) ?? "";
    return anySheet || sheetOf(measured.range) === shown ? measured : { range: measured.range, rects: [] };
}

/** A1 text `range`, on the sheet shown where it names none, as the engine takes a range. */
function onShownSheet(s: WasmSession, range: string): string {
    // A sheet's name may hold a `!`, but the cells after it never do.
    if (range.includes("!")) return range;
    const shown = s.planeName(s.currentPlane(VIEWER)) ?? "";
    return `'${shown.replace(/'/gu, "''")}'!${range}`;
}

/**
 * The sheet a range the engine measured names, unquoted — it quotes a name
 * only where it must, doubling its `'`.
 */
function sheetOf(range: string): string {
    const name = range.slice(0, range.lastIndexOf("!"));
    return name.startsWith("'") ? name.slice(1, -1).replace(/''/gu, "'") : name;
}

/**
 * The plane roster of `s`: count + active + each sheet's name, tab colour,
 * kind, visibility and the plane it shows on — the colour, kind and plane of
 * the sheets loaded so far, the rest following from the sheet walk. A pure
 * read — no compose, no repaint.
 */
function planesOf(s: WasmSession): PlaneInfo {
    const count = s.planeCount();
    const names: string[] = [];
    const colors: (string | null | undefined)[] = [];
    const chartsheets: (boolean | undefined)[] = [];
    const visibility: SheetState[] = [];
    const kinds: (PresentationPlaneKind | null)[] = [];
    const sheetPlanes: number[] = [];
    for (let i = 0; i < count; i++) kinds.push(s.planeKind(i) ?? null);
    for (let i = 0; i < sheetCount(s); i++) {
        names.push(s.planeName(i) ?? "");
        // A sheet's colour and kind are known once it has loaded.
        const loaded = loadedSheets.has(sheetIdOf(s, i));
        colors.push(loaded ? tabColorHex(s, i) : undefined);
        chartsheets.push(loaded ? s.planeIsChartsheet(i) : undefined);
        visibility.push(s.planeSheetState(i) ?? "visible");
        sheetPlanes.push(s.spreadsheet.sheetPlane(VIEWER, i) ?? i);
    }
    return { count, current: s.currentPlane(VIEWER), names, colors, chartsheets, visibility, kinds, sheetPlanes };
}

/** What tells one roster from another: its tabs, not which one is current, nor how each shows, which the host knows. */
function planesKey(planes: PlaneInfo): string {
    return JSON.stringify([planes.names, planes.colors, planes.chartsheets, planes.visibility]);
}

/**
 * Tell the host of the open workbook's sheet tabs, where an edit, an undo or a
 * merge changed them — a sheet inserted, deleted, moved, renamed, hidden or
 * coloured — with the sheet shown now, which the engine's viewer moved with
 * them.
 */
function emitPlanes(s: WasmSession): void {
    if (s.docType() !== "spreadsheet") return;
    const planes = planesOf(s);
    const key = planesKey(planes);
    if (key === rosterKey) return;
    rosterKey = key;
    scope.postMessage({ type: "planes", ...planes });
}

/** Plane `plane`'s tab colour as `#rrggbb`, or `null` for a tab in none. */
function tabColorHex(s: WasmSession, plane: number): string | null {
    const color = s.planeTabColor(plane);
    if (!color) return null;
    return `#${[color.r, color.g, color.b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * How long a font change spends fetching before going ahead without the rest.
 *
 * Checked between rounds, so it bounds the walk down the vendor chain rather
 * than any one fetch — a request already out is always waited for. Past it the
 * change applies with whatever landed and the faces that didn't fall back to the
 * old behaviour: a stand-in now, the real font when it arrives.
 *
 * It used to be the answer to "never leave the user's click unanswered", and was
 * short (1.5s) for that reason. The host now holds the UI visibly while this
 * runs, with a Cancel button (see `BusyModal`), so the user's way out no longer
 * depends on a timer — which frees this to be long enough for a slow connection
 * to actually finish instead of giving up just as the indicator appears.
 */
const FONT_WAIT_CAP_MS = 10_000;

/**
 * Get a family here, in every face the edit will produce, before applying it.
 *
 * These requests go straight to in-flight on the engine side, so the pump never
 * takes them and **nothing re-shapes**: no composed text is waiting on a family
 * the document doesn't use yet, and the edit that follows is the only thing that
 * composes. That is the whole reason this doesn't just kick the pump.
 *
 * `faces` is usually one pair, and more when the selection spans faces — a
 * paragraph with a bold word in it needs both binaries, or the bold word reflows
 * on its own later. Each round asks for the first face that still needs
 * something, so one loop covers all of them, and settling walks the vendor chain
 * a step at a time until nothing is left to ask.
 *
 * Only the engine calls go through the queue; the fetch itself never holds it.
 */
async function ensureFont(family: string, faces: Array<[boolean, boolean]>): Promise<boolean> {
    const deadline = performance.now() + FONT_WAIT_CAP_MS;
    for (;;) {
        const request = await onSession((live) => {
            // The characters the font will have to render. Nothing selected
            // means nothing on screen is about to change — no reflow to avoid.
            const characters = live.selectedText();
            if (characters === "") return null;
            for (const [bold, italic] of faces) {
                const next = live.requestFont(family, bold, italic, characters);
                if (next) return next;
            }
            return null;
        });
        if (!request) return true;
        if (performance.now() > deadline) return false;
        const binaries = await fetchFontBinaries(request, fetch, fontMemory, googleFontEndpoint);
        await onSession((live) => live.completeFontRequest(BigInt(request.id), binaries));
    }
}

async function handle(request: EngineRequestEnvelope): Promise<void> {
    const id = request._id;
    const handler = handlers[request.type];
    // Recorded before it is applied, so the state survives even if this session
    // is the one being replaced. Latest wins.
    if (STICKY_REQUESTS.has(request.type) || handler?.sticky) sticky.set(stickyKey(request), request);
    try {
        if (handler) {
            const result = await handler.handle(request as never, engineWorker);
            if (result instanceof Transferring) reply(id, result.value, undefined, result.transfer);
            else reply(id, result);
            return;
        }
        const msg = request as WorkerRequestEnvelope;
        switch (msg.type) {
            case "init": {
                await initEngine({ module_or_path: msg.module });
                fonts = msg.fonts;
                geography = msg.geography;
                formatWasms = msg.formatWasms;
                if (msg.googleFontFamilies) googleFontFamilies = msg.googleFontFamilies;
                googleFontEndpoint = msg.googleFontEndpoint;
                if (msg.enableCanvasFonts) canvasText = await createCanvasText();
                reply(id, undefined);
                break;
            }
            case "start": {
                if (!fonts) throw new Error("engine worker: start before init");
                // Start first, release second. A refusal — a spent quota, an
                // unreachable permit service — must leave whatever is already
                // open exactly as it was, so the previous session is only
                // dropped once its replacement exists. The two overlap for one
                // statement, and the new one holds no document yet.
                //
                // Freeing is explicit because dropping the JS handle does not
                // release the Rust side, and a session holds a whole parsed
                // document.
                //
                // The package's own fonts go in with the session itself — the
                // office-compatible fonts by URL, and the Google font catalog,
                // which is what makes a referenced web family orderable at all —
                // and so do the countries a region map draws, by URL, for the
                // font pump to fetch once a map asks for them. A catalog of the
                // wrong shape is a refusal like any other.
                const started = await startSession(msg.config, fonts, googleFontFamilies, geography);
                // The host's own fonts go in before the swap, for the same
                // reason: a URL font of the wrong shape rejects here, and the
                // open document stays as it was.
                try {
                    for (const bytes of hostLocalFonts) started.registerLocalFont(bytes);
                    started.registerUrlFonts(hostUrlFonts);
                    if (canvasText) started.setCanvasText(canvasText);
                } catch (error) {
                    started.free();
                    throw error;
                }
                // Nor does a slide show it played: the host takes its canvas
                // down as the open starts.
                stopSlideShow();
                session?.free();
                session = started;
                // Nothing of the last session's background work carries over.
                stopBackground();
                dropThumbnails();
                // Nor does the last view pushed to Rust: the new session has
                // no viewport yet, so the host's next `setViewport` (the open
                // path sends one) must reach it even at an unchanged size —
                // deduped against the old session's, it never would, and the
                // document would paint nothing until the viewport resized.
                // Each viewer the host added joins it, under the index it had,
                // before the settings replayed below name it.
                for (let v = 0; v < viewers.length; v++) {
                    const host = viewers[v]!;
                    host.width = host.height = host.dpr = Number.NaN;
                    host.scrollX = host.scrollY = host.zoom = Number.NaN;
                    if (v !== VIEWER) session.addViewer();
                    if (host.canvas) session.attach(v, host.canvas);
                }
                // A fresh session clears any prior poisoned-render state.
                renderPoisoned = false;
                // Carry the perf toggle onto the new session, so its
                // per-frame phase timing matches the active counter.
                if (perf.enabled) session.setPerf(true);
                // Replay the host's presentation state into it. Stripped of its
                // correlation id: the client was answered when the message
                // first arrived, and answering twice would resolve a promise
                // that is already settled.
                for (const recorded of sticky.values()) {
                    const replay = { ...recorded };
                    delete replay._id;
                    await handle(replay);
                }
                reply(id, session.entitlements());
                break;
            }
            case "startSlideShowPreview": {
                if (!session) throw new Error("engine worker: startSlideShowPreview before start");
                stopSlideShow();
                session.startSlideShowPreview(VIEWER, msg.slide, msg.play, msg.canvas);
                slideShow = "preview";
                scheduleSlideShowFrame(0);
                reply(id, undefined);
                break;
            }
            case "startSlideShow": {
                if (!session) throw new Error("engine worker: startSlideShow before start");
                stopSlideShow();
                // A deck's the engine plays; any other document's pages the
                // worker plays itself.
                if (session.docType() === "presentation") {
                    const slide = msg.slide ?? shownSlides(session)[0] ?? 0;
                    session.startSlideShow(slide, msg.canvas, msg.width, msg.height);
                } else {
                    pageShow = startPageShow(session, msg.slide ?? 0, msg.canvas, msg.width, msg.height);
                }
                slideShow = "show";
                slideShowSurface = { canvas: msg.canvas, width: msg.width, height: msg.height };
                const mirror = msg.mirror;
                const context = mirror?.canvas.getContext("2d");
                if (mirror && context) {
                    Object.assign(mirror.canvas, { width: mirror.width, height: mirror.height });
                    slideShowMirror = { canvas: mirror.canvas, context, slide: mirror.slide };
                }
                playSlideShowInItsFonts();
                reply(id, undefined);
                break;
            }
            case "slideShowInput": {
                if (!session || slideShow !== "show") break;
                let input: SlideShowInput;
                if (msg.input === "firstSlide" || msg.input === "lastSlide") {
                    // The first or last slide a deck's show shows; a page
                    // show's first or last page.
                    const shown = pageShow ? [0, pageShow.count - 1] : shownSlides(session);
                    const slide = msg.input === "firstSlide" ? shown[0] : shown.at(-1);
                    if (slide === undefined) break;
                    input = { goToSlide: slide };
                } else {
                    input = msg.input;
                }
                // A slide number typed past the last slide goes nowhere.
                const count = pageShow?.count ?? slideCount(session);
                if (typeof input === "object" && "goToSlide" in input && input.goToSlide >= count) break;
                if (typeof input === "object" && "resize" in input) {
                    slideShowResize = input;
                    scheduleSlideShowFrame(0);
                    break;
                }
                try {
                    const status = pageShow ? stepPageShow(pageShow, input) : session.slideShowInput(input);
                    reportSlideShow(status);
                    scheduleSlideShowFrame(status.nextFrame);
                } catch {
                    endSlideShowPlaying();
                }
                break;
            }
            case "resizeSlideShowMirror": {
                if (!slideShowMirror) break;
                Object.assign(slideShowMirror.canvas, { width: msg.width, height: msg.height });
                // Cleared as it resized: a frame copies the slide onto it again.
                scheduleSlideShowFrame(0);
                break;
            }
            case "endSlideShow": {
                stopSlideShow();
                reply(id, undefined);
                break;
            }
            case "attach": {
                // Held, not handed straight on: a canvas transfers once, and
                // the session that paints into it is replaced per document.
                // An added viewer's new canvas has no size yet: the next view
                // pushed sizes it, at an unchanged size too.
                const v = msg.viewer ?? VIEWER;
                const host = viewers[v]!;
                host.canvas = msg.canvas;
                if (v !== VIEWER) host.width = host.height = host.dpr = Number.NaN;
                session?.attach(v, msg.canvas);
                reply(id, undefined);
                break;
            }
            case "addViewer": {
                // Held like the session's own canvas, and added to the session
                // open now as `start` adds it to each one after. The client
                // hands out the indices in order, so the session's next viewer
                // is the one named.
                if (msg.viewer !== viewers.length)
                    throw new Error(`engine worker: viewer ${msg.viewer} added out of order`);
                viewers.push(viewerHost(msg.canvas));
                if (session) {
                    session.addViewer();
                    session.attach(msg.viewer, msg.canvas);
                    session.setFormattingMarks(msg.viewer, formattingMarks);
                }
                break;
            }
            case "registerFonts": {
                // Held, not registered on the open session: its font system
                // was built when its document opened, so they reach the
                // sessions `start` starts from here on.
                hostLocalFonts.push(...msg.local);
                hostUrlFonts.push(...msg.url);
                break;
            }
            case "guessCsvDelimiter": {
                reply(id, guessCsvDelimiter(new Uint8Array(msg.bytes)));
                break;
            }
            case "open":
            case "openRemote": {
                if (!session) throw new Error(`engine worker: ${msg.type} before start`);
                // A format the main wasm leaves out opens in its format wasm, and
                // so does the RTF embedded in a DOCX: it is added — and loaded,
                // the first time — before anything else of the open happens.
                if (msg.type === "open") {
                    await addFormatWasmFor(
                        session,
                        msg.format,
                        (name) => formatWasmUrl(formatWasms, name),
                        new Uint8Array(msg.bytes),
                    );
                }
                // Hold the first paint until the host applies this document's
                // spacing (see `awaitingSpacing`).
                awaitingSpacing = true;
                if (msg.type === "open") {
                    session.open(new Uint8Array(msg.bytes), {
                        format: msg.format ?? null,
                        delimiter: msg.delimiter ?? null,
                    });
                } else session.openRemote(msg.url, fetchSync);
                reply(id, openedLayout(session));
                opened(session);
                break;
            }
            case "authenticate": {
                if (!session) throw new Error("engine worker: authenticate before start");
                // A refused password leaves the document waiting for another,
                // which the layout says; the host asks again.
                session.authenticate(msg.password);
                reply(id, openedLayout(session));
                opened(session);
                break;
            }
            case "setViewport": {
                const v = msg.viewer ?? VIEWER;
                viewers[v]!.viewportSeq = msg.seq;
                if (session) applyViewport(session, v, msg.viewport, msg.anchorShift);
                scheduleFrame();
                break;
            }
            case "goToPage": {
                const v = msg.viewer ?? VIEWER;
                viewers[v]!.viewportSeq = msg.seq;
                if (session) {
                    const before = session.viewState(v);
                    const composed = session.firstUncomposedPage(VIEWER);
                    session.goToPage(v, msg.index);
                    // A flow document composes up to the page a jump goes to,
                    // and to its end for a page past it, its total known
                    // then: that jump goes to its last page.
                    const total = session.pageCount(v);
                    if (total !== undefined && total > 0 && msg.index >= total) session.goToPage(v, total - 1);
                    // Adopt the viewer's resulting (clamped) scroll as our
                    // last-known view, and count the jump into its anchor
                    // shift (see adoptScroll). The next frame streams the new
                    // scroll + current page back (see emitPageViews).
                    adoptScroll(session, v, before);
                    // The pages the jump composed, posted as a compose-ahead
                    // step posts its own, so the host counts them as it lands.
                    if (session.firstUncomposedPage(VIEWER) !== composed) {
                        scope.postMessage({ type: "composed", layout: layoutOf(session) });
                    }
                }
                scheduleFrame();
                break;
            }
            case "goToRect": {
                viewers[VIEWER]!.viewportSeq = msg.seq;
                // Whether the page is there to land on.
                let landed = false;
                if (session) {
                    const { x0, y0, x1, y1 } = msg.rect;
                    const before = session.viewState(VIEWER);
                    const composed = session.firstUncomposedPage(VIEWER);
                    session.goToRect(VIEWER, msg.index, x0, y0, x1, y1, msg.alignment);
                    // A flow document composes up to the page, as a `goToPage`
                    // jump does, and to its end for a page past it, its total
                    // known then: the rect lands on none of those.
                    const total = session.pageCount(VIEWER);
                    landed = total === undefined || msg.index < total;
                    // Adopt the resulting scroll, as `goToPage` does.
                    adoptScroll(session, VIEWER, before);
                    // The pages the jump composed, posted as `goToPage` posts them.
                    if (session.firstUncomposedPage(VIEWER) !== composed) {
                        scope.postMessage({ type: "composed", layout: layoutOf(session) });
                    }
                }
                scheduleFrame();
                // The view has landed, or not: answer a caller that waits on it.
                reply(id, landed);
                break;
            }
            case "goToDestination": {
                viewers[VIEWER]!.viewportSeq = msg.seq;
                // A destination the document can't resolve leaves the view; one
                // that lands may set the zoom as well as the scroll, so adopt
                // both, as `zoomToRect` does.
                const before = session?.viewState(VIEWER);
                const view = safeRead(
                    () => session?.portable.goToDestination(VIEWER, msg.destination, msg.alignment) ?? null,
                    null,
                );
                if (session) adoptView(session, VIEWER, before);
                reply(id, view);
                scheduleFrame();
                break;
            }
            case "goToBookmark": {
                viewers[VIEWER]!.viewportSeq = msg.seq;
                if (session) {
                    const before = session.viewState(VIEWER);
                    session.wordprocessing.goToBookmark(VIEWER, msg.name, msg.alignment);
                    // Adopt the resulting scroll, as `goToRect` does.
                    adoptScroll(session, VIEWER, before);
                }
                scheduleFrame();
                break;
            }
            case "goToParagraph": {
                viewers[VIEWER]!.viewportSeq = msg.seq;
                if (session) {
                    const before = session.viewState(VIEWER);
                    session.wordprocessing.goToParagraph(VIEWER, msg.paragraph, msg.alignment);
                    // Adopt the resulting scroll, as `goToRect` does.
                    adoptScroll(session, VIEWER, before);
                }
                scheduleFrame();
                break;
            }
            case "zoomAtPoint": {
                viewers[VIEWER]!.viewportSeq = msg.seq;
                if (session) {
                    const before = session.viewState(VIEWER);
                    session.zoomAtPoint(VIEWER, msg.zoom, msg.x, msg.y);
                    adoptView(session, VIEWER, before);
                }
                scheduleFrame();
                break;
            }
            case "zoomToRect": {
                viewers[VIEWER]!.viewportSeq = msg.seq;
                if (session) {
                    const before = session.viewState(VIEWER);
                    session.zoomToRect(VIEWER, msg.x, msg.y, msg.width, msg.height);
                    adoptView(session, VIEWER, before);
                }
                scheduleFrame();
                break;
            }
            case "invalidate": {
                if (msg.rect) session?.invalidateRect(VIEWER, msg.rect.x, msg.rect.y, msg.rect.width, msg.rect.height);
                else session?.invalidate(VIEWER);
                scheduleFrame();
                break;
            }
            case "setBackdrop": {
                // Sticky in Rust: re-applied to every subsequent open, so a
                // document opened later keeps the host's backdrop.
                session?.setBackdropColor(msg.viewer ?? VIEWER, msg.color.r, msg.color.g, msg.color.b);
                scheduleFrame();
                break;
            }
            case "setPageBorder": {
                // Sticky in Rust, like the backdrop. Pure paint: the next frame
                // reconciles and repaints the frame around each page, or drops it.
                const v = msg.viewer ?? VIEWER;
                if (msg.color) session?.setPageBorderColor(v, msg.color.r, msg.color.g, msg.color.b);
                else session?.clearPageBorder(v);
                scheduleFrame();
                break;
            }
            case "setBrandingInset": {
                // Sticky in Rust, like the backdrop. The decal moves, so re-post
                // its rect for the attribution link as well as repainting it.
                if (session) {
                    session.setBrandingInset(msg.viewer ?? VIEWER, msg.inset);
                    emitBrandingRects(session);
                }
                scheduleFrame();
                break;
            }
            // NOTE: `setGuideColors` / `setRulerVisible` were removed — guide
            // chrome is now host-rendered (colors are CSS, visibility is DOM), so
            // these messages are no longer sent. The guide render list is pulled
            // via `session.guide()` (to be wired into the frame). The unused
            // request variants and their `WorkerClient` senders are cleaned up in
            // the guide-render pass.
            case "setSpacing": {
                // Padding edges are CSS px and the gaps document points — the
                // wasm boundary multiplies the `px` edges by the dpr into the
                // viewer's device px. Sticky in Rust, like the backdrop.
                const v = msg.viewer ?? VIEWER;
                session?.setSpacing(v, msg.contentPadding, msg.pageGap);
                // The document's spacing is now applied — release the opening
                // paint held since `open` so the first frame is correctly padded.
                if (v === VIEWER) awaitingSpacing = false;
                scheduleFrame();
                break;
            }
            case "setScrollbarSize": {
                // CSS px; the wasm boundary multiplies by the dpr. Sticky in
                // Rust, like the spacing.
                session?.setScrollbarSize(msg.viewer ?? VIEWER, msg.size);
                scheduleFrame();
                break;
            }
            case "setPageWidth": {
                // A view setting of the viewer's, remembered across opens in
                // Rust like the spacing; the next frame composes its pages
                // again at the width.
                session?.setPageWidth(msg.viewer, msg.width);
                scheduleFrame();
                break;
            }
            case "setFit": {
                // Sticky in Rust: the derived zoom re-fits on every resize.
                session?.setFit(VIEWER, msg.fit);
                scheduleFrame();
                break;
            }
            case "setDefaultFit": {
                // Read at the next open, which fits by it before the first frame.
                defaultFit = msg.fit;
                break;
            }
            case "setDpi": {
                // Sticky: replayed into every session `start` starts.
                dpi = msg.dpi;
                if (session) session.setDpi(viewDpiOf(session));
                scheduleFrame();
                break;
            }
            case "setDefaultZoom": {
                // Read at the next open, like the default fit.
                defaultZoom = msg.zoom;
                break;
            }
            case "setScrollMode": {
                // Sticky in Rust, until the next open applies the default.
                session?.setScrollMode(msg.viewer ?? VIEWER, msg.mode);
                scheduleFrame();
                break;
            }
            case "setDefaultScrollMode": {
                // Read at the next open, like the default fit.
                defaultScrollMode = msg.mode;
                break;
            }
            case "setLayoutMode": {
                // Sticky in Rust, like the spacing; the next frame re-stacks.
                session?.setLayoutMode(VIEWER, msg.mode);
                scheduleFrame();
                break;
            }
            case "setPageRotation": {
                // Sticky in Rust, like the spacing; the next frame re-stacks.
                session?.setPageRotation(VIEWER, msg.quarterTurns);
                scheduleFrame();
                break;
            }
            case "setFormattingMarks": {
                // Sticky in Rust, like the backdrop; a full repaint shows or
                // clears the marks on the next frame. Every viewer's, so a
                // deck's notes pane shows them as its slides do.
                formattingMarks = msg.on;
                for (let v = 0; v < viewers.length; v++) session?.setFormattingMarks(v, msg.on);
                scheduleFrame();
                break;
            }
            case "setPerf": {
                // Toggle of the perf counter. Swap the counter and tell the
                // engine to (stop) timing each frame's phases, then paint one
                // frame so an enabled HUD gets a first sample promptly.
                perf = msg.enabled ? new PerformanceCounter() : new NoOpPerformanceCounter();
                perfReportAt = performance.now();
                session?.setPerf(msg.enabled);
                if (msg.enabled) scheduleFrame();
                break;
            }
            case "updateLayout": {
                if (!session) throw new Error("engine worker: updateLayout before open");
                // What can't wait for compose-ahead — a print, a page render —
                // composes through the page it needs now.
                reply(id, composeThrough(session, 0, msg.pageLimit));
                break;
            }
            case "ensureFont": {
                if (!session) throw new Error("engine worker: ensureFont before open");
                // Fire and reply later: `ensureFont` re-enters the queue for each
                // engine call and does its fetching outside it, so the handler
                // itself has nothing to wait for and holds nothing up.
                void ensureFont(msg.family, msg.faces).then((here) => reply(id, here));
                break;
            }
            case "fetchFontOrders": {
                if (!session) throw new Error("engine worker: fetchFontOrders before open");
                // A kick, not a round: this starts the fetches and returns. They
                // land on the event loop and install as jobs of their own, so
                // nothing waits behind the network — see "the font pump" above.
                fetchFontOrders();
                reply(id, undefined);
                break;
            }
            case "settleFonts": {
                if (!session) throw new Error("engine worker: settleFonts before open");
                // Answered once the pump is quiet, not waited for here: the
                // fonts land on the event loop and install as jobs of their
                // own, so this request holds nothing up behind it.
                void fetchFontOrders.settled().then((waited) => reply(id, waited));
                break;
            }
            case "planeInfo": {
                if (!session) throw new Error("engine worker: planeInfo before open");
                const planes = planesOf(session);
                rosterKey = planesKey(planes);
                reply(id, planes);
                break;
            }
            case "goToPlane": {
                if (!session) throw new Error("engine worker: goToPlane before open");
                if (msg.viewer !== undefined && msg.viewer !== VIEWER) {
                    // An added viewer onto another view of the document — a
                    // deck's notes text: it projects the selection there now,
                    // and its own frame composes what it shows.
                    session.goToPlane(msg.viewer, msg.plane);
                    emitSelection(false);
                    scheduleFrame();
                    reply(id, layoutOf(session, msg.viewer));
                    break;
                }
                // Switch the active sheet: the viewer resets to the new plane's
                // top; refresh the selection (a new plane has its own), and
                // repaint. The frame composes the sheet, as after an open, so
                // the layout replied is the one known before it — the frame
                // reports the sheet's pages and extent once it has painted.
                let plane = msg.plane;
                const sheets = sheetCount(session);
                if (sheets > 0 && !loadedSheets.has(sheetIdOf(session, plane % sheets))) {
                    // A sheet shown before the walk reached it loads now, the
                    // host learning its tab's colour at once, and shows on the
                    // plane its file left it on, which the host follows it to.
                    const sheet = plane % sheets;
                    loadSheet(session, sheet);
                    plane = session.spreadsheet.sheetPlane(VIEWER, sheet) ?? plane;
                }
                session.goToPlane(VIEWER, plane);
                const layout = layoutOf(session);
                layoutAfterPaint = true;
                emitSelection(false);
                selectionAfterPaint = true;
                // The peers' pointers on the plane now shown.
                emitPeerPointers();
                scheduleFrame();
                // After the frame that paints it, the rest of the sheet.
                startComposeAhead(session);
                reply(id, layout);
                break;
            }
            case "setRevisionDisplay": {
                chosenRevisionDisplay = msg.display;
                if (!showsRevisions(session)) {
                    reply(id, null);
                    break;
                }
                // What was composed composes again, by the frame: the layout
                // replied is the one known before it, and the selection is
                // projected onto what the frame shows.
                session.wordprocessing.setRevisionDisplay(msg.display);
                const layout = layoutOf(session);
                emitSelection(false);
                selectionAfterPaint = true;
                scheduleFrame();
                // Then the rest, as a display hides or brings back whole pages.
                startComposeAhead(session);
                reply(id, layout);
                break;
            }
            case "revisionDisplay": {
                if (!session) throw new Error("engine worker: revisionDisplay before open");
                reply(id, session.wordprocessing.revisionDisplay());
                break;
            }
            case "wordprocessingOutline": {
                // One with no items with no open / non-word doc.
                reply(
                    id,
                    safeRead(() => session?.wordprocessing.outline(), { items: [] }),
                );
                break;
            }
            case "revisionGroups": {
                // A read that lays the document out as far as its changes'
                // pages, with the layout after it, as `officeComments` is.
                reply(id, {
                    groups: session ? listedRevisionGroups(session) : [],
                    layout: session
                        ? layoutOf(session)
                        : { firstUncomposedPage: 0, scrollSize: { width: 0, height: 0 } },
                });
                break;
            }
            case "revisionGeometry": {
                // A read of the pages composed; none with no open / non-word doc.
                reply(
                    id,
                    safeRead(() => session?.wordprocessing.revisionGeometry(msg.plane, msg.page) ?? [], []),
                );
                break;
            }
            case "bodyBox": {
                // A read of the pages composed; null with no open / non-word doc.
                reply(
                    id,
                    safeRead(
                        () => session?.wordprocessing.layout.plane(msg.plane).page(msg.page).bodyBox() ?? null,
                        null,
                    ),
                );
                break;
            }
            case "headerBox": {
                // A read of the pages composed; null with no open / non-word doc.
                reply(
                    id,
                    safeRead(
                        () => session?.wordprocessing.layout.plane(msg.plane).page(msg.page).headerBox() ?? null,
                        null,
                    ),
                );
                break;
            }
            case "footerBox": {
                // A read of the pages composed; null with no open / non-word doc.
                reply(
                    id,
                    safeRead(
                        () => session?.wordprocessing.layout.plane(msg.plane).page(msg.page).footerBox() ?? null,
                        null,
                    ),
                );
                break;
            }
            case "pageSlot": {
                // A read of the pages composed; null with no open / non-word doc.
                reply(
                    id,
                    safeRead(() => session?.wordprocessing.layout.plane(msg.plane).page(msg.page).slot() ?? null, null),
                );
                break;
            }
            case "sectionCount": {
                // A read of the model; 0 with no open / non-word doc.
                reply(
                    id,
                    safeRead(() => session?.wordprocessing.model.root.sectionCount() ?? 0, 0),
                );
                break;
            }
            case "noteRefs": {
                // A read of the model; none with no open / non-word doc.
                reply(
                    id,
                    safeRead(() => session?.wordprocessing.model.root.noteRefs() ?? [], []),
                );
                break;
            }
            case "sectionProperties": {
                // A read of the model; null with no open / non-word doc.
                reply(
                    id,
                    safeRead(() => session?.wordprocessing.model.root.section(msg.section).properties() ?? null, null),
                );
                break;
            }
            case "selectionRevisionIds": {
                // None with no open / non-word doc.
                reply(
                    id,
                    safeRead(() => session?.wordprocessing.selectionRevisionIds() ?? [], []),
                );
                break;
            }
            case "renderThumbnail": {
                if (!session) throw new Error("engine worker: renderThumbnail before open");
                // A one-off preview, now, such as a slide layout's.
                const raster = straightened(rasterPage(session, msg.plane, msg.index, msg.scale, true));
                reply(id, raster, undefined, [raster.rgba]);
                break;
            }
            case "setPrintSetup": {
                if (!session) throw new Error("engine worker: setPrintSetup before open");
                // Kept once the engine has taken it: it refuses a value it doesn't know.
                printSetup = printBy(session, msg.setup);
                reply(id, printSetup);
                break;
            }
            case "printPlane": {
                if (!session) throw new Error("engine worker: printPlane before open");
                reply(
                    id,
                    printingBy(session, msg.setup, (s) => s.printPlane(msg.plane)),
                );
                break;
            }
            case "printPageCount": {
                if (!session) throw new Error("engine worker: printPageCount before open");
                reply(
                    id,
                    printingBy(session, msg.setup, (s) => s.printPageCount(msg.plane)),
                );
                // The pages counted may be shown, and have been laid out again:
                // the engine repaints them whole, so a frame paints them.
                scheduleFrame();
                break;
            }
            case "renderPrintPage": {
                if (!session) throw new Error("engine worker: renderPrintPage before open");
                const { plane, index, scale } = msg;
                const page = printingBy(session, msg.setup, (s) => s.renderPrintPageToRgba(plane, index, scale));
                const raster = straightened(rasterOf(page));
                reply(id, raster, undefined, [raster.rgba]);
                break;
            }
            case "queueThumbnail": {
                // The strip's render, queued for the background, to run nearest
                // the strip's focus once the reader is quiet. One that replaces
                // an earlier request for the page answers that one with nothing.
                const earlier = thumbnails.get(msg.index);
                if (earlier) reply(earlier.id, null);
                thumbnails.set(msg.index, { id, plane: msg.plane, scale: msg.scale });
                lanes.wake();
                break;
            }
            case "cancelThumbnail": {
                const queued = thumbnails.get(msg.index);
                if (queued) {
                    thumbnails.delete(msg.index);
                    reply(queued.id, null);
                }
                break;
            }
            case "dropThumbnails": {
                dropThumbnails();
                break;
            }
            case "history": {
                if (!session) throw new Error("engine worker: history before open");
                applyHistory(session, msg.op);
                const layout = layoutOf(session);
                // The edit (or its undo/redo) may have moved or deleted
                // selected objects — refresh the selection overlay.
                emitSelection(false);
                emitHistory();
                emitPlanes(session);
                scheduleFrame();
                startComposeAhead(session);
                reply(id, layout);
                break;
            }
            case "selectText": {
                // Selection is presence, not an edit: nothing in the document
                // changes, so no repaint — only the overlay geometry updates. The
                // host has already routed the gesture's domain on a `hitTest`, so
                // it calls the matching per-domain picker; the session carries the
                // two points + options to the open document's engine, which
                // hit-tests its own layout and lands the caret / range.
                if (session) {
                    const v = msg.viewer ?? VIEWER;
                    const before = session.viewState(VIEWER)[5] ?? -1;
                    const frontier = session.frontier();
                    const geometry = session.selectText(
                        v,
                        msg.anchor.x,
                        msg.anchor.y,
                        msg.focus.x,
                        msg.focus.y,
                        msg.options,
                    );
                    // The geometry a select answers is the viewer's it was made
                    // in; the report's own is the session's viewer's, read
                    // afresh for a select made in another.
                    emitSelection(true, v === VIEWER ? geometry : undefined, msg.dragging);
                    refreshChrome(session, before);
                    // An edit-mode press into a deck's notes not written yet
                    // writes them, and a double-click in a word document's
                    // margin showing no header or footer makes one — an undo
                    // step, which composes and paints again, and which the
                    // host hears of as a change.
                    const stepped = session.frontier() !== frontier;
                    if (v !== VIEWER || stepped) {
                        emitHistory(stepped);
                        scheduleFrame();
                    }
                }
                break;
            }
            case "selectObjects": {
                if (session) {
                    const before = session.viewState(VIEWER)[5] ?? -1;
                    emitSelection(
                        true,
                        session.selectObjects(
                            VIEWER,
                            msg.anchor.x,
                            msg.anchor.y,
                            msg.focus.x,
                            msg.focus.y,
                            msg.mode,
                            msg.enclose,
                        ),
                    );
                    refreshChrome(session, before);
                }
                break;
            }
            case "selectPages": {
                // Whole pages from a thumbnail gesture. Only a PDF and a deck
                // respond; any other doc type leaves its selection as it was.
                if (session) {
                    const before = session.viewState(VIEWER)[5] ?? -1;
                    emitSelection(true, session.selectPages(VIEWER, msg.anchor, msg.focus, msg.mode));
                    refreshChrome(session, before);
                }
                break;
            }
            case "selectSheetCells": {
                if (session) {
                    emitSelection(
                        true,
                        session.selectSheetCells(
                            VIEWER,
                            msg.anchor.x,
                            msg.anchor.y,
                            msg.focus.x,
                            msg.focus.y,
                            msg.options,
                        ),
                        msg.dragging,
                    );
                }
                break;
            }
            case "selectTableCells": {
                // A block inside a graphic frame's table — the drawing cousin of
                // `selectSheetCells`. Presence like every picker; `refreshChrome`
                // because leaving a shape's text moves the ruler origin back off
                // that frame (a caret in a *cell* anchors no ruler).
                if (session) {
                    const before = session.viewState(VIEWER)[5] ?? -1;
                    emitSelection(
                        true,
                        session.selectTableCells(
                            VIEWER,
                            msg.anchor.x,
                            msg.anchor.y,
                            msg.focus.x,
                            msg.focus.y,
                            msg.options,
                        ),
                    );
                    refreshChrome(session, before);
                }
                break;
            }
            case "widenSheetSelection": {
                // Presence, not an edit: the selection re-stated over whole
                // rows or columns, as Shift+Space and Ctrl+Space do.
                if (session) {
                    emitSelection(true, session.widenCellSelection(VIEWER, msg.to));
                    refreshChrome(session);
                }
                break;
            }
            case "selectCellAddresses": {
                // Presence: cells named as A1 text, on the sheet they name — which
                // the engine loads — or the one shown. The answer is that sheet's
                // plane, for the host to show; a refusal throws, and rejects.
                if (session) {
                    emitSelection(true, session.selectCells(VIEWER, msg.ranges, msg.activeCell));
                    refreshChrome(session);
                }
                reply(id, session ? selectedPlane(session) : null);
                break;
            }
            case "getCellContent": {
                // A pure read: the cells an A1 range names, on the sheet shown for
                // one naming none, as plain values; the engine loads their sheet. A
                // refusal throws, and rejects.
                reply(id, session ? session.spreadsheet.cellContent(onShownSheet(session, msg.range)) : null);
                break;
            }
            case "getCellRects": {
                // Where an A1 range stands on its sheet, page by page; the engine
                // composes the sheet if it isn't shown. A refusal throws, and
                // rejects.
                reply(id, session ? cellRectsOf(session, msg.range, msg.anySheet === true) : null);
                break;
            }
            case "selectTableRows":
            case "selectTableColumns":
            case "selectTable": {
                // The three point-free widenings of a table selection. Grouped
                // because they differ only in which verb runs: same presence-only
                // shape, same chrome refresh, and each declines on its own when
                // the selection is not in a table.
                if (session) {
                    const before = session.viewState(VIEWER)[5] ?? -1;
                    emitSelection(
                        true,
                        msg.type === "selectTableRows"
                            ? session.selectTableRows(VIEWER)
                            : msg.type === "selectTableColumns"
                              ? session.selectTableColumns(VIEWER)
                              : session.selectTable(VIEWER),
                    );
                    refreshChrome(session, before);
                }
                break;
            }
            case "selectSheetColumns": {
                // A header-band gesture: whole columns (x resolves them, y ignored)
                // — like `selectSheetCells`, presence only, no repaint.
                if (session) {
                    emitSelection(
                        true,
                        session.selectSheetColumns(
                            VIEWER,
                            msg.anchor.x,
                            msg.anchor.y,
                            msg.focus.x,
                            msg.focus.y,
                            msg.options,
                        ),
                        msg.dragging,
                    );
                }
                break;
            }
            case "selectSheetRows": {
                if (session) {
                    emitSelection(
                        true,
                        session.selectSheetRows(
                            VIEWER,
                            msg.anchor.x,
                            msg.anchor.y,
                            msg.focus.x,
                            msg.focus.y,
                            msg.options,
                        ),
                        msg.dragging,
                    );
                }
                break;
            }
            case "selectSheet": {
                // The corner box: the whole sheet.
                if (session) {
                    emitSelection(true, session.selectSheet(VIEWER));
                    // Selecting all leaves any text edit, so the ruler's "0"
                    // returns from the frame to the page origin.
                    refreshChrome(session);
                }
                break;
            }
            case "moveTextCaret": {
                // A caret-move key: presence only, like a text drag — the
                // session re-lands the caret and returns the fresh geometry.
                if (session) {
                    // `movement` is the declared `TextCaretMove` string; it decodes
                    // straight into the engine's caret-move enum at the boundary.
                    emitSelection(true, session.moveTextCaret(VIEWER, msg.movement, msg.extend));
                    // A caret that crosses into another text frame moves the
                    // ruler's "0"; within one frame this no-ops on the gate.
                    refreshChrome(session);
                }
                break;
            }
            case "moveCellSelection": {
                // An arrow on the grid: presence only, as a caret move is.
                if (session) emitSelection(true, session.moveCellSelection(VIEWER, msg.movement, msg.extend));
                break;
            }
            case "editCellEntry": {
                // The text being typed into a cell: no document edit, but the
                // grid draws it over the cell, so the frame paints it.
                cellEntries++;
                if (session) {
                    emitSelection(true, session.editCellEntry(VIEWER, msg.edit));
                    scheduleFrame();
                }
                break;
            }
            case "clearSelection": {
                if (session) {
                    emitSelection(true, session.clearSelection(VIEWER));
                    // Clearing a text edit returns the ruler's "0" to the page origin.
                    refreshChrome(session);
                }
                break;
            }
            case "hitTest": {
                // Pick: the whole hit under this viewport point (entity + text
                // caret), the read behind the host's hover cursor and click
                // routing. A pure read over the live layout — no edit, no repaint.
                // The wasm returns the doc-tagged `UDocHit` object directly (like
                // `selection`) — the typed boundary, no parse.
                reply(id, session ? session.hitTest(VIEWER, msg.x, msg.y) : "none");
                break;
            }
            case "mintId": {
                // Allocate a fresh CRDT-safe id for a host building a new object
                // to insert — a pure read, no edit. `null` with no open document
                // or a doc type that mints no ids.
                reply(id, session ? (session.mintId() ?? null) : null);
                break;
            }
            case "pageIdByIndex": {
                // A pure read: one page's id. Undefined past the last page, or
                // with no open / non-portable doc.
                reply(
                    id,
                    safeRead(() => session?.portable.model.root.pageIdByIndex(msg.index), undefined),
                );
                break;
            }
            case "imagePageInfo": {
                // A pure read: one image page's manifest entry. Null past the
                // last page, or with no open / non-image doc.
                reply(
                    id,
                    safeRead(() => session?.image.model.root.pageInfoByIndex(msg.index), null),
                );
                break;
            }
            case "imagePageTakesMarkup": {
                // Whether one image page takes markup — loading it on first
                // read. False with no open / non-image doc.
                reply(
                    id,
                    safeRead(() => session?.image.model.page(msg.page).takesMarkup(), false),
                );
                break;
            }
            case "pageIds": {
                // A pure read: every page's id, in page order. Empty with no
                // open / non-portable doc.
                reply(
                    id,
                    safeRead(() => session?.portable.model.root.pageIds(), []),
                );
                break;
            }
            case "pageMode": {
                // A pure read: the document's `/PageMode`. Null when it gives
                // none, or with no open / non-portable doc.
                reply(
                    id,
                    safeRead(() => session?.portable.model.root.pageMode() ?? null, null),
                );
                break;
            }
            case "search": {
                if (!session) throw new Error("engine worker: search before open");
                // Stateless: the batch comes back with its continuation, and
                // the layout after it — a search lays out the pages its
                // matches are drawn on.
                const batch = session.search(
                    VIEWER,
                    msg.query,
                    msg.options,
                    msg.scope ?? undefined,
                    msg.from ?? undefined,
                );
                // The sheets searched have loaded: a match's shows where the
                // match is, not as its file left it.
                for (const { plane } of batch.matches) if (plane < sheetCount(session)) loadSheetOnce(session, plane);
                reply(id, { batch, layout: layoutOf(session) });
                break;
            }
            case "setPageSubset": {
                if (!session) throw new Error("engine worker: setPageSubset before open");
                session.setPageSubset(msg.pages);
                // The pages re-stack: the next frame moves a view off a page
                // left out and repaints.
                scheduleFrame();
                reply(id, layoutOf(session));
                break;
            }
            case "pageText": {
                if (!session) throw new Error("engine worker: pageText before open");
                // Reading a page lays it out, so the layout after it comes back
                // too, as after a search.
                const text = session.portable.pageText(msg.page) ?? null;
                reply(id, { text, layout: layoutOf(session) });
                break;
            }
            case "pageTextQuads": {
                if (!session) throw new Error("engine worker: pageTextQuads before open");
                const quads = session.portable.pageTextQuads(msg.page, msg.start, msg.end);
                reply(id, { quads, layout: layoutOf(session) });
                break;
            }
            case "searchMatchSelection": {
                // A pure read — null with no open doc or nothing to select.
                reply(
                    id,
                    safeRead(() => session?.searchMatchSelection(msg.location) ?? null, null),
                );
                break;
            }
            case "bindingPlaceSelection": {
                // A pure read — null with no open deck or nothing to select.
                reply(
                    id,
                    safeRead(() => session?.bindingPlaceSelection(msg.bindingPlace) ?? null, null),
                );
                break;
            }
            case "outline": {
                // A read that loads the outline part on first use. One with no
                // items with no open / non-portable doc.
                reply(
                    id,
                    safeRead(() => session?.portable.model.outline.dump(), { items: [] }),
                );
                break;
            }
            case "fontInfoList": {
                // A read that walks the document's fonts on first use. One with
                // no fonts with no open / non-portable doc.
                reply(
                    id,
                    safeRead(() => session?.portable.model.fontInfoList.dump(), { fonts: [] }),
                );
                break;
            }
            case "acroForm": {
                // A read that loads the form part on first use. One with no
                // fields with no open / non-portable doc.
                reply(
                    id,
                    safeRead(() => session?.portable.model.acroForm.dump(), EMPTY_ACRO_FORM),
                );
                break;
            }
            case "formWidget": {
                // A read of the field a widget belongs to, with the widget.
                // Null with no open / non-portable doc.
                reply(id, session ? formWidget(session, msg.page, msg.widget) : null);
                break;
            }
            case "optionalContentProperties": {
                // A read that loads the optional content properties part on
                // first use. Null with no open / non-portable doc.
                reply(
                    id,
                    safeRead(() => session?.portable.model.optionalContentProperties.dump() ?? null, null),
                );
                break;
            }
            case "optionalContentOff": {
                reply(
                    id,
                    safeRead(() => session?.portable.optionalContentOff(), []),
                );
                break;
            }
            case "setOptionalContentGroupOn": {
                // Session state, not an edit: no history, no document change.
                // The switch recomposes what was composed, so the selection's
                // geometry re-posts and a repaint redraws.
                const changed = safeRead(() => session?.portable.setOptionalContentGroupOn(msg.id, msg.on), false);
                if (changed) {
                    emitSelection(false);
                    scheduleFrame();
                }
                reply(id, changed);
                break;
            }
            case "hideAnnotations": {
                // Session state, not an edit, as a layer switch is.
                const changed = safeRead(() => session?.portable.hideAnnotations(msg.targets, msg.hide), false);
                if (changed) {
                    emitSelection(false);
                    scheduleFrame();
                }
                reply(id, changed);
                break;
            }
            case "pageDisplaySize": {
                // A doc-type-agnostic pure read: the page's size as displayed,
                // turned by its rotation, in document points (for the thumbnail
                // strip, whose render comes out turned alike). Zero when there's
                // no doc or the page is out of range / not composed — a read
                // degrades to "unknown" rather than rejecting.
                let size = { width: 0, height: 0 };
                try {
                    if (session) size = session.pageDisplaySize(msg.plane, msg.index);
                } catch {
                    // out of range / not composed — fall through to zero.
                }
                reply(id, size);
                break;
            }
            case "selectObjectsById": {
                // Selection by id: presence, not an edit (like a pointer select),
                // so the new geometry rides back with localChanged: true — the cue
                // to broadcast presence — and nothing repaints.
                // Resolve the page index to its stable id (a portable selection is
                // page-scoped, addressed by id) from the catalog, like
                // `insertObject` does. An empty id list clears, so it needs no page.
                if (session) {
                    const pageId = msg.ids.length === 0 ? "" : session.portable.model.root.pageIdByIndex(msg.page);
                    if (pageId !== undefined) {
                        emitSelection(true, session.setSelection(VIEWER, Selection.objects(pageId, msg.ids)));
                        // An object selection leaves any text edit, so the ruler's
                        // "0" returns from the frame to the page origin.
                        refreshChrome(session);
                    }
                }
                break;
            }
            case "selectedObjects": {
                // A pure read — the ids of the current selection, so a host can
                // act on it by id.
                reply(id, session ? Selection.objectIds(session.selection()) : []);
                break;
            }
            case "selectionGeometry": {
                // A pure read — the local selection's geometry now, after every
                // select sent before it.
                reply(
                    id,
                    safeRead(() => session?.selectionGeometry(VIEWER), EMPTY_SELECTION_GEOMETRY),
                );
                break;
            }
            case "snapTargets": {
                // A pure read — what the selection snaps to as a drag moves
                // it, taken once as the drag starts.
                reply(
                    id,
                    safeRead(() => session?.snapTargets(VIEWER), null),
                );
                break;
            }
            case "selectedAnnotations": {
                // A pure read — the selected annotations' values, found in their
                // page's annotations part, in its paint order.
                reply(id, session ? selectedAnnotations(session) : null);
                break;
            }
            case "pageComments": {
                // A read that loads what it reads: each page's annotations part,
                // reached through the page list, composed or not.
                reply(id, session ? pageComments(session, msg.pages) : []);
                break;
            }
            case "officeComments": {
                // A read that loads what it reads — each comment part, and a
                // docx laid out as far as its comments' pages — with the
                // layout after it.
                reply(id, {
                    comments: session ? officeComments(session) : [],
                    layout: session
                        ? layoutOf(session)
                        : { firstUncomposedPage: 0, scrollSize: { width: 0, height: 0 } },
                });
                break;
            }
            case "commentGeometry": {
                // A read of the pages composed, but for a sheet's or a
                // slide's comments, which it loads.
                const open = session;
                reply(id, open ? safeRead(() => open.commentGeometry(msg.plane, msg.page), []) : []);
                break;
            }
            case "bindingGeometry": {
                // A read of the slide composed, which it loads.
                const open = session;
                reply(id, open ? safeRead(() => open.bindingGeometry(msg.plane, msg.page), []) : []);
                break;
            }
            case "showBindingOption": {
                // The engine composes again what was composed; the next frame
                // paints it, and the caret may sit elsewhere after it.
                const open = session;
                const shown = open ? safeRead(() => open.showBindingOption(msg.option), false) : false;
                if (shown) {
                    scheduleFrame();
                    selectionAfterPaint = true;
                }
                reply(id, shown);
                break;
            }
            case "showBindingOtherwise": {
                // As an option shown: composed again, painted next frame.
                const open = session;
                const shown = open ? safeRead(() => open.showBindingOtherwise(msg.otherwise), false) : false;
                if (shown) {
                    scheduleFrame();
                    selectionAfterPaint = true;
                }
                reply(id, shown);
                break;
            }
            case "pageAnnotations": {
                // A read that loads what it reads, as pageComments.
                reply(id, session ? pageAnnotations(session, msg.pages) : []);
                break;
            }
            case "annotation": {
                const page = msg.page;
                reply(
                    id,
                    safeRead(() => session?.portable.model.page(page).annotation(msg.id).dump() ?? null, null),
                );
                break;
            }
            case "pageMedia": {
                // A read of one composed page's media elements. Empty with no
                // open / non-presentation doc, or a page not composed.
                reply(
                    id,
                    safeRead(
                        () => session?.presentation.layout.plane(session.currentPlane(VIEWER)).page(msg.page).media(),
                        [],
                    ),
                );
                break;
            }
            case "mediaData": {
                // A read that loads the one media part on first use. Null with
                // no open / non-presentation doc, or no such file.
                const file = session ? mediaData(session, msg.media) : null;
                reply(id, file, undefined, file ? [file.bytes] : undefined);
                break;
            }
            case "slidesShow": {
                // A read that loads each slide on first use. Shown where there
                // is none to read: no open / non-presentation doc, or past the
                // last slide.
                reply(id, session ? slidesShow(session, msg.indices) : msg.indices.map(() => true));
                break;
            }
            case "slidesPlay": {
                // A read that loads each slide on first use. Playing nothing
                // where there is none to read.
                reply(id, session ? slidesPlay(session, msg.indices) : msg.indices.map(() => false));
                break;
            }
            case "slideMasters": {
                // A read that loads every slide master and slide layout. None
                // with no open / non-presentation doc.
                reply(id, session ? slideMasters(session) : []);
                break;
            }
            case "slideCount": {
                // A pure read of the deck's root. None with no open /
                // non-presentation doc.
                reply(id, session ? slideCount(session) : 0);
                break;
            }
            case "setDayWidth": {
                // A schedule's timescale alone: what else is open has none. The
                // engine scrolls the viewer showing it, whose scroll we adopt.
                if (session?.docType() === "project" && viewers[msg.viewer]) {
                    const before = session.viewState(msg.viewer);
                    session.project.setDayWidth(msg.viewer, msg.dayWidth, msg.x);
                    adoptScroll(session, msg.viewer, before);
                    scheduleFrame();
                }
                break;
            }
            case "setProjectColumnWidth": {
                // A schedule's table alone, which lays out again.
                if (
                    session?.docType() === "project" &&
                    session.project.setColumnWidth(msg.view, msg.field, msg.width)
                ) {
                    scheduleFrame();
                }
                break;
            }
            case "fitProjectColumn": {
                // A schedule's table alone, which lays out again.
                if (session?.docType() === "project" && session.project.fitColumn(msg.view, msg.field, msg.atLeast)) {
                    scheduleFrame();
                }
                break;
            }
            case "projectColumns": {
                // A read of the table's columns; none for what else is open.
                const open = session;
                reply(id, open?.docType() === "project" ? open.project.columns(msg.view) : []);
                break;
            }
            case "setProjectColumnShown": {
                // A schedule's table alone, which lays out again.
                if (
                    session?.docType() === "project" &&
                    session.project.setColumnShown(msg.view, msg.field, msg.shown)
                ) {
                    scheduleLaidOutAgain(session);
                }
                break;
            }
            case "setProjectDateFormat": {
                // A schedule's table alone, which lays out again: the selected
                // row's cells, the Details panel's, are posted again once its
                // first frame has.
                if (session?.docType() === "project" && session.project.setDateFormat(msg.pattern)) {
                    selectionAfterPaint = true;
                    scheduleLaidOutAgain(session);
                }
                break;
            }
            case "setProjectDurationUnit": {
                // As a date format's: the table lays out again, and the
                // Details panel's cells are posted again after it.
                if (session?.docType() === "project" && session.project.setDurationUnit(msg.unit ?? undefined)) {
                    selectionAfterPaint = true;
                    scheduleLaidOutAgain(session);
                }
                break;
            }
            case "setProjectCostFormat": {
                // As a date format's: the table lays out again, and the
                // Details panel's cells are posted again after it.
                if (session?.docType() === "project" && session.project.setCostFormat(msg.costs)) {
                    selectionAfterPaint = true;
                    scheduleLaidOutAgain(session);
                }
                break;
            }
            case "selectProjectRows": {
                // A press or drag in either of a schedule's panes: presence
                // only. The report's geometry is the session's viewer's, read
                // afresh for a select made in the Gantt's.
                if (session?.docType() === "project" && msg.viewer < viewers.length) {
                    const geometry = session.project.selectRows(
                        msg.viewer,
                        msg.anchor.x,
                        msg.anchor.y,
                        msg.focus.x,
                        msg.focus.y,
                        msg.extend,
                        msg.click === true,
                    );
                    emitSelection(true, msg.viewer === VIEWER ? geometry : undefined, msg.dragging);
                }
                break;
            }
            case "moveRowSelection": {
                // An arrow on a schedule's rows: presence only, as a cell move is.
                if (session?.docType() === "project") {
                    emitSelection(true, session.project.moveRowSelection(VIEWER, msg.movement, msg.extend));
                }
                break;
            }
            case "toggleProjectRow":
            case "collapseSelectedRows": {
                // A schedule's rows collapse or expand: both panes lay out
                // again, which moves the rows the selection holds, and may
                // hand it to the row a collapse hid it under. Its geometry
                // follows each pane's next paint.
                if (session?.docType() === "project") {
                    const changed =
                        msg.type === "toggleProjectRow"
                            ? session.project.toggleRow(VIEWER, msg.row)
                            : session.project.collapseSelectedRows(VIEWER, msg.collapsed);
                    if (changed) {
                        selectionAfterPaint = true;
                        scheduleFrame();
                    }
                }
                break;
            }
            case "projectBaselines": {
                // A read of what the projects offer, loaded with the Gantt's
                // layout; nothing for what else is open.
                const open = session;
                reply(id, open?.docType() === "project" ? open.project.baselines() : []);
                break;
            }
            case "setProjectBaseline": {
                // Both panes lay out again: the Gantt's bars and the table's
                // Baseline columns.
                if (session?.docType() === "project" && session.project.setBaseline(msg.project, msg.shown)) {
                    scheduleLaidOutAgain(session);
                }
                break;
            }
            case "ganttOpening": {
                // A read of the Gantt as laid out: none before a viewer lays
                // it out, nor for what else is open.
                const open = session;
                reply(id, open?.docType() === "project" ? (open.project.ganttOpening() ?? null) : null);
                break;
            }
            case "slideId": {
                // A pure read of the slide order.
                const open = session;
                reply(
                    id,
                    open ? (safeRead(() => open.presentation.model.root.slideIds(), [])[msg.index] ?? null) : null,
                );
                break;
            }
            case "slideIndex": {
                // A pure read of the slide order.
                const open = session;
                const index = open
                    ? safeRead(() => open.presentation.model.root.slideIds(), []).indexOf(msg.slide)
                    : -1;
                reply(id, index < 0 ? null : index);
                break;
            }
            case "slideLayoutId": {
                // A read that loads the slide on first use. None with no open /
                // non-presentation doc, or past the last slide.
                reply(id, session ? slideLayoutId(session, msg.index) : null);
                break;
            }
            case "slideSections": {
                // A pure read of the deck's root. None with no open /
                // non-presentation doc.
                reply(id, session ? slideSections(session) : []);
                break;
            }
            case "automation": {
                // A read that loads the automation part on first use. None for
                // a plain deck or Word document, or with no open doc or any
                // other.
                reply(id, session ? automation(session) : null);
                break;
            }
            case "automationBindings": {
                // A read that loads every slide, laying none out. None with no
                // open doc, or one neither a deck nor a Word document.
                reply(id, session ? automationBindings(session) : null);
                break;
            }
            case "slideBindingRanges": {
                // A read that loads every slide, laying none out. None with no
                // open / non-presentation doc.
                reply(id, session ? slideBindingRanges(session) : []);
                break;
            }
            case "sheetIdByIndex": {
                // A pure read: one sheet's id. Undefined past the last sheet, or
                // with no open / non-spreadsheet doc.
                reply(
                    id,
                    safeRead(() => session?.spreadsheet.model.root.sheetIdByIndex(msg.index), undefined),
                );
                break;
            }
            case "setSelection": {
                // Agnostic id-addressed selection set (presentation shapes, etc.):
                // presence, not an edit — the new geometry rides back with
                // localChanged: true (the cue to broadcast presence) and nothing
                // repaints. The doc-type-neutral twin of `selectObjectsById`.
                if (session) {
                    emitSelection(true, session.setSelection(VIEWER, msg.selection));
                    // The set selection may enter or leave a text edit, moving the
                    // ruler's "0" between the frame and the page origin.
                    refreshChrome(session);
                }
                break;
            }
            case "selection": {
                // A pure read — the current selection as the tagged UDocSelection
                // (or null), so a host can see the selection whatever the
                // doc type.
                reply(id, session ? (session.selection() ?? null) : null);
                break;
            }
            case "copy": {
                // Capture the selection as a doc-tagged `UDocFragment` for the
                // system clipboard — a pure read, no edit. The wasm returns the
                // fragment directly, or `undefined` when nothing copyable is
                // selected; `null` with no open document.
                reply(id, session ? (session.copy() ?? null) : null);
                break;
            }
            case "plainText": {
                // Project a copied fragment to its `text/plain` flavor — a pure
                // read over the passed fragment; `""` with no open document.
                reply(id, session ? session.plainText(msg.fragment) : "");
                break;
            }
            case "moveToCell": {
                if (!session) throw new Error("engine worker: moveToCell before open");
                // A selection change, or a committing edit where Tab passes
                // the last cell and adds a row: answered as one either way.
                session.moveToCell(VIEWER, msg.forward);
                const layout = layoutOf(session);
                emitSelection(false);
                emitHistory();
                scheduleFrame();
                startComposeAhead(session);
                reply(id, layout);
                break;
            }
            case "moveToRevisionGroup":
            case "selectRevisionGroup": {
                if (!session) throw new Error(`engine worker: ${msg.type} before open`);
                // Presence, not an edit, as the table widenings are: the
                // selection moved onto the next or previous tracked change, or
                // the one a review pane picked, its geometry answered for the
                // host to bring into view.
                const before = session.viewState(VIEWER)[5] ?? -1;
                const geometry =
                    msg.type === "moveToRevisionGroup"
                        ? session.wordprocessing.moveToRevisionGroup(VIEWER, msg.forward)
                        : session.wordprocessing.selectRevisionGroup(VIEWER, msg.ids);
                emitSelection(true, geometry);
                refreshChrome(session, before);
                reply(id, geometry);
                break;
            }
            case "executeOnSelection": {
                const name = selectionEditKind(msg.edit);
                if (name === "worksheet.commitCellEntry") cellEntries++;
                if (!session) throw new Error("engine worker: executeOnSelection before open");
                // A committing edit on the current selection. The edit names no
                // ids: the open document's engine binds it to the live selection
                // and the matching command (a portable object or annotation
                // command, a shape command) — the id resolution the worker used
                // to do (`runOnSelection`) now lives in Rust. Tag the caller's
                // edit with the open doc type for the typed boundary (see
                // {@link taggedSelectionEdit}). A delete edit additionally clears
                // the now-dangling selection.
                session.executeOnSelection(VIEWER, taggedSelectionEdit(msg.edit, session.docType()));
                const layout = layoutOf(session);
                if (
                    name === "object.deleteObjects" ||
                    name === "annotation.deleteAnnotations" ||
                    name === "shape.deleteShapes"
                ) {
                    session.clearSelection(VIEWER);
                }
                emitSelection(false);
                emitHistory();
                // A workbook's `createWorksheet` adds a sheet.
                emitPlanes(session);
                scheduleFrame();
                startComposeAhead(session);
                reply(id, layout);
                break;
            }
            case "execute": {
                if (!session) throw new Error("engine worker: execute before open");
                // The generic write seam: run a host-crafted UDocCommand
                // straight through the wasm `execute` ABI. Page edits, object
                // inserts, and host commands all arrive here as built commands; the
                // selection edits are the only writes that don't (they need
                // server-side selection resolution — see `executeOnSelection`). A
                // committing edit, so the layout rides back, the selection
                // geometry re-posts, history updates, and a repaint redraws.
                //
                // `execute` says what the command did, never a selection: the
                // selection is left as it was, and re-posts after the layout,
                // so its geometry is the edited page's. What the command did
                // rides back with the layout, for whoever sent it.
                const outcome = exec(session, msg.command);
                const layout = layoutOf(session);
                emitSelection(false);
                emitHistory();
                emitPlanes(session);
                scheduleFrame();
                startComposeAhead(session);
                reply(id, outcome ? { ...layout, outcome } : layout);
                break;
            }
            case "listTools": {
                // None with no document open, as with an extension document's
                // session, which opens nothing.
                const docType = session?.docType();
                reply(id, docType === undefined ? [] : listTools(docType, msg.options));
                break;
            }
            case "callTool": {
                if (!session) throw new Error("engine worker: callTool before open");
                // A tool that edits the document may have edited it even when
                // it then fails: what follows an `execute` follows its call
                // either way, so the view keeps up with what it did. Any tool
                // may lay pages out, as a search does, so the layout after it
                // goes back with every call.
                const docType = session.docType();
                const writes =
                    docType !== undefined &&
                    listTools(docType).some((tool) => tool.name === msg.name && !tool.readOnly);
                const context = { ...msg.context, settle: settleForTool };
                const body = await callTool(session, msg.name, msg.input, context).then(
                    (output) => ({ output }),
                    (error: unknown) => {
                        // The tool's own failure crosses as itself, with its code.
                        if (error instanceof ToolError) {
                            return { toolError: { code: error.code, message: error.message } };
                        }
                        const failure = UDocError.from(error);
                        // A crash took the session with it, leaving nothing to lay out.
                        if (!writes || failure.code === "crashed") throw failure;
                        const { code, message, detail } = failure;
                        return { error: { code, message, ...(detail && { detail }) } };
                    },
                );
                const layout = layoutOf(session);
                if (writes) {
                    emitSelection(false);
                    emitHistory();
                    emitPlanes(session);
                    scheduleFrame();
                    startComposeAhead(session);
                }
                reply(id, { ...body, layout, readOnly: !writes } satisfies CallToolReply);
                break;
            }
            case "snapshot": {
                if (!session) throw new Error("engine worker: snapshot before open");
                // Copy the CRDT bytes out of wasm memory into a standalone
                // buffer we can transfer to the main thread without a clone.
                const buffer = session.snapshot().slice().buffer;
                reply(id, buffer, undefined, [buffer]);
                break;
            }
            case "saveToBytes": {
                if (!session) throw new Error("engine worker: saveToBytes before open");
                // A format the main wasm leaves out saves in its format wasm.
                await addFormatWasmFor(session, msg.format, (name) => formatWasmUrl(formatWasms, name));
                // Out of wasm memory into a standalone, transferable buffer.
                const buffer = session
                    .saveToBytes({
                        format: msg.format,
                        strategy: msg.strategy ?? null,
                        delimiter: msg.delimiter ?? null,
                        breakSignatures: msg.breakSignatures ?? false,
                    })
                    .slice().buffer;
                reply(id, buffer, undefined, [buffer]);
                break;
            }
            case "saveImpact": {
                if (!session) throw new Error("engine worker: saveImpact before open");
                reply(id, session.saveImpact({ format: msg.format, strategy: msg.strategy ?? null }));
                break;
            }
            case "unmodifiedOriginal": {
                if (!session) throw new Error("engine worker: unmodifiedOriginal before open");
                // A package keeps no original, and one edited isn't the file anymore.
                if (session.fromPackage() || session.isModified()) {
                    reply(id, null);
                    break;
                }
                const buffer = session.originalBytes().slice().buffer;
                reply(id, buffer, undefined, [buffer]);
                break;
            }
            case "isModified": {
                if (!session) throw new Error("engine worker: isModified before open");
                reply(id, session.isModified());
                break;
            }
            case "saveToPackage": {
                if (!session) throw new Error("engine worker: saveToPackage before open");
                const buffer = session.saveToPackage({ version: msg.version ?? null }).slice().buffer;
                reply(id, buffer, undefined, [buffer]);
                break;
            }
            case "exportToBytes": {
                if (!session) throw new Error("engine worker: exportToBytes before open");
                const { sheets, view } = msg;
                const options = { ...(sheets && { sheets: [...sheets] }), ...(view && { view }) };
                const bytes = printingBy(session, msg.setup, (s) => s.exportToBytes(msg.format, options));
                const buffer = bytes.slice().buffer;
                reply(id, buffer, undefined, [buffer]);
                break;
            }
            case "exportPageToBytes": {
                if (!session) throw new Error("engine worker: exportPageToBytes before open");
                const { plane, index, format, rect } = msg;
                const bytes = rect
                    ? session.exportPageRectToBytes(plane, index, format, shownRect(session, plane, index, rect))
                    : session.exportPageToBytes(plane, index, format);
                const buffer = bytes.slice().buffer;
                reply(id, buffer, undefined, [buffer]);
                break;
            }
            case "sheetPlane": {
                if (!session) throw new Error("engine worker: sheetPlane before open");
                loadSheetOnce(session, msg.sheet);
                reply(id, session.spreadsheet.sheetPlane(VIEWER, msg.sheet) ?? msg.sheet);
                break;
            }
            case "setUserInfo": {
                // Sticky in Rust (re-applied on every open). Re-post the
                // selection with localChanged: true so the host broadcasts
                // presence — peers learn the name even without a selection
                // change. No document state changes, so no repaint.
                session?.setUserInfo(msg.name);
                emitSelection(true);
                break;
            }
            case "setWatermarks": {
                // Checked here, with a session up or not, and recorded only
                // then: one refused leaves the last in place, and what a later
                // open replays is known to draw.
                validateWatermarks(msg.watermarks);
                sticky.set(stickyKey(msg), msg);
                session?.setWatermarks(msg.watermarks);
                // Text may put fonts on order, and every page shows it. With no
                // document yet, the open composes it again and orders then.
                if (session?.docType() !== undefined) {
                    fetchFontOrders();
                    scheduleFrame();
                }
                reply(id, undefined);
                break;
            }
            case "presence": {
                if (!session) throw new Error("engine worker: presence before open");
                const buffer = session.presence().slice().buffer;
                reply(id, buffer, undefined, [buffer]);
                break;
            }
            case "mergePresence": {
                if (!session) throw new Error("engine worker: mergePresence before open");
                // Engine- and repaint-free: only the peer overlay changes, so
                // no frame is scheduled — the refreshed peer geometry rides
                // the selection report (localChanged: false, no ping-pong),
                // and the pointers their own. A pointer moving is most of what
                // merges, so each report is posted only when it changed.
                session.mergePresence(new Uint8Array(msg.data));
                emitChangedSelection();
                emitPeers();
                emitPeerPointers();
                reply(id, undefined);
                break;
            }
            case "setPointer": {
                if (!session) throw new Error("engine worker: setPointer before open");
                // Presence only, and never a selection: no report.
                const buffer = session.setPointer(VIEWER, msg.x, msg.y).slice().buffer;
                reply(id, buffer, undefined, [buffer]);
                break;
            }
            case "clearPointer": {
                if (!session) throw new Error("engine worker: clearPointer before open");
                const buffer = session.clearPointer(VIEWER).slice().buffer;
                reply(id, buffer, undefined, [buffer]);
                break;
            }
            case "refreshPresence": {
                if (!session) throw new Error("engine worker: refreshPresence before open");
                // Peers that vanished drop out of both overlays.
                session.refreshPresence();
                emitChangedSelection();
                emitPeers();
                emitPeerPointers();
                reply(id, undefined);
                break;
            }
            case "withdrawPresence": {
                if (!session) throw new Error("engine worker: withdrawPresence before open");
                // Every peer is forgotten here, so both overlays empty.
                const buffer = session.withdrawPresence().slice().buffer;
                emitChangedSelection();
                emitPeers();
                emitPeerPointers();
                reply(id, buffer, undefined, [buffer]);
                break;
            }
            case "versionVector": {
                if (!session) throw new Error("engine worker: versionVector before open");
                // Pure read — no engine work, no repaint.
                const buffer = session.versionVector().slice().buffer;
                reply(id, buffer, undefined, [buffer]);
                break;
            }
            case "patchSince": {
                if (!session) throw new Error("engine worker: patchSince before open");
                // Pure read: the delta the peer (by its version vector) is
                // missing. No engine work, no repaint.
                const buffer = session.patchSince(new Uint8Array(msg.peer)).slice().buffer;
                reply(id, buffer, undefined, [buffer]);
                break;
            }
            case "merge": {
                if (!session) throw new Error("engine worker: merge before open");
                session.mergePatch(new Uint8Array(msg.data));
                const layout = layoutOf(session);
                // Remote edits may have moved or deleted selected objects.
                emitSelection(false);
                // Merged remote edits land on the local undo history.
                emitHistory();
                // And may have inserted, deleted, moved or renamed a sheet.
                emitPlanes(session);
                scheduleFrame();
                startComposeAhead(session);
                reply(id, layout);
                break;
            }
            case "opaquePartsSince": {
                if (!session) throw new Error("engine worker: opaquePartsSince before open");
                // Pure read: the content the peer (by its version vector) lacks.
                const buffer = session.opaquePartsSince(new Uint8Array(msg.peer)).slice().buffer;
                reply(id, buffer, undefined, [buffer]);
                break;
            }
            case "catchUp": {
                if (!session) throw new Error("engine worker: catchUp before open");
                session.catchUp(
                    msg.logs.map((log) => new Uint8Array(log)),
                    msg.version,
                );
                const layout = layoutOf(session);
                // As a merge does, and moving unsent edits empties the history.
                emitSelection(false);
                emitHistory();
                emitPlanes(session);
                scheduleFrame();
                startComposeAhead(session);
                reply(id, layout);
                break;
            }
            case "baselineVersion": {
                if (!session) throw new Error("engine worker: baselineVersion before open");
                reply(id, session.baselineVersion());
                break;
            }
            case "mergeOpaqueParts": {
                if (!session) throw new Error("engine worker: mergeOpaqueParts before open");
                // Content, not an edit: no history entry. A picture whose image
                // just arrived repaints.
                session.mergeOpaqueParts(new Uint8Array(msg.data));
                const layout = layoutOf(session);
                scheduleFrame();
                reply(id, layout);
                break;
            }
            case "close": {
                session?.close();
                stopBackground();
                emitSelection(false);
                emitPeers();
                emitPeerPointers();
                emitHistory();
                scheduleFrame();
                break;
            }
        }
    } catch (err) {
        if (id !== undefined) reply(id, undefined, err);
    }
}

/**
 * Read viewer `v`'s current layout — the session's own by default: page count,
 * first uncomposed page and content extent of the plane it shows — into a plain
 * {@link DocumentLayout}. All are synchronous
 * reads of live session state, so calling this right after a mutation (open /
 * edit / merge / updateLayout) reflects that mutation. The extent rides
 * `viewState` (indices 3–4 = `scroll_extent`), so this is its one home;
 * `pageCount` and `firstUncomposedPage` are their own pulls. `complete`
 * belongs to a compose *pass*, so only the `updateLayout` reply adds it.
 */
function layoutOf(s: WasmSession, v: number = VIEWER): DocumentLayout {
    const st = s.viewState(v);
    const pageCount = s.pageCount(v);
    return {
        ...(pageCount !== undefined && { pageCount }),
        firstUncomposedPage: s.firstUncomposedPage(v),
        scrollSize: { width: st[3] ?? 0, height: st[4] ?? 0 },
    };
}

/** What a word document opens showing with no display chosen: what it asks for,
 *  its markup shown simply — the final version, a bar beside what changed — as
 *  Word opens one, where it asks for its markup shown. */
function openingRevisionDisplay(asked: RevisionDisplay): RevisionDisplay {
    return asked.mode === "allMarkup" ? { ...asked, mode: "simpleMarkup" } : asked;
}

/** Whether `s` holds an open word document, whose tracked changes a display shows. */
function showsRevisions(s: WasmSession | null): s is WasmSession {
    return s !== null && s.docType() === "wordprocessing" && !s.needsPassword();
}

/**
 * The layout the document `s` just opened has, carrying what the host reads
 * off an open, after setting the document up as a fresh one starts. A document
 * that needs a password opens twice this way: empty at the open, and whole
 * once `authenticate` unlocks it.
 */
function openedLayout(s: WasmSession): DocumentLayout {
    if (showsRevisions(s)) {
        const asked = s.wordprocessing.revisionDisplay();
        const display = chosenRevisionDisplay ?? openingRevisionDisplay(asked);
        if (display !== asked) s.wordprocessing.setRevisionDisplay(display);
    }
    const layout = layoutOf(s);
    // The doc type drives the host's default fit, and the source format is
    // what saving back means; read both off the freshly-opened session and
    // ride them back on the open reply. The theme palette is pulled separately
    // (per current slide) via the `themePalette` request, on open and on slide
    // change.
    const docType = s.docType();
    if (docType !== undefined) layout.docType = docType;
    const sourceFormat = s.sourceFormat();
    if (sourceFormat !== undefined) layout.sourceFormat = sourceFormat;
    if (docType === "presentation") layout.firstSlideNumber = firstSlideNumber(s);
    if (s.needsPassword()) layout.needsPassword = true;
    // Empty-placeholder prompts are a setting a product's worker pushes
    // (sticky in the session across opens), not opened here — a document
    // opened with none set shows none.
    // Apply that default fit here, *before* the first frame: a fresh session
    // has no fit, so waiting for the host to round-trip its setFit would paint
    // the opening frames at 100% — the open flash. The host's follow-up (same
    // fit, or its own choice) dedupes in Rust.
    // The doc type's dpi too, unless the host set one: a spreadsheet's 100% is
    // Excel's, so its first frame must already be at that size.
    s.setDpi(dpi ?? defaultDpiForDocType(layout.docType));
    // Its scroll mode too, unless the host set one: a deck's first frame
    // already shows one slide.
    s.setScrollMode(VIEWER, defaultScrollMode ?? defaultScrollModeForDocType(layout.docType));
    const fit = defaultFit ?? defaultFitForDocType(layout.docType);
    s.setFit(VIEWER, fit);
    // Without a fit the zoom is the host's explicit one, applied here for the
    // same reason; anchored at the top-left, which the opening scroll shows.
    if (fit.mode === "none") s.zoomAtPoint(VIEWER, defaultZoom, 0, 0);
    // A fresh document starts unselected; clear any stale overlay.
    emitSelection(false);
    emitPeers();
    emitPeerPointers();
    // Fresh history (no undo/redo yet) → reset the host's controls.
    emitHistory();
    // Deliberately *no* `scheduleFrame` here: the opening padding is
    // doc-type-specific (the edit page-controls frame vs. read padding), and
    // the host only knows the doc type from this reply. Painting now would
    // flash the read padding before the host's post-open `setSpacing` lands.
    // The host drives the first paint from `applyModeChrome` once it has the
    // doc type (every `setSpacing` schedules a frame), so the opening frame is
    // already at the final spacing.
    return layout;
}

/**
 * Fetch `url` whole, synchronously — how the engine reaches a part of a remote
 * document the moment it needs one (see `openRemote`). A synchronous request is
 * allowed in a worker, which this is, so it blocks the engine's thread and never
 * the page's. Throws when the request fails, and the engine reports that part's
 * load as failed.
 */
function fetchSync(url: string): Uint8Array {
    const request = new XMLHttpRequest();
    request.open("GET", url, false);
    request.responseType = "arraybuffer";
    request.send();
    if (request.status < 200 || request.status >= 300) throw new Error(`HTTP ${request.status}`);
    return new Uint8Array(request.response as ArrayBuffer);
}

/**
 * Run a typed read `fn`, falling back to `fallback` when there is no open
 * document (`fn` returns `undefined`) or the read fails (a non-portable doc, an
 * out-of-range / not-yet-composed page — the wasm throws). Lenient by design — a
 * perception read degrades to "nothing here" rather than rejecting, mirroring
 * the old enumerate. The boundary is typed, so there is no `JSON.parse` here.
 */
function safeRead<T>(fn: () => T | undefined, fallback: T): T {
    try {
        const value = fn();
        return value === undefined ? fallback : value;
    } catch {
        return fallback;
    }
}

/** The geometry of an empty selection — what a geometry read answers with no
 *  document open. */
const EMPTY_SELECTION_GEOMETRY: SelectionGeometry = {
    objects: [],
    annotations: [],
    cells: [],
    text: [],
    caret: null,
    headers: null,
};

/** The annotations the selection holds and their page, or `null` when it holds
 *  none — or their page's annotations aren't loaded, which a selection on a
 *  page that composed never meets. */
function selectedAnnotations(s: WasmSession): SelectedAnnotations | null {
    const selected = Selection.annotations(s.selection());
    if (!selected) return null;
    const part = safeRead(() => s.portable.model.page(selected.page).annotations.dump(), undefined);
    if (!part) return null;
    const index = s.portable.model.root.pageIndexById(selected.page);
    if (index === undefined) return null;
    const ids = new Set(selected.ids);
    const annotations = part.annotations.flatMap((id) => {
        if (!ids.has(id)) return [];
        const annotation = safeRead(() => s.portable.model.page(selected.page).annotation(id).dump(), undefined);
        return annotation ? [annotation] : [];
    });
    return {
        page: selected.page,
        index,
        annotations,
        richContents: annotations.map((a) =>
            safeRead(
                () =>
                    a.id === undefined
                        ? undefined
                        : s.portable.model.page(selected.page).annotation(a.id).richContents(),
                "",
            ),
        ),
    };
}

/** The form of a document that has none — what a form read answers with no
 *  PDF open. */
const EMPTY_ACRO_FORM: AcroForm = {
    fields: [],
    parents: [],
    needAppearances: false,
    signatureFlags: { signaturesExist: false, appendOnly: false },
    calculationOrder: [],
    defaultAppearance: null,
    justification: null,
    xfa: null,
};

/** The field the widget annotation `widget` on page `page` belongs to, as the
 *  form holds it, with the widget's page index, its rect and its on state —
 *  or `null` when no field lists it, or the page's annotations don't. */
/** Whether a slide show shows each slide at `indices` — `true` for an index
 *  past the last slide, or one that won't read. */
function slidesShow(s: WasmSession, indices: readonly number[]): boolean[] {
    const ids = safeRead(() => s.presentation.model.root.slideIds(), []);
    return indices.map((index) => {
        const id = ids[index];
        return id === undefined || !safeRead(() => s.presentation.model.slide(id).hidden(), false);
    });
}

/** The slides a slide show steps through, by their indices: those not
 *  hidden, in order. */
function shownSlides(s: WasmSession): number[] {
    const ids = safeRead(() => s.presentation.model.root.slideIds(), []);
    return ids.flatMap((id, index) => (safeRead(() => s.presentation.model.slide(id).hidden(), false) ? [] : [index]));
}

/** Whether a slide show plays anything on each slide at `indices` — a
 *  transition, or an animation — `false` for an index past the last slide, or
 *  one that won't read. */
function slidesPlay(s: WasmSession, indices: readonly number[]): boolean[] {
    const ids = safeRead(() => s.presentation.model.root.slideIds(), []);
    return indices.map((index) => {
        const id = ids[index];
        return id !== undefined && safeRead(() => s.presentation.model.slide(id).plays(), false);
    });
}

/** The open deck's slide masters, summarized — none for any other document. */
function slideMasters(s: WasmSession): SlideMasterSummary[] {
    return safeRead(() => s.presentation.model.slideMasters.summary(), []);
}

/** How many slides the open deck has — none for any other document. */
function slideCount(s: WasmSession): number {
    return safeRead(() => s.presentation.model.root.slideIds(), []).length;
}

/** The id of the slide layout the slide at `index` is built on — `null` past
 *  the last slide, for one that won't load, or any other document. */
function slideLayoutId(s: WasmSession, index: number): string | null {
    const id = safeRead(() => s.presentation.model.root.slideIds(), [])[index];
    return id === undefined
        ? null
        : safeRead<string | null>(() => s.presentation.model.slide(id).slideLayoutId(), null);
}

/** The open deck's sections, each as the run of the slide order it holds —
 *  none for a deck without, or any other document. */
function slideSections(s: WasmSession): SlideSectionRun[] {
    const list = safeRead(() => s.presentation.model.root.slideSectionList(), undefined);
    if (!list || list.sections.length === 0) return [];
    return slideSectionRuns(
        list.sections,
        safeRead(() => s.presentation.model.root.slideIds(), []),
    );
}

/** The open deck's or Word document's automation part — null for a plain
 *  one, which has none, or any other document. */
function automation(s: WasmSession): Automation | null {
    switch (s.docType()) {
        case "presentation":
            return safeRead(() => s.presentation.model.automation.dump() ?? null, null);
        case "wordprocessing":
            return safeRead(() => s.wordprocessing.model.automation.dump() ?? null, null);
        default:
            return null;
    }
}

/** The bindings the open deck's slides, or the open Word document's text,
 *  write — null for any other document. */
function automationBindings(s: WasmSession): BindingReport<BindingEntry> | null {
    switch (s.docType()) {
        case "presentation":
            return safeRead(() => s.presentation.model.automation.bindings(), null);
        case "wordprocessing":
            return safeRead(() => s.wordprocessing.model.automation.bindings(), null);
        default:
            return null;
    }
}

/** The open deck's slide binding places — none for any other document. */
function slideBindingRanges(s: WasmSession): SlideBindingRange[] {
    return safeRead(() => s.presentation.model.automation.slideBindingRanges(), []);
}

/** The media file `media` names, its bytes copied out of wasm memory into a
 *  standalone buffer the reply transfers — `null` when it doesn't load. */
function mediaData(s: WasmSession, media: string): MediaFile | null {
    const bytes = safeRead(() => s.presentation.model.mediaData(media).bytes(), undefined);
    const contentType = safeRead(() => s.presentation.model.mediaData(media).contentType(), undefined);
    if (bytes === undefined || contentType === undefined) return null;
    return { bytes: bytes.slice().buffer, contentType };
}

function formWidget(s: WasmSession, page: string, widget: string): FormWidget | null {
    const form = safeRead(() => s.portable.model.acroForm.dump(), EMPTY_ACRO_FORM);
    const field = form.fields.find((field) => Object.values(field)[0]!.shared.widgets.includes(widget));
    const index = safeRead(() => s.portable.model.root.pageIndexById(page), undefined);
    const annotation = safeRead(() => s.portable.model.page(page).annotation(widget).dump(), undefined);
    if (!field || index === undefined || !annotation) return null;
    const normal = annotation.appearance?.normal;
    const on =
        normal && "states" in normal ? (normal.states.find((state) => state.name !== "Off")?.name ?? null) : null;
    return { field, index, rect: annotation.rect, on };
}

/** The annotations of each page in `pages`, with their rich contents — each
 *  page's annotations part loaded through the page list, and each annotation it
 *  lists, whether or not the page has composed — skipping a page that has none.
 *  Their appearances are dropped: a comment shows its text, not its artwork. */
function pageComments(s: WasmSession, pages: string[]): PageComments[] {
    const comments: PageComments[] = [];
    for (const page of pages) {
        const index = s.portable.model.root.pageIndexById(page);
        const part = safeRead(() => s.portable.model.page(page).annotations.dump(), undefined);
        if (index === undefined || !part) continue;
        const annotations = part.annotations.flatMap((id) => {
            const annotation = safeRead(() => s.portable.model.page(page).annotation(id).dump(), undefined);
            return annotation ? [annotation] : [];
        });
        comments.push({
            page,
            index,
            annotations: annotations.map((a) => ({ ...a, appearance: null })),
            richContents: annotations.map((a) =>
                safeRead(
                    () =>
                        a.id === undefined ? undefined : s.portable.model.page(page).annotation(a.id).richContents(),
                    "",
                ),
            ),
        });
    }
    return comments;
}

/** The tracked changes of the word document `s` holds, each with the page it
 *  opens on — the document laid out as far as it. None for any other. */
function listedRevisionGroups(s: WasmSession): ListedRevisionGroup[] {
    if (s.docType() !== "wordprocessing") return [];
    return safeRead(() => s.wordprocessing.revisions(), []).map((group) => ({
        group,
        page: safeRead(() => s.wordprocessing.revisionPage(0, group.ids), undefined) ?? null,
    }));
}

/** The number of the first slide of the deck `s` holds. */
function firstSlideNumber(s: WasmSession): number {
    return safeRead(() => s.presentation.model.root.firstSlideNumber(), 1);
}

/** The comments of the Word, Excel or PowerPoint document `s` holds, each with
 *  its body as XHTML and, where it opens a thread, what the comments panel
 *  lists it under: a docx comment's page — the document laid out as far as it
 *  — an xlsx comment's cell, a pptx comment's slide. None for any other. */
function officeComments(s: WasmSession): OfficeComment[] {
    switch (s.docType()) {
        case "wordprocessing": {
            const list = safeRead(() => s.wordprocessing.model.comments.dump(), undefined);
            if (!list) return [];
            return (list.comments ?? []).map((comment) => {
                const page =
                    comment.replyTo === undefined
                        ? safeRead(() => s.wordprocessing.commentPage(0, comment.id), undefined)
                        : undefined;
                return {
                    comment,
                    richBody: safeRead(() => s.wordprocessing.model.comment(comment.id).richBody(), undefined) ?? "",
                    group: page === undefined ? null : { key: `page:${page}`, order: page, label: { page: page + 1 } },
                    at: page === undefined ? null : { plane: 0, page },
                    part: list.id,
                    owner: null,
                };
            });
        }
        case "spreadsheet": {
            const comments: OfficeComment[] = [];
            for (let plane = 0; plane < sheetCount(s); plane++) {
                const sheetId = sheetIdOf(s, plane);
                if (sheetId === undefined) continue;
                const sheet = s.spreadsheet.model.sheet(sheetId);
                const list = safeRead(() => sheet.comments.dump(), undefined);
                if (!list) continue;
                // Read, so loaded: one gone to shows where its comment is, not as
                // its file left it.
                loadSheetOnce(s, plane);
                const name = s.planeName(plane) ?? "";
                for (const at of list.comments ?? []) {
                    const cell = safeRead(() => sheet.cellAddress(at.anchor), undefined) ?? "";
                    comments.push({
                        comment: at.comment,
                        richBody: safeRead(() => sheet.comment(at.comment.id).richBody(), undefined) ?? "",
                        group:
                            at.comment.replyTo === undefined
                                ? {
                                      key: `${sheetId}!${cell}`,
                                      order: plane * 1e12 + cellOrder(cell),
                                      label: { sheet: name, cell },
                                  }
                                : null,
                        at: at.comment.replyTo === undefined ? { plane, page: 0 } : null,
                        part: list.id,
                        owner: sheetId,
                    });
                }
            }
            return comments;
        }
        case "presentation": {
            const ids = safeRead(() => s.presentation.model.root.slideIds(), []);
            const first = firstSlideNumber(s);
            return ids.flatMap((slideId, index) => {
                const slide = s.presentation.model.slide(slideId);
                const list = safeRead(() => slide.comments.dump(), undefined);
                if (!list) return [];
                return (list.comments ?? []).map((at) => ({
                    comment: at.comment,
                    richBody: safeRead(() => slide.comment(at.comment.id).richBody(), undefined) ?? "",
                    group:
                        at.comment.replyTo === undefined
                            ? { key: slideId, order: index, label: { slide: slideNumber(index, first) } }
                            : null,
                    at: at.comment.replyTo === undefined ? { plane: 0, page: index } : null,
                    part: list.id,
                    owner: slideId,
                }));
            });
        }
        default:
            return [];
    }
}

/** Where the cell `address` (`B3`) stands in reading order on its sheet: row
 *  by row, column by column. */
function cellOrder(address: string): number {
    const match = /^([A-Z]+)(\d+)$/.exec(address);
    if (!match) return 0;
    const column = [...match[1]!].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0);
    return Number(match[2]) * 1e5 + column;
}

function pageAnnotations(s: WasmSession, pages: string[]): PageAnnotations[] {
    const read: PageAnnotations[] = [];
    for (const page of pages) {
        const index = s.portable.model.root.pageIndexById(page);
        const part = safeRead(() => s.portable.model.page(page).annotations.dump(), undefined);
        if (index === undefined || !part) continue;
        const annotations = part.annotations.flatMap((id) => {
            const annotation = safeRead(() => s.portable.model.page(page).annotation(id).dump(), undefined);
            return annotation ? [annotation] : [];
        });
        read.push({ page, index, annotations: annotations.map((a) => ({ ...a, appearance: null })) });
    }
    return read;
}

/** Run a `UDocCommand` through the wasm `execute` ABI. The boundary is typed
 *  (`execute(command: UDocCommand)`), so the command crosses as an object the
 *  wasm side deserializes — no hand-serialization here. The layout it relaid
 *  out is pulled separately (see {@link layoutOf}). Returns what the command
 *  did, `undefined` where it found nothing to act on. */
function exec(s: WasmSession, command: UDocCommand): UDocOutcome | undefined {
    return s.execute(command);
}

/** Dispatch a document-wide history op to the matching Rust session method. */
function applyHistory(s: WasmSession, op: HistoryOp): void {
    switch (op) {
        case "undo":
            s.undo();
            break;
        case "redo":
            s.redo();
            break;
    }
}

/** The CSS px per inch `s`'s document shows at: the host's, else its doc type's default. */
function viewDpiOf(s: WasmSession): number {
    return dpi ?? defaultDpiForDocType(s.docType());
}

/**
 * Adopt viewer `v`'s resulting scroll as our last-known view after the engine
 * moved its camera from the view state `before` (goToPage / goToRect), so the
 * setViewport the main thread echoes once it mirrors this scroll is a no-op
 * rather than a redundant re-send — and add the move to the viewer's
 * {@link ViewerHost.anchorShift}. The client learns where the camera went only
 * from the move's frame, so a viewport it sends before that frame lands — a
 * resize, the reducer re-clamping its scroll against a relayout — carries the
 * scroll from before the move, and without the shift would put the view back.
 */
function adoptScroll(s: WasmSession, v: number, before: Float64Array | undefined): void {
    const host = viewers[v]!;
    const st = s.viewState(v);
    const [x, y] = [st[1], st[2]];
    const [x0, y0] = [before?.[1], before?.[2]];
    if (x !== undefined && x0 !== undefined) host.anchorShift.x += x - x0;
    if (y !== undefined && y0 !== undefined) host.anchorShift.y += y - y0;
    host.scrollX = x ?? host.scrollX;
    host.scrollY = y ?? host.scrollY;
}

/**
 * Adopt the engine's resulting scroll + zoom as viewer `v`'s last-known view
 * after an engine-driven camera move (zoomAtPoint / zoomToRect). Without this
 * the setViewport the main thread echoes once `SYNC_VIEW` mirrors the new
 * scroll and zoom would re-run `set_view` and clobber the engine's anchoring.
 * The scroll adoption of {@link adoptScroll}, plus the zoom these intents also
 * change. `viewState` reports the scale (`zoom × cssPxPerPt(dpi)`); divide back
 * to the faithful zoom the host tracks.
 */
function adoptView(s: WasmSession, v: number, before: Float64Array | undefined): void {
    adoptScroll(s, v, before);
    const scale = s.viewState(v)[0];
    if (scale !== undefined) viewers[v]!.zoom = scale / cssPxPerPt(viewDpiOf(s));
}

/**
 * Route a full viewport into Rust's `resize` (size/dpr) and `set_view`
 * (scroll/zoom) for viewer `v`, its scroll carried over the view's moves since
 * `shift`, the {@link ViewerHost.anchorShift} it was read against. An added
 * viewer given no area — its pane hidden — keeps its backing store and stops
 * painting ({@link painting}) until it is given one again.
 */
function applyViewport(s: WasmSession, v: number, viewport: Viewport, shift: AnchorShift): void {
    const host = viewers[v]!;
    if (viewport.width !== host.width || viewport.height !== host.height || viewport.dpr !== host.dpr) {
        const wasHidden = !painting(v);
        host.width = viewport.width;
        host.height = viewport.height;
        host.dpr = viewport.dpr;
        if (painting(v)) {
            s.resize(v, viewport.width, viewport.height, viewport.dpr);
            // Hold the CSS-px size for the ack the next frame posts (latest wins).
            host.resizeAck = { width: viewport.width, height: viewport.height };
            // A viewer shown again projects the selection it skipped hidden.
            if (wasHidden) emitChangedSelection();
        }
    }
    const scrollX = viewport.scrollX + host.anchorShift.x - shift.x;
    const scrollY = viewport.scrollY + host.anchorShift.y - shift.y;
    if (scrollX !== host.scrollX || scrollY !== host.scrollY || viewport.zoom !== host.zoom) {
        s.setView(v, scrollX, scrollY, viewport.zoom);
        host.scrollX = scrollX;
        host.scrollY = scrollY;
        host.zoom = viewport.zoom;
    }
}

/**
 * Add the scroll the engine moved viewer `v` by itself since it read the view
 * state `before` to its {@link ViewerHost.anchorShift}, and adopt the view it
 * moved to ({@link adoptView}).
 */
function followView(s: WasmSession, v: number, before: Float64Array): void {
    const after = s.viewState(v);
    if (after[1] === before[1] && after[2] === before[2]) return;
    adoptView(s, v, before);
}

function reply(id: number | undefined, result: unknown, error?: unknown, transfer?: Transferable[]): void {
    if (id === undefined) return;
    if (error !== undefined) {
        // An `Error` loses its class crossing to the main thread, so the
        // `UDocError` crosses as its fields, for the client to rebuild.
        const { code, message, detail } = UDocError.from(error);
        scope.postMessage({ _id: id, ok: false, error: { code, message, ...(detail && { detail }) } });
    } else {
        scope.postMessage({ _id: id, ok: true, result }, transfer ?? []);
    }
}
