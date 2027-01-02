// Wire protocol between the main-thread {@link WorkerClient} and the worker that
// owns the OffscreenCanvas. Requests flow main → worker; each carries an
// optional correlation `_id` so the worker's reply can be matched to a pending
// promise. Fire-and-forget messages (viewport/invalidate/close/attach) omit it.
// The last section is the same for a {@link LocalCollaborationService} and its
// worker.

import type { PerfSummary } from "../performance/index.js";
import type { ToolContext, ToolListOptions } from "@docmentis/udoc-tools";
import type { UDocErrorCode, UDocErrorDetail } from "@docmentis/udoc-wasm/error";
import type {
    AcroFormField,
    ActionHideTarget,
    Annotation,
    Binding,
    BindingOption,
    CellEntryEdit,
    Comment as ModelComment,
    CommentDraft,
    Destination,
    ExportFormat,
    FileFormat,
    FontLocation,
    GoogleFontFamily,
    GraphicsObject,
    GridBorderProperties,
    GridCellAlignment,
    GridCellSelectionMove,
    GridFill,
    GridFont,
    GridNumberFormat,
    ImageId,
    MathContent,
    NonstrokingStyle,
    PageExportFormat,
    PaintEffectList,
    PaintFill,
    PaintLine,
    PaintScene3d,
    PaintShape3d,
    PresentationBindingEntry,
    PresentationBindingOptionRef,
    PresentationBindingOtherwiseRef,
    PresentationBindingPlaceRef,
    ProjectBaselineSource,
    ProjectRowId,
    ProjectRowMove,
    Rect as CornerRect,
    RevisionDisplay,
    RevisionGeometry,
    RevisionGroup,
    SaveStrategy,
    SearchBatch,
    SearchContinuation,
    SearchMatchLocation,
    SearchQuad,
    SearchOptions,
    SectionEndnoteProperties,
    SectionFootnoteProperties,
    SectionHeaderFooterKind,
    SectionPageMargins,
    SectionPageSize,
    SectionProperties,
    SectionStart,
    SessionConfig,
    ShapeBinding,
    SlideBindingId,
    SlideBindingLevel,
    ShapeGeometry,
    ShapeNodeId,
    SlideShowInput,
    SlideShowPreview,
    StrokingStyle,
    TableCellBorderEdge,
    TableSelectionEdit,
    TextBindingId,
    TextBodyProperties,
    TextBreakKind,
    TextCharacterProperties,
    TextCharacterPropertyKey,
    TextHyperlink,
    TextNoteRef,
    TextParagraphProperties,
    TextSimpleFieldKind,
    TextParagraphPropertyKey,
    PresentationPrintSetup,
    ProjectCostFormat,
    ProjectView,
    ProjectPrintSetup,
    TaskDurationUnit,
    UDocCommand,
    UDocError,
    UDocFragment,
    UDocSearchScope,
    UDocSelection,
    UDocType,
    UrlFont,
    Watermark,
    WordprocessingBindingEntry,
    WordprocessingBindingOptionRef,
    WordprocessingBindingOtherwiseRef,
    WordprocessingBindingPlaceRef,
} from "@docmentis/udoc-wasm";
import type { FormatWasmLocation } from "@docmentis/udoc-wasm/format-wasm";
import type {
    GridCellSelectOptions,
    ContentPadding,
    DocumentLayout,
    Fit,
    Guide,
    LayoutMode,
    PageGap,
    PageRect,
    Peer,
    PeerPointer,
    PeerSelectionGeometry,
    PlaneInfo,
    Rect,
    RgbColor,
    SelectMode,
    SelectionCapabilities,
    SelectionGeometry,
    TableSelectOptions,
    TextCaretMove,
    TextSelectOptions,
    ScrollAlignment,
    ScrollMode,
    Size,
    UDocSelectionProperties,
    Viewport,
} from "../geometry.js";

/** Start the worker's engine on the binary of one resolved candidate, compiled by the page. */
export interface InitRequest {
    type: "init";
    /** The `.wasm` binary, compiled once for the page (see engine-module.ts):
     *  the glue the worker is bundled with instantiates it, an engine of the
     *  worker's own, with no fetch and no compile. */
    module: WebAssembly.Module;
    /** Where the format wasms are, beside that binary: each loaded the first
     *  time a document opens or saves in a format the main wasm leaves out, or
     *  opens with a file in one embedded in it. */
    formatWasms: FormatWasmLocation;
    /** Where the office-compatible fonts are, beside that binary. */
    fonts: FontLocation;
    /** URL of the countries a region map draws where its file carries no
     *  geography, beside that binary too. */
    geography: string;
    /** The Google font families every session offers (`[]` for none).
     *  Absent is the catalog `startSession` offers unless told otherwise. */
    googleFontFamilies?: GoogleFontFamily[];
    /** Where css2 is asked for a Google family's faces. Absent is Google's own. */
    googleFontEndpoint?: string;
    /** Draw a family nothing serves with the viewer's own installed copy,
     *  through the worker's text stack. Absent is off. */
    enableCanvasFonts?: boolean;
}

/**
 * Start a licensed or permitted engine session — license validation and, for free/
 * unlicensed usage, the permit round trip, both inside the WASM.
 *
 * Sent per document, not per mount: a session is exactly one document long
 * (its permit is spent opening that document), so the client sends this at
 * the start of every open — before the document's bytes are even read — ahead
 * of its {@link OpenRequest} or {@link OpenRemoteRequest}, and the worker
 * replaces whatever session it held. Sending it at mount instead would spend a permit on every
 * page load, including the ones where nobody opens anything.
 *
 * Replies with the `Entitlements` the license granted, or rejects with the
 * refusal — `invalidLicense`, `permitRefused` or `cannotVerify` — whose code the
 * host branches on to tell a refusal from an unreachable service.
 */
export interface StartRequest {
    type: "start";
    config: SessionConfig;
}

/** Hand the worker the transferred canvas viewer `viewer` paints into — the
 *  session's own, absent, else one an {@link AddViewerRequest} added, in
 *  place of the canvas it painted into before. */
export interface AttachRequest {
    type: "attach";
    viewer?: number;
    canvas: OffscreenCanvas;
}

/**
 * Start a slide show previewing slide `slide` (0-based) in place, on `canvas` —
 * transferred, a canvas of the preview's own, which the host lays exactly over
 * the view's — as PowerPoint's Preview plays it: the slide's transition from
 * the slide before it, then, where `play` is the whole slide, its animations
 * one after another, where the view shows the slide, at its zoom, on its backdrop, the canvas transparent around
 * it. The worker sizes the canvas to the view's, draws it frame by frame, in
 * place of any preview playing, and posts a {@link SlideShowEndedReport} once
 * it has played.
 */
export interface StartSlideShowPreviewRequest {
    type: "startSlideShowPreview";
    slide: number;
    play: SlideShowPreview;
    canvas: OffscreenCanvas;
}

/**
 * Start a slide show of the open deck at slide `slide` (0-based) — or, absent,
 * at the first slide it shows — on `canvas`, transferred, a canvas of the
 * show's own that the host shows full screen, `width × height` device pixels:
 * the deck a slide at a time, as PowerPoint's Slide Show plays it, in place of
 * any show or preview playing. The worker draws it frame by frame as the show
 * asks, posts a {@link SlideShowStatusReport} as it moves, and a
 * {@link SlideShowEndedReport} if it can draw no further. With a `mirror`, it
 * copies the slide of each frame onto it too. Any other document — a PDF — it
 * plays alike, a page at a time from page `slide`, or its first, each page
 * centred as large as fits.
 */
export interface StartSlideShowRequest {
    type: "startSlideShow";
    slide?: number;
    canvas: OffscreenCanvas;
    width: number;
    height: number;
    mirror?: SlideShowMirror;
}

/**
 * A presenter view's copy of the slide a show draws: `canvas`, transferred,
 * `width × height` device pixels, of the deck's `slide` size's proportions,
 * which the worker copies the slide's own rectangle of each frame onto —
 * where the show stands it, centred on its surface, as large as fits. A PDF's
 * page of other proportions stands centred on it, as large as fits.
 */
export interface SlideShowMirror {
    canvas: OffscreenCanvas;
    width: number;
    height: number;
    /** The deck's slides' size, points — a PDF's first page's. */
    slide: Size;
}

/** The slide show's {@link SlideShowMirror} is now `width × height` device
 *  pixels: the worker draws a frame at once to copy onto it. */
export interface ResizeSlideShowMirrorRequest {
    type: "resizeSlideShowMirror";
    width: number;
    height: number;
}

/**
 * A key, click or resize for the slide show playing — one of the engine's
 * {@link SlideShowInput}s, or the first or last slide it shows. Fire-and-forget:
 * where it moves the show to comes back as a {@link SlideShowStatusReport}.
 */
export interface SlideShowInputRequest {
    type: "slideShowInput";
    input: SlideShowInput | "firstSlide" | "lastSlide";
}

/** Stop the slide show or slide preview playing, if one is, before it ends. */
export interface EndSlideShowRequest {
    type: "endSlideShow";
}

/**
 * A request that acts on one of the session's viewers: `viewer` names it — `0`,
 * the session's own, when absent, else one an {@link AddViewerRequest} added.
 */
export interface ViewerScoped {
    viewer?: number;
}

/**
 * Add viewer `viewer` — another view onto the open document, beside the
 * session's own (a deck's notes pane), painting into `canvas`. Indices are
 * handed out in order from `1`, and the worker adds the viewer to every
 * session it starts from then on, in that order, so the index names it in
 * each. Fire-and-forget.
 */
export interface AddViewerRequest {
    type: "addViewer";
    viewer: number;
    canvas: OffscreenCanvas;
}

/**
 * Offer the host's own fonts to every document opened from here on: `local` as
 * font files' bytes, `url` fetched only when a document's text asks for one.
 * The worker holds them and registers them on each session a
 * {@link StartRequest} starts, so the document already open keeps the fonts it
 * opened with. Adds to what earlier requests registered. Fire-and-forget.
 */
export interface RegisterFontsRequest {
    type: "registerFonts";
    local: Uint8Array[];
    url: UrlFont[];
}

/** Open a document from raw bytes (the buffer is transferred, not copied). */
export interface OpenRequest {
    type: "open";
    bytes: ArrayBuffer;
    /** The bytes' format, for bytes detection gets wrong; absent, it is detected. */
    format?: FileFormat;
    /** The character a CSV's fields are split by; absent, it is detected. */
    delimiter?: string;
}

/**
 * Guess what a CSV's fields are split by, from its raw bytes (the buffer is
 * transferred, not copied) — before it opens, so the host can ask its reader
 * when the guess isn't certain. Replies with a `DelimiterGuess`.
 */
export interface GuessCsvDelimiterRequest {
    type: "guessCsvDelimiter";
    bytes: ArrayBuffer;
}

/**
 * Open the package a server keeps at `url` — its package resource — fetching
 * each part the first time the document needs it. `url` is absolute: the
 * worker resolves nothing against the page.
 */
export interface OpenRemoteRequest {
    type: "openRemote";
    url: string;
}

/**
 * Unlock the open document, which needs a password (the open replied
 * `needsPassword`), with `password` — its user or its owner password. Replies
 * with the layout, as the open did: still `needsPassword` when `password` was
 * refused, the document's own once it opens.
 */
export interface AuthenticateRequest {
    type: "authenticate";
    password: string;
}

/**
 * How far, in document points, the engine has moved a viewer's view, right
 * (`x`) and down (`y`) — a running total: see {@link PageViewsReport.anchorShift}.
 */
export interface AnchorShift {
    x: number;
    y: number;
}

/** Update the painted window (scroll / zoom / resize). Latest-wins. */
export interface SetViewportRequest extends ViewerScoped {
    type: "setViewport";
    viewport: Viewport;
    /**
     * The {@link PageViewsReport.anchorShift} of the latest fresh report the
     * client had when it sent this — what its scroll was read against. The
     * worker adds the shift since, so a scroll the client read before the
     * engine last moved the view lands where it was meant to.
     */
    anchorShift: AnchorShift;
    /**
     * Monotonic per-client sequence number. The worker echoes the latest
     * consumed value in each {@link PageViewsReport}, so the client can tell a
     * frame that reflects its newest viewport from one painted mid-burst.
     */
    seq: number;
}

/**
 * Scroll so page `index` (0-based) is brought to the top of the viewport — the
 * "go to page N" intent behind the page-number control. The worker composes
 * the target page first, then moves the camera; the resulting clamped scroll
 * and current page ride back in the next {@link PageViewsReport}. Carries a
 * `seq` like {@link SetViewportRequest} so that frame is recognized as fresh.
 * Latest-wins, fire-and-forget.
 */
export interface GoToPageRequest extends ViewerScoped {
    type: "goToPage";
    index: number;
    seq: number;
}

/**
 * Bring `rect` — page-local document points, as an annotation's rect is — on
 * page `index` (0-based) into view as `alignment` says, keeping the zoom —
 * `"top"` is a PDF `/XYZ` destination's landing: the landing a comment chosen
 * in the comments panel, or a search match, makes. The worker composes the target page first; the
 * resulting scroll rides back in the next {@link PageViewsReport}. Carries a
 * `seq` as {@link GoToPageRequest} does, and a flow document composes up to the
 * page as for it. Latest-wins; answered once the view has landed with whether
 * the page was there to land on, for a caller that sent it to wait on, as the
 * public `goToRect` does, and fire-and-forget otherwise.
 */
export interface GoToRectRequest {
    type: "goToRect";
    index: number;
    rect: Annotation["rect"];
    alignment: ScrollAlignment;
    seq: number;
}

/**
 * Follow a PDF `destination` — an outline item's or a link's: a named one
 * resolves through the document's named destinations, a structure element's goes
 * to the page its content is on, the worker composes the
 * target page, and the view lands as the destination's view asks, each zoom set
 * once for that page and its point by `alignment`. Replies with the `DestinationView` it landed by — a named
 * destination's, resolved — or `null` when it didn't land (the view is left
 * where it was). The resulting zoom and scroll ride back in the next
 * {@link PageViewsReport}. Carries a `seq` as {@link GoToPageRequest} does.
 */
export interface GoToDestinationRequest {
    type: "goToDestination";
    destination: Destination;
    alignment: ScrollAlignment;
    seq: number;
}

/**
 * Follow a link to the word-processing bookmark `name`
 * (`w:hyperlink@w:anchor`): the worker lays the document out as far as the
 * bookmark and lands the view on its start, its point by `alignment` — or on
 * the document's start where no bookmark has the name. The resulting scroll
 * rides back in the next {@link PageViewsReport}. Carries a `seq` as
 * {@link GoToPageRequest} does. Latest-wins, fire-and-forget.
 */
export interface GoToBookmarkRequest {
    type: "goToBookmark";
    name: string;
    alignment: ScrollAlignment;
    seq: number;
}

/**
 * Follow a word document's outline item: the worker lays the document out as
 * far as paragraph `paragraph` of its reading order and lands the view on its
 * start, its point by `alignment` — or leaves the view where it is if the
 * paragraph is no longer there. The resulting scroll rides back in the next
 * {@link PageViewsReport}. Carries a `seq` as {@link GoToPageRequest} does.
 * Latest-wins, fire-and-forget.
 */
export interface GoToParagraphRequest {
    type: "goToParagraph";
    paragraph: number;
    alignment: ScrollAlignment;
    seq: number;
}

/**
 * Zoom to an explicit magnification keeping the content point under (`x`, `y`)
 * — a viewport point in device px — pinned on screen. The engine owns the
 * resulting scroll (exact at any step, unlike a host-computed scroll), so this
 * is how cursor-anchored wheel zoom and the zoom controls drive zoom. The new
 * scroll + zoom ride back in the next {@link PageViewsReport}; carries a `seq`
 * like {@link SetViewportRequest}. Latest-wins, fire-and-forget.
 */
export interface ZoomAtPointRequest {
    type: "zoomAtPoint";
    zoom: number;
    /** Viewport-space anchor in CSS px (the wasm boundary applies the dpr). */
    x: number;
    y: number;
    seq: number;
}

/**
 * Fit a viewport-space rectangle (`x`, `y`, `width`, `height` in CSS px — the
 * wasm boundary applies the dpr) to the viewport and centre it — the marquee
 * zoom. The engine derives the zoom
 * and resolves the scroll after re-arranging, so it stays correct across the
 * screen-fixed page spacing a host can't account for. The result rides back in
 * the next {@link PageViewsReport}; carries a `seq`. Latest-wins.
 */
export interface ZoomToRectRequest {
    type: "zoomToRect";
    x: number;
    y: number;
    width: number;
    height: number;
    seq: number;
}

/**
 * Switch the scroll mode: `"spread"` (one spread at a time) or `"continuous"`
 * (the scrolling stack), keeping the current page in view on a live switch.
 * For the open document: the next opens in the default scroll mode
 * ({@link SetDefaultScrollModeRequest}). Latest-wins, fire-and-forget.
 */
export interface SetScrollModeRequest extends ViewerScoped {
    type: "setScrollMode";
    mode: ScrollMode;
}

/**
 * Set the scroll mode every document opens in in place of its doc type's
 * default ({@link defaultScrollModeForDocType}); `null` restores the doc
 * type's. Read at the next open. Latest-wins, fire-and-forget.
 */
export interface SetDefaultScrollModeRequest {
    type: "setDefaultScrollMode";
    mode: ScrollMode | null;
}

/**
 * Set how the layout groups pages into spreads. Sticky like the spacing —
 * re-applied to every subsequently opened document. Latest-wins,
 * fire-and-forget.
 */
export interface SetLayoutModeRequest {
    type: "setLayoutMode";
    mode: LayoutMode;
}

/**
 * Turn every page `quarterTurns` quarter turns clockwise (`0`–`3`) on top of
 * its own rotation — a view setting, never a document edit. Sticky like the
 * spacing — re-applied to every subsequently opened document. Latest-wins,
 * fire-and-forget.
 */
export interface SetPageRotationRequest {
    type: "setPageRotation";
    quarterTurns: number;
}

/**
 * Show formatting marks — `¶` at each paragraph mark, a dot in each space, an
 * arrow in each tab and `↵` at each line break — drawn over composed text in
 * the space it already holds, so showing them never reflows. Sticky like the
 * spacing — re-applied to every subsequently opened document. Latest-wins,
 * fire-and-forget.
 */
export interface SetFormattingMarksRequest {
    type: "setFormattingMarks";
    on: boolean;
}

/** Mark a document-space region dirty; omit `rect` to invalidate everything. */
export interface InvalidateRequest {
    type: "invalidate";
    rect?: Rect;
}

/**
 * Toggle the worker's performance counter. When enabled the worker times each
 * painted frame and streams a {@link PerfReport} roughly once per second; when
 * disabled it swaps in the no-op counter so the hot path stays branchless.
 * Off until the first toggle. Latest-wins, fire-and-forget.
 */
export interface SetPerfRequest {
    type: "setPerf";
    enabled: boolean;
}

/**
 * Set the viewport backdrop color (the gaps around and between pages). Sticky:
 * the worker re-applies it to every subsequently opened document. Latest-wins,
 * fire-and-forget.
 */
export interface SetBackdropRequest extends ViewerScoped {
    type: "setBackdrop";
    color: RgbColor;
}

/**
 * Set the page-border color: the 1-device-pixel frame the engine paints just
 * outside each page (typically the theme's outline, so the host recolors it per
 * theme) — or `null` to draw none, where the pages touch. Sticky like the
 * backdrop: re-applied to every subsequently opened document. Latest-wins,
 * fire-and-forget.
 */
export interface SetPageBorderRequest extends ViewerScoped {
    type: "setPageBorder";
    color: RgbColor | null;
}

/**
 * Set how far, in CSS px, the brand decal sits in from the viewport's bottom and
 * right edges — the thickness of scrollbars floating over the canvas, or `0` to
 * tuck it flush into the corner. Sticky like the backdrop: re-applied to every
 * subsequently opened document. Latest-wins, fire-and-forget; the worker
 * re-posts the moved {@link BrandingRectReport}.
 */
export interface SetBrandingInsetRequest extends ViewerScoped {
    type: "setBrandingInset";
    inset: number;
}

// NOTE: `SetGuideColorsRequest` / `SetRulerVisibleRequest` were removed — guide
// chrome is host-rendered now (colors are CSS, visibility is DOM), so nothing is
// pushed to the engine. The guide render list rides the {@link PageViewsReport}.

/**
 * Set the page arrangement's spacing: the `pageGap` between adjacent pages
 * (document points, page-fixed — across a spread and down from one spread to
 * the next) and the `contentPadding` on each edge of the content block
 * (page-fixed `pt` or screen-fixed `px`). Sticky like the backdrop: re-applied
 * to every subsequently opened document. Latest-wins, fire-and-forget.
 */
export interface SetSpacingRequest extends ViewerScoped {
    type: "setSpacing";
    contentPadding: ContentPadding;
    pageGap: PageGap;
}

/**
 * Set the scrollbar size, in CSS px: the strip the engine keeps clear along the
 * right edge while the vertical bar shows and along the bottom while the
 * horizontal one does ({@link PageViewsReport.scrollbarX} / `scrollbarY` say
 * which show), or `0` for bars that float over the content. Sticky like the
 * spacing: re-applied to every subsequently opened document. Latest-wins,
 * fire-and-forget.
 */
export interface SetScrollbarSizeRequest extends ViewerScoped {
    type: "setScrollbarSize";
    size: number;
}

/**
 * Lay the pages of the plane viewer `viewer` shows out at `width` document
 * points, where they flow to the pane's width — a deck's notes text, as wide as
 * the notes pane over its zoom. A view setting; planes whose pages take their
 * size from the document ignore it. Sticky like the spacing. Latest-wins,
 * fire-and-forget.
 */
export interface SetPageWidthRequest {
    type: "setPageWidth";
    viewer: number;
    width: number;
}

/**
 * Set the fit: the viewer derives its own zoom to fit the current spread into
 * the viewport and re-derives it on resize. Its `mode` is `"none"` (zoom stays
 * explicit), `"width"`, `"height"`, `"both"` (contain) or `"either"` (cover);
 * its `zoomCap` caps the derived zoom (`null` uncapped, `1` to never enlarge
 * past natural size). While a fit is active the worker ignores the per-frame
 * zoom in {@link SetViewportRequest}; the derived zoom rides back in
 * {@link PageViewsReport}'s `scale`. Latest-wins, fire-and-forget.
 */
export interface SetFitRequest {
    type: "setFit";
    fit: Fit;
}

/**
 * Set the fit every document opens with in place of its doc type's default
 * ({@link defaultFitForDocType}); `null` restores the doc type's. Sticky like
 * the spacing. Latest-wins, fire-and-forget.
 */
export interface SetDefaultFitRequest {
    type: "setDefaultFit";
    fit: Fit | null;
}

/**
 * Set the screen's CSS px per physical inch — what the host calibrated so 100%
 * shows a page at its real size; `null` keeps each doc type's default
 * ({@link defaultDpiForDocType}). Sticky across opens. Latest-wins,
 * fire-and-forget.
 */
export interface SetDpiRequest {
    type: "setDpi";
    dpi: number | null;
}

/**
 * Set the explicit zoom every document opens at while the fit it opens with is
 * `none`. Latest-wins, fire-and-forget.
 */
export interface SetDefaultZoomRequest {
    type: "setDefaultZoom";
    zoom: number;
}

/**
 * The default fit a freshly-opened document adopts, by doc type, in the
 * boundary's fit modes (see {@link SetFitRequest}). Paged text (PDF/DOCX)
 * opens fit-to-width but capped at 1.0 — never enlarge a small page past
 * natural size (the old viewer's `fit-spread-width-max`); slides and images
 * open fit-to-page (contain), uncapped. A spreadsheet grid has no page to fit
 * — its canvas spans the whole sheet — so it opens at an explicit 100% (no
 * fit); the engine ignores fits for the grid regardless. A schedule's table
 * likewise.
 *
 * One table, two consumers: the worker applies it at open, *before* the
 * first frame, so the very first painted pixels are already fitted (waiting
 * for the host's `setFit` to round-trip would flash the opening frames at
 * 100%); the shell adopts the same default into its fit state when the open
 * reply lands.
 */
export function defaultFitForDocType(docType: UDocType | undefined): Fit {
    switch (docType) {
        case "presentation":
        case "image":
            return { mode: "both", zoomCap: null };
        case "spreadsheet":
        case "project":
            return { mode: "none", zoomCap: null };
        default:
            return { mode: "width", zoomCap: 1 };
    }
}

/**
 * The CSS px per inch a document shows at while the host sets no dpi, by doc
 * type: a spreadsheet at 72, where 100% draws a point as a CSS px as Mac
 * Excel's 100% draws it as a screen pixel; anything else at 96, the CSS inch.
 * One table, two consumers, as {@link defaultFitForDocType}: the worker applies
 * it at open, before the first frame; the shell's pt ↔ CSS-px conversions read
 * the same default.
 */
export function defaultDpiForDocType(docType: UDocType | undefined): number {
    return docType === "spreadsheet" ? 72 : 96;
}

/**
 * The scroll mode a document opens in while the host sets none, by doc type: a
 * deck one slide at a time, as a presentation is shown; anything else
 * continuous. One table, two consumers, as {@link defaultFitForDocType}: the
 * worker applies it at open, before the first frame; the shell adopts the same
 * into its scroll mode when the open reply lands.
 */
export function defaultScrollModeForDocType(docType: UDocType | undefined): ScrollMode {
    return docType === "presentation" ? "spread" : "continuous";
}

/**
 * Compose through page index `pageLimit` (inclusive), now — what a print or a
 * page render needs composed first; the worker composes the rest ahead on its
 * own (see {@link ComposedReport}). Replies with the document's grown layout
 * (composed page count + content size), plus `complete`: whether there is
 * anything left to compose. A page is known only once composed, so that flag
 * is the only way to learn the document's length.
 */
export interface UpdateLayoutRequest {
    type: "updateLayout";
    pageLimit: number;
}

/**
 * Kick the worker's font pump: start fetching whatever the engine currently has
 * on order. The web-font seam beside {@link UpdateLayoutRequest}.
 *
 * Replies as soon as the fetches are *started*, not when they land — the whole
 * point is that no message waits behind a network round trip. The worker
 * installs each batch as it arrives and repaints, and re-arms itself while
 * anything is still on order, so there is no round to drive and nothing to
 * report back. Send this whenever a layout change may have put new families on
 * order; sending it with nothing on order costs a message.
 */
export interface FetchFontOrdersRequest {
    type: "fetchFontOrders";
}

/**
 * Fetch what is on order, and reply once nothing is — in the air or waiting to
 * install: `true` if anything was, and the composed pages may have been laid
 * out again, else `false` at once. The reply waits; the worker doesn't.
 */
export interface SettleFontsRequest {
    type: "settleFonts";
}

/**
 * Get a font here before the edit that applies it, so the text changes once.
 *
 * Applying a family the document has never used lays the text out in a stand-in,
 * raises the font request then, and reflows when it lands. Sending this first
 * raises the request up front — straight to in-flight on the engine side, so the
 * pump never takes it and nothing re-shapes; the edit that follows is the only
 * thing that composes.
 *
 * Replies `true` when the font is here (immediately, if it already was, or
 * nothing is selected), and `false` when it gave up: no vendor has those
 * characters, or the wait ran past its cap. Either way the change should then be
 * applied — `false` only means it will look the way it always did.
 */
export interface EnsureFontRequest {
    type: "ensureFont";
    family: string;
    /**
     * The `(bold, italic)` faces the change will produce — usually one, more
     * when the selection spans faces, so the bold word in a paragraph gets its
     * own binary rather than reflowing on its own later.
     */
    faces: Array<[boolean, boolean]>;
}

/**
 * Read the document's plane roster — how many planes it has, which is current,
 * and each plane's display name, tab colour, whether it is a chartsheet and
 * its visibility. For a spreadsheet this is the sheet tabs (name, colour,
 * count, active sheet); for a single-plane doc type it's
 * `{ count: 1, current: 0, names: [""], colors: [null], chartsheets: [false], visibility: ["visible"] }`.
 * A pure read (no compose), pulled on open. Replies with a {@link PlaneInfo}.
 */
export interface PlaneInfoRequest {
    type: "planeInfo";
}

/**
 * Switch the current plane — the active sheet of a multi-sheet spreadsheet
 * (0-based). Resets the view to the new plane's top and replies with the layout
 * known before the frame composes the plane (page count + content size), as an
 * open does — the frame that paints it reports its extent. A no-op for a
 * single-plane doc type.
 */
export interface GoToPlaneRequest extends ViewerScoped {
    type: "goToPlane";
    plane: number;
}

/**
 * Show `display` of a word document's tracked changes: a display setting, never an
 * edit. Kept for every word document opened after, as Word keeps its own. Replies
 * with the layout known before the frame composes again, as `goToPlane` does, or
 * `null` with no word document open to show it on.
 */
export interface SetRevisionDisplayRequest {
    type: "setRevisionDisplay";
    display: RevisionDisplay;
}

/** What the open word document's tracked changes show. Replies with it. */
export interface RevisionDisplayRequest {
    type: "revisionDisplay";
}

/** Release the open document (but keep the worker alive for the next open). */
export interface CloseRequest {
    type: "close";
}

/**
 * The document-wide history ops — `undo` / `redo`. They replay through the same
 * decode as a structural edit, so they too reply with a fresh layout.
 */
export type HistoryOp = "undo" | "redo";

/**
 * Apply a document-wide history op (`undo` / `redo`) — agnostic, not tied to any
 * page or selection. Replies with the document's new layout (page count +
 * content size), since undoing or redoing a structural edit can change the page
 * count.
 */
export interface HistoryRequest {
    type: "history";
    op: HistoryOp;
}

/**
 * Set a **text** selection from a pointer gesture between two points (CSS px,
 * canvas-relative): `anchor` where the press began, `focus` its live end (equal
 * for a click). `options` ({@link TextSelectOptions} — `granularity`, `extend`,
 * `global`) is optional per field. The host routes here after a
 * {@link HitTestRequest} says the anchor is over text. The resulting geometry
 * rides back in a {@link SelectionReport}. Fire-and-forget.
 */
export interface SelectTextRequest extends ViewerScoped {
    type: "selectText";
    anchor: { x: number; y: number };
    focus: { x: number; y: number };
    options: TextSelectOptions;
    /** Whether the pointer is still down, a drag's move: the report this
     *  causes says the selection is still changing ({@link SelectionReport.dragging}). */
    dragging?: boolean;
}

/**
 * Set an **object** selection from a pointer gesture (CSS px): a click picks the
 * topmost object, a drag sweeps a marquee. `mode` is how the pick combines with
 * the current selection; `enclose` is the marquee's window rule (`true`
 * fully-contained only, `false` any-overlap). The object domain has no options
 * struct — these two cross directly. The host routes here when the anchor is over
 * an object or bare canvas. Geometry rides back in a {@link SelectionReport}.
 * Fire-and-forget.
 */
export interface SelectObjectsRequest {
    type: "selectObjects";
    anchor: { x: number; y: number };
    focus: { x: number; y: number };
    mode: SelectMode;
    enclose: boolean;
}

/**
 * Set a **page** selection from a thumbnail gesture — the whole pages (a deck's
 * slides) from page `anchor` to page `focus`, indices in the page order, either
 * way round. `mode` is how they combine with the current selection. Geometry
 * rides back in a {@link SelectionReport}, its `pages` the indices to tint.
 * Fire-and-forget.
 */
export interface SelectPagesRequest {
    type: "selectPages";
    anchor: number;
    focus: number;
    mode: SelectMode;
}

/**
 * Set a **cell** selection from a pointer gesture (CSS px) — a block on the
 * active sheet of a spreadsheet. `options` ({@link GridCellSelectOptions} —
 * `extend`) is optional. Geometry rides back in a {@link SelectionReport}.
 * Fire-and-forget.
 */
export interface SelectCellsRequest {
    type: "selectSheetCells";
    anchor: { x: number; y: number };
    focus: { x: number; y: number };
    options: GridCellSelectOptions;
    /** Whether the pointer is still down, a drag's move: the report this
     *  causes says the selection is still changing ({@link SelectionReport.dragging}). */
    dragging?: boolean;
}

/**
 * Set a **table cell** selection from a pointer gesture (CSS px) — a block
 * inside one graphic frame's table, the drawing cousin of
 * {@link SelectCellsRequest} (a worksheet's grid). `options`
 * ({@link TableSelectOptions} — `extend`) is optional.
 *
 * The host routes here when a {@link HitTestRequest} says the anchor is over a
 * table cell **and** the gesture means cells rather than text — a drag that has
 * crossed out of the cell it began in, or a Shift-press in another cell. A
 * gesture that stays within one cell is a {@link SelectTextRequest} against that
 * cell's own story instead, which is what puts a caret in a cell. Geometry rides
 * back in a {@link SelectionReport}. Fire-and-forget.
 */
export interface SelectTableCellsRequest {
    type: "selectTableCells";
    anchor: { x: number; y: number };
    focus: { x: number; y: number };
    options: TableSelectOptions;
}

/**
 * Select whole **columns** (top header band) / whole **rows** (left header band)
 * from a header gesture (CSS px). The resolving axis is the pointer's x for
 * columns / y for rows (the other coordinate is ignored). `options`
 * ({@link GridCellSelectOptions} — `extend`) is optional. Spreadsheet only; a no-op
 * otherwise. Geometry rides back in a {@link SelectionReport}. Fire-and-forget.
 */
export interface SelectColumnsRequest {
    type: "selectSheetColumns";
    anchor: { x: number; y: number };
    focus: { x: number; y: number };
    options: GridCellSelectOptions;
    /** Whether the pointer is still down, a drag's move: the report this
     *  causes says the selection is still changing ({@link SelectionReport.dragging}). */
    dragging?: boolean;
}

export interface SelectRowsRequest {
    type: "selectSheetRows";
    anchor: { x: number; y: number };
    focus: { x: number; y: number };
    options: GridCellSelectOptions;
    /** Whether the pointer is still down, a drag's move: the report this
     *  causes says the selection is still changing ({@link SelectionReport.dragging}). */
    dragging?: boolean;
}

/**
 * Select the whole sheet — a press on the header corner box. Spreadsheet only; a
 * no-op otherwise. Geometry rides back in a {@link SelectionReport}.
 * Fire-and-forget.
 */
export interface SelectAllRequest {
    type: "selectSheet";
}

/**
 * Widen a worksheet's selection to the whole rows or columns it spans — the
 * right-click Select ▸ Row / Column over the grid, as a table's. Whole rows
 * widened to columns, or whole columns to rows, are the whole sheet. A no-op
 * on any other selection. Geometry rides back in a {@link SelectionReport}.
 * Fire-and-forget.
 */
export interface WidenSheetSelectionRequest {
    type: "widenSheetSelection";
    to: "rows" | "columns";
}

/**
 * Select a workbook's cells by A1 text — `ranges` on one sheet, each naming it
 * (`Calculations!B3:D7`) or none for the sheet shown — `activeCell` active,
 * else the first range's top-left cell. Presence only. Answers the 0-based
 * plane of the sheet selected, for the host to show it; rejects as the engine
 * refuses the addresses.
 */
export interface SelectCellAddressesRequest {
    type: "selectCellAddresses";
    ranges: string[];
    activeCell?: string;
}

/**
 * Read the content of the cells an A1 range names — naming its sheet or none for
 * the sheet shown, hidden sheets too — row by row, as plain values. Answers the
 * rows; rejects as the engine refuses the range.
 */
export interface GetCellContentRequest {
    type: "getCellContent";
    range: string;
}

/**
 * Where the cells an A1 range names stand, on the sheet shown for a range naming
 * none: the range measured, grown over the merged cells it meets, and its
 * rectangles, each with its page and in that page's points. A range on a sheet
 * that isn't shown has none unless `anySheet`. Rejects as the engine refuses the
 * range.
 */
export interface GetCellRectsRequest {
    type: "getCellRects";
    range: string;
    anySheet?: boolean;
}

/**
 * Widen the current **table** selection to the whole rows / columns it touches,
 * or to the whole table — the right-click Select ▸ Row / Column / Table
 * commands.
 *
 * Point-free, unlike every other picker here: a table has no header band to
 * press, so the gesture is a menu command over whatever is already picked (a
 * caret in a cell widens to its row). A no-op when the selection is not inside
 * a table. Geometry rides back in a {@link SelectionReport}. Fire-and-forget.
 */
export interface SelectTableRowsRequest {
    type: "selectTableRows";
}

export interface SelectTableColumnsRequest {
    type: "selectTableColumns";
}

export interface SelectWholeTableRequest {
    type: "selectTable";
}

/**
 * Move the text caret per a keyboard movement (arrows / Home / End),
 * extending the selection when Shift is held. Presence only, like
 * {@link SelectTextRequest}; the fresh geometry arrives via the selection
 * stream. `movement` is the {@link TextCaretMove} string the boundary decodes
 * straight into the engine's caret-move vocabulary.
 */
export interface MoveTextCaretRequest {
    type: "moveTextCaret";
    movement: TextCaretMove;
    extend: boolean;
}

/**
 * Move a spreadsheet's cell selection per a keyboard `movement` — an arrow, or
 * Ctrl and one — moving the block's focus corner instead when `extend`
 * (Shift). Presence only, like {@link MoveTextCaretRequest}.
 */
export interface MoveCellSelectionRequest {
    type: "moveCellSelection";
    movement: GridCellSelectionMove;
    extend: boolean;
}

/**
 * Edit the text being typed into a spreadsheet cell — begin it, type into it,
 * replace it from the formula bar, switch its mode, drop it. Not a document
 * edit: the grid draws the entry over its cell, and nothing is written until a
 * `commitCellEntry` selection edit saves it. The fresh geometry arrives via
 * the selection stream.
 */
export interface EditCellEntryRequest {
    type: "editCellEntry";
    edit: CellEntryEdit;
}

/**
 * Clear the selection (e.g. on leaving edit mode). The now-empty geometry
 * rides back in a {@link SelectionReport}. Fire-and-forget.
 */
export interface ClearSelectionRequest {
    type: "clearSelection";
}

/**
 * Pick at a viewport point (CSS px, canvas-relative): the whole hit as a
 * {@link UDocHit} — the entity under the point and, for a text object, its caret
 * — the one read behind the host's hover cursor (the I-beam over text) and click
 * routing. Reads the live layout (no cached set to invalidate as edits /
 * collaborators change it) and is the same query a click routes on, so the cursor
 * can't disagree with what a click does. The host calls it **latest-wins** on
 * pointer move — one in flight, stale replies dropped. Replies the parsed
 * {@link UDocHit} (`"none"` with no open document). A read — no repaint, no report.
 */
export interface HitTestRequest {
    type: "hitTest";
    x: number;
    y: number;
}

/**
 * Allocate one fresh, CRDT-safe id (its 32-char hex key) for a host building a
 * new object to insert — a read, not an edit. The host stamps it into the
 * object's `id`, then issues an {@link InsertObjectRequest}. Replies with the
 * hex key, or `null` with no open document / a doc type that mints no ids.
 */
export interface MintIdRequest {
    type: "mintId";
}

/**
 * Read the id (hex key) of the portable page at `index` — a pure read. Replies
 * with the id, or `undefined` past the last page or with no open PDF.
 */
export interface PageIdByIndexRequest {
    type: "pageIdByIndex";
    index: number;
}

/**
 * Read the manifest entry of the image page at `index` — its id, its size in
 * points, where its image is drawn on it, and the image's pixels and
 * resolution — a pure read. Replies with the entry, or `null` past the last
 * page or with no open image.
 */
export interface ImagePageInfoRequest {
    type: "imagePageInfo";
    index: number;
}

/**
 * Read whether the image page `page` (its id) takes markup — an animated or a
 * vector page takes none. Loads the page on first read. Replies `false` for a
 * page not in the document, or with no open image.
 */
export interface ImagePageTakesMarkupRequest {
    type: "imagePageTakesMarkup";
    page: string;
}

/**
 * Read the ids (hex keys) of every portable page, in page order — a pure read.
 * Replies with the list; empty with no open PDF.
 */
export interface PageIdsRequest {
    type: "pageIds";
}

/**
 * Read the portable document's `/PageMode` — how it asks to be shown when it
 * opens. Replies with the mode, or `null` when the file gives none (or no PDF
 * is open).
 */
export interface PageModeRequest {
    type: "pageMode";
}

/**
 * The next batch of `query`'s matches in `scope` — the open doc type's, or the
 * whole document when null — from `from`, the continuation the batch before
 * handed back, or from the start when null. Stateless: the worker keeps nothing
 * between batches. Replies with a {@link SearchReply}.
 */
export interface SearchRequest {
    type: "search";
    query: string;
    options: SearchOptions;
    scope: UDocSearchScope | null;
    from: SearchContinuation | null;
}

/**
 * A {@link SearchRequest}'s answer: the batch, and the layout after it — a
 * search lays out the pages its matches are drawn on, so the page count and
 * extent may have grown.
 */
export interface SearchReply {
    batch: SearchBatch;
    layout: DocumentLayout;
}

/**
 * Show only `pages` (0-based indices) of the open document's pages, or every
 * page with null — a view setting the engine holds for the document, so the
 * next open shows every page. Replies with the {@link DocumentLayout} after
 * it; rejects for no pages, one past the last, or a doc type that shows every
 * page.
 */
export interface SetPageSubsetRequest {
    type: "setPageSubset";
    pages: number[] | null;
}

/**
 * The text of a PDF's page `page` as search reads it — its lines in reading
 * order, joined by line ends. Replies with a {@link PageTextReply}.
 */
export interface PageTextRequest {
    type: "pageText";
    page: number;
}

/**
 * A {@link PageTextRequest}'s answer: the text, null for a page the document
 * doesn't have, and the layout after it — reading a page lays it out.
 */
export interface PageTextReply {
    text: string | null;
    layout: DocumentLayout;
}

/**
 * The highlight of a PDF's page `page`'s text from `start` to `end` (UTF-16
 * offsets into what {@link PageTextRequest} reads, `end` exclusive): a quad
 * over each run it covers. Replies with a {@link PageTextQuadsReply}.
 */
export interface PageTextQuadsRequest {
    type: "pageTextQuads";
    page: number;
    start: number;
    end: number;
}

/** A {@link PageTextQuadsRequest}'s answer: the quads, and the layout after them. */
export interface PageTextQuadsReply {
    quads: SearchQuad[];
    layout: DocumentLayout;
}

/**
 * The selection naming the text of the match found at `location` — the
 * separate step from a match to a selection. Replies with the
 * `UDocSelection`, or null when nothing there can be selected.
 */
export interface SearchMatchSelectionRequest {
    type: "searchMatchSelection";
    location: SearchMatchLocation;
}

/** A binding place in a deck or a Word document, as its document's binding
 *  report and binding geometry name it. */
export type BindingPlaceRef = PresentationBindingPlaceRef | WordprocessingBindingPlaceRef;

/** An option of a choice in a deck or a Word document. */
export type BindingOptionRef = PresentationBindingOptionRef | WordprocessingBindingOptionRef;

/** A choice's otherwise in a deck or a Word document. */
export type BindingOtherwiseRef = PresentationBindingOtherwiseRef | WordprocessingBindingOtherwiseRef;

/** An entry of a deck's or a Word document's binding report: a binding place,
 *  or a tag in a plain one's text. A deck's names its slide. */
export type BindingEntry = PresentationBindingEntry | WordprocessingBindingEntry;

/**
 * Read the selection of a binding place `bindingPlace` whole — a binding place
 * in text, its content; a shape a binding makes a binding place, the shape.
 * Replies with the {@link UDocSelection}, or `null` for any document but a deck
 * or a Word document, where no loaded slide holds it, or for one in a Word
 * document's text box, which a selection doesn't reach.
 */
export interface BindingPlaceSelectionRequest {
    type: "bindingPlaceSelection";
    bindingPlace: BindingPlaceRef;
}

/**
 * Read the portable document's outline — its bookmarks, loaded on first read.
 * Replies with the `Outline`; one with no items when the document has none (or
 * no PDF is open).
 */
export interface OutlineRequest {
    type: "outline";
}

/**
 * Read a word document's outline — its headings as they stand now. Replies with
 * the `WordprocessingOutline`; one with no items when the document has none (or
 * no word document is open).
 */
export interface WordprocessingOutlineRequest {
    type: "wordprocessingOutline";
}

/**
 * Read a word document's tracked changes as a review pane lists them — one
 * `RevisionGroup` per change, in reading order, each with the page it is on —
 * in a {@link RevisionGroupsReply}. None when the document has none (or no word
 * document is open).
 */
export interface RevisionGroupsRequest {
    type: "revisionGroups";
}

/** A {@link RevisionGroupsRequest}'s answer: the changes, and the layout after
 *  them — a change's page lays the document out as far as it. */
export interface RevisionGroupsReply {
    groups: ListedRevisionGroup[];
    layout: DocumentLayout;
}

/** A tracked change as the Revisions panel lists it: the change, and the page
 *  it opens on, on the first plane — what its card is grouped under; null
 *  where it stands on none. */
export interface ListedRevisionGroup {
    group: RevisionGroup;
    page: number | null;
}

/**
 * Read each tracked change's geometry on page `page` of `plane` — the line boxes
 * of the text it is on, page-local, where its card's tether lands — of the
 * pages composed. A pure read; none outside a word document.
 */
export interface RevisionGeometryRequest {
    type: "revisionGeometry";
    plane: number;
    page: number;
}

/** A {@link RevisionGeometryRequest}'s answer. */
export type RevisionGeometryReply = RevisionGeometry[];

/**
 * Read the box page `page` of `plane`'s body takes, page-local — what the
 * editor dims while a caret edits a header or footer. A pure read; null for a
 * page not composed, a blank page, and outside a word document.
 */
export interface BodyBoxRequest {
    type: "bodyBox";
    plane: number;
    page: number;
}

/** A {@link BodyBoxRequest}'s answer. */
export type BodyBoxReply = PageRect | null;

/**
 * Read the box of the header page `page` of `plane` paints, page-local — what
 * the editor tags the header by while a caret edits a header or footer. A pure
 * read; null for a page not composed, one painting no header, and outside a
 * word document.
 */
export interface HeaderBoxRequest {
    type: "headerBox";
    plane: number;
    page: number;
}

/** A {@link HeaderBoxRequest}'s answer. */
export type HeaderBoxReply = PageRect | null;

/**
 * Read the box of the footer page `page` of `plane` paints, page-local — what
 * the editor tags the footer by while a caret edits a header or footer. A pure
 * read; null for a page not composed, one painting no footer, and outside a
 * word document.
 */
export interface FooterBoxRequest {
    type: "footerBox";
    plane: number;
    page: number;
}

/** A {@link FooterBoxRequest}'s answer. */
export type FooterBoxReply = PageRect | null;

/**
 * Read the section whose header and footer page `page` of `plane` paints, and
 * the slot it takes there — what the editor names a band by while a caret
 * edits a header or footer. A pure read; null for a page not composed and
 * outside a word document.
 */
export interface PageSlotRequest {
    type: "pageSlot";
    plane: number;
    page: number;
}

/** A {@link PageSlotRequest}'s answer. */
export type PageSlotReply = [number, SectionHeaderFooterKind] | null;

/**
 * Read how many sections a word document's body holds. A pure read; 0 outside
 * a word document.
 */
export interface SectionCountRequest {
    type: "sectionCount";
}

/** A {@link SectionCountRequest}'s answer. */
export type SectionCountReply = number;

/**
 * Read the properties of section `section` of a word document's body: its
 * page setup, and the headers and footers it names of its own. A pure read;
 * null past its last section and outside a word document.
 */
export interface SectionPropertiesRequest {
    type: "sectionProperties";
    section: number;
}

/** A {@link SectionPropertiesRequest}'s answer. */
export type SectionPropertiesReply = SectionProperties | null;

/**
 * Read the note references in a word document's body, its tables' cells'
 * with them, in reading order: each one's kind and the note it names, what
 * the editor converts notes by. A pure read; none outside a word document.
 */
export interface NoteRefsRequest {
    type: "noteRefs";
}

/** A {@link NoteRefsRequest}'s answer. */
export type NoteRefsReply = TextNoteRef[];

/**
 * Read the ids of the records of the tracked changes the selection touches —
 * what Accept This Change settles — by which the Revisions panel marks the
 * cards holding them. Replies with none outside a word document's text.
 */
export interface SelectionRevisionIdsRequest {
    type: "selectionRevisionIds";
}

/**
 * Read the portable document's font list — every font it has, loaded on first
 * read. Replies with the `FontInfoList`; one with no fonts when no PDF is open.
 */
export interface FontInfoListRequest {
    type: "fontInfoList";
}

/**
 * Read the portable document's interactive form — its terminal fields, each
 * naming its widget annotations, loaded on first read. Replies with the
 * `AcroForm`; one with no fields when the document has none or no PDF is open.
 */
export interface AcroFormRequest {
    type: "acroForm";
}

/**
 * Read the form field the widget annotation `widget` on page `page` (their hex
 * keys) belongs to, as the form holds it now, with the widget. Replies with a
 * {@link FormWidget}, or `null` when no field lists the widget or the page's
 * annotations don't. What filling the field in starts from.
 */
export interface FormWidgetRequest {
    type: "formWidget";
    page: string;
    widget: string;
}

/** A form field and one of its widgets: the field as the form holds it, the
 *  index of the widget's page, the widget's rect in page space, and the name of
 *  the state the widget shows when on — a check box's or radio button's, the
 *  one its appearance has besides `Off` — else `null`. */
export interface FormWidget {
    field: AcroFormField;
    index: number;
    rect: Annotation["rect"];
    on: string | null;
}

/**
 * Read the portable document's optional content properties — its layers and
 * the configurations that set them, loaded on first read. Replies with the
 * `OptionalContentProperties`, or `null` with no PDF open.
 */
export interface OptionalContentPropertiesRequest {
    type: "optionalContentProperties";
}

/**
 * Read which optional content groups are OFF now — session state, not the
 * document's. Replies with their ids (hex keys); every other group is ON. Empty
 * with no PDF open.
 */
export interface OptionalContentOffRequest {
    type: "optionalContentOff";
}

/**
 * Switch the optional content group `id` (its hex key) ON or OFF, as a layers
 * panel does: a locked group doesn't switch, and turning one ON turns the others
 * of its radio groups OFF. The composed pages recompose and repaint. Replies
 * with whether any group changed.
 */
export interface SetOptionalContentGroupOnRequest {
    type: "setOptionalContentGroupOn";
    id: string;
    on: boolean;
}

/**
 * Run a hide action: hide each of `targets` — its `/T` — or show it where
 * `hide` is `false`. Session state held as a layer's is: the composed pages
 * recompose and repaint. Replies with whether any annotation changed.
 */
export interface HideAnnotationsRequest {
    type: "hideAnnotations";
    targets: ActionHideTarget[];
    hide: boolean;
}

/**
 * Read the size (document points) page `index` of `plane` takes as displayed —
 * turned by its rotation, the page's own and the view's — a doc-type-agnostic
 * pure read (slides, PDF pages, image frames all answer). Replies with a
 * {@link import("../geometry.js").Size}, the shape a thumbnail render comes
 * out in; the thumbnail strip shapes and scales a preview from it. Composes the
 * page if needed. Returns a zero size when the page is out of range / not
 * composed, so a read degrades to "unknown".
 */
export interface PageDisplaySizeRequest {
    type: "pageDisplaySize";
    plane: number;
    index: number;
}

/**
 * Read the 32-char hex keys of the currently-selected graphics objects (empty
 * when nothing is selected) — a read, the inverse of {@link SelectObjectsByIdRequest}.
 * Lets a host act on the current selection by id, e.g. adopt a peer's selection.
 */
export interface SelectedObjectsRequest {
    type: "selectedObjects";
}

/**
 * Read the annotations the selection holds — their values, not just their ids —
 * with the page they are on. Replies with {@link SelectedAnnotations}, or `null`
 * when the selection isn't a portable annotation selection. What the Annotate
 * tab's Format controls show, and what a restyle edits and sends back.
 */
export interface SelectedAnnotationsRequest {
    type: "selectedAnnotations";
}

/**
 * Read the annotations of each page in `pages` (their hex keys) — loading a
 * page's annotations part through the page list when it isn't yet, composed or
 * not — with the rich contents of each. Replies with {@link PageComments}[], one
 * per page that has annotations, in the order asked. What the comment threads
 * are built from: the selected annotation's page for its popup, every page for
 * the comments panel.
 */
export interface PageCommentsRequest {
    type: "pageComments";
    pages: string[];
}

/**
 * Read the annotations of each page in `pages` (their hex keys), loading each
 * page's annotations part as {@link PageCommentsRequest} does — without their
 * appearances. Replies with {@link PageAnnotations}[], one per page that has
 * annotations, in the order asked. What the host's page-annotation calls and
 * events read.
 */
export interface PageAnnotationsRequest {
    type: "pageAnnotations";
    pages: string[];
}

/**
 * Read annotation `id` of page `page` (its hex key) whole, its appearance with
 * it. Replies with the {@link Annotation}, or `null` where the page holds none
 * of that id. What keeps a stamp's picture through a host's update.
 */
export interface AnnotationRequest {
    type: "annotation";
    page: string;
    id: string;
}

/**
 * Read the local selection's geometry — the boxes, text quads and caret its
 * reports carry — as the worker has it once every message sent before this one
 * is applied. Replies with a {@link SelectionGeometry}. A read that waits on the
 * last pointer select, which a report streamed during a drag doesn't: marking
 * the text a drag selected reads its final quads here.
 */
export interface SelectionGeometryRequest {
    type: "selectionGeometry";
}

/**
 * Read what the local selection snaps to as a move drag carries it across its
 * page: the sides and centre lines of the page and of every object on it the
 * drag doesn't move, in page-local points. Replies with the engine's
 * `SnapTargets`, or `null` where the selection moves no object across one
 * page, the doc type offers no snapping, or no document is open. A read, taken
 * once as the drag starts.
 */
export interface SnapTargetsRequest {
    type: "snapTargets";
}

/** The selected annotations and the page they are on — its hex key, and its
 *  index — in the page's paint order, with the rich contents of each: XHTML,
 *  its `/RC`, else its `/Contents` a paragraph a line. */
export interface SelectedAnnotations {
    page: string;
    index: number;
    annotations: Annotation[];
    /** The rich contents of the annotation at the same index. */
    richContents: string[];
}

/** A page's annotations — its hex key and its index — in paint order, without
 *  their appearances. */
export interface PageAnnotations {
    page: string;
    index: number;
    annotations: Annotation[];
}

/**
 * Read a Word, Excel or PowerPoint document's comments: each comment part,
 * loaded, every comment in it with its body as XHTML and, where it opens a
 * thread, what the comments panel lists the thread under — a docx comment's
 * page laying the document out as far as it. Replies with
 * {@link OfficeCommentsReply}; no comments for any other document.
 */
export interface OfficeCommentsRequest {
    type: "officeComments";
}

/** An {@link OfficeCommentsRequest}'s answer: the comments, and the layout after
 *  them — a docx comment's page lays the document out as far as it. */
export interface OfficeCommentsReply {
    comments: OfficeComment[];
    layout: DocumentLayout;
}

/** A Word, Excel or PowerPoint comment, as the comments panel reads it. */
export interface OfficeComment {
    comment: ModelComment;
    /** Its body as XHTML, narrowed to rich text. */
    richBody: string;
    /** What the panel lists the thread it opens under: a docx comment's page,
     *  an xlsx comment's cell, a pptx comment's slide; null for a reply, and
     *  for a docx comment whose page isn't found. */
    group: CommentGroup | null;
    /** The plane and page the thread it opens stands on — an xlsx comment's on
     *  its sheet's first; null where `group` is. */
    at: { plane: number; page: number } | null;
    /** The comment part it is in, its id key. */
    part: string;
    /** What names that part, which an edit of it names: a slide's id, a
     *  sheet's; null for a document's own. */
    owner: string | null;
}

/**
 * Read how each comment thread of a Word, Excel or PowerPoint document shows
 * on page `page` of `plane`, page-local points. Replies with `CommentGeometry`[]
 * — none for any other document.
 */
export interface CommentGeometryRequest {
    type: "commentGeometry";
    plane: number;
    page: number;
}

/**
 * Read where each binding place a deck or a Word document holds shows on page
 * `page` of `plane`, page-local points, and what a choice shows, an option or
 * its otherwise. Replies with `PresentationBindingGeometry`[] or
 * `WordprocessingBindingGeometry`[], as the document is — none for any other
 * document, or a page with no binding places.
 */
export interface BindingGeometryRequest {
    type: "bindingGeometry";
    plane: number;
    page: number;
}

/**
 * Show `option` where its choice is, the choice's other options taking no
 * room — the view's, not the document's: nothing is edited or undone.
 * Replies with whether `option` is an option of a choice in a loaded slide,
 * or in a Word document's text.
 */
export interface ShowBindingOptionRequest {
    type: "showBindingOption";
    option: BindingOptionRef;
}

/**
 * Show `otherwise` where its choice is, as {@link ShowBindingOptionRequest}
 * shows an option. Replies with whether `otherwise` is the otherwise of a
 * choice in a loaded slide, or in a Word document's text.
 */
export interface ShowBindingOtherwiseRequest {
    type: "showBindingOtherwise";
    otherwise: BindingOtherwiseRef;
}

/** What the comments panel lists threads under: a page, a cell of a sheet, a
 *  slide — keyed, and ordered as the document reads. */
export interface CommentGroup {
    key: string;
    order: number;
    label: { page: number } | { sheet: string; cell: string } | { slide: number };
}

/** A page's annotations — its hex key and its index — in paint order, without
 *  their appearances, with the rich contents of each: XHTML, its `/RC`, else
 *  its `/Contents` a paragraph a line. */
export interface PageComments {
    page: string;
    index: number;
    annotations: Annotation[];
    /** The rich contents of the annotation at the same index. */
    richContents: string[];
}

/**
 * Select the graphics objects named by `ids` (their 32-char hex keys) — the
 * programmatic, id-addressed counterpart of {@link SelectObjectsRequest}'s
 * pointer pick. Presence only (no edit), so the new geometry rides back in a
 * {@link SelectionReport} with `localChanged: true`, exactly like a pointer
 * select — the cue to broadcast presence to peers. Unknown ids are skipped; an
 * empty list clears the selection. Fire-and-forget.
 */
export interface SelectObjectsByIdRequest {
    type: "selectObjectsById";
    /** The 0-based index of the page the objects sit on — a portable selection is
     *  confined to one page, so the page rides with the ids (the worker resolves
     *  the index to the page's stable id). Ignored when `ids` is empty (a clear). */
    page: number;
    /** The 32-char hex keys of the objects to select. */
    ids: string[];
}

/**
 * Read the elements of page `page` on the current plane that play media, each
 * with its box in page-local points. Replies with the parsed
 * {@link import("@docmentis/udoc-wasm").ComposedShapeMedia} list — empty for a
 * page not composed, one that plays nothing, or with no open presentation.
 */
export interface PageMediaRequest {
    type: "pageMedia";
    page: number;
}

/**
 * Read the media file `media` (its hex key) — the audio or video a player
 * plays, as an element's `media.data` names it — loaded on first read. Replies with a {@link MediaFile},
 * its buffer transferred, or `null` with no open presentation or no such file.
 */
export interface MediaDataRequest {
    type: "mediaData";
    media: string;
}

/**
 * Read whether a slide show shows each slide at `indices` (0-based, in slide
 * order) — its `@show`, `false` for a slide hidden — loading each slide on
 * first read. Replies with a `boolean[]`, one per index: `true` where there is
 * none to read (no presentation open, past the last slide), as a slide shows
 * unless hidden.
 */
export interface SlidesShowRequest {
    type: "slidesShow";
    indices: number[];
}

/**
 * Read whether a slide show plays anything on each slide at `indices` (0-based,
 * in slide order) — a transition, or an animation — loading each slide on first
 * read. Replies with a `boolean[]`, one per index: `false` where there is none
 * to read (no presentation open, past the last slide).
 */
export interface SlidesPlayRequest {
    type: "slidesPlay";
    indices: number[];
}

/**
 * Read every slide master of the open deck, summarized: its id, its slide
 * layouts' ids and names, and the plane and page it renders on — the slide
 * masters', each followed by its slide layouts. Loads every slide master and
 * slide layout. Replies with the
 * {@link import("@docmentis/udoc-wasm").SlideMasterSummary} list, empty for any
 * other document.
 */
export interface SlideMastersRequest {
    type: "slideMasters";
}

/**
 * Read how many slides the open deck has — a pure read of its root, whichever
 * view shows. Replies with the count, `0` for any other document.
 */
export interface SlideCountRequest {
    type: "slideCount";
}

/**
 * Read the id (hex key) of the slide layout the deck's slide at `index`
 * (0-based, in slide order) is built on, loading the slide on first read.
 * Replies with the id, or `null` past the last slide, for one that won't load,
 * and for any other document.
 */
export interface SlideLayoutIdRequest {
    type: "slideLayoutId";
    index: number;
}

/**
 * Zoom a schedule's timescale to `dayWidth` points a day — not the view's zoom —
 * laying what is under it out again, and scroll `viewer`, which shows it, so
 * the date `x` CSS px across it stays there. Nothing for any other
 * document; the next opens at the engine's default. Fire-and-forget.
 */
export interface SetDayWidthRequest {
    type: "setDayWidth";
    viewer: number;
    dayWidth: number;
    x: number;
}

/**
 * Set the width of the column showing `field` — the field its `columns` guide
 * names — in the table of a schedule's `view` to `width` points, laying the
 * table out again: the reader's view setting, never saved. Nothing for any
 * other document. Fire-and-forget.
 */
export interface SetProjectColumnWidthRequest {
    type: "setProjectColumnWidth";
    view: ProjectView;
    field: string;
    width: number;
}

/**
 * Fit the column showing `field` in the table of a schedule's `view` to its
 * widest text, `atLeast` points wide: its title's width. Fire-and-forget.
 */
export interface FitProjectColumnRequest {
    type: "fitProjectColumn";
    view: ProjectView;
    field: string;
    atLeast: number;
}

/**
 * Read the columns the table of a schedule's `view` can show, left to right,
 * and whether each does. Replies with the list, empty for any other document.
 */
export interface ProjectColumnsRequest {
    type: "projectColumns";
    view: ProjectView;
}

/**
 * Show the column showing `field` in the table of a schedule's `view`, or hide
 * it: the reader's view setting, never saved. The table lays out again; Name
 * always shows. Fire-and-forget.
 */
export interface SetProjectColumnShownRequest {
    type: "setProjectColumnShown";
    view: ProjectView;
    field: string;
    shown: boolean;
}

/**
 * Write the dates in a schedule's tables by `pattern` (`dd-MMM-yy`,
 * `yyyy-MM-dd`): the reader's view setting, never saved. They lay out again.
 * Fire-and-forget.
 */
export interface SetProjectDateFormatRequest {
    type: "setProjectDateFormat";
    pattern: string;
}

/**
 * Show the durations in a schedule's tables in `unit`, or with `null` each in
 * the unit it was entered in; work keeps hours. The reader's view setting,
 * never saved. They lay out again. Fire-and-forget.
 */
export interface SetProjectDurationUnitRequest {
    type: "setProjectDurationUnit";
    unit: TaskDurationUnit | null;
}

/**
 * Write the amounts of money in a schedule's tables as saved, whole or compact
 * (`$1.2K`), in the file's currency. The reader's view setting, never saved.
 * They lay out again. Fire-and-forget.
 */
export interface SetProjectCostFormatRequest {
    type: "setProjectCostFormat";
    costs: ProjectCostFormat;
}

/**
 * Read what each project of a schedule offers its Gantt to compare its bars
 * against — its tasks' planned dates (P6's) or its baselines — and which the
 * Gantt draws. Replies with the list: a project offering nothing isn't in it,
 * and it is empty for any other document.
 */
export interface ProjectBaselinesRequest {
    type: "projectBaselines";
}

/**
 * Have a schedule's Gantt draw `shown` as the baseline of the project
 * `project` (its id's key), or none where `shown` is null: the reader's view
 * setting, never saved. The Gantt lays out again. Fire-and-forget.
 */
export interface SetProjectBaselineRequest {
    type: "setProjectBaseline";
    project: string;
    shown: ProjectBaselineSource | null;
}

/**
 * Select a schedule's rows between two points (CSS px) of `viewer`, the
 * table's pane or the one beside it: a click passes one point twice. With `extend`
 * (Shift) the selection keeps its anchor and only its focus moves. Presence
 * only, like {@link SelectCellsRequest}; `dragging` marks a step of a drag,
 * as there, and `click` a press let go where it fell, which lets go of the
 * row that is the whole selection.
 */
export interface SelectProjectRowsRequest {
    type: "selectProjectRows";
    viewer: number;
    anchor: { x: number; y: number };
    focus: { x: number; y: number };
    extend: boolean;
    dragging?: boolean;
    click?: boolean;
}

/**
 * Move a schedule's selected rows' focus per a key's `movement`: with
 * `extend` (Shift) the anchor stays, and otherwise the selection is the one
 * row moved to. Presence only, like {@link MoveCellSelectionRequest}.
 */
export interface MoveRowSelectionRequest {
    type: "moveRowSelection";
    movement: ProjectRowMove;
    extend: boolean;
}

/**
 * Collapse a schedule's `row` where the rows under it show, or else show
 * them: a press on the toggle a hit picked. A selected row the collapse hides
 * gives way to `row`. Both panes lay out again. Fire-and-forget.
 */
export interface ToggleProjectRowRequest {
    type: "toggleProjectRow";
    row: ProjectRowId;
}

/**
 * Collapse each of a schedule's selected rows with rows under it, or with
 * `collapsed` false expand it: the Left and Right arrows. Fire-and-forget.
 */
export interface CollapseSelectedRowsRequest {
    type: "collapseSelectedRows";
    collapsed: boolean;
}

/**
 * Read where a view of a schedule's Gantt opens, points across its page: the
 * Monday of the week before its first bar, though its timescale may reach back
 * to a status date long before. Replies with the x, or null before a viewer lays the
 * Gantt out and for any other document.
 */
export interface GanttOpeningRequest {
    type: "ganttOpening";
}

/**
 * Read the id of the slide at `index` (0-based, in slide order). Replies with
 * its hex key, or null past the last slide or for any other document.
 */
export interface SlideIdRequest {
    type: "slideId";
    index: number;
}

/**
 * Read where the slide `slide` (hex key) stands in the slide order, 0-based.
 * Replies with its index, or null for one the deck doesn't hold or for any
 * other document.
 */
export interface SlideIndexRequest {
    type: "slideIndex";
    slide: string;
}

/**
 * Read the open deck's sections, in order, each as the run of the slide order
 * it holds — what the thumbnails group the slides under. Replies with a
 * {@link SlideSectionRun}`[]`, empty for a deck without sections and for any
 * other document.
 */
export interface SlideSectionsRequest {
    type: "slideSections";
}

/**
 * Read the open deck's or Word document's automation part — whether it is a
 * template or an instance filled from one. Replies with the
 * {@link Automation}, or `null` for a plain one, which has none, and for any
 * other document.
 */
export interface AutomationRequest {
    type: "automation";
}

/**
 * Read the bindings the open deck's slides, or the open Word document's text,
 * write: the schema they make, and an entry for each binding place, or each
 * tag in a plain one's text, with what is wrong with it and where it is.
 * Replies with the {@link BindingReport} — of `PresentationBindingEntry`s or
 * `WordprocessingBindingEntry`s, as the document is — or `null` for any other
 * document.
 */
export interface AutomationBindingsRequest {
    type: "automationBindings";
}

/**
 * Read the open deck's slide binding places: each run of whole slides a
 * repeat, a condition or a choice is set on, outermost first, in slide order,
 * a choice's with its options' and its otherwise's runs. Replies with the
 * {@link SlideBindingRange}s, or none for any other document.
 */
export interface SlideBindingRangesRequest {
    type: "slideBindingRanges";
}

/**
 * A deck's section as the thumbnails group its slides: its id and name, and
 * the run of the slide order it holds — `count` slides from index `start`. An
 * empty section's `start` is where the section before it ends.
 */
export interface SlideSectionRun {
    id: string;
    name: string;
    start: number;
    count: number;
}

/** A media file as a player takes it: its bytes, and the content type the
 *  package declared for them. */
export interface MediaFile {
    bytes: ArrayBuffer;
    contentType: string;
}

/**
 * Read the id (hex key) of the spreadsheet sheet at tab position `index` — a
 * pure read. Replies with the id, or `undefined` past the last sheet or with no
 * open spreadsheet.
 */
export interface SheetIdByIndexRequest {
    type: "sheetIdByIndex";
    index: number;
}

/**
 * Set the selection to a doc-type-tagged {@link import("@docmentis/udoc-wasm").UDocSelection}
 * — the agnostic, id-addressed presence path (the doc-type-neutral counterpart
 * of {@link SelectObjectsByIdRequest}, used for presentation shapes and any other
 * doc type). Presence only (no edit): the new geometry rides back in a
 * {@link SelectionReport} with `localChanged: true`. Fire-and-forget.
 */
export interface SetSelectionRequest {
    type: "setSelection";
    selection: UDocSelection;
}

/**
 * Read the current selection as the tagged
 * {@link import("@docmentis/udoc-wasm").UDocSelection} (or `null` when
 * nothing is selected / no document) — the doc-type-agnostic read a host uses
 * to see the selection whatever the doc type, unlike the portable-only
 * {@link SelectedObjectsRequest}.
 */
export interface SelectionReadRequest {
    type: "selection";
}

/**
 * Capture the current selection as a {@link import("@docmentis/udoc-wasm").UDocFragment}
 * for the system clipboard — a pure read, in view mode as in edit. Replies with
 * the doc-type-tagged fragment, or `null` when nothing copyable is selected.
 * The host writes the fragment as our own flavor and projects the other
 * flavors from it (see {@link PlainTextRequest} for `text/plain`); for a cut it
 * follows with a delete {@link ExecuteOnSelectionRequest}.
 */
export interface CopyRequest {
    type: "copy";
}

/**
 * Project a copied {@link import("@docmentis/udoc-wasm").UDocFragment} to
 * plain text — the `text/plain` clipboard flavor beside our own format, so a
 * paste into any other app gets readable text, not our JSON. Replies with the
 * string (empty when the fragment carries no text). A pure read; pairs with
 * {@link CopyRequest} (a future `html` projection joins it).
 */
export interface PlainTextRequest {
    type: "plainText";
    fragment: UDocFragment;
}

/**
 * A z-order gesture — bring-to-front / send-to-back (the extremes) and the
 * one-step forward / backward moves. The string values match the Rust
 * `ObjectZOrder` / `ShapeZOrder` serde (`camelCase`), so they ride straight into
 * the `ReorderObjects` / `ReorderShapes` command.
 */
export type ZOrder = "front" | "back" | "forward" | "backward";

/**
 * The edge (or center line) a {@link SelectionEdit} `align` pulls each selected
 * object's bounding box to. The string values match the Rust `ObjectAlignEdge` /
 * `ShapeAlignEdge` serde (`camelCase`), so they ride straight into
 * `AlignObjects` / `AlignShapes`.
 */
export type AlignEdge = "left" | "centerX" | "right" | "top" | "centerY" | "bottom";

/**
 * The axis a {@link SelectionEdit} `flip` / `distribute` acts along — the Rust
 * `ObjectAxis` / `ShapeAxis` serde (`camelCase`).
 */
export type EditAxis = "horizontal" | "vertical";

/**
 * A selection-relative edit — one that acts on *whatever is selected right now*
 * rather than on a named id, so it can't be addressed as a plain
 * {@link ExecuteRequest} from the main thread without a selection round-trip.
 * The worker tags it with the open doc type — turning it into the externally
 * tagged wire form on the way — and the engine resolves the
 * live selection to its ids and the matching command (a portable object or
 * annotation command, a shape command). Some
 * kinds originate from a
 * direct-manipulation drag (translate / rotate / scale), others from a menu
 * command (delete / reorder / group / ungroup) — what they share is the
 * current-selection target, not a gesture. Each commits one undo step.
 *
 * Each edit is named after what it acts on, as its command is: a PDF's page
 * objects (`translateObjects`) or annotations (`translateAnnotations`), a
 * drawing's shapes (`translateShapes`) — a slide's shapes, or a docx drawing's.
 *
 * Each names its `family` — the engine enum its kind is declared in — beside
 * its `kind`, and `family.kind` is the name the engine reports it allowed by in
 * {@link SelectionCapabilities}; one declared on the doc type itself
 * (`insertComment`, `createWorksheet`) has no family. A kind is unique in its
 * family alone: a table's `createRows` and a worksheet's are two edits. The
 * worker wraps an edit in whatever its doc type holds that family under — a
 * PDF's text edits inside its annotations, a deck's inside its common drawing
 * union — so the shell names only the family.
 */
export type SelectionEdit =
    /** PDF: translate every selected object by `(dx, dy)` page-local points — a move drag. */
    | { family: "object"; kind: "translateObjects"; dx: number; dy: number }
    /** PDF: rotate every selected object by `angle` radians about its **own** bounds-center. */
    | { family: "object"; kind: "rotateObjects"; angle: number }
    /** PDF: scale every selected object by `(sx, sy)` about its **own** anchor, the
     *  held-fixed corner given as bounds fractions (`0` top/left … `1` bottom/right). */
    | { family: "object"; kind: "scaleObjects"; sx: number; sy: number; anchorX: number; anchorY: number }
    /** PDF: delete the selected objects; the selection clears afterward. */
    | { family: "object"; kind: "deleteObjects" }
    /** PDF: reorder the selected objects within their sibling list (Arrange ▸ z-order). */
    | { family: "object"; kind: "reorderObjects"; order: ZOrder }
    /** PDF: group the selected objects under a new (engine-minted) group. */
    | { family: "object"; kind: "groupObjects" }
    /** PDF: ungroup the selected group(s), hoisting their children into place. */
    | { family: "object"; kind: "ungroupObjects" }
    /** PDF: align the selected objects' bounding boxes to a shared `edge` of either
     *  their own union (`toPage: false`) or the page (`toPage: true`). */
    | { family: "object"; kind: "alignObjects"; edge: AlignEdge; toPage: boolean }
    /** PDF: distribute the selected objects evenly along `axis` (their gaps equalized). */
    | { family: "object"; kind: "distributeObjects"; axis: EditAxis }
    /** PDF: mirror each selected object in place about its own center, along `axis`. */
    | { family: "object"; kind: "flipObjects"; axis: EditAxis }
    /** PDF: translate every selected annotation by `(dx, dy)` page points. */
    | { family: "annotation"; kind: "translateAnnotations"; dx: number; dy: number }
    /** PDF: resize every selected annotation by `(sx, sy)` about its own anchor. */
    | { family: "annotation"; kind: "resizeAnnotations"; sx: number; sy: number; anchorX: number; anchorY: number }
    /** PDF: delete the selected annotations; the selection clears afterward. */
    | { family: "annotation"; kind: "deleteAnnotations" }
    /** PDF: reorder the selected annotations among the page's annotations. */
    | { family: "annotation"; kind: "reorderAnnotations"; order: ZOrder }
    /** Shapes: the twin of `translateObjects`. */
    | { family: "shape"; kind: "translateShapes"; dx: number; dy: number }
    /** Shapes: the twin of `rotateObjects`. */
    | { family: "shape"; kind: "rotateShapes"; angle: number }
    /** Shapes: the twin of `scaleObjects`. */
    | { family: "shape"; kind: "scaleShapes"; sx: number; sy: number; anchorX: number; anchorY: number }
    /** Shapes: the twin of `deleteObjects`. */
    | { family: "shape"; kind: "deleteShapes" }
    /** Shapes: the twin of `reorderObjects`. */
    | { family: "shape"; kind: "reorderShapes"; order: ZOrder }
    /** Shapes: the twin of `groupObjects`. */
    | { family: "shape"; kind: "groupShapes" }
    /** Shapes: the twin of `ungroupObjects`. */
    | { family: "shape"; kind: "ungroupShapes" }
    /** Shapes: the twin of `alignObjects`, `toPage` aligning to the slide. */
    | { family: "shape"; kind: "alignShapes"; edge: AlignEdge; toPage: boolean }
    /** Shapes: the twin of `distributeObjects`. */
    | { family: "shape"; kind: "distributeShapes"; axis: EditAxis }
    /** Shapes: the twin of `flipObjects`. */
    | { family: "shape"; kind: "flipShapes"; axis: EditAxis }
    // Fill / Stroke — the picker's paint applied to the selection. The payload is
    // the doc type's own model style, built by the host (like `insertObject`), so
    // the variant differs by open format: a presentation carries the `DrawingML`
    // `Fill` / `Line`; a PDF carries the non-stroking / stroking `Style`. The
    // shell emits the one matching the open doc type.
    /** Presentation: set the shapes' interior fill. */
    | { family: "shape"; kind: "setShapeFill"; fill: PaintFill }
    /** Presentation: set the shapes' outline. */
    | { family: "shape"; kind: "setShapeLine"; line: PaintLine }
    /** Shapes: set the effects of the selected shapes, all of them at once — none
     *  in the list takes every one off. */
    | { family: "shape"; kind: "setShapeEffects"; effects: PaintEffectList }
    /** Shapes: set the 3-D of the selected shapes, whole: the scene each is seen in,
     *  and its own depth and surface. */
    | { family: "shape"; kind: "setShape3d"; scene3d: PaintScene3d; shape3d: PaintShape3d }
    /** Shapes: overlay `properties` onto the text body of the selected shapes, or
     *  of the shape whose text the caret is in — its insets (a ruler's margin
     *  edges), anchor, autofit. */
    | { family: "shape"; kind: "patchShapeTextBodyProperties"; properties: TextBodyProperties }
    /** Shapes: give the selected shapes and pictures, those in a selected group
     *  too, the outline `geometry` — Change Shape. Anything else stays as it is. */
    | { family: "shape"; kind: "setShapeGeometry"; geometry: ShapeGeometry }
    /** Word: patch the page margins of the section the caret is in, in points —
     *  the edges and the header and footer offsets given, the rest as they
     *  stand (a ruler's margin edges; a header or footer caret's, the band's
     *  distance from the page's edge). */
    | {
          family: "section";
          kind: "patchSectionPageMargins";
          left?: number;
          top?: number;
          right?: number;
          bottom?: number;
          header?: number;
          footer?: number;
      }
    /** Word: patch the page setup of the section the caret is in — Page
     *  Setup's paper, margins with the header and footer offsets, where the
     *  section starts and its own first page, and the Footnote and Endnote
     *  dialog's settings of its notes: the facets given set whole, the rest as
     *  they stand. */
    | {
          family: "section";
          kind: "patchSectionProperties";
          pageSize?: SectionPageSize;
          pageMargins?: SectionPageMargins;
          start?: SectionStart;
          titlePage?: boolean;
          footnoteProperties?: SectionFootnoteProperties;
          endnoteProperties?: SectionEndnoteProperties;
      }
    /** Word: link the section of the header or footer the caret is in to the
     *  previous section's, dropping its own (`linked`), or give it its own
     *  copy of what it showed — Link to Previous — with the caret at the start
     *  of the one it shows then. Any section but the first. */
    | { family: "section"; kind: "setLinkToPrevious"; linked: boolean }
    /** Word, a deck, a sheet: open a thread with `comment` on what is selected —
     *  a document's text, a slide's text, shape or slide, a sheet's active cell
     *  — where the capabilities read grants `insertComment`. */
    | { kind: "insertComment"; comment: CommentDraft }
    /** Word: insert a table of `rows` × `columns` at the caret in a section's
     *  body, splitting the paragraph there, with the caret in its first cell —
     *  Insert Table, recorded under Track Changes. */
    | { kind: "createTable"; rows: number; columns: number }
    /** Word: insert a picture of the staged `image` at the caret in a
     *  section's text, in the line — at its own size, scaled down to fit the
     *  text it's in and the page's — replacing a range, with the caret after
     *  it: Insert Picture, recorded under Track Changes. */
    | { kind: "insertPicture"; image: ImageId }
    /** Word: insert a break of `breakKind`, a page or column break, at the
     *  caret in a section's body, ending its paragraph there, with the caret
     *  at the start of the next: Page Break and Column Break, recorded under
     *  Track Changes. */
    | { kind: "insertBreak"; breakKind: TextBreakKind }
    /** Word: insert a section break at the caret in the body, ending its
     *  paragraph on a copy of the caret's section, the section after it
     *  starting as `start` says, with the caret at the start of the next:
     *  Word's Next Page, Continuous, Even Page and Odd Page section breaks.
     *  One undo step. */
    | { kind: "createSectionBreak"; start: SectionStart }
    /** Word: insert a footnote at the caret in the body — the note made,
     *  numbered, its reference at the caret — with the caret in the note, past
     *  its number and a space: Insert Footnote. Its reference is recorded under
     *  Track Changes. One undo step. */
    | { kind: "createFootnote" }
    /** Word: insert an endnote at the caret in the body, as
     *  `createFootnote` inserts a footnote: Insert Endnote. */
    | { kind: "createEndnote" }
    /** Word: convert the footnote or endnote the caret is in to the other
     *  kind, the caret going on in the note made of it: Convert to Endnote and
     *  Convert to Footnote. One undo step. */
    | { kind: "convertNotes" }
    /** Word: empty the header or footer the caret is in — Remove Header and
     *  Remove Footer — with the caret at its start. Every section that shows
     *  it shows it empty. One undo step. */
    | { kind: "removeHeaderFooter" }
    /** PDF: set the box the text caret is in to `frame`, in page-local points
     *  (a ruler's margin edges). The engine's
     *  corner-to-corner rect. */
    | { family: "object"; kind: "resizeTextBox"; frame: CornerRect }
    /** Presentation: drag adjust handle `index` of the selected shape to `to`, a
     *  point in that shape's **own local space** — the geometry-reshaping drag
     *  (a rounded rectangle's corner, an arrow's head). Reshapes one geometry,
     *  so it needs a single-shape selection. */
    | { family: "shape"; kind: "adjustShapeHandle"; index: number; to: { x: number; y: number } }
    /** Presentation: drag adjust handle `index` of the selected shape's text
     *  warp to `to`, a point in the warp's **own space** — the shape's text
     *  rect's, the space its streamed handle's point is in — the warp-reshaping
     *  drag (an arch's sweep, a wave's height). Reshapes one warp, so it needs a
     *  single-shape selection. */
    | { family: "shape"; kind: "adjustTextWarpHandle"; index: number; to: { x: number; y: number } }
    /** PDF: set the objects' non-stroking (fill-side) style — a path's, an image's,
     *  a shading's or a text object's runs' — or with null turn a path's fill off. */
    | { family: "object"; kind: "setObjectNonstrokingStyle"; style: NonstrokingStyle | null }
    /** PDF: set the objects' stroking (outline) style — a path's or a text object's
     *  runs' — or with null turn a path's outline off. */
    | { family: "object"; kind: "setObjectStrokingStyle"; style: StrokingStyle | null }
    /** Text: insert text at the text caret / range — typing, an IME commit, a
     *  paste. Newlines split paragraphs (Enter is `text: "\n"`), and a vertical
     *  tab breaks the line (Shift+Enter is `text: "\v"`); the caret lands after
     *  the insertion — a slide shape's text, a doc body, a free text. */
    | { family: "text"; kind: "insertText"; text: string }
    /** Text: insert the equation `content` at the text caret / range, in the size
     *  and colors of the text there — or in place of the equation the range is,
     *  set as that one was, which is how an equation is edited: whole. The caret
     *  lands after it. A Word document's and a deck's text takes one. */
    | { family: "text"; kind: "insertMath"; content: MathContent }
    /** Text: insert a field of `field` at the text caret / range — `page`, the
     *  number of the page it shows on — in the formatting of the text there,
     *  with the caret after it: Page Number. A Word document's text takes
     *  one. */
    | { family: "text"; kind: "insertSimpleField"; field: TextSimpleFieldKind }
    /** Text: make an equation of each `$…$` and `$$…$$` that `typed` closed —
     *  what an `insertText` just put in at the text caret, which must stand right
     *  before it. A price's `$`s stay text, and the caret stays after what was
     *  typed. An edit of its own, so an undo right after gives back what was
     *  typed. A Word document's and a deck's text takes one. */
    | { family: "text"; kind: "convertTypedMath"; typed: string }
    /** Text: delete at the text caret / range — a range deletes it, a collapsed
     *  caret deletes forward (Delete) or backward (Backspace). */
    | { family: "text"; kind: "deleteText"; forward: boolean }
    /** Text: make a binding place of the selection, binding `binding` —
     *  around the characters a range within a paragraph covers, around the
     *  paragraphs a range across a paragraph's end touches, or at a caret one
     *  holding its placeholder. Offered in a template's text alone. */
    | { family: "text"; kind: "bindText"; binding: Binding }
    /** Text: bind the binding place `bindingPlace`, in the selected text, by
     *  `binding` instead. */
    | { family: "text"; kind: "rebindText"; bindingPlace: TextBindingId; binding: Binding }
    /** Text: dissolve the binding place `bindingPlace`, in the selected text,
     *  keeping its content. */
    | { family: "text"; kind: "unbindText"; bindingPlace: TextBindingId }
    /** Text: create `binding`, an option kept for its values, in the choice
     *  `choice`, in the selected text, holding its placeholder: before the
     *  choice's otherwise, or last where it has none. */
    | { family: "text"; kind: "createTextBindingOption"; choice: TextBindingId; binding: BindingOption }
    /** Text: create an otherwise in the choice `choice`, in the selected text,
     *  holding its placeholder, after its options. Declined where it holds one. */
    | { family: "text"; kind: "createTextBindingOtherwise"; choice: TextBindingId }
    /** Text: delete the option `option`, in the selected text, from its
     *  choice with all it holds. A choice keeps an option or its otherwise. */
    | { family: "text"; kind: "deleteTextBindingOption"; option: TextBindingId }
    /** Text: delete the otherwise `otherwise`, in the selected text, from its
     *  choice with all it holds. Declined for a choice holding no option. */
    | { family: "text"; kind: "deleteTextBindingOtherwise"; otherwise: TextBindingId }
    /** Text: keep the option `option`, in the selected text, for the values
     *  `binding` instead. */
    | { family: "text"; kind: "rebindTextBindingOption"; option: TextBindingId; binding: BindingOption }
    /** Shapes: make each selected whole shape a binding place binding
     *  `binding` — so far a condition, which a fill shows the shape by or hides
     *  it by. Offered in a template alone. */
    | { family: "shape"; kind: "bindShapes"; binding: ShapeBinding }
    /** Shapes: bind the shape `shape`, a binding place the selection is in —
     *  the shape selected or holding the selection, or a group around it — by
     *  `binding` instead. */
    | { family: "shape"; kind: "rebindShape"; shape: ShapeNodeId; binding: ShapeBinding }
    /** Shapes: take the binding off the shape `shape`, a binding place the
     *  selection is in, leaving an ordinary shape. */
    | { family: "shape"; kind: "unbindShape"; shape: ShapeNodeId }
    /** PDF: insert text at the caret / range in a page text object — typing, an
     *  IME commit, a paste. A newline splits the line (Enter is `text: "\n"`). */
    | { family: "object"; kind: "insertObjectText"; text: string }
    /** PDF: delete at the caret / range in a page text object, like `deleteText`. */
    | { family: "object"; kind: "deleteObjectText"; forward: boolean }
    // Whole pages and slides — the thumbnails' edits, on a page selection.
    // Each lands one undo step and leaves a selection: a delete the page that
    // took the first deleted one's place, an insert the new page, a duplicate
    // the copies; a rotate, a flip and a reorder keep it.
    /** PDF: delete the selected pages. */
    | { family: "page"; kind: "deletePages" }
    /** PDF: rotate the selected pages a quarter turn. */
    | { family: "page"; kind: "rotatePages"; clockwise: boolean }
    /** Image: flip the selected pages — left to right when `horizontal`, else
     *  top to bottom. */
    | { family: "page"; kind: "flipPages"; horizontal: boolean }
    /** PDF: create a blank page before the first selected one with `before`,
     *  else after the last. */
    | { family: "page"; kind: "createPage"; before: boolean }
    /** PDF: copy the selected pages in after the last of them. */
    | { family: "page"; kind: "duplicatePages" }
    /** PDF: move the selected pages, as one run in document order, to `to` —
     *  the index the first of them takes in the resulting order. */
    | { family: "page"; kind: "reorderPages"; to: number }
    /** PDF: put `objects` on top of the selected page — a shape drawn on it —
     *  and select them. */
    | { family: "page"; kind: "insertObjects"; objects: GraphicsObject[] }
    /** Presentation: the twin of `deletePages`. */
    | { family: "slide"; kind: "deleteSlides" }
    /** Presentation: create a slide at the end of the last selected section,
     *  else after the last selected slide, else, with nothing selected, at the
     *  end of the deck — on `layout` where it names one, else on the slide
     *  layout of the slide before it or, after a title slide, its slide
     *  master's second — and select it. */
    | { family: "slide"; kind: "createSlide"; layout: string | null }
    /** Presentation: the twin of `duplicatePages`. */
    | { family: "slide"; kind: "duplicateSlides" }
    /** Presentation: the twin of `reorderPages`, the slides joining the section
     *  at index `slideSection` of the section order where it names one, `to`
     *  clamped into its run — a drop at a section's top, or into an empty one —
     *  else the section of the slide they land behind. */
    | {
          family: "slide";
          kind: "reorderSlides";
          to: number;
          slideSection?: number;
          bindingLevel?: SlideBindingLevel;
      }
    /** Presentation: set whether the selected slides are hidden, as Hide
     *  Slide does. They stay selected. */
    | { family: "slide"; kind: "setSlideHidden"; hidden: boolean }
    /** Presentation: start a section named `name` at the first selected slide,
     *  taking it and the slides after it in its section, and select the new
     *  section. */
    | { family: "slide"; kind: "createSlideSection"; name: string }
    /** Presentation, a template: make the run of the selected slides, from the
     *  first to the last, a slide binding place binding `binding` — a repeat, a
     *  condition or a choice. They stay selected. */
    | { family: "slide"; kind: "bindSlides"; binding: Binding }
    /** Presentation, a template: bind the slide binding place `bindingPlace`
     *  by `binding` instead, of its kind, or keep the option of a choice of
     *  slides it names for an option's values. */
    | { family: "slide"; kind: "rebindSlides"; bindingPlace: SlideBindingId; binding: Binding }
    /** Presentation, a template: take the slide binding place `bindingPlace`'s
     *  marks off its slides, every slide staying. */
    | { family: "slide"; kind: "unbindSlides"; bindingPlace: SlideBindingId }
    /** Presentation, a template: create in the choice of slides `choice` an
     *  option kept for `binding`'s values, after its last option and before its
     *  otherwise, holding a copy of its last option's slides. */
    | { family: "slide"; kind: "createSlideBindingOption"; choice: SlideBindingId; binding: BindingOption }
    /** Presentation, a template: create an otherwise in the choice of slides
     *  `choice`, last, holding a copy of its last option's slides. */
    | { family: "slide"; kind: "createSlideBindingOtherwise"; choice: SlideBindingId }
    /** Presentation, a template: take the option `option` of a choice of
     *  slides out, with its slides; a choice keeps its last part. */
    | { family: "slide"; kind: "deleteSlideBindingOption"; option: SlideBindingId }
    /** Presentation, a template: take the otherwise `otherwise` of a choice of
     *  slides out, with its slides; a choice keeps its last part. */
    | { family: "slide"; kind: "deleteSlideBindingOtherwise"; otherwise: SlideBindingId }
    // A deck's sections — the edits of a section selection, picked by the
    // headers in the thumbnails.
    /** Presentation: rename the selected section. */
    | { family: "slideSection"; kind: "renameSlideSection"; name: string }
    /** Presentation: delete the selected sections, each one's slides joining
     *  the section before it; nothing is selected after. Never the first
     *  section while another remains: its slides have none before them. */
    | { family: "slideSection"; kind: "deleteSlideSections" }
    /** Presentation: delete the selected sections and their slides, the first
     *  section too; nothing is selected after. */
    | { family: "slideSection"; kind: "deleteSlideSectionsWithSlides" }
    /** Presentation: move the selected sections with their slides, as one run
     *  in section order, so the first takes index `to` of the resulting
     *  section order. They stay selected. */
    | { family: "slideSection"; kind: "reorderSlideSections"; to: number }
    // What a deck's slide plays — the edit of an animation selection, picked in
    // the list of them.
    /** Presentation: delete the selected animations, and no shape; nothing is
     *  selected after. */
    | { family: "animation"; kind: "deleteAnimations" }
    // A worksheet's cells — the edits of a cell selection, bound to its sheet,
    // its active cell and its block.
    /** Spreadsheet: enter `text` in the active cell as Excel parses an entry —
     *  `=` and a formula, `'` and text, else a value — or, with `fill`
     *  (Ctrl+Enter), in every selected cell, a formula's relative references
     *  moved per cell. Refused for a formula that doesn't parse, or part of an
     *  array formula. */
    | { family: "worksheet"; kind: "enterCellText"; text: string; fill: boolean }
    /** Spreadsheet: empty the selected cells — values and formulas — keeping
     *  their formats (Delete). Refused for part of an array formula. */
    | { family: "worksheet"; kind: "clearCellContents" }
    /** Spreadsheet: save the text being typed into the active cell as
     *  `enterCellText` enters it — with `fill`, into every selected cell —
     *  close the entry and move `then`. Refused as `enterCellText` is, the
     *  entry staying open. */
    | { family: "worksheet"; kind: "commitCellEntry"; fill: boolean; then: GridCellSelectionMove | null }
    /** Spreadsheet: as many rows as the selection spans — with `before`, above
     *  its first, as Excel's Insert Sheet Rows, in the format of the row above,
     *  the selection staying on the same rows, now the new ones; else below
     *  its last, in its format, the selection staying where it is. Refused
     *  where Excel refuses it: pushing a filled cell or an object off the
     *  sheet, cutting through an array formula. */
    | { family: "worksheet"; kind: "createRows"; before: boolean }
    /** Spreadsheet: as many columns as the selection spans, left of its first
     *  with `before`, else right of its last, as `createRows` creates
     *  rows. */
    | { family: "worksheet"; kind: "createColumns"; before: boolean }
    /** Spreadsheet: Excel's Delete Sheet Rows — the selection's rows; the
     *  sheet gains as many empty rows at its bottom. Refused where Excel
     *  refuses it: part of an array formula, a table's header or totals row
     *  without the table, rows a filter hides. */
    | { family: "worksheet"; kind: "deleteRows" }
    /** Spreadsheet: Excel's Delete Sheet Columns, as `deleteRows`
     *  deletes rows. */
    | { family: "worksheet"; kind: "deleteColumns" }
    /** Spreadsheet: create a blank worksheet beside the selection's sheet —
     *  `before` it, as Excel's Insert Sheet does, else after it, as its New
     *  Sheet does — and select its first cell. */
    | { kind: "createWorksheet"; before: boolean }
    // Spreadsheet cell formatting — the Cell tab's controls over the selected
    // cells, whole rows and columns, or the whole sheet.
    /** Spreadsheet: lay `font`'s set fields over each selected cell's font. */
    | { family: "worksheet"; kind: "patchCellFont"; font: GridFont }
    /** Spreadsheet: fill each selected cell with `fill`, `null` none. */
    | { family: "worksheet"; kind: "setCellFill"; fill: GridFill | null }
    /** Spreadsheet: lay `line` on the edges `edges` names of the selected
     *  block, `null` taking the borders there away. */
    | { family: "worksheet"; kind: "patchCellBorders"; edges: TableCellBorderEdge; line: GridBorderProperties | null }
    /** Spreadsheet: lay `alignment`'s set fields over each selected cell's. */
    | { family: "worksheet"; kind: "patchCellAlignment"; alignment: GridCellAlignment }
    /** Spreadsheet: show each selected cell's value through `format`. */
    | { family: "worksheet"; kind: "setCellNumberFormat"; format: GridNumberFormat }
    /** Spreadsheet: Excel's Increase Decimal, or with `increase` false
     *  Decrease Decimal, from the active cell's format. */
    | { family: "worksheet"; kind: "stepCellDecimals"; increase: boolean }
    /** Spreadsheet: Excel's Increase Indent, or with `increase` false
     *  Decrease Indent — each selected cell's own indent one step. */
    | { family: "worksheet"; kind: "stepCellIndent"; increase: boolean }
    /** Spreadsheet: Increase Font Size, or with `increase` false Decrease
     *  Font Size — each selected cell's own font size one size along the size
     *  field's list. */
    | { family: "worksheet"; kind: "stepCellFontSize"; increase: boolean }
    /** Spreadsheet: Excel's Clear Formats over the selection. */
    | { family: "worksheet"; kind: "clearCellFormats" }
    /** Spreadsheet: Excel's Merge Cells over the selected block — `across`
     *  one merge per row, `center` Merge & Center — keeping each merge's
     *  top-left contents. One undo step. */
    | { family: "worksheet"; kind: "mergeCells"; across: boolean; center: boolean }
    /** Spreadsheet: Excel's Unmerge Cells over the selection. */
    | { family: "worksheet"; kind: "unmergeCells" }
    /** Spreadsheet: Excel's Cut over the selected cells, once their copy is on
     *  the clipboard — marks them, writing nothing; a paste of them moves
     *  them. */
    | { family: "worksheet"; kind: "cutCells" }
    /** Spreadsheet: let the cells cut be, as Escape or a copy does. */
    | { family: "worksheet"; kind: "cancelCut" }
    // Text character formatting — the Text tab's controls (bold / italic /
    // underline / strikethrough / a font / a size / a text color / a highlight)
    // over the current text selection, for presentation + wordprocessing (the
    // shared text engine). `properties` are set-values overlaid on the selected
    // spans; the selection is kept, so toggles chain.
    /** Text: overlay character properties onto the text selection (a set-value
     *  edit). */
    | { family: "text"; kind: "patchCharacterProperties"; properties: TextCharacterProperties }
    /** Text: reset each of `keys` to inherited on the text selection — clear
     *  direct character formatting. */
    | { family: "text"; kind: "clearCharacterProperties"; keys: TextCharacterPropertyKey[] }
    /** Text: Increase Font Size, or with `increase` false Decrease Font Size —
     *  each span of the text selection one size along the size field's list,
     *  from the size it shows, so text of two sizes stays two sizes; over a
     *  block of table cells, all the text of each cell. */
    | { family: "text"; kind: "stepFontSize"; increase: boolean }
    /** Text: link the selection to `link` — Insert Link and Edit Link — or
     *  with `link` null take the link off: Remove Link. A character format: a
     *  range is kept, and a caret acts on the link it is in, else the current
     *  word. With `text`, that text replaces what the link is set on, linked,
     *  and at a caret in no link goes in there. A word document's text takes
     *  its Hyperlink style with a link, or the theme's link color and an
     *  underline. Granted in a Word document's text and a deck's, but not
     *  while Track Changes records. */
    | { family: "text"; kind: "setLink"; link: TextHyperlink | null; text?: string }
    // Text paragraph formatting — the Text tab's paragraph controls (align /
    // line and paragraph spacing / the two list toggles). Their unit is the
    // paragraphs the selection *touches*, not the spans it covers, so unlike the
    // character edits above they act on a bare caret too.
    /** Text: overlay paragraph properties onto every paragraph the text selection
     *  touches (a set-value edit). */
    | { family: "text"; kind: "patchParagraphProperties"; properties: TextParagraphProperties }
    /** Text: reset each of `keys` to inherited on those paragraphs — clear direct
     *  paragraph formatting back to the style value. */
    | { family: "text"; kind: "clearParagraphProperties"; keys: TextParagraphPropertyKey[] }
    /** Text: step those paragraphs' indent by `delta` levels — Increase /
     *  Decrease Indent. Relative rather than a measure, so each paragraph steps
     *  from its own value and the engine decides what one step means for it. */
    | { family: "text"; kind: "indentParagraphs"; delta: number }
    /** Word: put those paragraphs in paragraph style `style` (an id from the
     *  document's style list), clearing their direct formatting as Word does;
     *  `null` names none. */
    | { family: "text"; kind: "applyParagraphStyle"; style: string | null }
    /** Word: accept the tracked changes the text selection touches — each
     *  widened to its group, or the one beside a caret — where the
     *  capabilities read grants `acceptRevisions`. */
    | { family: "text"; kind: "acceptRevisions" }
    /** Word: reject them, likewise. */
    | { family: "text"; kind: "rejectRevisions" }
    /** Word: move the drawing picked whole, dragged from `from` to `to` —
     *  points on page `page` (0-based) of the view, in page points: one in the
     *  line to the text at `to`, a floating one by the drag, its anchor
     *  following its top edge — where the capabilities read grants
     *  `moveDrawing`. */
    | {
          family: "text";
          kind: "moveDrawing";
          page: number;
          from: { x: number; y: number };
          to: { x: number; y: number };
      }
    /** Word: move the anchor of the floating drawing picked whole onto the
     *  paragraph at `to` — a point on page `page`, in page points — the drawing
     *  staying where it stands, where the capabilities read grants
     *  `moveDrawingAnchor`. */
    | { family: "text"; kind: "moveDrawingAnchor"; page: number; to: { x: number; y: number } }
    /** Table: a structural edit on the table the selection sits in — insert or
     *  delete a row or column, merge or split the selected block — its
     *  fields typed from the engine's `TableSelectionEdit`. `deleteRows` is a
     *  kind of its own, not `deleteShapes` (which deletes the frame holding the
     *  table), and the engine binds it to the innermost table the selection is
     *  in. A cell's **text** is not here — a caret in a cell is an ordinary text
     *  edit and rides the text kinds above. */
    | TableEdit;

/**
 * The engine enum a {@link SelectionEdit}'s kind is declared in — the tag its
 * doc type wraps the kind in, and the part of its capability name before the
 * dot.
 */
export type SelectionEditFamily =
    | "page"
    | "object"
    | "annotation"
    | "text"
    | "table"
    | "shape"
    | "slide"
    | "slideSection"
    | "animation"
    | "section"
    | "worksheet";

/** A family's engine edit union, externally tagged as tsify declares it
 *  (`{ createRows: { before, count } } | "deleteRows"`), as flat
 *  {@link SelectionEdit}s: `{ family, kind, …fields }`. */
type FamilyEdit<F extends SelectionEditFamily, E> = E extends string
    ? { family: F; kind: E }
    : E extends object
      ? { [K in keyof E & string]: { family: F; kind: K } & E[K] }[keyof E & string]
      : never;

/** A table's {@link SelectionEdit}, typed from the engine's `TableSelectionEdit`. */
export type TableEdit = FamilyEdit<"table", TableSelectionEdit>;

/**
 * Apply a {@link SelectionEdit} to the current selection — the move / rotate /
 * scale / delete / reorder / group / ungroup the canvas and ribbon drive. A
 * committing edit (one undo step), so it replies with the document's layout like
 * {@link HistoryRequest}, schedules a repaint, and re-posts the selection
 * geometry in a {@link SelectionReport}.
 */
export interface ExecuteOnSelectionRequest {
    type: "executeOnSelection";
    edit: SelectionEdit;
}

/**
 * Move to the next cell of the table the selection is in — or to the one
 * before, unless `forward` — with its whole text selected: Tab and Shift+Tab.
 * Past the last cell, Tab adds a row with the caret in its first cell, one undo
 * step. Replies with the document's layout like {@link ExecuteOnSelectionRequest},
 * as it may have edited, and re-posts the selection.
 */
export interface MoveToCellRequest {
    type: "moveToCell";
    forward: boolean;
}

/**
 * Move the selection to the tracked change after it — or to the one before,
 * unless `forward` — round past the document's end: a word document's Review
 * tab's Next and Previous. The change's text comes out selected, or a caret at
 * its paragraph's start. Presence, not an edit: replies with the selection's
 * geometry, moved or not, for the host to bring into view, and re-posts the
 * selection.
 */
export interface MoveToRevisionGroupRequest {
    type: "moveToRevisionGroup";
    forward: boolean;
}

/**
 * Select the tracked change whose records are `ids` — a review pane's row, the
 * `ids` of one of {@link RevisionGroupsRequest}'s groups — as Next lands on one.
 * Presence, not an edit: replies with the selection's geometry, moved or not,
 * for the host to bring into view, and re-posts the selection.
 */
export interface SelectRevisionGroupRequest {
    type: "selectRevisionGroup";
    ids: string[];
}

/**
 * Execute one arbitrary, doc-type-tagged {@link import("@docmentis/udoc-wasm").UDocCommand}
 * directly — the generic write seam beneath the typed verbs above, exposed for
 * a host that builds its own commands rather than calling a named method. The
 * command object passes to the wasm `execute` as is, which reads it through
 * its JSON. A committing edit — one command, one undo step — so it replies
 * with the document's layout, schedules a repaint, and re-posts the selection
 * in a {@link SelectionReport}.
 */
export interface ExecuteRequest {
    type: "execute";
    command: UDocCommand;
}

/**
 * List the udoc-tools tools for the session's document, as `options` asks.
 * Replies with their definitions, none with no document open.
 */
export interface ListToolsRequest {
    type: "listTools";
    options: ToolListOptions;
}

/**
 * Run the udoc-tools tool `name` on the session with `input`, as a model or a
 * program called it, and `context`, what the host knows of the document that
 * the session doesn't. Replies with a {@link CallToolReply}.
 */
export interface CallToolRequest {
    type: "callTool";
    name: string;
    input: unknown;
    /** What crosses of the call's context: the worker gives its `settle`, which waits on its font pump. */
    context: Omit<ToolContext, "settle">;
}

/**
 * What a tool call did: what the tool returned; its own failure, to be thrown
 * as a `ToolError` again; or, for a tool that edits the document, which may
 * have edited it before it failed, any other failure, as a `UDocError`. Any
 * other failure replies as any failed request does. It comes with the layout
 * after it, since even a tool that only reads may lay pages out, as a search
 * does, and with whether the tool only reads, so the host knows if it was an
 * edit.
 */
export type CallToolReply = (
    | { output: unknown }
    | { toolError: { code: string; message: string } }
    | { error: { code: UDocErrorCode; message: string; detail?: UDocErrorDetail } }
) & { layout: DocumentLayout; readOnly: boolean };

/**
 * Serialize the session's CRDT for sync with a peer. Replies with the bytes
 * (an `ArrayBuffer`) to feed another session's {@link MergeRequest}.
 */
export interface SnapshotRequest {
    type: "snapshot";
}

/**
 * Save the open document as `format`, faithfully — the bytes reopen as the same
 * document. Replies with the bytes (an `ArrayBuffer`).
 */
export interface SaveToBytesRequest {
    type: "saveToBytes";
    format: FileFormat;
    /** How much of the file the document was opened from the saved bytes keep; absent, the engine's for `format`. */
    strategy?: SaveStrategy;
    /** The character a CSV's fields are split by; absent, the one it was opened with, else a comma. */
    delimiter?: string;
    /** Whether to save a PDF even where that leaves it without its signatures; absent, such a save fails. */
    breakSignatures?: boolean;
}

/**
 * What a {@link SaveToBytesRequest} of the same format and strategy would cost
 * the open document. Replies with a `SaveImpact`.
 */
export interface SaveImpactRequest {
    type: "saveImpact";
    format: FileFormat;
    strategy?: SaveStrategy;
}

/**
 * Read the file the open document was opened from, byte for byte, while the
 * document is still that file. Replies with the bytes (an `ArrayBuffer`), or
 * null once it is edited, or when it was opened from a package.
 */
export interface UnmodifiedOriginalRequest {
    type: "unmodifiedOriginal";
}

/**
 * Whether the open document has been edited since it opened, a collaborator's
 * edits merged in included. Replies with a boolean.
 */
export interface IsModifiedRequest {
    type: "isModified";
}

/**
 * Save the open document as a udoc package — the bytes of a `.udoc` zip.
 * `version` makes it a checkpoint, baseline `v<version>`, which keeps the edit
 * log a reopen replays; absent, the package is a flat baseline. Replies with
 * the bytes (an `ArrayBuffer`).
 */
export interface SaveToPackageRequest {
    type: "saveToPackage";
    version?: number;
}

/**
 * Export the open document as `format` — a rendering of the pages it prints on,
 * fixed and one-way: of a workbook, those of `sheets`, every sheet's by default,
 * and of a schedule, those of `view`, by default the one it shows. Replies with
 * the bytes (an `ArrayBuffer`).
 */
export interface ExportToBytesRequest extends PrintedBy {
    type: "exportToBytes";
    format: ExportFormat;
    sheets?: readonly number[] | undefined;
    view?: ProjectView | undefined;
}

/**
 * Export page `index` (0-based) on `plane` as `format`, or `rect` of it, in the
 * page's own space. Replies with the bytes (an `ArrayBuffer`).
 */
export interface ExportPageToBytesRequest {
    type: "exportPageToBytes";
    plane: number;
    index: number;
    format: PageExportFormat;
    rect?: PageRect | undefined;
}

/**
 * The plane that going to sheet `sheet` of the open workbook would show: the one
 * it was last shown on, else the one its file opens it on, which loading it
 * tells. Replies with it.
 */
export interface SheetPlaneRequest {
    type: "sheetPlane";
    sheet: number;
}

/**
 * Set this client's collaborator user info (currently a display name) — the
 * label peers draw on its selection. Sticky in the worker (re-applied to every
 * document opened later, like the backdrop), so it survives a re-open. Rides
 * the presence channel with the selection; the worker re-posts a
 * {@link SelectionReport} with `localChanged: true` so the host re-broadcasts
 * {@link PresenceRequest} and peers pick the name up even without a selection
 * change. Fire-and-forget.
 */
export interface SetUserInfoRequest {
    type: "setUserInfo";
    name: string;
}

/**
 * Draw these over the pages they target, in place of any set before. Sticky
 * across opens like the backdrop, but recorded only once checked: replaying one
 * into a new session has no one to tell it can't be drawn, and the document would
 * open without it. Replies once set, or with why not.
 */
export interface SetWatermarksRequest {
    type: "setWatermarks";
    watermarks: Watermark[];
}

/**
 * Serialize the session's presence (its selection) for sync with a peer — the
 * transient channel beside {@link SnapshotRequest}: last-write-wins, no
 * history, never part of a save. Replies with the bytes to feed another
 * session's {@link MergePresenceRequest}.
 */
export interface PresenceRequest {
    type: "presence";
}

/**
 * Merge a peer's {@link PresenceRequest} bytes. Engine- and repaint-free;
 * the refreshed peer selections ride back in a {@link SelectionReport} (with
 * `localChanged: false`, so a presence-sync listener can't ping-pong).
 */
export interface MergePresenceRequest {
    type: "mergePresence";
    data: ArrayBuffer;
}

/**
 * Set where this client's pointer rests from canvas-local CSS px `(x, y)` — the
 * page under it and the point in that page's local space — or delete it when the
 * point is off every page. Presence only. Replies with the bytes of that one
 * entry (an `ArrayBuffer`), to send as a presence: a pointer set on every move
 * travels alone.
 */
export interface SetPointerRequest {
    type: "setPointer";
    x: number;
    y: number;
}

/** Delete this client's pointer. Replies with the bytes of the deletion, as {@link SetPointerRequest}. */
export interface ClearPointerRequest {
    type: "clearPointer";
}

/**
 * Keep this client present: stamp its own presence entries anew and drop the
 * peers' that went quiet past the presence timeout — those that vanished without
 * leaving. Peers dropped ride out in a {@link SelectionReport}, a
 * {@link PeersReport} and a {@link PeerPointersReport}, each posted only when it
 * changed.
 */
export interface RefreshPresenceRequest {
    type: "refreshPresence";
}

/**
 * Leave the presence channel: replies with the bytes deleting this client's
 * entries (an `ArrayBuffer`), for the peers, and forgets every peer's here —
 * reported as for {@link RefreshPresenceRequest}.
 */
export interface WithdrawPresenceRequest {
    type: "withdrawPresence";
}

/**
 * Read the session's version vector — the per-peer op counts it holds. Replies
 * with the bytes (an `ArrayBuffer`); hand them to a peer's
 * {@link PatchSinceRequest} so it answers with only the ops this session lacks.
 */
export interface VersionVectorRequest {
    type: "versionVector";
}

/**
 * Compute the ops this session holds that the peer — identified by its
 * {@link VersionVectorRequest} bytes — does not. Replies with a patch (an
 * `ArrayBuffer`) to feed that peer's {@link MergeRequest}: the incremental
 * alternative to shipping a whole {@link SnapshotRequest}.
 */
export interface PatchSinceRequest {
    type: "patchSince";
    peer: ArrayBuffer;
}

/**
 * Merge a peer's {@link SnapshotRequest} or {@link PatchSinceRequest} bytes into
 * this session. Replies with the document's new layout (the remote edits may
 * have changed page count).
 */
export interface MergeRequest {
    type: "merge";
    data: ArrayBuffer;
}

/**
 * Come back from behind the log's cut: `logs`, the log of each cut behind it,
 * oldest first, then the document's current one. Replies {@link DocumentLayout}.
 */
export interface CatchUpRequest {
    type: "catchUp";
    logs: ArrayBuffer[];
    version: number;
}

/** The version the document opened at or last caught up to. Replies `number | undefined`. */
export interface BaselineVersionRequest {
    type: "baselineVersion";
}

/**
 * The content of every opaque part — an inserted picture's image — the peer,
 * identified by its {@link VersionVectorRequest} bytes, lacks. Replies with the
 * bytes (an `ArrayBuffer`, empty when there is nothing to send) to send ahead
 * of the {@link PatchSinceRequest} patch that names them.
 */
export interface OpaquePartsSinceRequest {
    type: "opaquePartsSince";
    peer: ArrayBuffer;
}

/**
 * Create each part a peer's {@link OpaquePartsSinceRequest} carries, to pass on
 * in turn. Replies with the document's layout.
 */
export interface MergeOpaquePartsRequest {
    type: "mergeOpaqueParts";
    data: ArrayBuffer;
}

/**
 * Have the open document print as `setup` says, each field it leaves out as it
 * stands. They are a schedule's: any other document keeps them and prints the
 * same. Replies with the setup it prints by.
 */
export interface SetPrintSetupRequest {
    type: "setPrintSetup";
    setup: Partial<ProjectPrintSetup>;
}

/** How one request has the open document print, each field one doc type's. */
export type PrintSetup = PresentationPrintSetup & ProjectPrintSetup;

/** A request about the pages the open document prints on. */
interface PrintedBy {
    /** How it prints for this request alone: each field left out as it stands,
     *  but a deck's `layout`, its slides. */
    setup?: Partial<PrintSetup> | undefined;
}

/** The plane whose pages print what `plane` shows. Replies with it. */
export interface PrintPlaneRequest extends PrintedBy {
    type: "printPlane";
    plane: number;
}

/**
 * Count the pages that print what `plane` shows — its
 * {@link PrintPlaneRequest}'s, composed now where they aren't yet, a
 * worksheet's being Page Layout view's paper whichever sheet layout mode it
 * shows. The document shows as it did after. Replies with the count.
 */
export interface PrintPageCountRequest extends PrintedBy {
    type: "printPageCount";
    plane: number;
}

/**
 * Rasterize page `index` (0-based) of those that print what `plane` shows — see
 * {@link PrintPageCountRequest} — at `scale` (1.0 == 72 DPI), ephemeral content
 * left out. Replies with a {@link ThumbnailResult} whose pixel buffer is
 * transferred.
 */
export interface RenderPrintPageRequest extends PrintedBy {
    type: "renderPrintPage";
    plane: number;
    index: number;
    scale: number;
}

/**
 * Rasterize page `index` (0-based) to a premultiplied-RGBA8 bitmap at `scale`
 * (output pixels per document point — 1.0 == 72 DPI), now: a one-off preview,
 * such as a slide layout's. An off-viewport CPU raster, wholly
 * separate from the painted frame: a pure read, no document state change and
 * no repaint. Replies with a {@link ThumbnailResult} whose pixel buffer is
 * transferred. The thumbnail strip queues its renders instead
 * ({@link QueueThumbnailRequest}), for the worker to run when the reader leaves
 * it a moment.
 */
export interface RenderThumbnailRequest {
    type: "renderThumbnail";
    /** The layout plane to render — `0` is the slide plane; the New-Slide
     *  picker's layout previews are on the slide masters', after the notes
     *  planes. Required, mirroring the plane-leading wasm `renderPageToRgba`. */
    plane: number;
    index: number;
    scale: number;
}

/**
 * Queue a thumbnail-strip render of page `index` (0-based) on `plane` at
 * `scale`, as a {@link RenderThumbnailRequest} renders it. The worker runs it
 * as background work — once the reader has been quiet a moment, nearest the
 * strip's focus ({@link ThumbnailFocusRequest}) first — and replies with the
 * {@link ThumbnailResult}, or `null` when the render was dropped before it ran:
 * replaced by a later request for the page, cancelled, or dropped with the rest.
 */
export interface QueueThumbnailRequest {
    type: "queueThumbnail";
    /** The plane the strip shows: a deck's slides, or its slide masters in its
     *  Slide Master view — `0` for any other document. */
    plane: number;
    index: number;
    scale: number;
}

/** Drop the queued render of page `index`, if it hasn't run; it replies `null`. */
export interface CancelThumbnailRequest {
    type: "cancelThumbnail";
    index: number;
}

/** Drop every queued thumbnail render — the document changed; each replies `null`. */
export interface DropThumbnailsRequest {
    type: "dropThumbnails";
}

/**
 * The page the thumbnail strip is centred on: queued renders nearest it run
 * first. A hint, taken as it arrives rather than in turn, and never answered.
 */
export interface ThumbnailFocusRequest {
    type: "thumbnailFocus";
    page: number;
}

/**
 * The reader touched the shell — a pointer, a key, a wheel. Background work
 * waits for the reader to have been quiet a moment, so a hover or a keystroke
 * doesn't land behind it. A hint, taken as it arrives rather than in turn, and
 * never answered; the host posts it at most every few tens of ms.
 */
export interface ReaderActivityRequest {
    type: "readerActivity";
}

/**
 * The reply payload of a {@link RenderThumbnailRequest}: the straight-alpha
 * RGBA8 pixels (`width * height * 4` bytes, row-major, Y-down — its backing
 * `ArrayBuffer` is transferred, not copied) plus the dimensions the renderer
 * chose. The host wraps `rgba` in an `ImageData` of those dimensions and
 * `createImageBitmap`s it.
 */
export interface ThumbnailResult {
    rgba: ArrayBuffer;
    width: number;
    height: number;
}

export type WorkerRequest =
    | InitRequest
    | StartRequest
    | AttachRequest
    | StartSlideShowPreviewRequest
    | StartSlideShowRequest
    | SlideShowInputRequest
    | ResizeSlideShowMirrorRequest
    | EndSlideShowRequest
    | AddViewerRequest
    | RegisterFontsRequest
    | OpenRequest
    | GuessCsvDelimiterRequest
    | OpenRemoteRequest
    | AuthenticateRequest
    | SetViewportRequest
    | GoToPageRequest
    | GoToRectRequest
    | GoToDestinationRequest
    | GoToBookmarkRequest
    | GoToParagraphRequest
    | SetRevisionDisplayRequest
    | RevisionDisplayRequest
    | ZoomAtPointRequest
    | ZoomToRectRequest
    | SetScrollModeRequest
    | SetDefaultScrollModeRequest
    | SetLayoutModeRequest
    | SetPageRotationRequest
    | SetFormattingMarksRequest
    | InvalidateRequest
    | SetPerfRequest
    | SetBackdropRequest
    | SetPageBorderRequest
    | SetBrandingInsetRequest
    | SetSpacingRequest
    | SetScrollbarSizeRequest
    | SetPageWidthRequest
    | SetFitRequest
    | SetDefaultFitRequest
    | SetDpiRequest
    | SetDefaultZoomRequest
    | UpdateLayoutRequest
    | FetchFontOrdersRequest
    | SettleFontsRequest
    | EnsureFontRequest
    | PlaneInfoRequest
    | GoToPlaneRequest
    | RenderThumbnailRequest
    | SetPrintSetupRequest
    | PrintPlaneRequest
    | PrintPageCountRequest
    | RenderPrintPageRequest
    | QueueThumbnailRequest
    | CancelThumbnailRequest
    | DropThumbnailsRequest
    | ThumbnailFocusRequest
    | ReaderActivityRequest
    | CloseRequest
    | HistoryRequest
    | SelectTextRequest
    | SelectObjectsRequest
    | SelectPagesRequest
    | SelectCellsRequest
    | SelectTableCellsRequest
    | WidenSheetSelectionRequest
    | SelectCellAddressesRequest
    | GetCellContentRequest
    | GetCellRectsRequest
    | SelectTableRowsRequest
    | SelectTableColumnsRequest
    | SelectWholeTableRequest
    | SelectColumnsRequest
    | SelectRowsRequest
    | SelectAllRequest
    | MoveTextCaretRequest
    | MoveCellSelectionRequest
    | EditCellEntryRequest
    | ClearSelectionRequest
    | HitTestRequest
    | MintIdRequest
    | PageIdByIndexRequest
    | ImagePageInfoRequest
    | ImagePageTakesMarkupRequest
    | PageIdsRequest
    | PageModeRequest
    | OutlineRequest
    | WordprocessingOutlineRequest
    | RevisionGroupsRequest
    | RevisionGeometryRequest
    | BodyBoxRequest
    | HeaderBoxRequest
    | FooterBoxRequest
    | PageSlotRequest
    | SectionCountRequest
    | SectionPropertiesRequest
    | NoteRefsRequest
    | SelectionRevisionIdsRequest
    | SearchRequest
    | SetPageSubsetRequest
    | PageTextRequest
    | PageTextQuadsRequest
    | SearchMatchSelectionRequest
    | BindingPlaceSelectionRequest
    | FontInfoListRequest
    | AcroFormRequest
    | FormWidgetRequest
    | OptionalContentPropertiesRequest
    | OptionalContentOffRequest
    | SetOptionalContentGroupOnRequest
    | HideAnnotationsRequest
    | PageDisplaySizeRequest
    | SelectObjectsByIdRequest
    | SelectedObjectsRequest
    | SelectedAnnotationsRequest
    | PageCommentsRequest
    | OfficeCommentsRequest
    | SlideIdRequest
    | SlideIndexRequest
    | SetDayWidthRequest
    | SetProjectColumnWidthRequest
    | FitProjectColumnRequest
    | ProjectColumnsRequest
    | SetProjectColumnShownRequest
    | SetProjectDateFormatRequest
    | SetProjectDurationUnitRequest
    | SetProjectCostFormatRequest
    | GanttOpeningRequest
    | ProjectBaselinesRequest
    | SetProjectBaselineRequest
    | SelectProjectRowsRequest
    | MoveRowSelectionRequest
    | ToggleProjectRowRequest
    | CollapseSelectedRowsRequest
    | CommentGeometryRequest
    | BindingGeometryRequest
    | ShowBindingOptionRequest
    | ShowBindingOtherwiseRequest
    | PageAnnotationsRequest
    | AnnotationRequest
    | SelectionGeometryRequest
    | SnapTargetsRequest
    | PageMediaRequest
    | MediaDataRequest
    | SlidesShowRequest
    | SlidesPlayRequest
    | SlideMastersRequest
    | SlideCountRequest
    | SlideLayoutIdRequest
    | SlideSectionsRequest
    | AutomationRequest
    | AutomationBindingsRequest
    | SlideBindingRangesRequest
    | SheetIdByIndexRequest
    | SetSelectionRequest
    | SelectionReadRequest
    | CopyRequest
    | PlainTextRequest
    | ExecuteRequest
    | ListToolsRequest
    | CallToolRequest
    | ExecuteOnSelectionRequest
    | MoveToCellRequest
    | MoveToRevisionGroupRequest
    | SelectRevisionGroupRequest
    | SnapshotRequest
    | SaveToBytesRequest
    | SaveImpactRequest
    | UnmodifiedOriginalRequest
    | IsModifiedRequest
    | SaveToPackageRequest
    | ExportToBytesRequest
    | ExportPageToBytesRequest
    | SheetPlaneRequest
    | SetUserInfoRequest
    | SetWatermarksRequest
    | PresenceRequest
    | MergePresenceRequest
    | SetPointerRequest
    | ClearPointerRequest
    | RefreshPresenceRequest
    | WithdrawPresenceRequest
    | VersionVectorRequest
    | PatchSinceRequest
    | MergeRequest
    | CatchUpRequest
    | BaselineVersionRequest
    | OpaquePartsSinceRequest
    | MergeOpaquePartsRequest;

/**
 * A request one of a product's own worker handlers answers (see `serveEngine`
 * in worker.ts) — the engine's own are {@link WorkerRequest}.
 */
export interface ExtensionRequest {
    readonly type: string;
}

/** A request envelope as posted to the worker: `_id` keys its reply. */
export type WorkerRequestEnvelope = WorkerRequest & { _id?: number };

// A successful `open` replies with the initial DocumentLayout (page count +
// content size). Worker → main results travel as `unknown`, so the layout type
// is shared from `geometry`, not redeclared here.

/**
 * A failure as it crosses the thread boundary: an `Error` loses its class on
 * the way, so the {@link UDocError} the main thread rebuilds travels as its
 * fields.
 */
export type WorkerFailure = Pick<UDocError, "code" | "message" | "detail">;

/** A reply to a correlated (`_id`-bearing) request. */
export type WorkerResponse =
    | { _id: number; ok: true; result?: unknown }
    | { _id: number; ok: false; error: WorkerFailure };

/** Unsolicited repaint-timing report, emitted ~once per second when `perf` is on. */
export interface PerfReport {
    type: "perf";
    summary: PerfSummary;
}

/**
 * Unsolicited page-geometry report, emitted after every painted frame so the
 * host's HTML overlay layer can track the document's pages as they scroll/zoom.
 * The pages on screen, already projected to viewport (CSS px) space, as a flat
 * buffer with stride 6 — `[index, x, y, width, height, rotation, …]`. The buffer's
 * backing `ArrayBuffer` is transferred (not copied); the main thread parses it
 * into {@link PageView}s. Sent only on frames that painted, so a still document
 * stops emitting and the overlays hold their positions.
 *
 * Beside the rects ride the frame's authoritative view metrics — zoom
 * (`scale`), clamped scroll, and content extent in document points — plus the
 * `seq` of the latest viewport the worker had consumed when it painted. With
 * screen-fixed (px) page spacing the extent and (across a re-arrangement) the
 * scroll depend on zoom in ways the main thread can't derive, so it adopts
 * these when `seq` matches the latest viewport it sent.
 */
export interface PageViewsReport {
    type: "pageViews";
    /** The viewer that painted the frame: `0`, the session's own, or one an
     *  {@link AddViewerRequest} added. */
    viewer: number;
    rects: Float64Array;
    /** Echo of the latest consumed {@link SetViewportRequest.seq} (0 before any). */
    seq: number;
    /** CSS px per document point for this frame. */
    scale: number;
    /** Authoritative (clamped/anchored) scroll, document points. */
    scrollX: number;
    scrollY: number;
    /**
     * How far, in document points, the engine has moved the view so far, on
     * each axis — a running total, grown when pages composed above the page in
     * view move it and the view follows to hold that page still, when a
     * relayout re-centres or re-clamps it, and by each go-to or zoom the client
     * asked for, which lands where only the engine can place it.
     */
    anchorShift: AnchorShift;
    /** Authoritative scrollable extent (Rust `scroll_extent`), document points —
     *  the whole framed plane in continuous, the current page in single-page. */
    scrollWidth: number;
    scrollHeight: number;
    /** 0-based index of the engine's current page; `-1` when none. */
    currentPage: number;
    /** The plane this frame shows — a spreadsheet's sheet, 0-based; `0` for a
     *  single-plane doc type. */
    plane: number;
    /** Filled portion of the scrollable extent (Rust `scroll_used_extent`) the
     *  scrollbar thumb is drawn from, document points — equal to the scroll
     *  extent for most doc types, a spreadsheet's data range otherwise. */
    scrollUsedWidth: number;
    scrollUsedHeight: number;
    /** Whether the horizontal / vertical scrollbar shows (Rust `scrollbars`) —
     *  the bars this frame kept a strip clear for. */
    scrollbarX: boolean;
    scrollbarY: boolean;
    /** The guide chrome (ruler / row-column headers, a schedule's column
     *  titles or timescale) to draw this frame for the plane the viewer shows,
     *  already scroll-resolved to CSS px, or `null` for one with no chrome. */
    guide: Guide | null;
    /**
     * The viewport region (CSS px) this frame repainted — the compositor's
     * dirty window, after the scroll-blit and any full-repaint promotion.
     * `null` on a frame that painted nothing (a report can ride an idle frame;
     * see the emit rule), so a host that wants the box to stay on screen holds
     * the last non-null one. Read only by the developer repaint-area overlay.
     */
    repaintArea: { x: number; y: number; width: number; height: number } | null;
    /**
     * The resize this frame is the first painted at, acked with it (CSS px) —
     * else `null`. The client takes it as a {@link ResizedReport} ahead of the
     * frame's views, in the one task: the canvas takes its new size as what is
     * laid over it takes the frame's geometry, and no paint falls between.
     */
    resized: ResizeAck | null;
}

/**
 * A viewer's resize, acked once the worker has painted a frame at it: the
 * size in CSS px, and a copy of that frame.
 */
export interface ResizeAck {
    width: number;
    height: number;
    /**
     * The frame painted at the new size, copied out of the canvas — `null`
     * where it keeps the size of the frame the page shows (as a document
     * opened does), and before the first. The browser shows a transferred
     * canvas's frame at a new size only once its GPU process has told the
     * page of it, which can be a frame after the page has taken its new CSS
     * size and laid what is over the canvas at the frame's geometry; until
     * then it stretches the old frame to the new box. The host shows this
     * copy over the canvas, in step with the rest, until the canvas's own
     * frame is surely shown.
     */
    frame: ImageBitmap | null;
}

/**
 * Unsolicited selection report: the local selection's page-anchored geometry
 * plus every remote peer's projected selection, posted whenever either may
 * have changed — after a {@link SelectAtRequest} /
 * {@link ClearSelectionRequest}, a {@link MergePresenceRequest}, any edit /
 * undo / redo / merge (which can move or delete selected objects), a
 * compose-ahead step (newly composed pages can resolve more peer ids), and
 * on open/close. The geometry is camera-independent (page-local points); the
 * selection layer projects it against the per-frame {@link PageViewsReport}
 * rects, so scroll and zoom never re-post it.
 *
 * `localChanged` is true only for the two local mutations (select/clear), and
 * for a name set ({@link SetUserInfoRequest}) — the host's cue to broadcast
 * presence, shaped so a sync listener can't ping-pong (a presence merge
 * reports `false`).
 */
export interface SelectionReport {
    type: "selection";
    geometry: SelectionGeometry;
    peers: PeerSelectionGeometry[];
    /** The engine's verdict on which selection commands are live, for the host's
     *  selection-gated toolbar enablement. Recomputed with the geometry. */
    capabilities: SelectionCapabilities;
    /** The current values of the selection's editable properties — the resolved
     *  character format a text selection carries (font / bold / italic), for the
     *  Text tab to mirror. Recomputed with the geometry; `null` with no document
     *  open. */
    properties: UDocSelectionProperties | null;
    /** The sections the selection holds, by id — a deck's section selection,
     *  picked by the headers in the thumbnails. Its slides are the geometry's
     *  `pages`. Empty for any other selection. */
    slideSections: string[];
    /** The selection as each viewer an {@link AddViewerRequest} added
     *  projects it — `geometry` and `peers` are the session's own viewer's. */
    viewers: ViewerSelection[];
    /** How many requests editing or saving a workbook cell's entry the worker
     *  has read — an {@link EditCellEntryRequest}, a `commitCellEntry` edit —
     *  so the host knows the report has caught up with what it asked. */
    cellEntries: number;
    /** The selection itself, the engine's by ids, or `null` with no document
     *  open — what `selection:changed` hands a host. */
    selection: UDocSelection | null;
    /** Whether the request this answers was a drag's move, the pointer still
     *  down — `false` for its release, and for every other change. */
    dragging: boolean;
    localChanged: boolean;
}

/** The selection as one added viewer projects it onto the plane it shows. */
export interface ViewerSelection {
    viewer: number;
    geometry: SelectionGeometry;
    peers: PeerSelectionGeometry[];
}

/**
 * Unsolicited peer report: the remote peers present on the presence channel —
 * each one's id and name — posted when they changed: after a
 * {@link MergePresenceRequest}, a {@link RefreshPresenceRequest} or
 * {@link WithdrawPresenceRequest}, and on open/close. A peer is present once it
 * has any presence, so this lists one that has selected nothing yet.
 */
export interface PeersReport {
    type: "peers";
    peers: Peer[];
}

/**
 * Unsolicited peer-pointer report: every remote peer's pointer on the plane
 * shown, posted when they changed — after a {@link MergePresenceRequest}, a
 * {@link RefreshPresenceRequest} or {@link WithdrawPresenceRequest}, a plane
 * switch, and on open/close. Page-anchored (page-local points) like a selection
 * box, so scroll and zoom never re-post it.
 */
export interface PeerPointersReport {
    type: "peerPointers";
    pointers: PeerPointer[];
}

/**
 * Unsolicited history-state report: whether an undo / redo would currently do
 * anything. Posted whenever the edit history may have changed — on open (resets
 * to all-false), after any committing edit (page edit, object move, undo, redo),
 * and after a merge (remote edits land on the local history). The host enables
 * or disables its undo / redo controls from this; it never needs to poll.
 */
export interface HistoryReport {
    type: "history";
    canUndo: boolean;
    canRedo: boolean;
    /** A select made the step, which the host sent as no edit: a press into a
     *  deck's notes not written yet, a double-click in a word document's
     *  margin showing no header or footer. The host hears of the change here,
     *  as it does of an edit as it sends it. */
    bySelect?: boolean;
}

/**
 * Unsolicited resize ack: posted after the worker has resized the backing store
 * AND run a frame at the new size, carrying the committed size in CSS px. The
 * main thread waits for this before setting the canvas's CSS size, so the
 * displayed box never runs ahead of the painted pixels — running ahead is what
 * makes the browser scale (stretch) the stale backing store during a resize.
 * A frame that posts its views carries its ack in them instead
 * ({@link PageViewsReport.resized}); this comes for one that posts none.
 */
export interface ResizedReport extends ResizeAck {
    type: "resized";
    /** The viewer resized, as {@link PageViewsReport.viewer} names it. */
    viewer: number;
}

/**
 * Unsolicited brand-decal placement: the CSS-px rect of the "Powered by
 * docMentis" mark the engine paints into the viewport corner, so the host can
 * lay an attribution click target exactly over it. Screen-fixed, so it's posted
 * only when the viewport changes. `null` clears the target (no viewport yet).
 */
export interface BrandingRectReport {
    type: "brandingRect";
    /** The viewer whose canvas the mark is in, or isn't: it goes on one, a
     *  schedule's Gantt, else the session's own. */
    viewer: number;
    rect: { x: number; y: number; width: number; height: number } | null;
}

/**
 * Unsolicited fatal-render report: the frame pump caught an exception from
 * `render_frame` it can't recover from. A wasm `&mut self` export that unwinds
 * on a JS throw leaks its `WasmRefCell` borrow, so the session is poisoned —
 * every later frame would throw "recursive use of an object detected". The
 * worker stops ticking rAF (no busy error loop) and posts this once so the host
 * can surface the failure and, if it wants, tear down and re-open the document.
 */
export interface RenderErrorReport {
    type: "renderError";
    message: string;
}

/**
 * Unsolicited: the slide preview playing has played to its end, or the slide
 * show or preview playing could draw no further. Its last frame stays up for
 * the host to take its canvas down.
 */
export interface SlideShowEndedReport {
    type: "slideShowEnded";
}

/** Where a slide show is. */
export interface SlideShowPosition {
    /** The slide it shows, by its index in the deck. */
    slide: number;
    /** How many of the slide's click groups have started. */
    step: number;
    /** Whether it has gone past its last slide, onto the black that ends it. */
    ended: boolean;
}

/** Unsolicited: where the slide show playing is, posted as it moves. */
export interface SlideShowStatusReport extends SlideShowPosition {
    type: "slideShowStatus";
}

/**
 * Fonts the engine ordered have landed and the composed pages were re-shaped
 * against them: text may sit elsewhere than it did, so what was placed by it —
 * a search's highlights — is placed again.
 */
export interface FontsRefreshedReport {
    type: "fontsRefreshed";
}

/**
 * Unsolicited sheet load: the worker loaded a workbook's sheet in the
 * background, before it was shown, and this is the colour its tab takes —
 * `#rrggbb`, or `null` for a tab in no colour — whether it is a chartsheet,
 * and the plane it opens on, its grid's or its paper's. Posted once per sheet,
 * in tab order, after an open; the sheet shown at the open is read by
 * `planeInfo` instead.
 */
export interface PlaneLoadedReport {
    type: "planeLoaded";
    sheet: number;
    color: string | null;
    chartsheet: boolean;
    plane: number;
}

/**
 * Unsolicited sheet tabs: an edit, an undo or a merge changed the open
 * workbook's sheets — one inserted, deleted, moved, renamed, hidden or
 * coloured — and this is its roster now, as `planeInfo` reads it, with the
 * sheet the viewer shows now, which follows its sheet through the change.
 */
export type PlanesReport = { type: "planes" } & PlaneInfo;

/**
 * Unsolicited layout growth: the worker composed more of the document ahead of
 * the reader, in the background, and this is its layout now — the composed
 * page count and content size the host's scroll bounds follow, and whether it
 * is `complete`. The worker starts composing ahead once an opened document has
 * painted, and again after each edit, sheet switch and font re-shape, until it
 * is complete. A worksheet's grid composes ahead by its rows, whose extent is
 * known before they are, so it posts none. A jump to a page a flow document
 * hadn't composed yet, which composes up to it, posts one too.
 */
export interface ComposedReport {
    type: "composed";
    layout: DocumentLayout;
}

/** Anything the worker posts back to the main thread. */
export type WorkerOutbound =
    | WorkerResponse
    | PerfReport
    | PageViewsReport
    | SelectionReport
    | PeersReport
    | PeerPointersReport
    | HistoryReport
    | ResizedReport
    | BrandingRectReport
    | FontsRefreshedReport
    | PlaneLoadedReport
    | PlanesReport
    | ComposedReport
    | RenderErrorReport
    | SlideShowEndedReport
    | SlideShowStatusReport;

// --- the local collaboration service ---------------------------------------

/**
 * Start the service's session, and import `bytes` in it: the one open that
 * mints the document's ids, kept as its udoc package (the buffer is
 * transferred, not copied).
 */
export interface LocalServiceStartRequest {
    type: "start";
    config: SessionConfig;
    bytes: ArrayBuffer;
    /** The bytes' format, for bytes detection gets wrong; absent, it is detected. */
    format?: FileFormat;
}

/** Read the document as the service keeps it; replies with a {@link LocalServiceDocument}. */
export interface LocalServiceDocumentRequest {
    type: "document";
}

/**
 * Read the file the service imported while its document is still that file;
 * replies with its bytes, or null once an edit has been merged.
 */
export interface LocalServiceOriginalRequest {
    type: "original";
}

/**
 * Connect a client to the collaboration through `port`, which speaks
 * udoc-server's messages. `connection` is the service's number for it.
 */
export interface LocalServiceConnectRequest {
    type: "connect";
    connection: number;
    port: MessagePort;
}

/** The client on connection `connection` has left. */
export interface LocalServiceDisconnectRequest {
    type: "disconnect";
    connection: number;
}

/** Any request the main thread posts to a local collaboration service's worker. */
export type LocalServiceRequest =
    | InitRequest
    | LocalServiceStartRequest
    | LocalServiceDocumentRequest
    | LocalServiceOriginalRequest
    | LocalServiceConnectRequest
    | LocalServiceDisconnectRequest;

/** A request envelope as posted to a local collaboration service's worker. */
export type LocalServiceRequestEnvelope = LocalServiceRequest & { _id?: number };

/**
 * The document as a local collaboration service keeps it: its udoc package, the
 * edit log over it, and the content of every opaque part the log names — an
 * inserted picture's image, which only the service holds (empty when none).
 */
export interface LocalServiceDocument {
    package: ArrayBuffer;
    log: ArrayBuffer;
    opaqueParts: ArrayBuffer;
}

/**
 * The service's worker closed connection `connection`, with a WebSocket
 * close's `code` and `reason` — an edit its engine couldn't take.
 */
export interface LocalServiceClosedReport {
    type: "closed";
    connection: number;
    code: number;
    reason: string;
}

/** Anything a local collaboration service's worker posts back to the main thread. */
export type LocalServiceOutbound = WorkerResponse | LocalServiceClosedReport;
