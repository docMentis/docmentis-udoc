import { UDocError } from "@docmentis/udoc-wasm/error";
import type { ToolContext, ToolDefinition, ToolListOptions } from "@docmentis/udoc-tools";
import { ToolError } from "@docmentis/udoc-tools/error";

import { localCollaborationService, localServiceOriginal } from "../worker/LocalCollaborationService.js";
import type { WorkerClient } from "../worker/WorkerClient.js";
import type { BindingEntry, FormWidget, HistoryOp, SelectionEdit } from "../worker/protocol.js";
import { defaultFitForDocType, defaultScrollModeForDocType } from "../worker/protocol.js";
import { Command } from "../worker/commands.js";
import type {
    GridCellContentPlain,
    UDocCommand,
    UDocOutcome,
    UDocSelection,
    ExportFormat,
    FileFormat,
    PageExportFormat,
    PageMode,
    ComposedShapeMedia,
    LinkAnnotation,
    SearchContinuation,
    SearchMatch,
    SearchOptions,
    SearchQuad,
    BindingData,
    UrlFont,
    UDocSearchScope,
    Destination,
    CellEntryEdit,
    CellEntryMode,
    CommentGeometry,
    CommentCommand,
    GridCellSelectionMove,
    ProjectRowMove,
    ProjectView,
    ScrollAlignment,
    RevisionGroup,
    RevisionDisplay,
    SaveImpact,
    SlideMasterSummary,
    TextHyperlink,
    UDocType,
    Watermark,
} from "@docmentis/udoc-wasm";
import { allowsEdit, allowsTableEdit, allowsTextEdit, cssPxPerPt, selectionStart } from "../geometry.js";
import type {
    ContentPadding,
    DocumentLayout,
    Fit,
    LayoutMode,
    PageGap,
    PageRect,
    PageView,
    PageViewsFrame,
    RgbColor,
    ScrollMode,
    SelectionBox,
    SelectionQuad,
} from "../geometry.js";
import { createStore, focusAfterMenus, shallowEqual, subscribeSelector } from "../framework/index.js";
import type { Store } from "../framework/index.js";
import { tabStops } from "./a11y.js";
import type { DocumentStandIn, PageSpacing, UIExtension } from "../extension.js";
import type { Action } from "./actions.js";
import { rgbToHex } from "./color.js";
import { CONTEXT_MENU, commandContext, sheetTabMenu } from "./commands.js";
import { automates, entryFields } from "./data-bindings.js";
import { reorderTo } from "./page-order.js";
import { deleteTableSelection } from "./table-selection.js";
import type { MenuAction } from "./commands.js";
import { createClipboardCopy } from "./clipboard.js";
import { createCanvas } from "./components/Canvas.js";
import { MAC } from "./components/controls.js";
import { createContextMenu } from "./components/ContextMenu.js";
import { createFloatingToolbar } from "./components/FloatingToolbar.js";
import { createLeftPanel } from "./components/LeftPanel.js";
import { createNotesPane } from "./components/NotesPane.js";
import { createGanttPane } from "./components/GanttPane.js";
import { createFormulaBar } from "./components/FormulaBar.js";
import { SCROLLBAR_THICKNESS_PX, visibleSpan } from "./components/Scrollbar.js";
import { cellKeyAction } from "./cell-keys.js";
import type { CellKeyAction } from "./cell-keys.js";
import { askForMenu, isMenuKey } from "./menu-key.js";
import { tabKeyAction } from "./tab-keys.js";
import { typedMathEdit } from "./typed-math.js";
import { createRightPanel } from "./components/RightPanel.js";
import { createTether } from "./components/Tether.js";
import { applyPoint, boxCorners } from "./components/affine.js";
import { createAnnouncer } from "./announcer.js";
import { createFocusTooltip } from "./focus-tooltip.js";
import { placeTooltip } from "./components/placement.js";
import type { SearchMatchAction } from "./components/SearchPanel.js";
import { createStatusBar } from "./components/StatusBar.js";
import { createSheetTabs } from "./components/SheetTabs.js";
import { createRibbon } from "./components/Ribbon.js";
import { createToolbar } from "./components/Toolbar.js";
import { createViewControls } from "./components/ViewControls.js";
import type { OverlayOptions, OverlaySource } from "./components/OverlayManager.js";
import { createAnnotationBar } from "./components/AnnotationBar.js";
import { commentHighlights } from "./components/CommentHighlights.js";
import { commentMarkers } from "./components/CommentMarkers.js";
import { geometryComment, geometryRect } from "./components/commentGeometry.js";
import { commentPopup } from "./components/CommentPopup.js";
import { formFieldInput } from "./components/FormFieldInput.js";
import { mediaPlayers } from "./components/MediaPlayer.js";
import { createBusyModal } from "./components/BusyModal.js";
import type { LoadingOverlay } from "./components/LoadingOverlay.js";
import { createLicenseNotice, isRefusal } from "./components/LicenseNotice.js";
import { createSlideShow } from "./components/SlideShow.js";
import { hasScreensApi, readScreens, watchScreensPermission } from "./screens.js";
import { downloadAsking } from "./signed-download.js";
import { createSlideShowSetupModal } from "./components/SlideShowSetupModal.js";
import { createDelimiterModal } from "./components/DelimiterModal.js";
import { createPasswordModal } from "./components/PasswordModal.js";
import { createPrintModal } from "./components/PrintModal.js";
import { createSignaturesModal } from "./components/SignaturesModal.js";
import { createScrollbar, scrollbarShown } from "./components/Scrollbar.js";
import { createPerfHud } from "./components/PerfHud.js";
import { fetchCutLogs, joinCollaboration, webSocketChannel } from "./collaboration.js";
import type { Collaboration, CollaborationEvent, OpenChannel } from "./collaboration.js";
import { isCheckpointPackage, remoteCheckpoint, remoteCopy } from "./remote.js";
import type { RemoteCheckpointResponse } from "./remote.js";
import { PRINT_DPI, paperOf, printImages, printPageOf, printPdf } from "./print.js";
import { pageSubsetOf, nextShownPage, previousShownPage, showsPage } from "./page-subset.js";
import type { ExportOptions, Paper, PaperPage, PrintOptions, PrintPage, PrintSetup } from "./print.js";
import { createEffects } from "./effects.js";
import { createReducer, extensionDisabledPanels } from "./reducer.js";
import { isTextSelection } from "./text-selection.js";
import {
    LEFT_PANEL_TABS,
    RIGHT_PANEL_TABS,
    VIEW_MODE,
    commentable,
    currentSheetOf,
    initialState,
    marksShownIn,
    planeOfSheet,
    planeOfSheetView,
    planeOfView,
    planeOfWordprocessingView,
    hasTable,
    isProjectView,
    planeOfProjectView,
    projectLayoutOf,
    projectViewOf,
    timescalePlaneOf,
    renderZoom,
    revisionDisplayOf,
    showsPageless,
    showsPaper,
    showsSlides,
    textSelectable,
    viewDpi,
    viewOfPlane,
} from "./state.js";
import { arrangementFor, profileFor } from "./profiles.js";
import type { ModeFor, PanelSource, TabSource } from "./profiles.js";
import type {
    AnnotationTool,
    UIState,
    LeftPanelTab,
    MarkupTool,
    PanelTab,
    PresentationView,
    ProjectLayout,
    RibbonTabStyle,
    RightPanelTab,
    SheetView,
    SlideShowFill,
    ThemeMode,
    ViewControlsPlacement,
    WordprocessingView,
} from "./state.js";
import type { ShapePoint } from "./shapes.js";
import {
    annotationFor,
    annotationFormat,
    annotationStyle,
    commentOpen,
    dateTime,
    editedInBox,
    formatTarget,
    markupFor,
    OFFICE_COMMENT_DOC_TYPES,
    replyTo,
    restyle,
    restyled,
    selectedAnnotation,
    selectedComment,
    TEXT_BOX_FONT,
} from "./annotations.js";
import type { AnnotationStyleChange, Comment } from "./annotations.js";
import { fillKind, toggled, widgetAlternateNames, widgetFills } from "./forms.js";
import type { FillKind } from "./forms.js";
import { follow, textLinkFollows, textLinkUrl } from "./destinations.js";
import { openLink } from "./open-link.js";
import {
    changedFormat,
    fileExtension,
    isFileFormat,
    mediaType,
    signaturelessFormat,
    sourceName,
    sourceReader,
} from "./source.js";
import type { OpenSource } from "./source.js";
import { canvaDocument } from "./canva-document.js";
import { createExtensionDocuments } from "./extension-documents.js";
import { googleDocument } from "./google-document.js";
import { createMediaDocument } from "./media-document.js";
import { lendChromeWords, openFramedPage, webpageDocument } from "./webpage-document.js";
import type {
    ExtensionDocument,
    ExtensionDocumentHost,
    ExtensionDocumentViewer,
    ExtensionDocumentOpenRequest,
} from "./extension-documents.js";
import type {
    DownloadOptions,
    ExportPageOptions,
    OpenOptions,
    SaveImpactOptions,
    SaveOptions,
    SavePackageOptions,
} from "../base.js";
import { uiStyles } from "./styles.js";
import { onSystemThemeChange, resolveIsDark } from "./theme.js";
import { createPageAnnotations } from "./page-annotations.js";
import { canonicalLocale, createI18n, MESSAGE_PACKS } from "./i18n/index.js";
import type { AnnouncementKey, Messages } from "./i18n/index.js";
import type { PageAnnotationListener, PageAnnotations } from "./page-annotations.js";

/**
 * How many pages each step of composing a whole document — for a print — asks
 * the engine to compose. Kept small: composition is synchronous in the worker,
 * so a big batch blocks the worker's message loop and stalls scroll/repaint.
 */
const COMPOSE_BATCH = 2;

/**
 * The inputs that tell the worker the reader is at the shell. Each of them can
 * ask the worker something — a hover hit-test, a pick, a keystroke's edit — so
 * its background work waits until they have stopped a moment, and what they
 * ask doesn't land behind a step of it.
 */
const ACTIVITY_INPUTS = ["pointerdown", "pointermove", "keydown", "wheel"] as const;

/**
 * Page spacing where no extension takes its place: page-fixed (document points)
 * gaps between pages and screen-fixed (CSS px) paddings — no page chrome lives
 * in either, so the gaps read as paper and the paddings hold a constant
 * on-screen margin. A host's `pageGap` takes the gaps' place.
 */
const READ_PAGE_GAP: PageGap = { horizontal: 12, vertical: 12 };

/** The gaps with the View tab's Gapless on: the pages butt together. */
const NO_PAGE_GAP: PageGap = { horizontal: 0, vertical: 0 };

/** The side panel a PDF's `/PageMode` asks to be opened with. */
const PAGE_MODE_PANELS: Partial<Record<PageMode, LeftPanelTab>> = {
    useOutlines: "outline",
    useThumbs: "thumbnail",
    useOc: "layers",
    useAttachments: "attachments",
};
const READ_PADDING: ContentPadding = { top: { px: 18 }, right: { px: 18 }, bottom: { px: 18 }, left: { px: 18 } };

/**
 * Parse a CSS color string — as `getComputedStyle` returns for a custom
 * property — into an {@link RgbColor}. Handles `#rgb`, `#rrggbb`,
 * `rgb()/rgba()`, and `color(srgb …)`, the form a resolved `color-mix()` takes;
 * returns `null` if it can't make sense of the value.
 */
function cssColorToRgb(value: string): RgbColor | null {
    const s = value.trim();
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
    if (hex) {
        const digits = hex[1]!;
        const full =
            digits.length === 3
                ? digits
                      .split("")
                      .map((c) => c + c)
                      .join("")
                : digits;
        return {
            r: parseInt(full.slice(0, 2), 16),
            g: parseInt(full.slice(2, 4), 16),
            b: parseInt(full.slice(4, 6), 16),
        };
    }
    const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(s);
    if (rgb) {
        return { r: Math.round(+rgb[1]!), g: Math.round(+rgb[2]!), b: Math.round(+rgb[3]!) };
    }
    const srgb = /^color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i.exec(s);
    if (srgb) {
        return { r: Math.round(+srgb[1]! * 255), g: Math.round(+srgb[2]! * 255), b: Math.round(+srgb[3]! * 255) };
    }
    return null;
}

/** An extension document opened, by its doc type and its viewer's source format. */
interface ExtensionOpened {
    docType: string;
    sourceFormat: string;
}

/** A local selection change, as `selection:changed` reports it. */
export interface SelectionChange {
    /** The selection, the engine's by ids, or `null` with no document open. */
    selection: UDocSelection | null;
    /** A workbook's selected ranges as A1 text, each naming its sheet — empty otherwise. */
    ranges: readonly string[];
    /** A workbook's active cell as A1 text, naming its sheet — `null` otherwise. */
    activeCell: string | null;
    /** Whether a drag is still choosing it — `false` for its release, and for every other change. */
    dragging: boolean;
}

export interface UIShell {
    store: Store<UIState, Action>;
    getState: () => UIState;
    dispatch: (action: Action) => void;
    /** Subscribe to the frames the worker paints: the pages on screen and the view's scroll and scale with them; returns the unsubscribe. */
    onPageViews: (listener: (frame: PageViewsFrame) => void) => () => void;
    /** Open a document from bytes — an extension document's, or else the engine's: as `format` when given, which skips detection, a CSV split by `delimiter` when given, named `filename` for {@link download}, and unlocked with `password` when it asks for one (drives the engine + dispatches load actions). */
    openSource: (source: OpenSource, options?: OpenOptions) => Promise<void>;
    /** Open the package a server keeps at `url`, part by part (drives the engine + dispatches load actions). */
    openRemote: (url: string) => Promise<void>;
    /** Open the package the local collaboration service `id` keeps, then its edit log (drives the engine + dispatches load actions). */
    openLocal: (id: string) => Promise<void>;
    /** Offer the host's fonts — a font file's bytes, or a {@link UrlFont} — to every document opened after this. */
    registerFonts: (fonts: ReadonlyArray<Uint8Array | UrlFont>) => void;
    /** Register an extension document, which every open after this asks before the engine; replaces the one of its doc type. */
    registerExtensionDocument: (document: ExtensionDocument) => void;
    /** Apply a document-wide history op (undo / redo); refreshes the layout. */
    history: (op: HistoryOp) => Promise<void>;
    /** Mint a fresh CRDT-safe id (hex key) for a new object to insert — a read; `null` with no doc. */
    mintId: () => Promise<string | null>;
    /** The hex keys of the currently-selected graphics objects (empty if none) — a read. */
    selectedObjectIds: () => Promise<string[]>;
    /** Select the graphics objects named by `ids` (hex keys) on the page at index `page` — presence only, fires {@link onSelectionEdit}. */
    selectObjects: (page: number, ids: string[]) => void;
    /** Set the selection to a doc-type-tagged {@link UDocSelection} (presentation shapes, etc.) — presence only, fires {@link onSelectionEdit}. */
    setSelection: (selection: UDocSelection) => void;
    /** Read the current selection as the tagged {@link UDocSelection}, or `null` — a doc-type-agnostic read. */
    selection: () => Promise<UDocSelection | null>;
    /** Clear the selection — presence only, fires {@link onSelectionEdit}. */
    clearSelection: () => void;
    /** Select a workbook's cells by A1 text, `activeCell` active, showing the sheet they name and scrolling them into view — presence only, fires {@link onSelectionEdit}. Rejects as the engine refuses the addresses. */
    selectCells: (ranges: readonly string[], activeCell?: string) => Promise<void>;
    /** The selected ranges as A1 text, each naming its sheet, as the last selection report gave them — empty outside a workbook's cells. */
    selectedRanges: () => readonly string[];
    /** The active cell as A1 text, naming its sheet, as the last selection report gave it — `null` outside a workbook's cells. */
    activeCellAddress: () => string | null;
    /** Read the content of the cells an A1 range names, row by row, as plain values — rejects as the engine refuses the range. */
    getCellContent: (range: string) => Promise<GridCellContentPlain[][]>;
    /** Where the cells an A1 range names stand, page by page: on the sheet shown, or with `anySheet` on any — rejects as the engine refuses the range. */
    getCellRects: (
        range: string,
        options?: { anySheet?: boolean },
    ) => Promise<{ range: string; rects: { page: number; rect: PageRect }[] }>;
    /** Execute an arbitrary, doc-type-tagged {@link UDocCommand} — the single write seam; a committing edit, resolving with what the command did. */
    execute: (command: UDocCommand) => Promise<UDocOutcome | undefined>;
    /** The udoc-tools tools for the document, as `options` asks; none with none open. */
    listTools: (options: ToolListOptions) => Promise<ToolDefinition[]>;
    /** Run a udoc-tools tool on the document, as the agent `context` names, in the mode it says; one that edits it is a committing edit. */
    callTool: (name: string, input: unknown, context: Pick<ToolContext, "agentName" | "mode">) => Promise<unknown>;
    /** Serialize the CRDT for sync with a peer (an opaque blob for {@link merge}). */
    snapshot: () => Promise<Uint8Array>;
    /** Save the open document as `format`, else its source format, faithfully — the bytes reopen as the same document; a `strategy` other than `"rewrite"` writes over the original; without one, the engine's for the format; a CSV split by `delimiter`, else the one it was opened with; a PDF without its signatures only with `breakSignatures`. */
    saveToBytes: (options?: SaveOptions) => Promise<Uint8Array>;
    /** What {@link saveToBytes} with the same format and strategy would cost the document. */
    saveImpact: (options?: SaveImpactOptions) => Promise<SaveImpact>;
    /** Save the open document as a udoc package (a `.udoc` zip); a `version` makes it a checkpoint, which keeps the edit log. */
    saveToPackage: (options?: SavePackageOptions) => Promise<Uint8Array>;
    /** Ask the server the open document was opened from for a copy, saved as {@link saveToBytes} saves it. */
    requestRemoteCopy: (options?: SaveOptions) => Promise<Uint8Array>;
    /** Save the open document as its source format and hand it to the browser as a download named `filename`, else the name it was opened under, else `document` with the format's extension. */
    download: (options?: DownloadOptions) => Promise<void>;
    /** Subscribe to the downloads {@link download} hands the browser — the toolbar's too — with each one's file name; returns the unsubscribe. */
    onDownload: (listener: (filename: string) => void) => () => void;
    /** Print the pages `options` names, or open the print dialog to choose them without `options`. */
    print: (options?: PrintOptions) => Promise<void>;
    /** Have the open document go on paper as `setup` says, each field it leaves out as it stands. */
    setPrintSetup: (setup: PrintSetup) => Promise<void>;
    /** Subscribe to the prints {@link print} hands the browser's print dialog — the toolbar's too — with each one's page count; returns the unsubscribe. */
    onPrint: (listener: (pageCount: number) => void) => () => void;
    /** Render page index `page` (0-based) of the current plane, or of sheet `sheet`, at `scale` image pixels per point, composing it first if it isn't yet. */
    renderPage: (page: number, scale: number, sheet?: number) => Promise<ImageBitmap>;
    /** Export the open document as `format` — a rendering of the pages it prints on, fixed and one-way — composing every page first. */
    exportToBytes: (format: ExportFormat, options?: ExportOptions) => Promise<Uint8Array>;
    /** Export page index `page` (0-based) of the current plane, or of `options.sheet`, as `format`, a PNG at a scale or an SVG, composing it first if it isn't yet. */
    exportPageToBytes: (page: number, format: PageExportFormat, options?: ExportPageOptions) => Promise<Uint8Array>;
    /** The host's page annotations: legacy's calls, over the model (page-annotations.ts). */
    pageAnnotations: PageAnnotations;
    /** Subscribe to the annotation events, with legacy's payloads; returns the unsubscribe. */
    onPageAnnotationEvent: (listener: PageAnnotationListener) => () => void;
    /** Search the open document for `query`; resolves with every match once the search has found them all, or with none if a newer search, a clear or an edit retires it; rejects with a `regex` query the engine can't read. */
    search: (query: string, options?: SearchOptions & { scope?: UDocSearchScope }) => Promise<readonly SearchMatch[]>;
    /** Run `query` as {@link search} does, out of sight: resolves with every match, and shows none, nor moves the view or the standing search. */
    find: (query: string, options?: SearchOptions & { scope?: UDocSearchScope }) => Promise<readonly SearchMatch[]>;
    /** A PDF's page `page`'s text as search reads it — null for a page the document doesn't have. */
    getPageText: (page: number) => Promise<string | null>;
    /** Show only `pages` (0-based indices) of the open document's pages, or every page with null; the view goes to the page shown nearest the one it was on. */
    setPageSubset: (pages: readonly number[] | null) => Promise<void>;
    /** The highlight of a PDF's page `page`'s text from `start` to `end`, UTF-16 offsets into {@link getPageText}'s. */
    getPageTextQuads: (page: number, start: number, end: number) => Promise<SearchQuad[]>;
    /** Drop the search: no query, no matches, no highlights. */
    clearSearch: () => void;
    /** Make the next match current, wrapping, and go to it — by `scrollAlignment` when given, else the standing search alignment. */
    searchNext: (scrollAlignment?: ScrollAlignment) => void;
    /** Make the previous match current, wrapping, and go to it, as {@link searchNext} does. */
    searchPrev: (scrollAlignment?: ScrollAlignment) => void;
    /** Make match `index` current and go to it, as {@link searchNext} does; ignored past the matches found. */
    setSearchActiveIndex: (index: number, scrollAlignment?: ScrollAlignment) => void;
    /** Set where a search match lands. */
    setSearchScrollAlignment: (alignment: ScrollAlignment) => void;
    /** Set where a followed link or outline item, or a chosen comment, lands. */
    setNavigationScrollAlignment: (alignment: ScrollAlignment) => void;
    /** Follow a PDF `destination` — by `scrollAlignment` when given, else the standing navigation alignment; resolves once it has landed, or not. */
    goToDestination: (destination: Destination, scrollAlignment?: ScrollAlignment) => Promise<void>;
    /** Bring `rect` on page `page` (0-based) into view by `scrollAlignment`, keeping the zoom; resolves once it has landed, to whether the page was there to land on. */
    goToRect: (page: number, rect: PageRect, scrollAlignment: ScrollAlignment) => Promise<boolean>;
    /** Show sheet `sheet` of the open workbook, 0-based, as its tab does, in the view it was shown in last; resolves once a frame showing it has painted, or the view has moved on without it. */
    goToSheet: (sheet: number) => Promise<void>;
    /** The selection naming `match`'s text — the separate step from a match to a selection — or null when nothing there can be selected. */
    searchMatchSelection: (match: SearchMatch) => Promise<UDocSelection | null>;
    /** Ask the server the open document was opened from to checkpoint it. */
    requestRemoteCheckpoint: () => Promise<RemoteCheckpointResponse>;
    /** Read the version vector — hand to a peer's {@link patchSince} for an incremental delta. */
    versionVector: () => Promise<Uint8Array>;
    /** Compute the delta a peer (by its {@link versionVector}) lacks — feed to its {@link merge}. */
    patchSince: (peer: Uint8Array) => Promise<Uint8Array>;
    /** Merge a peer's {@link snapshot} or {@link patchSince} and refresh the layout (does not re-fire {@link onEdit}). */
    merge: (data: Uint8Array) => Promise<void>;
    /** The content of every opaque part (an inserted picture's image) a peer (by its {@link versionVector}) lacks — send it ahead of the {@link patchSince} patch. */
    opaquePartsSince: (peer: Uint8Array) => Promise<Uint8Array>;
    /** Create each part a peer's {@link opaquePartsSince} carries, to pass on in turn (does not re-fire {@link onEdit}). */
    mergeOpaqueParts: (data: Uint8Array) => Promise<void>;
    /** Serialize the presence (selection) for sync — the transient channel beside {@link snapshot}. */
    presence: () => Promise<Uint8Array>;
    /** Merge a peer's presence; its selection shows up in the selection overlay (does not re-fire {@link onSelectionEdit}). */
    mergePresence: (data: Uint8Array) => Promise<void>;
    /** Set the local user's info (display name) peers draw on this client's selection and its annotations are authored by (sticky across opens). */
    setUserInfo: (name: string) => void;
    /** Draw `watermarks` over the pages they target; see `UDocBase.setWatermarks`. */
    setWatermarks: (watermarks: readonly Watermark[]) => Promise<void>;
    /**
     * Subscribe to *local* edits (page edits, undo/redo) — not merges, so a
     * sync listener that pushes a snapshot to a peer can't loop. Returns an
     * unsubscribe.
     */
    onEdit: (listener: () => void) => () => void;
    /**
     * Subscribe to *local* selection changes (click-select, clear) — not
     * presence merges, so a sync listener that pushes {@link presence} to a
     * peer can't loop. Returns an unsubscribe.
     */
    onSelectionEdit: (listener: (change: SelectionChange) => void) => () => void;
    /**
     * Join the collaboration a udoc server keeps for the open document at
     * `url`, as `name` (set as {@link setUserInfo} sets it), leaving any other
     * first. Throws with no document open.
     */
    joinRemoteCollaboration: (url: string, name: string) => void;
    /**
     * Join the collaboration of the local collaboration service `id`, as
     * {@link joinRemoteCollaboration} joins a server's. Throws with no document
     * open, or no such service.
     */
    joinLocalCollaboration: (id: string, name: string) => void;
    /** Leave the collaboration, local or remote — joined or paused. */
    leaveCollaboration: () => void;
    /**
     * Pause co-editing: leave the collaboration, keeping how to join it again —
     * and a local collaboration service, which a paused one still holds.
     */
    pauseCollaboration: () => void;
    /** Resume co-editing: join the collaboration paused out of again. */
    resumeCollaboration: () => void;
    /** Subscribe to what happens to the collaboration. Returns an unsubscribe. */
    onCollaboration: (listener: (event: CollaborationEvent) => void) => () => void;
    /**
     * Share this one's pointer with the collaboration joined, or stop sharing
     * it — then the others' copy of it is deleted.
     */
    setEnablePointerSharing: (enabled: boolean) => void;
    /** Let a press in view mode select text, or stop it — turned off, a text selection the user made goes. */
    setEnableTextSelection: (enabled: boolean) => void;
    /** Draw the pointers the others in the collaboration share, or hide them here. */
    setShowPeerPointers: (show: boolean) => void;
    /**
     * Register (or replace) a page-anchored HTML overlay under `id` — DOM
     * chrome positioned over the canvas and kept in sync with scroll/zoom from
     * the worker's per-frame page geometry, under the selection or, with
     * `aboveSelection`, over it. Multiple overlays render at once; the
     * built-ins use `udoc:`-prefixed ids and are removable like any other.
     */
    setOverlay: (id: string, source: OverlaySource, options?: OverlayOptions) => void;
    /** Remove the overlay registered under `id` (false if unknown). */
    removeOverlay: (id: string) => boolean;
    /** Set the color theme (light / dark / system); also recolors the engine backdrop. */
    setTheme: (theme: ThemeMode) => void;
    /** Enter or leave fullscreen on the root; rejects when the browser refuses. */
    setFullscreen: (fullscreen: boolean) => Promise<void>;
    /** Play the open deck from slide `slide`, or from the first slide the
     *  show shows when `null`, as `options` says, and as Set Up Presentation
     *  has it for the `fill` and `presenterView` they leave out. */
    startSlideShow: (
        slide: number | null,
        options: {
            fill?: SlideShowFill | undefined;
            presenterView?: boolean | undefined;
            noExit?: boolean | undefined;
        },
    ) => void;
    /** End the slide show playing, if one is. */
    endSlideShow: () => void;
    /** Scroll one spread at a time, or continuously — the open document and
     *  every later one; `null` restores each doc type's default. */
    setScrollMode: (mode: ScrollMode | null) => void;
    /** Group the pages into spreads as `mode` says. */
    setLayoutMode: (mode: LayoutMode) => void;
    /** Turn every page by `rotation` degrees clockwise on top of its own. */
    setPageRotation: (rotation: 0 | 90 | 180 | 270) => void;
    /** Show or hide a word document's formatting marks. */
    setShowFormattingMarks: (visible: boolean) => void;
    /** Show `display` of a word document's tracked changes, on the one open and
     *  every one opened after. */
    setRevisionDisplay: (display: RevisionDisplay) => void;
    /** Set the gaps between pages; `null` restores the built-in gaps. */
    setPageGap: (gap: PageGap | null) => void;
    /** Fit the open document by `fit`, and open every later one by it; `null` restores each doc type's default. */
    setFit: (fit: Fit | null) => void;
    /** Zoom the open document to an explicit `zoom`, dropping its fit; clamped to the zoom bounds. */
    setZoom: (zoom: number) => void;
    /** Zoom to the next zoom step up. */
    zoomIn: () => void;
    /** Zoom to the next zoom step down. */
    zoomOut: () => void;
    /** Set the lowest explicit zoom, re-clamping one it now excludes. */
    setMinZoom: (zoom: number) => void;
    /** Set the highest explicit zoom, re-clamping one it now excludes. */
    setMaxZoom: (zoom: number) => void;
    /** Set the screen's CSS px per physical inch, which 100% is measured against. */
    setDpi: (dpi: number) => void;
    /** Open `panel`, unless it or its side is hidden. */
    openPanel: (panel: PanelTab) => void;
    /** Close the open side panel. */
    closePanel: () => void;
    /** Open a deck's notes panel under its slides, at its default height. */
    openNotesPanel: () => void;
    /** Close a deck's notes panel to its edge. */
    closeNotesPanel: () => void;
    /** Show a deck as `view`, resolving once a frame shows it — at once for
     *  a document that is not a deck, which keeps it for the next one. */
    setPresentationView: (view: PresentationView) => Promise<void>;
    /** Show a word document as `view`, resolving once a frame shows it — at
     *  once for a document that is not one, which keeps it for the next. */
    setWordprocessingView: (view: WordprocessingView) => Promise<void>;
    /** Show the current worksheet as `view`, resolving once a frame shows it. */
    setSheetView: (view: SheetView) => Promise<void>;
    /** Lay the open schedule out as `layout`, resolving once a frame shows it. */
    setProjectView: (view: ProjectView) => Promise<void>;
    setProjectLayout: (layout: ProjectLayout) => Promise<void>;
    /** Dock the view-state controls in the top toolbar, the floating bar, or
     *  the status bar; `null` docks each doc type's where its profile does. */
    setViewControlsPlacement: (placement: ViewControlsPlacement | null) => void;
    /** Show the ribbon's tabs by name or by icon. */
    setRibbonTabStyle: (style: RibbonTabStyle) => void;
    /** Close the current document. */
    close: () => void;
    destroy: () => void;
}

/** Chrome-related options resolved into the starting state when the shell is
 *  mounted — `UDocOptions`' share, documented there. */
export interface UIShellOptions {
    theme?: ThemeMode;
    showToolbar?: boolean;
    showLeftPanel?: boolean;
    showRightPanel?: boolean;
    showThumbnailPanel?: boolean;
    showOutlinePanel?: boolean;
    showLayersPanel?: boolean;
    showSearchPanel?: boolean;
    showSearchTether?: boolean;
    showCommentsPanel?: boolean;
    showCommentTether?: boolean;
    showRevisionsPanel?: boolean;
    showRevisionTether?: boolean;
    showCommentMarkup?: boolean;
    showThemeButton?: boolean;
    showFullscreenButton?: boolean;
    showPrintButton?: boolean;
    showDownloadButton?: boolean;
    showDeveloperButton?: boolean;
    enableCopy?: boolean;
    enableTextSelection?: boolean;
    enablePointerSharing?: boolean;
    showPeerPointers?: boolean;
    viewControlsPlacement?: ViewControlsPlacement | null;
    ribbonTabStyle?: RibbonTabStyle;
    scrollMode?: ScrollMode;
    layoutMode?: LayoutMode;
    pageRotation?: 0 | 90 | 180 | 270;
    pageGap?: PageGap;
    fit?: Fit;
    zoom?: number;
    dpi?: number;
    activePanel?: PanelTab | null;
    showNotesPanel?: boolean;
    presentationView?: PresentationView;
    wordprocessingView?: WordprocessingView;
    revisionDisplay?: RevisionDisplay;
    showFormulaBar?: boolean;
    showLoadingOverlay?: boolean;
    zoomSteps?: readonly number[];
    minZoom?: number;
    maxZoom?: number;
    navigationScrollAlignment?: ScrollAlignment;
    searchScrollAlignment?: ScrollAlignment;
    /** Opens the URL a clicked link or outline item names, in place of a new
     *  browser tab. */
    onLinkClick?: (url: string) => void;
    /** Takes a downloaded document's file, in place of the browser. */
    onDownload?: (file: File) => void | Promise<void>;
    /** The language the chrome speaks, a BCP 47 tag; the browser's when absent. */
    locale?: string;
    /** Strings that replace the built-in ones, by key. */
    translations?: Partial<Messages>;
    /** The extension documents registered from the start, asked in this order. */
    extensionDocuments?: readonly ExtensionDocument[];
}

/** The page-local box around a search quad's four corners — the rect a
 *  landing on the match brings into view. */
function quadBounds(quad: SearchQuad): { x0: number; y0: number; x1: number; y1: number } {
    const xs = quad.points.map((p) => p.x);
    const ys = quad.points.map((p) => p.y);
    return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/**
 * Assemble the document UI: build the store and the shell (toolbar,
 * ribbon, left/right side panels, viewport with the WASM canvas + floating
 * toolbar), wire the worker client and effects, and return a lifecycle handle.
 *
 * The chrome was adopted from `docmentis-udoc-viewer` so the two share a look
 * and feel; the slot structure (toolbar / ribbon / body{left, viewport,
 * right}) mirrors `mountViewerShell`. `loadingOverlay` is the one `createAs`
 * built, up over `root` while the UI started, if it has one.
 */
export function mountUIShell(
    root: HTMLElement | null,
    client: WorkerClient,
    shellOptions: UIShellOptions,
    extension: UIExtension | null,
    loadingOverlay: LoadingOverlay,
): UIShell {
    // No root: headless. The UI is built and driven as ever, its canvas and its
    // state with it, but mounted nowhere, so nobody sees it or answers it. A
    // public call that would show a dialog takes the dialog's default instead
    // (`csvDelimiter`, `print`) or, with none to take, rejects (`unlock`). What
    // shows only itself has nowhere to show (`openSource`).
    const headless = root === null;

    // The chrome's words, in the host's language — one for the shell's life,
    // speaking the extension's messages too where it brings its own.
    const i18n = createI18n(extension?.messages ?? MESSAGE_PACKS, shellOptions.locale, shellOptions.translations);

    const layout = document.createElement("div");
    layout.className = "udoc-ui-root";
    if (i18n.wordsLanguage) layout.lang = i18n.wordsLanguage;
    layout.setAttribute("tabindex", "-1");

    // The shell ships its own CSS as a single assembled sheet, the extension's
    // after it.
    const style = document.createElement("style");
    style.textContent = uiStyles + (extension?.styles ?? "");
    layout.appendChild(style);

    // The print dialog, opened from the toolbar menu's Print. Mounted once;
    // re-seeded with the document's page count each open.
    const printModal = createPrintModal(i18n);
    printModal.mount(layout);

    // The busy hold — the UI refusing input while it waits on something it
    // started: a font load (see `fontFamilySelection`), or the pages a print
    // renders (see `print`). Mounted on the root, and it has to be: what it
    // holds is its own siblings, so mounting it any deeper would leave the
    // ribbon and the panels live.
    const busyModal = createBusyModal(i18n);
    busyModal.mount(layout);

    // The password a protected document needs before it opens. On the root,
    // like the busy hold: until the document opens nothing the UI offers
    // works, so it blocks the whole component.
    const passwordModal = createPasswordModal(i18n);
    passwordModal.mount(layout);
    // The delimiter a CSV the engine can't split for sure is split by, asked
    // before it opens — on the root for the same reason.
    const delimiterModal = createDelimiterModal(i18n);
    delimiterModal.mount(layout);
    // What Download asks before it leaves a PDF without its signatures.
    const signaturesModal = createSignaturesModal(i18n);
    signaturesModal.mount(layout);
    const slideShowSetupModal = createSlideShowSetupModal(i18n);
    slideShowSetupModal.mount(layout);

    // --- slot scaffold (mirrors the viewer shell) ------------------------
    const toolbarSlot = document.createElement("div");
    toolbarSlot.className = "udoc-slot udoc-toolbar-slot";
    toolbarSlot.setAttribute("role", "region");
    toolbarSlot.setAttribute("aria-label", i18n.t("shell.regionToolbar"));
    toolbarSlot.setAttribute("tabindex", "-1");

    const ribbonSlot = document.createElement("div");
    ribbonSlot.className = "udoc-slot udoc-ribbon-slot";

    const bodySlot = document.createElement("div");
    bodySlot.className = "udoc-slot udoc-body-slot";

    const leftPanelSlot = document.createElement("div");
    leftPanelSlot.className = "udoc-slot udoc-left-panel-slot";
    leftPanelSlot.setAttribute("role", "region");
    leftPanelSlot.setAttribute("aria-label", i18n.t("shell.regionSidePanel"));
    leftPanelSlot.setAttribute("tabindex", "-1");

    const viewportSlot = document.createElement("div");
    // Unfocused until the canvas's hidden text input takes the keyboard (see
    // the canvas's `keyboard` hook), which hides the local caret.
    viewportSlot.className = "udoc-slot udoc-viewport-slot udoc-viewport-slot--unfocused";
    viewportSlot.setAttribute("role", "region");
    viewportSlot.setAttribute("aria-label", i18n.t("shell.regionDocument"));
    viewportSlot.setAttribute("tabindex", "-1");

    const rightPanelSlot = document.createElement("div");
    rightPanelSlot.className = "udoc-slot udoc-right-panel-slot";
    rightPanelSlot.setAttribute("role", "region");
    rightPanelSlot.setAttribute("aria-label", i18n.t("shell.regionSearchComments"));
    rightPanelSlot.setAttribute("tabindex", "-1");

    // Tapping outside an open panel closes it (mobile).
    const panelOverlay = document.createElement("div");
    panelOverlay.className = "udoc-panel-overlay";

    // Skip-navigation link for keyboard users.
    const skipLink = document.createElement("a");
    skipLink.href = "#";
    skipLink.className = "udoc-skip-link";
    skipLink.textContent = i18n.t("shell.skipToDocument");
    skipLink.addEventListener("click", (e) => {
        e.preventDefault();
        focusDocument();
    });
    /** Give the document the keyboard, where it has use for it, once the menu that led to
     *  this has closed. */
    function toDocument(): void {
        setTimeout(canvas.takeKeyboard);
    }
    function focusDocument(): void {
        canvas.focus();
        // An extension document hides the canvas for its own content in the slot.
        if (!canvas.el.contains(document.activeElement)) viewportSlot.focus();
    }

    bodySlot.append(leftPanelSlot, viewportSlot, rightPanelSlot, panelOverlay);
    layout.append(skipLink, toolbarSlot, ribbonSlot, bodySlot);

    // The UI's fields answer to a form of its own, so that a form around it, a
    // host's, doesn't take them for its own: its data would carry them, its
    // validation would weigh them, Enter in one would submit it and resetting it
    // would blank them. This form makes no box, so the root still sizes to the
    // container and a host's styles for forms have nothing to land on, and it
    // has no submit button, so nothing here submits it.
    const ownForm = document.createElement("form");
    ownForm.style.display = "contents";
    ownForm.noValidate = true;
    ownForm.addEventListener("submit", (e) => e.preventDefault());
    ownForm.appendChild(layout);
    root?.appendChild(ownForm);

    // The mode the shell opens in: view, or one of the extension's when it says so.
    const startMode = extension?.initialMode ?? VIEW_MODE;
    const shownPanels: Record<LeftPanelTab | RightPanelTab, boolean | undefined> = {
        thumbnail: shellOptions.showThumbnailPanel,
        outline: shellOptions.showOutlinePanel,
        layers: shellOptions.showLayersPanel,
        // Hidden, with no option to show it, until the tab has a panel.
        attachments: false,
        search: shellOptions.showSearchPanel,
        comments: shellOptions.showCommentsPanel,
        revisions: shellOptions.showRevisionsPanel,
        // No option hides it yet: it is the automation's, still being built,
        // and only a deck offers it.
        data: undefined,
        // No option hides it yet: only a schedule offers it.
        details: undefined,
    };
    const hostDisabledPanels: ReadonlySet<PanelTab> = new Set(
        [...LEFT_PANEL_TABS, ...RIGHT_PANEL_TABS].filter((tab) => shownPanels[tab] === false),
    );
    // The tab strip a doc type shows in a mode: its profile's in view mode, the
    // extension's in the extension's own.
    const tabsOf: TabSource = (docType, mode) =>
        mode === VIEW_MODE ? profileFor(docType).viewTabs : (extension?.tabs(docType, mode) ?? []);
    // The panels the extension adds to the right one, in its own modes too.
    const extensionPanels = (docType: UDocType | null, mode: string) =>
        mode === VIEW_MODE ? [] : (extension?.rightPanels(docType, mode) ?? []);
    const panelsOf: PanelSource = (docType, mode) => extensionPanels(docType, mode).map((panel) => panel.id);
    // A session may be in view mode whatever it is entitled to, and in one of
    // the extension's as that mode's feature and doc types say; else the mode
    // gives way to the one it names, and at last to view.
    const modeFor: ModeFor = (mode, features, docType) => {
        const passed = new Set<string>();
        for (let id: string | undefined = mode; id !== undefined && !passed.has(id); ) {
            const own = extension?.modes.find((m) => m.id === id);
            if (!own) break;
            const open = docType === null || own.docTypes === undefined || own.docTypes.includes(docType);
            if (open && features.includes(own.feature)) return id;
            passed.add(id);
            id = own.otherwise;
        }
        return VIEW_MODE;
    };
    const startState: UIState = {
        ...initialState,
        mode: startMode,
        extension: extension?.initialState ?? null,
        theme: shellOptions.theme ?? initialState.theme,
        toolbarVisible: shellOptions.showToolbar ?? initialState.toolbarVisible,
        leftPanelVisible: shellOptions.showLeftPanel ?? initialState.leftPanelVisible,
        rightPanelVisible: shellOptions.showRightPanel ?? initialState.rightPanelVisible,
        notesOpen: shellOptions.showNotesPanel ?? initialState.notesOpen,
        presentationView: shellOptions.presentationView ?? initialState.presentationView,
        wordprocessingView: shellOptions.wordprocessingView ?? initialState.wordprocessingView,
        revisionDisplay: shellOptions.revisionDisplay ?? initialState.revisionDisplay,
        formulaBarVisible: shellOptions.showFormulaBar ?? initialState.formulaBarVisible,
        showComments: shellOptions.showCommentMarkup ?? initialState.showComments,
        disabledPanels: new Set<PanelTab>([
            ...hostDisabledPanels,
            ...extensionDisabledPanels(panelsOf(null, startMode)),
        ]),
        hostDisabledPanels,
        themeSwitchingDisabled: shellOptions.showThemeButton === false,
        fullscreenButtonVisible: shellOptions.showFullscreenButton ?? initialState.fullscreenButtonVisible,
        printButtonVisible: shellOptions.showPrintButton ?? initialState.printButtonVisible,
        downloadButtonVisible: shellOptions.showDownloadButton ?? initialState.downloadButtonVisible,
        developerButtonVisible: shellOptions.showDeveloperButton ?? initialState.developerButtonVisible,
        copyEnabled: shellOptions.enableCopy ?? initialState.copyEnabled,
        textSelectionEnabled: shellOptions.enableTextSelection ?? initialState.textSelectionEnabled,
        pointerSharing: shellOptions.enablePointerSharing ?? initialState.pointerSharing,
        peerPointersVisible: shellOptions.showPeerPointers ?? initialState.peerPointersVisible,
        viewControlsPlacement: shellOptions.viewControlsPlacement ?? initialState.viewControlsPlacement,
        ribbonTabStyle: shellOptions.ribbonTabStyle ?? initialState.ribbonTabStyle,
        scrollMode: shellOptions.scrollMode ?? initialState.scrollMode,
        defaultScrollMode: shellOptions.scrollMode ?? initialState.defaultScrollMode,
        layoutMode: shellOptions.layoutMode ?? initialState.layoutMode,
        pageRotation: shellOptions.pageRotation ?? initialState.pageRotation,
        pageGap: shellOptions.pageGap ?? initialState.pageGap,
        defaultFit: shellOptions.fit ?? initialState.defaultFit,
        zoom: shellOptions.zoom ?? initialState.zoom,
        dpi: shellOptions.dpi ?? initialState.dpi,
        defaultZoom: shellOptions.zoom ?? initialState.defaultZoom,
        zoomSteps: shellOptions.zoomSteps ?? initialState.zoomSteps,
        minZoom: shellOptions.minZoom ?? initialState.minZoom,
        maxZoom: shellOptions.maxZoom ?? initialState.maxZoom,
        navigationScrollAlignment: shellOptions.navigationScrollAlignment ?? initialState.navigationScrollAlignment,
        searchScrollAlignment: shellOptions.searchScrollAlignment ?? initialState.searchScrollAlignment,
    };

    const store = createStore<UIState, Action>(createReducer(tabsOf, modeFor, panelsOf), startState, { batched: true });
    // The host's starting panel, opened as `openPanel` opens one — not when it,
    // or its side, is hidden — and before the chrome mounts, so it doesn't
    // slide in.
    if (shellOptions.activePanel) store.dispatch({ type: "OPEN_PANEL", panel: shellOptions.activePanel });

    // Whether the open document has pages to go to. A worksheet's or a schedule's grid
    // has none, until Page Layout view shows it as paper, nor has a word document shown
    // pageless, its one page flowed to the pane.
    const hasPages = (s: UIState) => (profileFor(s.docType).pagedViewControls && !showsPageless(s)) || showsPaper(s);

    // What announces to a screen reader what changes away from the focus. The thumbnails
    // read out the page, and a sheet's tab the sheet, themselves while the focus is on them.
    const announcer = createAnnouncer(i18n, {
        hasPages,
        focusReadsOut: (change) =>
            (change === "page" && document.activeElement?.matches(".udoc-thumbnail-panel") === true) ||
            (change === "sheet" && document.activeElement?.matches(".udoc-sheet-tab") === true),
    });
    layout.append(announcer.el);
    const focusTooltip = createFocusTooltip(layout, placeTooltip);

    // What covers the document area while a document opens: the wordmark and
    // how far the open has got. The body only — the toolbar, ribbon and status
    // bar show from mount on, and covering them later would flash them. The
    // one `createAs` put over the container while the UI started, taken over:
    // that one covers the whole UI until the first open is over.
    loadingOverlay.mount(bodySlot, layout, store);

    // --- mount the chrome ------------------------------------------------
    const toolbar = createToolbar(i18n, tabsOf, extension?.commands ?? {});
    toolbar.mount(toolbarSlot, store);

    // The ribbon owns the tab strip but renders it anchored to the toolbar's
    // bottom edge: parent it into the toolbar's slot before mounting, so the
    // ribbon's initial roving/refresh sees it already in the DOM.
    const ribbon = createRibbon(i18n, tabsOf, extension?.commands ?? {});
    toolbar.tabStripSlot.appendChild(ribbon.tabStrip);
    ribbon.mount(ribbonSlot, store);

    // The thumbnails' edits commit like the canvas's, and their menu is the
    // canvas's context menu, handed the page rows.
    const leftPanel = createLeftPanel(
        i18n,
        { openUrl: (url) => openUrl(url) },
        {
            onSelectionEdit: (edit) => editPages(edit),
            onRenameSection: (id, name) => renameSlideSection(id, name),
            onContextMenu: (x, y, rows, byKey) => contextMenu.open(x, y, rows, byKey),
            onSlideBindingRun: (id, anchor) => extension?.pressSlideBindingRun?.(id, anchor),
        },
    );
    leftPanel.mount(leftPanelSlot, store, client);

    // The open PDF's form: each of its widgets, with how a press fills its field
    // in through it (null where none does) — read once a document opens, as
    // filling in changes a field's value and never which widgets are whose. And
    // the widget whose field is being filled in, with the field and widget as
    // read when the press landed. And the alternate name of each widget's field
    // that has one, which a hover over the widget shows.
    let formWidgets = new Map<string, FillKind | null>();
    let formAlternateNames = new Map<string, string>();
    let filling: { widget: string; form: FormWidget } | null = null;
    // The elements of each page that play media, by page index, as last read;
    // the generation of the document each page was last asked at, which a
    // change of the document moves on so the next frame asks again; and the
    // object URL of each media file a player has asked for, by its id, kept
    // until the document closes.
    let pageMedia = new Map<number, ComposedShapeMedia[]>();
    let pageMediaAsked = new Map<number, number>();
    let pageMediaGeneration = 0;
    let mediaFiles = new Map<string, Promise<string | null>>();
    // The pages the last frame showed, for a read that isn't a frame's.
    let mediaViews: readonly PageView[] = [];

    // The host's page annotations — legacy's calls and events, over the model.
    const pageAnnotationListeners = new Set<PageAnnotationListener>();
    const pageAnnotations = createPageAnnotations({
        client,
        store,
        execute: async (command) => {
            await execute(command);
        },
        mintId: () => mintId(),
        selection: () => selection(),
        setSelection: (next) => setSelection(next),
        emit: (event, payload) => {
            for (const listener of pageAnnotationListeners) listener(event, payload);
        },
    });

    // The tethers, each unless the host leaves it out: the line from the
    // current search match to its result in the Search tab, from the open
    // comment to its card in the Comments tab, and from the change the
    // selection is in to its card in the Revisions tab. A match's and a
    // change's start at the top-left corner of their text, a comment's at the
    // middle of its marker's right edge. Their ends are read when they're
    // drawn, a frame on, once the canvas and the panel below exist.
    const searchTether =
        (shellOptions.showSearchTether ?? true)
            ? createTether(
                  {
                      from: () => {
                          const highlight = canvas.searchHighlight();
                          return highlight && { ...highlight, area: canvas.documentArea() };
                      },
                      to: () => rightPanel.searchActiveResult(),
                  },
                  {
                      kind: "search",
                      watch: (s) => ({ active: s.searchActiveIndex, matches: s.searchMatches, panel: s.activePanel }),
                      current: (s) => s.searchMatches[s.searchActiveIndex] ?? null,
                  },
              )
            : null;
    const commentTether =
        (shellOptions.showCommentTether ?? true)
            ? createTether(
                  {
                      from: () => {
                          const rect = openCommentRect();
                          const start = rect && { x: rect.right, y: rect.top + rect.height / 2 };
                          return rect && start && { rect, start, area: canvas.documentArea() };
                      },
                      to: () => rightPanel.commentsSelectedCard(),
                  },
                  {
                      kind: "comment",
                      watch: (s) => ({
                          open: s.openOfficeComment,
                          selected: s.selectedAnnotations,
                          office: s.officeComments,
                          comments: s.comments,
                          panel: s.activePanel,
                      }),
                      // The open Office thread, or the PDF annotations selected.
                      current: (s) =>
                          s.openOfficeComment ??
                          (s.selectedAnnotations &&
                              `${s.selectedAnnotations.page}:${s.selectedAnnotations.annotations.map((a) => a.id).join()}`),
                  },
              )
            : null;
    const revisionTether =
        (shellOptions.showRevisionTether ?? true)
            ? createTether(
                  {
                      from: () => revisionTetherFrom(),
                      to: () => rightPanel.revisionsSelectedCard(),
                  },
                  {
                      kind: "revision",
                      watch: (s) => ({
                          selected: s.selectionRevisionIds,
                          groups: s.revisionGroups,
                          panel: s.activePanel,
                      }),
                      // The changes the selection is in.
                      current: (s) => s.selectionRevisionIds.join() || null,
                  },
              )
            : null;
    const tethers = [searchTether, commentTether, revisionTether].filter((tether) => tether !== null);

    // Where the revision tether starts: the top-left corner of the text of
    // the first change the selection is in, as the Revisions panel lists them
    // — its first line box's, which the line shows while any of it does — read
    // again as the changes or the selection's change. A change wears no marker
    // of its own, as a comment does.
    let revisionStart: { page: number; corners: readonly { x: number; y: number }[] } | null = null;
    let revisionStartGeneration = 0;
    function revisionTetherFrom(): {
        rect: DOMRect;
        start: { x: number; y: number };
        area: DOMRect;
    } | null {
        const m = revisionStart && canvas.pageToViewport(revisionStart.page);
        if (!revisionStart || !m) return null;
        const area = canvas.documentArea();
        const corners = revisionStart.corners.map((p) => {
            const v = applyPoint(m, p.x, p.y);
            return { x: area.left + v.x, y: area.top + v.y };
        });
        const start = corners[0];
        if (!start) return null;
        const xs = corners.map((c) => c.x);
        const ys = corners.map((c) => c.y);
        const left = Math.min(...xs);
        const top = Math.min(...ys);
        return { rect: new DOMRect(left, top, Math.max(...xs) - left, Math.max(...ys) - top), start, area };
    }
    async function readRevisionStart(): Promise<void> {
        const generation = ++revisionStartGeneration;
        const state = store.getState();
        const ids = new Set(state.selectionRevisionIds);
        const listed =
            state.activePanel === "revisions"
                ? state.revisionGroups?.find(({ group }) => group.ids.some((id) => ids.has(id)))
                : undefined;
        const page = listed?.page ?? null;
        const geometry = listed && page !== null ? await client.wordprocessing.revisionGeometry(0, page) : [];
        if (generation !== revisionStartGeneration) return;
        const key = listed?.group.ids.join();
        // The first line box's corners run top-left, top-right, bottom-right,
        // bottom-left.
        const corners = geometry.find((m) => m.ids.join() === key)?.quads[0]?.points;
        revisionStart = corners && corners.length > 0 && page !== null ? { page, corners } : null;
        revisionTether?.schedule();
    }
    const unsubRevisionStart = subscribeSelector(
        store,
        (s) => ({ selected: s.selectionRevisionIds, groups: s.revisionGroups, panel: s.activePanel }),
        () => void readRevisionStart().catch(() => undefined),
        { equality: shallowEqual },
    );

    // Where the comment tether starts, as a client rect: the open Word, Excel
    // or PowerPoint thread's marker — or the first highlight of a thread on a
    // slide's text, which has none — or, a PDF's comments being annotations,
    // the one annotation the annotation bar stands on.
    function openCommentRect(): DOMRect | null {
        const open = store.getState().openOfficeComment;
        if (open !== null) {
            const id = CSS.escape(open);
            const marker =
                canvas.el.querySelector(`.udoc-comment-marker[data-comment="${id}"]`) ??
                canvas.el.querySelector(`.udoc-comment-highlight[data-comment="${id}"]`);
            return marker?.getBoundingClientRect() ?? null;
        }
        const box = oneAnnotationBox();
        const m = box && canvas.pageToViewport(box.page);
        if (!box || !m) return null;
        const corners = boxCorners(box, m);
        const xs = corners.map((c) => c.x);
        const ys = corners.map((c) => c.y);
        const area = canvas.documentArea();
        const left = Math.min(...xs);
        const top = Math.min(...ys);
        return new DOMRect(area.left + left, area.top + top, Math.max(...xs) - left, Math.max(...ys) - top);
    }

    // These commit fns are hoisted, so every object edit (move / rotate / scale)
    // commits through the same edit path as a page edit (relayout, compose-ahead,
    // the onEdit cue) — not the worker client directly, which would skip the sync
    // broadcast.
    const canvas = createCanvas(i18n, client, {
        commitTranslate: (dx, dy) => void translateSelection(dx, dy),
        commitScaleEach: (sx, sy, ax, ay) => void scaleSelectionEach(sx, sy, ax, ay),
        placedShape: (tool) => extension?.placedShape(tool) ?? null,
        placePreview: (tool, page, p0, p1) => extension?.placePreview(tool, page, p0, p1) ?? null,
        place: (tool, page, p0, p1) => extension?.place(tool, page, p0, p1),
        placeAnnotation: (tool, page, points) => insertAnnotation(tool, page, points),
        markText: (tool) => markText(tool),
        framePlaced: () => {
            for (const tether of tethers) tether.schedule();
        },
        // A widget fills its field in only for a session entitled to form
        // filling; without it, a press on one selects text as on the page.
        formWidget: (annotation) =>
            store.getState().features.includes("formFilling") ? (formWidgets.get(annotation) ?? null) : null,
        isFormWidget: (annotation) => formWidgets.has(annotation),
        formFieldAlternateName: (annotation) => formAlternateNames.get(annotation) ?? null,
        fillFormField: (page, annotation) => void fillFormField(page, annotation),
        followLink: (link) => followLink(link),
        followTextLink: (link, page) => followTextLink(link, page),
        annotationHover: (annotation, clientX, clientY) => pageAnnotations.hover(annotation, clientX, clientY),
        annotationClick: (annotation, clientX, clientY) => pageAnnotations.click(annotation, clientX, clientY),
        insertText: (text) => insertSelectionText(text),
        deleteText: (forward) => {
            // A workbook's grid takes Backspace and Delete as keys where no cell
            // is typed into (see `cellKey`).
            if (store.getState().docType !== "spreadsheet") return deleteSelectionText(forward);
            if (typingCell()) editCellEntry({ text: { edit: { deleteText: { forward } } } });
        },
        cellKey: (ev) => cellKey(ev),
        rowKey: (ev) => rowKey(ev),
        // The rows a collapse hides, or an expand shows, move the rest: a
        // search in force finds its matches again where they now stand.
        toggleRow: (row) => {
            client.project.toggleRow(row);
            rerunSearch();
        },
        textKey: (ev) => textKey(ev),
        beginCellEntry: (text) =>
            typingCell() ? editCellEntry({ text: { edit: { insertText: { text } } } }) : beginCellEntry("enter", text),
        commitCellEntry: () => void saveCellEntry(false, null),
        // The local caret — on a slide or in its notes — shows only while
        // typing lands in the document.
        keyboard: (held) => viewportSlot.classList.toggle("udoc-viewport-slot--unfocused", !held),
        resizeColumn: (index, points) => void resizeColumn(index, points),
        resizeRow: (index, points) => void resizeRow(index, points),
        onContextMenu: (x, y, inTable) =>
            contextMenu.open(x, y, extension?.contextMenuItems(store.getState(), inTable) ?? CONTEXT_MENU),
        // A caret in the notes types through the canvas's text input, so their key
        // comes here too.
        onMenuKey: () => {
            const state = store.getState();
            const { x, y } = notesPane.menuPoint() ?? canvas.menuPoint();
            const inTable = allowsTableEdit(state.selectionCaps, "createRows");
            contextMenu.open(x, y, extension?.contextMenuItems(state, inTable) ?? CONTEXT_MENU, true);
        },
        guideBand: (state) => extension?.guideBand(state) ?? null,
        ...(extension && { selectionChrome: extension.selectionChrome }),
        pressCanvas: (x, y, ev, host) => extension?.pressCanvas(x, y, ev, host) ?? null,
        pressSelection: (x, y, ev, host) => extension?.pressSelection(x, y, ev, host) ?? null,
        doubleClickText: () => extension?.doubleClickText(),
        canvasCursor: (x, y) => extension?.canvasCursor(x, y) ?? null,
        pointerMove: (x, y) => sharePointer({ x, y }),
        pointerLeave: () => sharePointer(null),
    });
    // The canvas, and beside it while a schedule shows, its Gantt pane: a
    // second viewer on the document, whose rows scroll down with the table's.
    const panes = document.createElement("div");
    panes.className = "udoc-ui__panes";
    viewportSlot.appendChild(panes);
    canvas.mount(panes, store);
    const ganttPane = createGanttPane(i18n, client);
    ganttPane.mount(panes, canvas.el.parentElement!, store);

    // The extension documents — those the host registered, then the built-in
    // ones: Canva and Google, asked first as they know a link by its address,
    // and media reads a URL's first bytes, which those services refuse a page
    // and which would fail the open; media; and the web page document, which
    // frames only a URL `format: "url"` names until a host's rule replaces it
    // — and the one shown: the `<div>` it renders into, over the canvas, and
    // its viewer once its open resolves.
    const extensionDocuments = createExtensionDocuments([
        canvaDocument(openFramedPage),
        googleDocument(openFramedPage),
        createMediaDocument(i18n),
        webpageDocument(),
    ]);
    for (const registered of shellOptions.extensionDocuments ?? []) extensionDocuments.register(registered);
    let extensionShown: { container: HTMLDivElement; viewer: ExtensionDocumentViewer | null } | null = null;

    // A deck's speaker notes, in a pane under the slides: a second viewer on
    // the document, whose caret types through the canvas's hidden text input
    // and whose right-click opens the canvas's menu.
    const notesPane = createNotesPane(i18n, client, {
        focusTextInput: () => canvas.focusClipboardSink(),
        onContextMenu: (x, y) =>
            contextMenu.open(x, y, extension?.contextMenuItems(store.getState(), false) ?? CONTEXT_MENU),
    });
    notesPane.mount(viewportSlot, store);

    // A workbook's formula bar, above its grid: the active cell's reference
    // and contents, which it edits as the cell's entry.
    const formulaBar = createFormulaBar(i18n, {
        begin: () => beginCellEntry("edit", null),
        replace: (text, caret) => editCellEntry({ replace: { text, caret } }),
        save: (fill, then) => saveCellEntry(fill, then),
        cancel: () => runCellKey({ kind: "cancel" }),
        focusGrid: () => canvas.focusClipboardSink(),
        keyboard: (held) => canvas.setCaretShown(!held),
    });
    formulaBar.mount(viewportSlot, store);

    // --- a workbook's cells ---------------------------------------------
    //
    // The keys on the grid move the active cell and type into it (see
    // `cell-keys`); what is typed stays an entry the grid draws over the cell
    // until it is saved, which writes it as one undo step.

    // The entry as this side last asked for it — begun in a mode, or saved or
    // dropped (`null`) — until the selection report that follows; `undefined`
    // where the reports say. What is typed and pressed before that report
    // lands as it will by the time the worker reads it: into an entry just
    // begun, or after one just saved, beginning the next.
    let entryAsked: CellEntryMode | null | undefined;
    // How many requests editing or saving the entry this side has sent: a
    // report that has read fewer was sent before the last of them landed.
    let entryRequests = 0;

    /** Send `edit` to the entry, counted. */
    function editCellEntry(edit: CellEntryEdit): void {
        entryRequests++;
        client.editCellEntry(edit);
    }

    /** How a workbook's active cell is being typed into, or `null`. */
    function cellEntryMode(): CellEntryMode | null {
        const state = store.getState();
        if (state.docType !== "spreadsheet") return null;
        return entryAsked !== undefined ? entryAsked : (state.activeCell?.entry ?? null);
    }

    /** Whether a workbook's active cell is being typed into. */
    function typingCell(): boolean {
        return cellEntryMode() !== null;
    }

    /** Begin typing into the active cell in `mode` — `text` in place of what it
     *  holds, or with none its contents (Edit) or nothing (Enter). */
    function beginCellEntry(mode: CellEntryMode, text: string | null): void {
        entryAsked = mode;
        editCellEntry({ begin: { mode, text } });
    }

    // Set by a move the keyboard makes, so the selection it reports is
    // scrolled into view.
    let followCell = false;
    // A schedule's arrows not answered yet, each of whose reports follows
    // the focus row: counted, as a held key sends moves faster than their
    // reports come back.
    let unansweredRowMoves = 0;

    /** Take an arrow pressed on a schedule's rows, answering whether it did:
     *  up or down a row, or with Ctrl or Cmd to the first or the last, Shift
     *  extending the run from its anchor; Left collapsing the selected rows,
     *  and Right expanding them. In the network diagram and the calendar
     *  each moves to the next task its way. Escape lets go of the rows
     *  selected, where any are. */
    function rowKey(ev: KeyboardEvent): boolean {
        const state = store.getState();
        if (ev.key === "Escape" && state.focusRowCells.length > 0) {
            clearSelection();
            return true;
        }
        // The sheets of paper it prints on scroll: rows are picked in Normal.
        if (state.status !== "ready" || showsPaper(state) || ev.altKey) return false;
        const view = projectViewOf(state);
        const placed = view !== null && !hasTable(view);
        const sideways = ev.key === "ArrowLeft" || ev.key === "ArrowRight";
        if (sideways && !placed && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey) {
            client.project.collapseSelectedRows(ev.key === "ArrowLeft");
            rerunSearch();
            return true;
        }
        const moves: Readonly<Record<string, ProjectRowMove>> =
            ev.ctrlKey || ev.metaKey
                ? { ArrowUp: "first", ArrowDown: "last" }
                : { ArrowUp: "up", ArrowDown: "down", ...(placed && { ArrowLeft: "left", ArrowRight: "right" }) };
        const movement = moves[ev.key];
        if (movement === undefined) return false;
        unansweredRowMoves++;
        client.project.moveRowSelection(movement, ev.shiftKey);
        return true;
    }

    /** Take a key pressed on a workbook's grid, answering whether it did. */
    /**
     * Tab at a text caret or in a table — the keys Word and PowerPoint take
     * (see `tab-keys`): on to the next cell or back to the one before, past the
     * last adding a row; a tab typed into the text, with Ctrl or Alt in a cell.
     * And Shift+Enter, which breaks the line within its paragraph, as theirs
     * does. Only where text holds shapes' text — a deck's, a word document's,
     * an image's drawings — and only while editing. Answers whether it took
     * the key.
     */
    function textKey(ev: KeyboardEvent): boolean {
        const state = store.getState();
        if (state.status !== "ready" || state.mode === VIEW_MODE || !shapeDocType()) return false;
        const typing = allowsTextEdit(state.selectionCaps, "insertText");
        if (ev.key === "Enter" && ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.altKey && typing) {
            void insertSelectionText("\v");
            return true;
        }
        const action = tabKeyAction(ev, {
            inTable: allowsTableEdit(state.selectionCaps, "createRows"),
            typing,
        });
        if (action === null) return false;
        if (action === "insertTab") void insertSelectionText("\t");
        else if (action !== "none") void commit(() => client.moveToCell(action === "nextCell"));
        return true;
    }

    function cellKey(ev: KeyboardEvent): boolean {
        const state = store.getState();
        // A key pressed before the report of the press that selected the cell
        // reaches the worker after that press, and takes the cell it selected.
        if (state.status !== "ready") return false;
        const action = cellKeyAction(
            ev,
            cellEntryMode(),
            state.mode !== VIEW_MODE,
            allowsEdit(state.selectionCaps, "worksheet.cancelCut"),
        );
        if (!action) return false;
        runCellKey(action);
        return true;
    }

    function runCellKey(action: CellKeyAction): void {
        switch (action.kind) {
            case "move":
                followCell = true;
                client.moveCellSelection(action.movement, action.extend);
                return;
            case "begin":
                beginCellEntry(action.mode, action.text);
                return;
            case "clear":
                void commit(() => client.executeOnSelection({ family: "worksheet", kind: "clearCellContents" }));
                return;
            case "commit":
                void saveCellEntry(action.fill, action.then);
                return;
            case "lineBreak":
                editCellEntry({ text: { edit: { insertText: { text: "\n" } } } });
                return;
            case "switchMode": {
                // What is pressed before the report lands in the mode switched
                // to, as with a begin.
                const mode = cellEntryMode();
                if (mode !== null) entryAsked = mode === "enter" ? "edit" : "enter";
                editCellEntry("switchMode");
                return;
            }
            case "insertSheet":
                void insertSheet(true);
                return;
            case "cancel":
                entryAsked = null;
                editCellEntry("cancel");
                return;
            case "cancelCut":
                void commit(() => client.executeOnSelection({ family: "worksheet", kind: "cancelCut" }));
                return;
        }
    }

    /** Save what is typed into the active cell — into every selected cell with
     *  `fill` — and move `then`. Resolves whether it was saved: a refusal (a
     *  formula that doesn't parse) shows under the formula bar, the entry
     *  left open. */
    async function saveCellEntry(fill: boolean, then: GridCellSelectionMove | null): Promise<boolean> {
        followCell = then !== null;
        entryAsked = null;
        entryRequests++;
        try {
            await commit(() => client.executeOnSelection({ family: "worksheet", kind: "commitCellEntry", fill, then }));
            return true;
        } catch (error) {
            // Refused, the entry stays open, as the reports say.
            entryAsked = undefined;
            followCell = false;
            formulaBar.showRefusal(error instanceof Error ? error.message : String(error));
            return false;
        }
    }

    /** Run a workbook grid edit Excel may refuse — an insert or a delete of
     *  sheet rows or columns, a merge — over the selection: a refusal, as
     *  Excel shows one, under the formula bar. */
    async function editSheetGrid(edit: SelectionEdit): Promise<void> {
        try {
            await commit(() => client.executeOnSelection(edit), announcementOf(edit));
        } catch (error) {
            formulaBar.showRefusal(error instanceof Error ? error.message : String(error));
        }
    }

    /** Scroll a cell block the keyboard moved to into view — the least that
     *  shows it, its top-left where it is larger than the view. A schedule's
     *  focus row scrolls into view only down, as its panes scroll across
     *  apart, and a task of its network diagram or calendar both ways. */
    function followCellBlock(box: { page: number; rect: PageRect } | undefined): void {
        if (!followCell || !box) return;
        followCell = false;
        const state = store.getState();
        if (showsPaper(state)) {
            client.goToRect(box.page, box.rect, "nearest");
            return;
        }
        const perPt = renderZoom(state) * cssPxPerPt(viewDpi(state));
        const width = visibleSpan(state, "x") / perPt;
        const height = visibleSpan(state, "y") / perPt;
        const { x0, y0, x1, y1 } = box.rect;
        const into = (scroll: number, near: number, far: number, span: number) =>
            near < scroll ? near : far > scroll + span ? Math.min(near, far - span) : scroll;
        const view = projectViewOf(state);
        const x = view !== null && hasTable(view) ? state.scrollX : into(state.scrollX, x0, x1, width);
        const y = into(state.scrollY, y0, y1, height);
        if (x !== state.scrollX || y !== state.scrollY) store.dispatch({ type: "SCROLL_TO", x, y });
    }

    // The licensing refusal. On the root for the same reason as the busy hold:
    // without a session nothing the UI offers works, so it blocks its own
    // siblings — the whole component — rather than just the viewport. Mounted
    // here rather than beside the other dialogs only because it is the first
    // one that needs the store, which does not exist that early.
    const licenseNotice = createLicenseNotice(i18n);
    licenseNotice.mount(layout, store);

    // A deck's slide show. On the root, as it covers the whole UI where it
    // covers the UI's box, and stays inside it, the root's styles and theme
    // its own, where it covers the browser window.
    const slideShow = createSlideShow(i18n, client, () => canvas.focus());
    slideShow.mount(layout, store);
    // Whether the screens are set up, as the browser remembers it from a
    // Set Up Screens before, and as its site settings change it; and, at each
    // Set Up Presentation, how a show plays.
    const unwatchScreens = watchScreensPermission((setUp) => store.dispatch({ type: "SET_SCREENS_SET_UP", setUp }));
    async function setUpSlideShow(): Promise<void> {
        const state = store.getState();
        const [screens, loop] = await Promise.all([
            state.screensSetUp ? readScreens() : null,
            extension?.slideShowLoop(state) ?? null,
        ]);
        const answer = await slideShowSetupModal.ask({
            setup: {
                presenterView: state.usePresenterView,
                fill: state.slideShowFill,
                audienceScreen: state.audienceScreen,
            },
            loop,
            screens,
            canPlaceWindows: hasScreensApi(),
            setUpScreens: async () => {
                const set = await readScreens();
                if (set) store.dispatch({ type: "SET_SCREENS_SET_UP", setUp: true });
                return set;
            },
        });
        if (!answer) return;
        store.dispatch({ type: "SET_SLIDE_SHOW_SETUP", ...answer.setup });
        // The file's, not this browser's: written only where it was changed.
        if (loop && answer.loop !== null && answer.loop !== loop.loops) await extension?.setSlideShowLoop(answer.loop);
    }
    const unsubSlideShowSetup = subscribeSelector(
        store,
        (s) => s.slideShowSetupSeq,
        () => void setUpSlideShow(),
        {
            phase: "effect",
        },
    );

    // The page spacing: the extension's, for page chrome of its own that needs
    // room around the pages, else the reading spacing — the host's `pageGap`,
    // when it set one; none with the View tab's Gapless on.
    function spacingFor(s: UIState): PageSpacing {
        return (
            extension?.spacing(s) ?? {
                padding: READ_PADDING,
                gap: arrangementFor(s).showPageGap ? (s.pageGap ?? READ_PAGE_GAP) : NO_PAGE_GAP,
            }
        );
    }
    function applySpacing(): void {
        const { padding, gap } = spacingFor(store.getState());
        client.setSpacing(padding, gap);
    }
    applySpacing();
    const unsubSpacing = subscribeSelector(store, spacingFor, () => applySpacing(), {
        equality: (a, b) => a.padding === b.padding && a.gap === b.gap,
    });

    // The selected comment's thread — a markup annotation's rich contents and
    // the replies that answer it — in a popup beside it, when it is open: the
    // engine draws a note's icon or a square's outline, not what it says. A
    // free text has none: its text is edited in its box. A note just placed
    // opens its popup editing, so its text is typed straight away.
    let focusPlacedComment = false;
    const commentPopupSource = commentPopup(i18n, {
        comment: () => {
            const state = store.getState();
            const comment = selectedComment(state);
            return comment && commentOpen(state, comment) ? comment : null;
        },
        pageToViewport: (page) => canvas.pageToViewport(page),
        takeFocus: () => {
            const take = focusPlacedComment;
            focusPlacedComment = false;
            return take;
        },
        onSave: (comment, richContents) => void saveComment(comment, richContents),
        onReply: (comment, richContents) => void replyToComment(comment, richContents),
        onDelete: (comment) => void deleteComment(comment),
        onDismiss: () => canvas.focusClipboardSink(),
        annotating: () => store.getState().features.includes("annotation"),
    });
    canvas.setOverlay("udoc:comment-popup", commentPopupSource, { aboveSelection: true });
    // The control a form field is filled in with, over the widget pressed: a
    // field's value is the browser's to type or pick, and the engine's to draw
    // once it is filled in.
    const formFieldSource = formFieldInput({
        filling: () => filling,
        pageToViewport: (page) => canvas.pageToViewport(page),
        onCommit: (fill) => void commit(() => client.execute(Command.fillAcroFormFields([fill]))),
        onClose: () => {
            filling = null;
            canvas.setOverlay("udoc:form-field", formFieldSource, { aboveSelection: true });
            canvas.focusClipboardSink();
        },
    });
    canvas.setOverlay("udoc:form-field", formFieldSource, { aboveSelection: true });
    // A player over each element on screen that plays media, in view mode: the
    // browser plays the file, the canvas keeps painting the element's own
    // picture under it.
    const mediaSource = mediaPlayers({
        active: mediaPlayersShow,
        media: (page) => pageMedia.get(page) ?? [],
        pageToViewport: (page) => canvas.pageToViewport(page),
        file: mediaFile,
    });
    canvas.setOverlay("udoc:media", mediaSource, { aboveSelection: true });
    // A marker over each Word, Excel or PowerPoint comment thread on screen,
    // and a highlight over the text it is on, from the geometry read for each
    // page shown; a press on a marker opens the thread in the comments panel.
    // Each change reads the pages shown again; the View tab's Comments hides
    // both.
    let commentGeometryRead = new Map<string, readonly CommentGeometry[]>();
    let commentGeometryGeneration = 0;
    const commentMarkersShow = (): boolean => {
        const state = store.getState();
        return state.status === "ready" && state.showComments && OFFICE_COMMENT_DOC_TYPES.has(state.docType ?? "");
    };
    const commentGeometryShown = (page: number): readonly CommentGeometry[] =>
        commentGeometryRead.get(`${store.getState().currentPlane}:${page}`) ?? [];
    const commentHighlightsSource = commentHighlights({
        active: commentMarkersShow,
        geometry: commentGeometryShown,
        pageToViewport: (page) => canvas.pageToViewport(page),
        open: () => store.getState().openOfficeComment,
    });
    canvas.setOverlay("udoc:comment-highlights", commentHighlightsSource);
    const commentMarkersSource = commentMarkers({
        active: commentMarkersShow,
        docType: () => store.getState().docType,
        geometry: commentGeometryShown,
        pageToViewport: (page) => canvas.pageToViewport(page),
        open: () => store.getState().openOfficeComment,
        // Pressed again, the open thread's marker closes it.
        onOpen: (id) => {
            if (store.getState().openOfficeComment === id) {
                store.dispatch({ type: "OPEN_OFFICE_COMMENT", id: null });
                return;
            }
            store.dispatch({ type: "OPEN_OFFICE_COMMENT", id });
            store.dispatch({ type: "OPEN_PANEL", panel: "comments" });
        },
        label: i18n.t("rightPanel.comments"),
    });
    canvas.setOverlay("udoc:comment-markers", commentMarkersSource);
    // The pages the last frame showed, which an edit that paints no frame —
    // a comment's — asks again for.
    let commentMarkerViews: readonly PageView[] = [];
    // Draw the geometry read again — a new read landed, or it was shown or
    // hidden.
    const showCommentMarkup = (): void => {
        canvas.setOverlay("udoc:comment-highlights", commentHighlightsSource);
        canvas.setOverlay("udoc:comment-markers", commentMarkersSource);
    };
    const askCommentGeometry = (): void => {
        if (!commentMarkersShow()) return;
        const plane = store.getState().currentPlane;
        for (const { index } of commentMarkerViews) {
            const key = `${plane}:${index}`;
            if (commentGeometryRead.has(key)) continue;
            commentGeometryRead.set(key, []);
            const generation = commentGeometryGeneration;
            void client.commentGeometry(plane, index).then((geometry) => {
                if (generation !== commentGeometryGeneration) return;
                commentGeometryRead.set(key, geometry);
                showCommentMarkup();
            });
        }
    };
    // What was read is dropped on each change, on fonts landing, on a view
    // that lays the pages out again, and on a pageless page's new width — each
    // can move text — and the pages shown asked again, the old markers
    // standing until the new land.
    const forgetCommentGeometry = (): void => {
        commentGeometryGeneration += 1;
        commentGeometryRead = new Map();
    };
    const readCommentGeometryAgain = (): void => {
        const shown = commentGeometryRead;
        forgetCommentGeometry();
        askCommentGeometry();
        // Until the new land, the pages keep what they showed.
        for (const [key, geometry] of shown)
            if (commentGeometryRead.get(key)?.length === 0) commentGeometryRead.set(key, geometry);
    };
    // A word document's tracked-changes view or a sheet's Normal or Page
    // Layout, switched, lays the pages out as the frame after it paints: read
    // again on that frame, once the pages it shows are.
    let commentGeometryStale = false;
    const markCommentGeometryStale = (): void => {
        commentGeometryStale = true;
    };
    const unsubCommentMarkers = client.onPageViews((frame) => {
        commentMarkerViews = frame.views;
        if (!commentGeometryStale) {
            askCommentGeometry();
            return;
        }
        commentGeometryStale = false;
        readCommentGeometryAgain();
    });
    const unsubDocumentChangedMarkers = client.onDocumentChanged(readCommentGeometryAgain);
    const unsubFontsMarkers = client.onFontsRefreshed(readCommentGeometryAgain);
    // A pageless page flows to the pane's width: resized, it has run a frame
    // at the new one, laid out.
    const unsubResizedMarkers = client.onResized(() => {
        if (showsPageless(store.getState())) readCommentGeometryAgain();
    });
    // A document opened in place of another reads its own.
    const unsubDocumentOpenedMarkers = subscribeSelector(store, (s) => s.docGeneration, forgetCommentGeometry);
    // Shown again, the pages shown are read as they were; hidden, they go.
    const unsubShowComments = subscribeSelector(
        store,
        (s) => s.showComments,
        () => {
            askCommentGeometry();
            showCommentMarkup();
        },
    );
    // The open thread's marker and highlight stand out as it's opened.
    const unsubOpenCommentMarkers = subscribeSelector(store, (s) => s.openOfficeComment, showCommentMarkup);
    // Each frame asks for the media of the pages it shows that weren't asked
    // for since the document last changed. A change asks nothing itself: the
    // frame it paints does, once the layout has it.
    const unsubPageMedia = client.onPageViews((frame) => {
        mediaViews = frame.views;
        askPageMedia();
    });
    const unsubDocumentChangedMedia = client.onDocumentChanged(() => {
        pageMediaGeneration += 1;
    });
    // Into view mode the players show, out of it they go.
    const unsubMediaMode = subscribeSelector(
        store,
        (s) => ({ status: s.status, docType: s.docType, mode: s.mode }),
        () => {
            askPageMedia();
            canvas.setOverlay("udoc:media", mediaSource, { aboveSelection: true });
        },
        { equality: shallowEqual },
    );
    // The annotation boxes the last selection report drew — the annotations
    // selected, or the free text a caret is in, whose drags are the
    // annotation's. Read off the report itself rather than
    // `selectedAnnotations`, which holds only selected annotations: its read
    // dumps the page's annotations, which typing would redo at every key.
    let annotationBoxes: readonly SelectionBox[] = [];
    /** The box of the one annotation the selection draws — one selected, or
     *  the free text a caret is in — while the pointer selects; null for none,
     *  several, or a tool armed. What the annotation bar stands on, and the
     *  comment tether starts from. */
    function oneAnnotationBox(): SelectionBox | null {
        return store.getState().pointerMode.kind === "select" && annotationBoxes.length === 1
            ? annotationBoxes[0]!
            : null;
    }
    // The bar of the one annotation selected, or the free text a caret is in,
    // above it: open its comment, change its colour — the Annotate tab's Color,
    // its panel and its recents — or delete it. Not while a tool is armed, when
    // the Format colour styles the tool rather than the selection.
    const annotationBar = createAnnotationBar(i18n, {
        box: () => oneAnnotationBox(),
        selectedId: () => selectedAnnotation(store.getState())?.annotation.id,
        pageToViewport: (page) => canvas.pageToViewport(page),
        commentable: () => {
            const selected = selectedAnnotation(store.getState());
            return selected === null || !editedInBox(selected.annotation);
        },
        comment: () => {
            const state = store.getState();
            const comment = selectedComment(state);
            return comment ? commentOpen(state, comment) : null;
        },
        // A restyle is an annotation's edit, which no capability gates: offered
        // only to a session entitled to annotate.
        color: () => {
            const state = store.getState();
            return state.features.includes("annotation") ? annotationFormat(state)?.color : undefined;
        },
        deletable: () => allowsEdit(store.getState().selectionCaps, "annotation.deleteAnnotations"),
        onToggleComment: () => {
            const state = store.getState();
            const comment = selectedComment(state);
            const id = comment?.annotation.id;
            if (comment && id !== undefined) {
                store.dispatch({ type: "SET_COMMENT_POPUP", id, open: !commentOpen(state, comment) });
            }
        },
        fillColor: (menu, close) => ribbon.fillAnnotationColor(menu, close),
        onDelete: () => void deleteSelection(),
    });
    canvas.setOverlay("udoc:annotation-bar", annotationBar.source, { aboveSelection: true });
    // Rendered again whenever what they show changes, as selecting an
    // annotation paints no frame.
    const unsubCommentPopup = subscribeSelector(
        store,
        (s) => ({
            selected: s.selectedAnnotations,
            comments: s.comments,
            mode: s.mode,
            commentPopup: s.commentPopup,
            caps: s.selectionCaps,
            pointer: s.pointerMode,
        }),
        () => {
            canvas.setOverlay("udoc:comment-popup", commentPopupSource, { aboveSelection: true });
            canvas.setOverlay("udoc:annotation-bar", annotationBar.source, { aboveSelection: true });
        },
        { equality: shallowEqual },
    );

    // Virtual scrollbars (synthetic scroll has no native scrollbar), along the
    // canvas host's right and bottom edges. Whether they lie over the document
    // or in a strip the engine keeps clear for them is the doc type's call (the
    // profile's `scrollbarGutters`; see the canvas's `applyScrollbarMode`).
    // A schedule's vertical bar is its Gantt pane's, at the far right, where
    // that shows.
    const vScrollbar = createScrollbar("y", (s) => timescalePlaneOf(s) === null && scrollbarShown(s, "y"));
    vScrollbar.mount(canvas.el, store);
    const hScrollbar = createScrollbar("x");
    hScrollbar.mount(canvas.el, store);

    // The single, shared view-state controls (page nav + zoom + view mode). It
    // is re-parented between three hosts as `viewControlsPlacement` changes —
    // the same component everywhere, so the three placements never drift.
    const viewControls = createViewControls(i18n);
    viewControls.mount(store, () => canvas.focus());

    const floatingToolbar = createFloatingToolbar(i18n);
    floatingToolbar.mount(viewportSlot);

    const statusBar = createStatusBar(i18n);
    statusBar.mount(layout);

    // The bottom sheet-tab bar (spreadsheet plane switcher), docked in the
    // status bar's left edge. Empty for single-plane doc types. Outside view
    // mode it edits the workbook's sheets.
    const sheetTabs = createSheetTabs(i18n, {
        insert: () => void insertSheet(false),
        contextMenu: (sheet, x, y, byKey) => {
            // A right-click makes its sheet current, as Excel's does, and the
            // menu acts on it.
            store.dispatch({ type: "SET_CURRENT_PLANE", plane: planeOfSheet(store.getState(), sheet) });
            contextMenu.open(x, y, sheetTabMenu(store.getState()), byKey);
        },
        rename: (sheet, name) => renameSheet(sheet, name),
        move: (sheet, before) => void moveSheet(sheet, before),
        toDocument,
    });
    sheetTabs.mount(statusBar.sheetTabsSlot, store);

    // The Comments tab lists every comment's thread, written as the popup's is;
    // choosing one goes to it and selects it.
    const rightPanel = createRightPanel(
        i18n,
        {
            onSave: (comment, richContents) => void saveComment(comment, richContents),
            onReply: (comment, richContents) => void replyToComment(comment, richContents),
            onDelete: (comment) => void deleteComment(comment),
            onStatus: (comment, status) => void editOfficeComment(comment, { setCommentStatus: { status } }),
            onDismiss: () => canvas.focusClipboardSink(),
            onChoose: (comment) => chooseComment(comment),
            onToggleTether: () => commentTether?.toggle(),
            onNewComment: (richContents) => void newOfficeComment(richContents),
        },
        {
            search: (query, options) => void searchFromPanel(query, options),
            clear: () => clearSearch(),
            toggleTether: () => searchTether?.toggle(),
            // The extension's, in its modes: a viewer replaces nothing.
            replaces: (state) => replacesSearchMatches(state),
            goToMatch,
            replace: () => void replaceSearchMatch(),
            replaceAll: () => void replaceAllSearchMatches(),
        },
        {
            onChoose: (group) => void chooseRevisionGroup(group),
            onDeselect: () => clearSelection(),
            // Edit mode's buttons, the extension's: a viewer settles nothing.
            actions: (state) => (extension && state.mode !== VIEW_MODE ? extension.revisionActions(state) : []),
        },
        {
            onChoose: (key, entries) => void chooseDataEntry(key, entries),
            onHover: (entries) =>
                store.dispatch({
                    type: "SET_DATA_HOVER",
                    bindingPlaces: entries.flatMap((entry) => {
                        if (!("place" in entry)) return [];
                        const { bindingPlace } = entry.place;
                        if ("text" in bindingPlace) return [bindingPlace.text.id];
                        if ("shape" in bindingPlace) return [bindingPlace.shape.id];
                        return ["slides" in bindingPlace ? bindingPlace.slides.id : bindingPlace.rows.id];
                    }),
                }),
            onSampleData: setSampleData,
        },
        (tab, state) => extensionPanels(state.docType, state.mode).find((panel) => panel.id === tab),
    );
    rightPanel.mount(rightPanelSlot, store);
    for (const tether of tethers) tether.mount(bodySlot, rightPanelSlot, store);

    // Dock the view controls into the host the placement selects, and toggle the
    // hosts' visibility. With none named, the doc type's own: a spreadsheet's
    // zoom in the status bar beside its sheet tabs, the rest floating.
    // `top-toolbar` falls back to `floating` when the top bar is hidden
    // (chromeless embeds) so the controls stay reachable.
    function resolvePlacement(state: UIState): ViewControlsPlacement {
        const placement = state.viewControlsPlacement ?? profileFor(state.docType).viewControlsPlacement;
        if (placement === "top-toolbar" && !state.toolbarVisible) return "floating";
        return placement;
    }
    let mountedPlacement: ViewControlsPlacement | null = null;
    function applyPlacement(placement: ViewControlsPlacement): void {
        if (placement === mountedPlacement) return;
        mountedPlacement = placement;
        // Dropdowns open downward only when docked in the top toolbar.
        viewControls.el.classList.toggle("udoc-view-controls--top", placement === "top-toolbar");
        if (placement === "top-toolbar") toolbar.viewControlsSlot.appendChild(viewControls.el);
        else if (placement === "status-bar") statusBar.controlsSlot.appendChild(viewControls.el);
        else floatingToolbar.el.appendChild(viewControls.el);
        floatingToolbar.setVisible(placement === "floating");
    }
    applyPlacement(resolvePlacement(store.getState()));
    const unsubPlacement = subscribeSelector(
        store,
        (s) => resolvePlacement(s),
        (placement) => applyPlacement(placement),
    );

    announcer.mount(store);

    // Strip the paged sections (page nav + view mode) where there are no pages to
    // go to, nor to fit, leaving the bare zoom control. It tracks the loaded doc
    // type, unknown until the first document loads.
    viewControls.setPagedSections(hasPages(store.getState()));
    const unsubViewControlsComposition = subscribeSelector(store, hasPages, (paged) =>
        viewControls.setPagedSections(paged),
    );

    // The status bar shows when it has something to host: the view controls
    // docked there, or the sheet-tab bar (spreadsheets). Independent of the
    // view-controls placement, so a spreadsheet keeps its tabs even with the
    // controls floating.
    function statusBarVisible(s: UIState): boolean {
        return resolvePlacement(s) === "status-bar" || profileFor(s.docType).sheetTabs;
    }
    statusBar.setVisible(statusBarVisible(store.getState()));
    const unsubStatusBar = subscribeSelector(
        store,
        (s) => statusBarVisible(s),
        (visible) => statusBar.setVisible(visible),
    );

    // Forward "go to page N" requests to the worker. The page nav controls
    // dispatch NAVIGATE_TO_PAGE (raising a navRequest); the worker owns the
    // per-page offsets, composes the target, scrolls, and streams the resulting
    // scroll + current page back in the next frame (adopted via SYNC_VIEW /
    // SET_PAGE_INDEX in Canvas). We watch the request seq, not pageIndex, so a
    // frame-driven page change can't loop back into a scroll.
    const unsubNav = subscribeSelector(
        store,
        (s) => s.navRequest,
        (req) => {
            if (store.getState().status === "ready") client.goToPage(req.pageIndex);
        },
    );

    // Push the arrangement — scroll mode, layout mode, page rotation — to the
    // worker when the View tab or the host changes it, and once now for
    // the host's options. Sticky in the worker, so each survives re-opens, but
    // for the scroll mode, which each open sets to the default below; a
    // live switch keeps the current page in view (the engine re-anchors and
    // streams the result back via the fresh-frame SYNC_VIEW path in Canvas).
    const unsubScrollMode = subscribeSelector(
        store,
        (s) => s.scrollMode,
        (mode) => client.setScrollMode(mode),
    );
    client.setScrollMode(store.getState().scrollMode);
    // The scroll mode every document opens in: the worker applies it at open,
    // before the first frame, and the open adopts the same into the state.
    const unsubDefaultScrollMode = subscribeSelector(
        store,
        (s) => s.defaultScrollMode,
        (mode) => client.setDefaultScrollMode(mode),
    );
    client.setDefaultScrollMode(store.getState().defaultScrollMode);
    // Layout and rotation reach the engine only where the doc type offers them
    // (PDF, Word); any other document gets single, upright pages.
    const unsubLayoutMode = subscribeSelector(
        store,
        (s) => arrangementFor(s).layoutMode,
        (mode) => client.setLayoutMode(mode),
    );
    client.setLayoutMode(arrangementFor(store.getState()).layoutMode);
    const unsubPageRotation = subscribeSelector(
        store,
        (s) => arrangementFor(s).pageRotation,
        (rotation) => client.setPageRotation(rotation / 90),
    );
    client.setPageRotation(arrangementFor(store.getState()).pageRotation / 90);
    // A word document's or a deck's formatting marks, as the View tab or
    // Ctrl+Shift+8 left them. Sticky in the worker across re-opens, so pushed
    // at once too.
    const marksShown = (s: UIState): boolean => s.showFormattingMarks && marksShownIn(s.docType);
    const unsubFormattingMarks = subscribeSelector(store, marksShown, (on) => client.setFormattingMarks(on));
    client.setFormattingMarks(marksShown(store.getState()));
    // What a word document's tracked changes show, as the Review tab or the host
    // chose: the worker keeps it for every later document, so it goes now too.
    const unsubRevisionDisplay = subscribeSelector(
        store,
        (s) => s.revisionDisplay,
        (display) => {
            if (display) void showRevisionDisplay(display);
        },
    );
    const chosenRevisionDisplay = store.getState().revisionDisplay;
    if (chosenRevisionDisplay) void client.setRevisionDisplay(chosenRevisionDisplay);
    // The fit every document opens with: the worker fits by it at open, before
    // the first frame, and the open below adopts the same into the state.
    const unsubDefaultFit = subscribeSelector(
        store,
        (s) => s.defaultFit,
        (fit) => client.setDefaultFit(fit),
    );
    client.setDefaultFit(store.getState().defaultFit);
    // The explicit zoom it opens at without a fit, fixed at create.
    client.setDefaultZoom(store.getState().defaultZoom);
    // The screen density 100% is measured against — the host's calibration.
    const unsubDpi = subscribeSelector(
        store,
        (s) => s.dpi,
        (dpi) => client.setDpi(dpi),
    );
    client.setDpi(store.getState().dpi);

    // The plane the worker was last asked to show, as the store last told of
    // `currentPlane`; the plane the last painted frame showed (`-1` before the
    // open document's first); and the `goToPlane` calls waiting for a frame to
    // show theirs. A wait settles once that frame paints, or once the view has
    // moved on without it: another plane chosen, or the document gone.
    let requestedPlane = 0;
    let paintedPlane = -1;
    const planeWaiters = new Map<() => void, number>();
    function settlePlaneWaiters(): void {
        for (const [settle, plane] of planeWaiters) {
            if (requestedPlane !== plane || paintedPlane === plane) settle();
        }
    }

    // A sheet-tab click flips `currentPlane` in the store; tell the worker to
    // switch the active plane and adopt the new sheet's layout. Keyed on the
    // value, so the initial subscribe (and a no-op re-pick) doesn't fire.
    const unsubPlane = subscribeSelector(
        store,
        (s) => s.currentPlane,
        (plane) => {
            requestedPlane = plane;
            if (store.getState().status === "ready") void switchPlane(plane);
            settlePlaneWaiters();
        },
    );
    const unsubPaintedPlane = client.onPageViews((frame) => {
        if (store.getState().status !== "ready") return;
        paintedPlane = frame.plane;
        settlePlaneWaiters();
    });
    // The columns the table of a schedule's view can show, read once the view
    // has painted: that loads the projects, whose custom fields are among them.
    const unsubProjectColumns = client.onPageViews((frame) => {
        const { status, docGeneration, currentPlane, projectColumns } = store.getState();
        const view = projectViewOf(store.getState());
        if (status !== "ready" || view === null || !hasTable(view)) return;
        if (projectColumns.length > 0 || frame.plane !== currentPlane) return;
        void client.project.columns(view).then((columns) => {
            const state = store.getState();
            if (state.docGeneration !== docGeneration || projectViewOf(state) !== view) return;
            store.dispatch({ type: "SET_PROJECT_COLUMNS", columns });
        });
    });
    const unsubPlaneStatus = subscribeSelector(
        store,
        (s) => s.status,
        (status) => {
            if (status === "ready") return;
            paintedPlane = -1;
            for (const settle of planeWaiters.keys()) settle();
        },
    );

    /** Settles once a frame shows `plane`, or the view has moved on without it. */
    async function planePainted(plane: number): Promise<void> {
        if (requestedPlane !== plane || paintedPlane === plane) return;
        await new Promise<void>((resolve) => {
            const settle = (): void => {
                planeWaiters.delete(settle);
                resolve();
            };
            planeWaiters.set(settle, plane);
        });
    }

    async function goToPlane(plane: number): Promise<void> {
        store.dispatch({ type: "SET_CURRENT_PLANE", plane });
        // The store tells its subscribers in a microtask: by the end of it the
        // switch is asked for, or a later choice made in the same task has
        // superseded it.
        await Promise.resolve();
        await planePainted(plane);
    }

    async function goToSheet(sheet: number): Promise<void> {
        await goToPlane(planeOfSheet(store.getState(), sheet));
        // A sheet that loads only now moves to its paper where its file left it
        // there.
        const state = store.getState();
        if (currentSheetOf(state) === sheet) await planePainted(state.currentPlane);
    }

    async function setPresentationView(view: PresentationView): Promise<void> {
        store.dispatch({ type: "SET_PRESENTATION_VIEW", view });
        const plane = planeOfView(store.getState().planeKinds, view);
        if (plane >= 0) await goToPlane(plane);
    }

    async function setWordprocessingView(view: WordprocessingView): Promise<void> {
        store.dispatch({ type: "SET_WORDPROCESSING_VIEW", view });
        const plane = planeOfWordprocessingView(store.getState(), view);
        if (plane >= 0) await goToPlane(plane);
    }

    async function setProjectView(view: ProjectView): Promise<void> {
        await showProject(view, projectLayoutOf(store.getState()) ?? "normal");
    }

    async function setProjectLayout(layout: ProjectLayout): Promise<void> {
        await showProject(projectViewOf(store.getState()) ?? "task", layout);
    }

    /** Show a schedule's `view` laid out as `layout`. */
    async function showProject(view: ProjectView, layout: ProjectLayout): Promise<void> {
        await goToPlane(planeOfProjectView(view, layout));
        await countProjectPaper();
    }

    /** Count the sheets of paper a schedule shows, where it shows them, as
     *  they were just laid out: for the page call that comes next. */
    async function countProjectPaper(): Promise<void> {
        if (projectLayoutOf(store.getState()) !== "pageLayout") return;
        const layout = await client.updateLayout(0);
        store.dispatch({
            type: "DOC_RELAYOUT",
            pageCount: layout.pageCount ?? null,
            firstUncomposedPage: layout.firstUncomposedPage,
            scrollSize: layout.scrollSize,
        });
    }

    async function setSheetView(view: SheetView): Promise<void> {
        // What's typed into a cell is saved before the sheet's view starts
        // over, as before another sheet shows. Refused, the entry stays open,
        // and the sheet in its view.
        if (store.getState().activeCell?.entry != null && !(await saveCellEntry(false, null))) return;
        await goToPlane(planeOfSheetView(store.getState(), view));
    }

    // Performance counter: the toggle both enables the worker's counter and
    // shows the on-screen HUD; the HUD updates from the worker's perf stream.
    const perfHud = createPerfHud();
    viewportSlot.appendChild(perfHud.el);
    const unsubPerf = client.onPerformance((summary) => perfHud.update(summary));
    const unsubPerfToggle = subscribeSelector(
        store,
        (s) => s.developerOptions.performanceCounter,
        (on) => {
            client.setPerf(on);
            if (on) perfHud.show();
            else perfHud.hide();
        },
    );

    const effects = createEffects(store);

    // --- theme -----------------------------------------------------------
    // A hidden probe for reading resolved role colors back to the engine.
    // `getComputedStyle` does NOT substitute var() inside a *custom property*
    // (a component token is a var() of a role, like --udoc-canvas-background),
    // but it DOES resolve a real property — so we set the probe's `color` to the
    // token expression and read its computed `color`. See
    // docs/design/ui-color-system.md (Engine read-back).
    const colorProbe = document.createElement("div");
    colorProbe.setAttribute("aria-hidden", "true");
    colorProbe.style.cssText = "position:absolute;width:0;height:0;visibility:hidden;pointer-events:none";
    // Without it, forced colors returns the text's color for any that isn't a system color.
    colorProbe.style.setProperty("forced-color-adjust", "none");
    layout.appendChild(colorProbe);
    /** Resolve a color expression (e.g. `var(--udoc-canvas-background)`) to RGB. */
    function resolveColor(expr: string): RgbColor | null {
        colorProbe.style.color = expr;
        return cssColorToRgb(getComputedStyle(colorProbe).color);
    }

    /** Resolve a background to a `#rrggbb` hex: null where a host set one that isn't
     *  a color, can't be read, or shows what is behind it. Read as a background, as
     *  that comes back transparent for what isn't a color. */
    function resolveOpaque(expr: string): string | null {
        colorProbe.style.backgroundColor = expr;
        const value = getComputedStyle(colorProbe).backgroundColor;
        const translucent = value.startsWith("rgba") || value.includes("/");
        const color = translucent ? null : cssColorToRgb(value);
        return color && rgbToHex(color.r, color.g, color.b);
    }

    function applyThemeClass(isDark: boolean): void {
        const wasDark = layout.classList.contains("udoc-ui-dark");
        layout.classList.toggle("udoc-ui-dark", isDark);
        // Pin color-scheme in lock-step with the class so native form controls /
        // scrollbars match the theme and a host's `light-dark()` overrides resolve.
        layout.style.colorScheme = isDark ? "dark" : "light";
        syncBackdrop(isDark);
        syncPageBorder();
        syncGuideColors();
        syncBackgrounds();
        const viewer = extensionShown?.viewer;
        if (viewer && isDark !== wasDark) {
            try {
                viewer.setTheme(isDark ? "dark" : "light");
            } catch (error) {
                console.error("udoc: an extension document's setTheme failed", error);
            }
        }
    }
    // Push the canvas background (the Rust-painted gaps around the pages) to the
    // engine so it matches the theme, resolved through the probe (see above)
    // since it is a var() the chrome can't be read raw.
    function syncBackdrop(isDark: boolean): void {
        // The main editing area, on its own --udoc-canvas-background token
        // (defaults to `surface`, the ladder's canvas rung). White pages float on
        // it; the chrome frames it a rung higher, popups rise from there.
        const color = resolveColor("var(--udoc-canvas-background)");
        if (!color) return;
        // A word document shown pageless lays no page under its text: the pane
        // is its page, white like the pages it shows otherwise.
        client.setBackdrop(showsPageless(store.getState()) ? { r: 255, g: 255, b: 255 } : color);
        // A deck's notes stand on the same ground, under the slides and in
        // the presenter view.
        notesPane.setBackdrop(color, isDark);
        slideShow.setBackdrop(color, isDark);
        // A schedule's Gantt, beside its table.
        ganttPane.setBackdrop(color);
    }
    const unsubPagelessBackdrop = subscribeSelector(store, showsPageless, () =>
        syncBackdrop(resolveIsDark(store.getState().theme)),
    );
    // A word document shown pageless flows its body to the pane's width at the
    // zoom, less the scrollbar's strip so a bar showing never turns a line;
    // sent again as the pane or the zoom changes it. The engine shows a page
    // whose width the host sets at 100% under a fit, with no content padding,
    // so the zoom is that or the explicit one — known before the engine
    // reports it, so the first width sent is the one that shows.
    const unsubPageWidth = subscribeSelector(
        store,
        (s) =>
            showsPageless(s) && s.viewportWidth > SCROLLBAR_THICKNESS_PX
                ? (s.viewportWidth - SCROLLBAR_THICKNESS_PX) /
                  ((s.fit.mode === "none" ? s.zoom : 1) * cssPxPerPt(viewDpi(s)))
                : null,
        (width) => {
            if (width !== null) client.setPageWidth(width);
        },
    );
    // Push the page-border color (the Rust-painted 1px frame around each page) to
    // the engine so it tracks the theme. Outline-variant — the soft outline —
    // reads as a page edge against the canvas background without competing with
    // page content, matching the guide grid marks. Where the pages touch (the
    // View tab's Gapless on) there is no edge to mark, only a line ruled
    // between pages, so none is drawn; nor around a word document shown
    // pageless, whose pane is its page.
    function syncPageBorder(): void {
        if (unbordered(store.getState())) {
            client.setPageBorder(null);
            return;
        }
        const color = resolveColor("var(--udoc-color-outline-variant)");
        if (color) client.setPageBorder(color);
    }
    /** Whether the pages touch: no gap on either axis. */
    function pagesTouch(s: UIState): boolean {
        const { gap } = spacingFor(s);
        return gap.horizontal === 0 && gap.vertical === 0;
    }
    /** Whether the pages show no edge: touching, or one pageless page. */
    function unbordered(s: UIState): boolean {
        return pagesTouch(s) || showsPageless(s);
    }
    const unsubPageBorder = subscribeSelector(store, unbordered, () => syncPageBorder());
    // Recolor the host-rendered guide bands (the ruler / spreadsheet headers) to
    // the theme: resolve the colors the bands map onto through the probe and
    // hand them to the band renderer (drawn on the main thread now, not by the
    // engine). All must parse before applying (a partial palette would mix
    // themed and default colors).
    function syncGuideColors(): void {
        // The guide's own fill token. Mirrored by the band's CSS background — the
        // fallback until a strip's content lands.
        const band = resolveColor("var(--udoc-canvas-guide-background)");
        // Every structural mark the band draws — ticks, separators, framing edges —
        // is the soft outline-variant `grid`.
        const text = resolveColor("var(--udoc-color-on-surface-variant)");
        // The selected row / column: the selected overlay, composited opaque over
        // the band, since the renderer paints solid colors.
        const highlight = resolveColor(
            "color-mix(in srgb, var(--udoc-color-primary) var(--udoc-state-selected-opacity), var(--udoc-canvas-guide-background))",
        );
        const grid = resolveColor("var(--udoc-color-outline-variant)");
        // The ruler's active span and a text frame's margins: two rungs either
        // side of the band's on the surface ladder, lighter and darker in both
        // themes.
        const range = resolveColor("var(--udoc-color-surface-container-highest)");
        const margin = resolveColor("var(--udoc-color-surface)");
        if (band && text && highlight && grid && range && margin) {
            canvas.setGuideColors({ band, text, highlight, grid, range, margin });
            ganttPane.setGuideColors({ band, text, highlight, grid, range, margin });
        }
    }
    // A document's bookmarks and sheet tabs show in its own colors, which have to
    // read on the panel and the status bar: hand both theirs.
    function syncBackgrounds(): void {
        leftPanel.setBackground(resolveOpaque("var(--udoc-panel-background)"));
        sheetTabs.setBackground(resolveOpaque("var(--udoc-status-bar-background)"));
    }
    const syncTheme = (): void => applyThemeClass(resolveIsDark(store.getState().theme));
    syncTheme();
    const unsubSystemTheme = onSystemThemeChange(syncTheme);

    // --- react to UI state changes (panel-open class, theme) -------------
    const unsubChrome = store.subscribeRender((prev, next) => {
        if ((prev.activePanel === null) !== (next.activePanel === null)) {
            layout.classList.toggle("udoc-panel-open", next.activePanel !== null);
        }
        if (prev.theme !== next.theme) {
            applyThemeClass(resolveIsDark(next.theme));
        }
        if (next.panelTransitionsDisabled && !prev.panelTransitionsDisabled) {
            requestAnimationFrame(() => store.dispatch({ type: "ENABLE_PANEL_TRANSITIONS" }));
        }
    });

    // --- the focus as a side panel opens and closes -----------------------
    // Closed with the focus in it, a panel gives that back to what opened it, or to the
    // document. In the action's own turn, before the panel takes down what it shows.
    let panelOpener: HTMLElement | null = null;
    const inPanel = (el: Element | null): boolean => leftPanelSlot.contains(el) || rightPanelSlot.contains(el);
    const unsubPanelFocus = store.subscribeAction((_action, prev, next) => {
        if (prev.activePanel === next.activePanel) return;
        const holder = focusAfterMenus();
        if (next.activePanel !== null) {
            if (!inPanel(holder)) panelOpener = holder;
            return;
        }
        if (!inPanel(holder)) return;
        panelOpener?.focus({ preventScroll: true });
        // Gone since, or never there.
        if (inPanel(document.activeElement)) focusDocument();
    });

    // --- keyboard shortcuts (scoped to the root) -------------------------
    // A real text field (the search box, a numeric toolbar field), where a key
    // edits that field's own text rather than the document. Our hidden
    // clipboard/keyboard sink is NOT such a field: in object mode it lets keys
    // bubble here, and in text mode it handles them itself and stops
    // propagation, so we never see them.
    const isTypingTarget = (e: KeyboardEvent): boolean => {
        const target = e.target as HTMLElement | null;
        return (
            target != null &&
            !target.classList.contains("udoc-ui__text-input") &&
            (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable === true)
        );
    };

    /** Take the keyboard to the next region that has something to focus, or for -1 the one
     *  before: F6, as in Office. */
    function stepRegion(step: 1 | -1): void {
        const focusFirst = (region: HTMLElement) => (): boolean => {
            const stops = tabStops(region);
            // A panel's resize handle last.
            const first = stops.find((stop) => stop.getAttribute("role") !== "separator") ?? stops[0];
            first?.focus();
            return first !== undefined;
        };
        const regions: readonly (readonly [HTMLElement, () => boolean])[] = [
            [toolbarSlot, focusFirst(toolbarSlot)],
            [ribbonSlot, focusFirst(ribbonSlot)],
            [leftPanelSlot, focusFirst(leftPanelSlot)],
            [viewportSlot, () => (focusDocument(), true)],
            [floatingToolbar.el, focusFirst(floatingToolbar.el)],
            // What the panel shows, before its Close button.
            [rightPanelSlot, () => focusFirst(rightPanel.content)() || focusFirst(rightPanelSlot)()],
            [statusBar.el, focusFirst(statusBar.el)],
        ];
        // The last, as the floating toolbar is in the document's.
        const from = regions.map(([region]) => region.contains(document.activeElement)).lastIndexOf(true);
        const count = regions.length;
        let at = from < 0 && step < 0 ? 0 : from;
        for (let tried = 0; tried < count; tried++) {
            at = (at + step + count) % count;
            if (regions[at]![1]()) return;
        }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
        // Elsewhere the browser asks for the menu itself.
        if (MAC && isMenuKey(e) && askForMenu(e.target as Element)) {
            e.preventDefault();
            return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key === "f") {
            e.preventDefault();
            if (store.getState().activePanel !== "search") store.dispatch({ type: "TOGGLE_PANEL", panel: "search" });
        }
        if ((e.ctrlKey || e.metaKey) && (e.key === "=" || e.key === "+") && !e.shiftKey) {
            e.preventDefault();
            store.dispatch({ type: "ZOOM_IN" });
        }
        if ((e.ctrlKey || e.metaKey) && e.key === "-" && !e.shiftKey) {
            e.preventDefault();
            store.dispatch({ type: "ZOOM_OUT" });
        }
        if ((e.ctrlKey || e.metaKey) && e.key === "0" && !e.shiftKey) {
            e.preventDefault();
            store.dispatch({ type: "SET_ZOOM", zoom: 1 });
        }
        // Undo / redo. Shift+Z and Ctrl+Y are both redo (mac and Windows
        // conventions). Over a real text field we stand aside and let the
        // browser undo that field's own text; everywhere else we take the key
        // even when the stack is empty, so it can't fall through to the native
        // textarea undo on our hidden sink (which would edit the scratch value).
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !isTypingTarget(e)) {
            e.preventDefault();
            requestHistory(e.shiftKey ? "redo" : "undo");
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !e.shiftKey && !isTypingTarget(e)) {
            e.preventDefault();
            requestHistory("redo");
        }
        // Word's Ctrl+Shift+8 shows or hides a word document's or a deck's
        // formatting marks, as the View tab's toggle does. Matched by the key's
        // place, as Shift makes it `*` on a US layout and something else
        // elsewhere.
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === "Digit8") {
            const state = store.getState();
            if (marksShownIn(state.docType)) {
                e.preventDefault();
                store.dispatch({ type: "SET_SHOW_FORMATTING_MARKS", visible: !state.showFormattingMarks });
            }
        }
        // The extension's own keys — one it takes, preventing its default, is
        // its alone.
        extension?.keydown(e);
        if (e.defaultPrevented) return;
        if (canvas.scrollKey(e)) {
            e.preventDefault();
            return;
        }
        // Copy, cut and paste ride native clipboard events on the hidden sink,
        // not a shortcut here — but the browser fires them at whatever holds
        // the focus. Where that is the shell's own, not a real field — the
        // thumbnails, whose arrow keys select pages — the sink takes the focus
        // for the event that follows this key, then hands it back. Taken
        // outright: the sink's own reclaim stands aside for the thumbnails'
        // list, which is the point of it everywhere but here.
        const sink = canvas.clipboardSink;
        if (
            (e.ctrlKey || e.metaKey) &&
            !e.shiftKey &&
            !e.altKey &&
            ["c", "x", "v"].includes(e.key.toLowerCase()) &&
            e.target !== sink &&
            !isTypingTarget(e)
        ) {
            const holder = document.activeElement;
            sink.focus({ preventScroll: true });
            if (holder instanceof HTMLElement && holder !== sink)
                setTimeout(() => {
                    if (document.activeElement === sink) holder.focus({ preventScroll: true });
                });
        }
        // Delete / Backspace removes the selected objects — but only in edit
        // mode, bar annotations, which edit in view mode too where their
        // capabilities allow (a session not entitled to annotate has none),
        // and never while typing in a real field, where the key edits text.
        if (e.key === "Delete" || e.key === "Backspace") {
            const state = store.getState();
            const deletes = annotationsSelected()
                ? allowsEdit(state.selectionCaps, "annotation.deleteAnnotations")
                : state.mode !== VIEW_MODE;
            if (!isTypingTarget(e) && deletes) {
                e.preventDefault();
                void deleteSelection();
            }
        }
        if (e.key === "Escape") {
            const state = store.getState();
            if (state.pointerMode.kind !== "select") {
                e.preventDefault();
                store.dispatch({ type: "SET_POINTER_MODE", pointer: { kind: "select" } });
            } else if (state.activePanel !== null) {
                e.preventDefault();
                store.dispatch({ type: "CLOSE_PANEL" });
            }
        }
        if (e.key === "F6") {
            e.preventDefault();
            stepRegion(e.shiftKey ? -1 : 1);
        }
    };
    layout.addEventListener("keydown", handleKeyDown);

    const handleOverlayClick = () => store.dispatch({ type: "CLOSE_PANEL" });
    panelOverlay.addEventListener("click", handleOverlayClick);

    // --- background work -------------------------------------------------
    //
    // Pages compose lazily, so an open, an edit or a sheet switch only lays out
    // the visible window. The worker composes the rest ahead on its own, as it
    // renders the thumbnails and loads a workbook's other sheets: in the
    // background, whenever the reader leaves it a quiet moment. The shell tells
    // it when the reader touches the shell — captured at the root, so a handler
    // that stops propagation can't hide an input from it — and adopts the
    // layout compose-ahead grows, the page count and content extent (and the
    // scrollbar).
    const noteInput = (): void => client.noteActivity();
    for (const type of ACTIVITY_INPUTS) layout.addEventListener(type, noteInput, { capture: true, passive: true });
    const unsubComposed = client.onComposed((grown) => {
        // A step the worker took before the document closed, or before another
        // one opened, lands on none.
        if (store.getState().status !== "ready") return;
        store.dispatch({
            type: "DOC_RELAYOUT",
            pageCount: grown.pageCount ?? null,
            firstUncomposedPage: grown.firstUncomposedPage,
            scrollSize: grown.scrollSize,
        });
    });

    /** Bumped by every {@link openSource}, so a read an open has been replaced by stops reporting. */
    let sourceGeneration = 0;
    /** The open in flight, aborted once another document opens or this one closes. */
    let openInFlight: AbortController | null = null;

    function openSource(source: OpenSource, options: OpenOptions = {}): Promise<void> {
        const { format, filename, delimiter, password, pageSubset } = options;
        const generation = ++sourceGeneration;
        const name = filename ?? sourceName(source);
        // Read once, whoever reads first: an extension document's `canOpen`
        // looking at its first bytes, or the engine reading it whole.
        const reader = sourceReader(source, (loaded, total) => {
            if (generation !== sourceGeneration) return;
            store.dispatch({ type: "SET_LOAD_PROGRESS", progress: { loaded, total } });
        });
        return openDocument(
            async (signal) => {
                const request: ExtensionDocumentOpenRequest = {
                    source,
                    options,
                    url:
                        typeof source === "string" || source instanceof URL
                            ? new URL(source, location.href).href
                            : undefined,
                    name,
                    head: () => reader.head(),
                };
                let chosen: ExtensionDocument | null;
                try {
                    chosen = await extensionDocuments.choose(request);
                } catch (error) {
                    // A `canOpen` failing fails the open — unless another
                    // document was opened, or this one closed, meanwhile.
                    if (signal.aborted) return null;
                    throw error;
                }
                // Another document was opened, or this one closed, while it asked.
                if (signal.aborted) return null;
                if (chosen) {
                    // It loads the source its own way.
                    reader.cancel();
                    if (pageSubset !== undefined) {
                        throw new UDocError(
                            "unsupported",
                            `open: a "${chosen.docType}" document shows every page, so it takes no pageSubset`,
                        );
                    }
                    if (headless) {
                        throw new UDocError(
                            "unsupported",
                            `a "${chosen.docType}" document shows in the document area, which a headless UI doesn't have`,
                        );
                    }
                    const opened = await openExtensionDocument(chosen, request, signal);
                    return opened && { extension: opened };
                }
                if (format !== undefined && !isFileFormat(format)) {
                    throw new UDocError(
                        "unsupported",
                        `neither an extension document nor the engine opens "${format}"`,
                    );
                }
                const bytes = await reader.all();
                // The engine has it from here: the overlay's bar runs on.
                if (generation === sourceGeneration) store.dispatch({ type: "SET_LOAD_PROGRESS", progress: null });
                const opening = format ?? signaturelessFormat(name);
                const split = delimiter ?? (opening === "csv" ? await csvDelimiter(bytes, generation) : undefined);
                // Another document was opened, or this one closed, while it asked.
                if (split === null) return null;
                const layout = await client.open(bytes, opening, split);
                // The host's password first, unasked: the dialog asks only
                // when it doesn't open the document.
                return layout.needsPassword && password !== undefined ? client.authenticate(password) : layout;
            },
            { filename: name, ...(pageSubset !== undefined ? { pageSubset } : {}) },
        );
    }

    /**
     * The delimiter the CSV `bytes`, opened by the `generation`th
     * {@link openSource}, are split by when the host names none: the
     * engine's guess when it is certain or there's no reader to ask, else the
     * one the reader picks in the dialog. Null when another document was
     * opened, or this one closed, before it was picked.
     */
    async function csvDelimiter(bytes: Uint8Array, generation: number): Promise<string | null> {
        const guess = await client.guessCsvDelimiter(bytes);
        if (generation !== sourceGeneration) return null;
        return guess.certain || headless ? guess.delimiter : delimiterModal.ask(bytes, guess.delimiter);
    }

    /** The package resource the open document was opened from with `openRemote`, absolute; `undefined` for any other. */
    let remotePackage: string | undefined;
    /** The id of the local collaboration service the open document was opened from with `openLocal`; `undefined` for any other. */
    let localService: string | undefined;
    /** Whether the open document is one checkpoint's package, which can't be edited or joined. */
    let openedCheckpoint = false;
    /** The name of the file the open document was opened from, as `openSource` was given it or found it; `undefined` for none. */
    let sourceFilename: string | undefined;

    function openRemote(url: string): Promise<void> {
        const packageUrl = new URL(url, location.href).href;
        return openDocument(() => client.openRemote(url), { packageUrl, checkpoint: isCheckpointPackage(packageUrl) });
    }

    function openLocal(id: string): Promise<void> {
        return openDocument(
            async () => {
                const { package: bytes, log, opaqueParts } = await localCollaborationService(id).document();
                const opened = await client.open(bytes);
                // The content of every opaque part the log names — an inserted
                // picture's image — is held first: nothing but the service has it.
                if (opaqueParts.byteLength > 0) await client.mergeOpaqueParts(opaqueParts);
                // Every edit the service holds was made over the package just
                // opened, so its log is merged, as a collaborator's edits are. The
                // doc type and source format ride only the open's reply.
                return { ...opened, ...(await client.merge(log)) };
            },
            { localService: id },
        );
    }

    /**
     * Open a document with `open`, and bring the UI up on it — from
     * `from.packageUrl`, a server's package resource, when it is opened
     * remotely, or from the local collaboration service `from.localService`,
     * and named `from.filename` when its file's name is known;
     * read-only when `from.checkpoint` says that package is one checkpoint's.
     * `open` gives null when it was given up, the reader asked something and
     * another document opened, or this one closed, before they answered.
     */
    async function openDocument(
        open: (signal: AbortSignal) => Promise<DocumentLayout | { extension: ExtensionOpened } | null>,
        from: {
            packageUrl?: string | undefined;
            localService?: string;
            filename?: string | undefined;
            checkpoint?: boolean;
            pageSubset?: readonly number[];
        } = {},
    ): Promise<void> {
        // What was opening gives way to this.
        openInFlight?.abort();
        const abort = new AbortController();
        openInFlight = abort;
        void leaveCollaboration(); // it was the previous document's
        passwordModal.dismiss(); // so was a password it asked for
        delimiterModal.dismiss(); // and a delimiter
        signaturesModal.dismiss(); // and whether its signatures may go
        remotePackage = undefined; // and so was the server it came from
        localService = undefined; // or the local service
        openedCheckpoint = from.checkpoint === true;
        sourceFilename = undefined; // and its file's name
        formWidgets = new Map(); // and so was its form
        formAlternateNames = new Map();
        filling = null;
        canvas.setOverlay("udoc:form-field", formFieldSource, { aboveSelection: true });
        resetMedia(); // and the media it played
        closeExtensionDocument(); // and the extension document it was
        store.dispatch({ type: "OPEN_START" });
        try {
            // The session first, before any bytes are read: a refusal comes
            // before a download, and the loading overlay knows whether the
            // license lets it hide. An extension document's too: it is
            // licensed as an engine document is, and its session opens nothing.
            await client.start();
            const opened = await open(abort.signal);
            if (opened && "extension" in opened) {
                store.dispatch({
                    type: "OPEN_EXTENSION_SUCCESS",
                    ...opened.extension,
                    features: client.entitlements?.features ?? [],
                });
                sourceFilename = from.filename;
                return;
            }
            const unlocked = opened && (await unlock(opened));
            // Another document was opened, or this one closed, while it asked.
            if (!unlocked) return;
            // The pages the host lets show, set before anything paints: the
            // worker holds the first paint for the spacing applied below.
            let layout = unlocked;
            let pageSubset: number[] | null = null;
            if (from.pageSubset !== undefined) {
                pageSubset = pageSubsetOf("open", from.pageSubset, unlocked.pageCount ?? null);
                layout = { ...unlocked, ...(await client.setPageSubset(pageSubset)) };
            }
            // The paper the reader's printer likely holds.
            const paper = paperOf(canonicalLocale(navigator.language));
            void applyPrintSetup({ ...initialState.printSetup, paper });
            store.dispatch({
                type: "OPEN_SUCCESS",
                pageCount: layout.pageCount ?? null,
                firstUncomposedPage: layout.firstUncomposedPage,
                scrollSize: layout.scrollSize,
                pageSubset,
                // Every feature is an edit, which a checkpoint takes none of: the
                // mode gives way to view, and the tools that edit aren't offered.
                features: from.checkpoint ? [] : (client.entitlements?.features ?? []),
                ...(layout.docType !== undefined ? { docType: layout.docType } : {}),
                ...(layout.sourceFormat !== undefined ? { sourceFormat: layout.sourceFormat } : {}),
                ...(layout.firstSlideNumber !== undefined ? { firstSlideNumber: layout.firstSlideNumber } : {}),
            });
            remotePackage = from.packageUrl;
            localService = from.localService;
            sourceFilename = from.filename;
            // Pull the plane roster (the sheet tabs) — the session has
            // reconciled by the time `open` resolved, so the count is settled.
            // Asked before the first paint, which the worker answers it ahead
            // of; awaited last, so the document opens with its sheets known.
            const planesRead = client.planeInfo().then((planes) => {
                const before = store.getState().currentPlane;
                store.dispatch({
                    type: "SET_PLANES",
                    count: planes.count,
                    current: planes.current,
                    names: planes.names,
                    colors: planes.colors,
                    chartsheets: planes.chartsheets,
                    visibility: planes.visibility,
                    kinds: planes.kinds,
                    sheetPlanes: planes.sheetPlanes,
                });
                // A view chosen can be the plane the store already stands on,
                // where the document opened on another — a text file, its pages
                // chosen — so no change of it tells the worker.
                const shown = store.getState().currentPlane;
                if (shown === before && shown !== planes.current) void switchPlane(shown);
            });
            // Whether it has layers, which the View tab's Layers shows for; and
            // the panel a PDF asks to open with — async, off the critical path.
            if (layout.docType === "portable") {
                const layersRead = readLayers();
                void openPanelIfAsked(layersRead);
            }
            // What its tracked changes show, which the Review tab marks.
            if (layout.docType === "wordprocessing") void readRevisionDisplay();
            // Which widgets a press fills a form field in through — async, off
            // the critical path.
            if (layout.docType === "portable") void refreshFormWidgets();
            // A document opens with no slide left by a link jump, and none its
            // Slide Master view was entered from.
            slideLeftByLink = null;
            slideBeforeMasters = 0;
            // Adopt the fit the document opened with — the host's, else the doc
            // type's default. The worker already applied it at open (for the
            // first paint), so don't re-send it here (`reframe: false`) —
            // re-sending re-centers on whatever `current_page` the engine has
            // derived, which in a narrow pane is the *second* page (nearest the
            // tall viewport's center at scroll 0), pushing a fresh document off
            // the top. Just record the fit so the zoom UI matches.
            const fit = store.getState().defaultFit ?? defaultFitForDocType(layout.docType);
            store.dispatch({ type: "SET_FIT", fit, reframe: false });
            // Now that the doc type is known, apply the chrome
            // for it explicitly. The worker deliberately doesn't paint the
            // opening frame, so this `setSpacing` is what drives the first paint
            // — at the doc-type-correct padding, with no read→edit flash. Called
            // directly (not just via the docType subscription) so a reopen of
            // the same doc type still triggers it.
            //
            // Reserve the guide bands (a spreadsheet's headers, a paged doc's
            // ruler) for the doc type *first*, so the inset viewport reaches the
            // worker before the paint below — otherwise the opening frame paints
            // full-size and reflows a beat later when the bands land (a flash).
            canvas.reserveGuides();
            applySpacing();
            await planesRead;
        } catch (err) {
            passwordModal.dismiss();
            delimiterModal.dismiss();
            const error = UDocError.from(err);
            // A refusal to start a session draws the notice, by its code; every
            // other failure is an ordinary one and gets the message alone.
            store.dispatch({
                type: "OPEN_FAILURE",
                error: error.message,
                ...(isRefusal(error.code) ? { refusal: error.code } : {}),
            });
            throw error;
        }
    }

    /**
     * The layout of the document just opened once it can be read: `layout`
     * itself when it needs no password, else the one it opens with when the
     * reader gives a password the engine takes — asked for again as often as
     * one is refused. Null when another document is opened, or this one
     * closed, while it asks; the dialog is theirs then. Headless there's no
     * reader to ask, so it rejects: the host's password was the only one.
     */
    async function unlock(layout: DocumentLayout): Promise<DocumentLayout | null> {
        if (headless && layout.needsPassword) {
            throw new UDocError(
                "passwordRequired",
                "this document is protected, and a headless UI has no one to ask: pass the password it opens with to `open` as `password`",
            );
        }
        for (let refused = false; layout.needsPassword; refused = true) {
            const password = await passwordModal.ask(refused);
            if (password === null) return null;
            layout = await client.authenticate(password);
        }
        passwordModal.dismiss();
        return layout;
    }

    /**
     * Open `chosen` on `request`, into a `<div>` of its own laid over the
     * canvas, resolving with what opened; null when another document opens,
     * or this one closes, first. A rejection takes the `<div>` down.
     */
    async function openExtensionDocument(
        chosen: ExtensionDocument,
        request: ExtensionDocumentOpenRequest,
        signal: AbortSignal,
    ): Promise<ExtensionOpened | null> {
        const container = document.createElement("div");
        container.className = "udoc-ui__extension-document";
        viewportSlot.appendChild(container);
        layout.classList.add("udoc-extension-document-open");
        const shown: { container: HTMLDivElement; viewer: ExtensionDocumentViewer | null } = {
            container,
            viewer: null,
        };
        extensionShown = shown;
        const host: ExtensionDocumentHost = {
            theme: resolveIsDark(store.getState().theme) ? "dark" : "light",
            locale: i18n.locale,
            signal,
            progress: (loaded, total) => {
                if (!signal.aborted) store.dispatch({ type: "SET_LOAD_PROGRESS", progress: { loaded, total } });
            },
        };
        // A framed page's link is in the chrome's words, a host's `translations`
        // included, which a host's own document has no use for.
        lendChromeWords(host, i18n);
        let viewer: ExtensionDocumentViewer;
        try {
            viewer = await chosen.open(container, request, host);
        } catch (error) {
            if (extensionShown === shown) closeExtensionDocument();
            if (signal.aborted) return null;
            throw error;
        }
        // Another document opened, or this one closed, while it opened: its
        // `<div>` went then, and its viewer goes now.
        if (extensionShown !== shown) {
            closeViewer(viewer);
            return null;
        }
        shown.viewer = viewer;
        return { docType: chosen.docType, sourceFormat: viewer.sourceFormat };
    }

    /** Close the extension document shown, if one is, and take its `<div>` down. */
    function closeExtensionDocument(): void {
        const shown = extensionShown;
        if (!shown) return;
        extensionShown = null;
        layout.classList.remove("udoc-extension-document-open");
        if (shown.viewer) closeViewer(shown.viewer);
        shown.container.remove();
    }

    /** Close `viewer`, reporting a failure rather than throwing it: what opens next goes on. */
    function closeViewer(viewer: ExtensionDocumentViewer): void {
        try {
            viewer.close();
        } catch (error) {
            console.error("udoc: closing an extension document failed", error);
        }
    }

    /**
     * Open the panel the PDF asks to be shown with, by its `/PageMode`: its
     * outline, its thumbnails, its layers — once `layersRead` says it has some —
     * or its attachments. Not when the host gave its own `activePanel`, which
     * holds for every document; opened as `openPanel` opens one, so not a panel
     * the host hid, or whose side it hid; nor when another document was opened
     * meanwhile.
     */
    async function openPanelIfAsked(layersRead: Promise<void>): Promise<void> {
        if (shellOptions.activePanel !== undefined) return;
        const generation = store.getState().docGeneration;
        const mode = await client.portable.pageMode();
        const panel = mode === null ? undefined : PAGE_MODE_PANELS[mode];
        if (panel === undefined) return;
        if (panel === "layers") await layersRead;
        const state = store.getState();
        if (state.docGeneration !== generation) return;
        if (panel === "layers" && !state.hasLayers) return;
        store.dispatch({ type: "OPEN_PANEL", panel });
    }

    /** Read whether the PDF just opened has layers — what the View tab's
     *  Layers shows for — unless another document opened meanwhile. */
    async function readLayers(): Promise<void> {
        const generation = store.getState().docGeneration;
        const properties = await client.portable.optionalContentProperties();
        if (store.getState().docGeneration !== generation) return;
        store.dispatch({ type: "SET_HAS_LAYERS", hasLayers: (properties?.defaultConfig.order ?? []).length > 0 });
    }

    async function readRevisionDisplay(): Promise<void> {
        const generation = store.getState().docGeneration;
        const display = await client.wordprocessing.revisionDisplay();
        if (store.getState().docGeneration !== generation) return;
        store.dispatch({ type: "SET_OPENED_REVISION_DISPLAY", display });
    }

    const editListeners = new Set<() => void>();
    function onEdit(listener: () => void): () => void {
        editListeners.add(listener);
        return () => editListeners.delete(listener);
    }

    // Local selection changes, surfaced for presence sync. The worker flags
    // which selection reports were caused by a local mutation (click-select /
    // clear) — presence merges and edits report false, so a listener that
    // ships presence to a peer can't ping-pong.
    // A workbook's selection as A1 text, each naming its sheet, from the
    // selection properties of the last report — what `selection:changed` and
    // the getters give a host.
    let cellAddresses: { ranges: readonly string[]; activeCell: string | null } = { ranges: [], activeCell: null };
    const selectionEditListeners = new Set<(change: SelectionChange) => void>();
    function onSelectionEdit(listener: (change: SelectionChange) => void): () => void {
        selectionEditListeners.add(listener);
        return () => selectionEditListeners.delete(listener);
    }
    const unsubSelectionEdit = client.onSelection((state) => {
        annotationBoxes = state.local.annotations;
        // Push the engine's capability verdict for the new selection, driving the
        // selection-gated controls (Delete, Arrange). Every report counts — an
        // edit echo (localChanged:false) can change the selection or its z-order
        // (e.g. after a delete or reorder), so don't gate this.
        store.dispatch({
            type: "SET_SELECTION_CAPABILITIES",
            capabilities: openedCheckpoint ? { ...state.capabilities, allowed: [] } : state.capabilities,
        });
        // The whole pages it holds, for the thumbnails to tint — only when they
        // changed, so an object pick doesn't re-run the strip.
        const pages = state.local.pages ?? [];
        const before = store.getState().selectedPages;
        if (pages.length !== before.length || pages.some((page, i) => page !== before[i])) {
            store.dispatch({ type: "SET_SELECTED_PAGES", pages });
        }
        // The sections it holds, for the headers to tint and the section menu.
        const sections = state.slideSections;
        const sectionsBefore = store.getState().selectedSlideSections;
        if (sections.length !== sectionsBefore.length || sections.some((id, i) => id !== sectionsBefore[i])) {
            store.dispatch({ type: "SET_SELECTED_SLIDE_SECTIONS", ids: sections });
        }
        // Read back whether the selected slides are hidden, for Hide Slide's
        // check — every report, since an edit echo is how a hide arrives.
        refreshSelectedSlidesHidden(store.getState().docType === "presentation" ? pages : []);
        // Read back the annotations the selection holds, for the Annotate
        // tab's Format controls — every report, since an edit echo is how a
        // restyle's new values arrive. Only a PDF has annotations to read.
        if (store.getState().docType === "portable") refreshSelectedAnnotations();
        // A schedule's selected row, for the Details panel — only when it
        // changed, so a peer's move doesn't redraw the panel.
        const cells = state.properties && "project" in state.properties ? state.properties.project.cells : [];
        if (JSON.stringify(cells) !== JSON.stringify(store.getState().focusRowCells)) {
            store.dispatch({ type: "SET_FOCUS_ROW_CELLS", cells });
        }
        // A workbook's active cell, for the formula bar and the keys.
        const cell = state.properties && "spreadsheet" in state.properties ? state.properties.spreadsheet : null;
        cellAddresses = { ranges: cell?.ranges ?? [], activeCell: cell?.activeCell ?? null };
        if (state.cellEntries >= entryRequests) entryAsked = undefined;
        store.dispatch({
            type: "SET_ACTIVE_CELL",
            cell:
                cell?.reference != null && cell.input != null
                    ? { reference: cell.reference, input: cell.input, entry: cell.entry ?? null }
                    : null,
        });
        if (store.getState().docType !== "project") followCellBlock(state.local.cells[0]);
        else if (unansweredRowMoves > 0 && state.localChanged) {
            unansweredRowMoves--;
            followCell = true;
            followCellBlock(state.local.focus ?? undefined);
        }
        if (!state.localChanged) return;
        const change: SelectionChange = {
            selection: state.selection,
            ranges: cellAddresses.ranges,
            activeCell: cellAddresses.activeCell,
            dragging: state.dragging,
        };
        for (const listener of selectionEditListeners) listener(change);
    });

    // The open deck's sections, read back after each change of the document and
    // each open — what the thumbnails group the slides under. The latest read
    // wins.
    let slideSectionsGeneration = 0;
    function refreshSlideSections(): void {
        const generation = ++slideSectionsGeneration;
        void client.presentation
            .slideSections()
            .then((sections) => {
                if (generation === slideSectionsGeneration) store.dispatch({ type: "SET_SLIDE_SECTIONS", sections });
            })
            .catch(() => {
                // Worker gone or document closed — the next open reads afresh.
            });
    }
    const unsubSlideSectionsEdited = client.onDocumentChanged(refreshSlideSections);
    const unsubSlideSectionsOpened = subscribeSelector(
        store,
        (s) => (s.status === "ready" ? s.docGeneration : -1),
        (generation) => {
            if (generation >= 0) refreshSlideSections();
        },
    );

    // The latest selected-slides read wins, as the annotations' does below.
    let slidesHiddenGeneration = 0;
    function refreshSelectedSlidesHidden(slides: readonly number[]): void {
        const generation = ++slidesHiddenGeneration;
        const set = (hidden: boolean) => {
            if (generation !== slidesHiddenGeneration) return;
            if (hidden !== store.getState().selectedSlidesHidden) {
                store.dispatch({ type: "SET_SELECTED_SLIDES_HIDDEN", hidden });
            }
        };
        if (slides.length === 0) {
            set(false);
            return;
        }
        void client.presentation
            .slidesShow(slides)
            .then((show) => set(show.every((shown) => !shown)))
            .catch(() => {
                // Worker gone or document closed — nothing is selected any more.
            });
    }

    // Whether a slide show plays anything on the slide shown, read at each
    // open, edit and slide shown — a slide moved, or an animation added, may
    // change it. The latest read wins.
    let currentSlidePlaysGeneration = 0;
    function refreshCurrentSlidePlays(): void {
        const generation = ++currentSlidePlaysGeneration;
        const set = (plays: boolean) => {
            if (generation !== currentSlidePlaysGeneration) return;
            if (plays !== store.getState().currentSlidePlays) {
                store.dispatch({ type: "SET_CURRENT_SLIDE_PLAYS", plays });
            }
        };
        const state = store.getState();
        // The Slide Master view's pages are no slides.
        if (state.status !== "ready" || state.docType !== "presentation" || state.presentationView === "slideMaster") {
            set(false);
            return;
        }
        void client.presentation
            .slidesPlay([state.pageIndex])
            .then(([plays]) => set(plays === true))
            .catch(() => {
                // Worker gone or document closed — no slide shows any more.
            });
    }
    const unsubCurrentSlidePlaysEdited = client.onDocumentChanged(refreshCurrentSlidePlays);
    const unsubCurrentSlidePlaysShown = subscribeSelector(
        store,
        (s) => ({
            ready: s.status === "ready",
            generation: s.docGeneration,
            page: s.pageIndex,
            view: s.presentationView,
        }),
        refreshCurrentSlidePlays,
        { equality: shallowEqual },
    );

    // The latest selected-annotations read wins: a reply a newer selection report
    // has superseded is dropped, so a slow read can't show a stale style.
    let annotationsGeneration = 0;
    function refreshSelectedAnnotations(): void {
        const generation = ++annotationsGeneration;
        void client.portable
            .selectedAnnotations()
            .then((selected) => {
                if (generation !== annotationsGeneration) return;
                store.dispatch({ type: "SET_SELECTED_ANNOTATIONS", selected });
                // A note just placed opens its popup.
                const id = focusPlacedComment ? selectedComment(store.getState())?.annotation.id : undefined;
                if (id !== undefined) store.dispatch({ type: "SET_COMMENT_POPUP", id, open: true });
            })
            .catch(() => {
                // Worker gone or document closed — nothing is selected any more.
            });
    }

    // Undo/redo availability, pushed by the worker after every edit (and on
    // open/merge). Drives the history buttons' enablement.
    const unsubHistory = client.onHistory((state) => {
        store.dispatch({ type: "HISTORY_CHANGED", canUndo: state.canUndo, canRedo: state.canRedo });
    });

    // The remote peers present, pushed by the worker as presence changes. The
    // people button lists them.
    const unsubPeers = client.onPeers((peers) => store.dispatch({ type: "SET_PEERS", peers }));

    // A sheet's tab colour, whether it is a chartsheet and the plane it opens
    // on, pushed by the worker as it loads a workbook's sheets in the background
    // after an open. Drives the sheet tabs' fills, the header bands a chartsheet
    // and paper go without, and the View tab's Normal and Page Layout.
    const unsubPlaneLoaded = client.onPlaneLoaded((sheet, color, chartsheet, plane) => {
        store.dispatch({ type: "PLANE_LOADED", sheet, color, chartsheet, plane });
    });

    // A workbook's sheet tabs as an edit, an undo or a peer's left them, and
    // the sheet shown now — the engine's viewer keeps to its sheet through
    // them, or moves on from one deleted or hidden.
    const unsubPlanes = client.onPlanes((planes) => store.dispatch({ type: "SET_PLANES", ...planes }));

    // Run a committing edit: give the document the keyboard, as Office does after
    // a press on a button (a field and a list keep it), adopt the worker's new layout
    // (which it composes ahead from, on its own), and fire the local-edit cue
    // (which a sync transport turns into a snapshot push) — the shared ceremony
    // behind every edit verb. Then announce `announcement` to a screen reader, for an edit
    // whose button doesn't say what came of it. A no-op unless a document is ready. `merge`
    // deliberately does *not* go through here: a remote edit must not take the
    // keyboard, nor re-fire `onEdit` (it would ping-pong between peers).
    async function commit(run: () => Promise<DocumentLayout>, announcement?: AnnouncementKey): Promise<void> {
        if (store.getState().status !== "ready") return;
        if (openedCheckpoint) throw new Error("the open document is a checkpoint, which can't be edited");
        const layout = await run();
        canvas.takeKeyboard();
        edited(layout);
        if (announcement) announcer.announce(i18n.t(announcement));
    }

    /** What an edit of the pages, sections or sheet rows selected is announced by: that they
     *  are deleted. */
    function announcementOf(edit: SelectionEdit): AnnouncementKey | undefined {
        return edit.kind.startsWith("delete") ? "announcement.deleted" : undefined;
    }

    /** What follows an edit the document's `layout` came back from. */
    function edited(layout: DocumentLayout): void {
        store.dispatch({
            type: "DOC_RELAYOUT",
            pageCount: layout.pageCount ?? null,
            firstUncomposedPage: layout.firstUncomposedPage,
            scrollSize: layout.scrollSize,
        });
        for (const listener of editListeners) listener();
    }

    // Undo / redo — document-wide, doc-type-agnostic history on the client root.
    function history(op: HistoryOp): Promise<void> {
        const { canUndo, canRedo } = store.getState();
        return op === "undo"
            ? commit(() => client.undo(), canUndo ? "announcement.undone" : undefined)
            : commit(() => client.redo(), canRedo ? "announcement.redone" : undefined);
    }

    // A history op asked for by a keyboard shortcut, which — unlike the toolbar
    // buttons — can't grey itself out to say "not now": drop it when the stack
    // it would pop is empty.
    function requestHistory(op: HistoryOp): void {
        const state = store.getState();
        // Typing into a cell isn't on the history: an undo drops it.
        if (typingCell()) {
            if (op === "undo") runCellKey({ kind: "cancel" });
            return;
        }
        // Not the document's while a stand-in shows in its place.
        if (state.standIn || !(op === "undo" ? state.canUndo : state.canRedo)) return;
        void history(op);
    }

    // The slide a deck's Slide Master view was entered from, which leaving it
    // goes back to — the first, for a deck opened in it.
    let slideBeforeMasters = 0;

    // The deck's slide masters, read the first time its Slide Master view
    // shows: the view's thumbnails are laid out by them.
    async function readSlideMasters(): Promise<readonly SlideMasterSummary[]> {
        const { slideMasters, docGeneration } = store.getState();
        if (slideMasters.length > 0) return slideMasters;
        const read = await client.presentation.slideMasters();
        if (store.getState().docGeneration === docGeneration) {
            store.dispatch({ type: "SET_SLIDE_MASTERS", slideMasters: read });
        }
        return read;
    }

    // The page of the slide masters' plane that shows the slide layout slide
    // `slide` is built on — the first slide master's, with no slide.
    async function slideLayoutPage(slide: number | null): Promise<number> {
        const [slideMasters, slideLayout] = await Promise.all([
            readSlideMasters(),
            slide === null ? null : client.presentation.slideLayoutId(slide),
        ]);
        for (const slideMaster of slideMasters) {
            const index = slideMaster.slideLayouts.findIndex((layout) => layout.id === slideLayout);
            if (index >= 0) return slideMaster.page + 1 + index;
        }
        return 0;
    }

    // Switch the active plane (a sheet-tab click, a sheet's or a deck's other
    // view): tell the worker, and adopt the layout it replies with — the new
    // plane's extent the frame that paints it reports, and the worker composes
    // ahead on it from there. Not a document edit (no `onEdit` cue) — it's a view
    // change, like a page nav; the worker resets the camera to the new plane's
    // top and repaints.
    async function switchPlane(plane: number): Promise<void> {
        const state = store.getState();
        if (state.status !== "ready") return;
        // What's typed into a cell is saved before another sheet shows, as in
        // Excel: the selection goes to the sheet shown, and the engine drops
        // an entry it leaves behind. Refused, the entry stays open, and the
        // sheet it's on stays shown.
        if (state.activeCell?.entry != null && paintedPlane >= 0 && plane !== paintedPlane) {
            if (!(await saveCellEntry(false, null))) {
                store.dispatch({ type: "SET_CURRENT_PLANE", plane: paintedPlane });
                return;
            }
        }
        // A deck's views of its slides are each a page per slide: the one
        // switched to opens on the slide shown, or the one the Slide Master view
        // was entered from. That view opens on the slide layout of the slide
        // shown, as PowerPoint's does. A sheet opens at its top.
        const from = viewOfPlane(state.planeKinds, paintedPlane);
        const to = viewOfPlane(state.planeKinds, plane);
        let page: number | null = null;
        if (showsSlides(to)) {
            page = showsSlides(from) ? state.pageIndex : slideBeforeMasters;
        } else if (to === "slideMaster") {
            if (showsSlides(from)) slideBeforeMasters = state.pageIndex;
            page = await slideLayoutPage(showsSlides(from) ? state.pageIndex : null);
            // Another view was chosen while the slide layout was read.
            if (requestedPlane !== plane) return;
        }
        const switched = client.goToPlane(plane);
        if (page !== null) client.goToPage(page);
        const layout = await switched;
        // The engine keeps the spacing with a plane's layout: a plane the
        // document didn't open on (a text file opens pageless) never took it,
        // so the plane switched to takes it now.
        applySpacing();
        store.dispatch({
            type: "DOC_RELAYOUT",
            pageCount: layout.pageCount ?? null,
            firstUncomposedPage: layout.firstUncomposedPage,
            scrollSize: layout.scrollSize,
        });
    }

    // Show `display` of a word document's tracked changes, and adopt the layout the
    // worker replies with, as a display hides or brings back whole pages. A display
    // change, not a document edit.
    async function showRevisionDisplay(display: RevisionDisplay): Promise<void> {
        const layout = await client.setRevisionDisplay(display);
        if (layout === null) return;
        markCommentGeometryStale();
        store.dispatch({
            type: "DOC_RELAYOUT",
            pageCount: layout.pageCount ?? null,
            firstUncomposedPage: layout.firstUncomposedPage,
            scrollSize: layout.scrollSize,
        });
    }

    // Each edit names what it acts on, as its command does: a drawing's shapes
    // (`translateShapes`) — in the doc types embedding the drawing families, a
    // slide's shapes, a docx drawing's or those drawn over an image — or a PDF's
    // page objects (`translateObjects`) or annotations (`translateAnnotations`).
    // The emitters below pick by the open doc type, then by what a PDF
    // selection holds.
    function shapeDocType(): boolean {
        return profileFor(store.getState().docType).drawingShapes;
    }

    function annotationsSelected(): boolean {
        return store.getState().selectedAnnotations !== null || annotationBoxes.length > 0;
    }

    // The canvas drag commits — translate / rotate-each / scale-each. They act on
    // the current selection, so they ride the agnostic `executeOnSelection` seam (the
    // worker resolves the live selection + open doc type to the right command).
    // Same edit path, so the change syncs.
    function translateSelection(dx: number, dy: number): Promise<void> {
        let edit: SelectionEdit;
        if (shapeDocType()) edit = { family: "shape", kind: "translateShapes", dx, dy };
        else if (annotationsSelected()) edit = { family: "annotation", kind: "translateAnnotations", dx, dy };
        else edit = { family: "object", kind: "translateObjects", dx, dy };
        return commit(() => client.executeOnSelection(edit));
    }

    function scaleSelectionEach(sx: number, sy: number, anchorX: number, anchorY: number): Promise<void> {
        let edit: SelectionEdit;
        if (shapeDocType()) edit = { family: "shape", kind: "scaleShapes", sx, sy, anchorX, anchorY };
        else if (annotationsSelected())
            edit = { family: "annotation", kind: "resizeAnnotations", sx, sy, anchorX, anchorY };
        else edit = { family: "object", kind: "scaleObjects", sx, sy, anchorX, anchorY };
        return commit(() => client.executeOnSelection(edit));
    }

    // A spreadsheet header-boundary drag (canvas → hook): resize column / row
    // `index` on the active sheet to `points` document points. Unlike the object
    // drags above (selection-relative `executeOnSelection`), a resize is addressed —
    // it names the sheet — so it resolves the active sheet's id and issues a
    // `ResizeColumns` / `ResizeRows` through the generic `execute` seam. Same
    // committing-edit path (relayout, compose-ahead, the `onEdit` sync cue). A
    // no-op with no sheet shown (not a spreadsheet).
    async function resizeColumn(index: number, points: number): Promise<void> {
        const sheet = await client.spreadsheet.sheetIdByIndex(currentSheetOf(store.getState()));
        if (sheet === undefined) return;
        await commit(() => client.execute(Command.resizeColumns(sheet, index, index, points)));
    }

    async function resizeRow(index: number, points: number): Promise<void> {
        const sheet = await client.spreadsheet.sheetIdByIndex(currentSheetOf(store.getState()));
        if (sheet === undefined) return;
        await commit(() => client.execute(Command.resizeRows(sheet, index, index, points)));
    }

    // A workbook's sheet edits — the sheet tabs' and their menu's. Each names
    // its sheet by id, read off its tab's position, and commits as any edit
    // does; the tabs then follow from the worker's report of them.

    /** Insert a worksheet beside the sheet shown, which the selection is on —
     *  `before` it, as Excel's Insert Sheet does, else after it, as its New
     *  Sheet does — and show it, its first cell selected. */
    async function insertSheet(before: boolean): Promise<void> {
        const sheet = currentSheetOf(store.getState());
        await commit(() => client.executeOnSelection({ kind: "createWorksheet", before }));
        // On its grid, whose plane is its index.
        store.dispatch({ type: "SET_CURRENT_PLANE", plane: before ? sheet : sheet + 1 });
    }

    /** Run the sheet command `command` builds for sheet `sheet`. */
    async function editSheet(
        sheet: number,
        command: (id: string) => UDocCommand,
        announcement?: AnnouncementKey,
    ): Promise<void> {
        const id = await client.spreadsheet.sheetIdByIndex(sheet);
        if (id !== undefined) await commit(() => client.execute(command(id)), announcement);
    }

    /** Name sheet `sheet` `name`; resolves with why the engine refused it, or
     *  `null` once it is renamed. */
    async function renameSheet(sheet: number, name: string): Promise<string | null> {
        try {
            await editSheet(sheet, (id) => Command.renameSheet(id, name));
            return null;
        } catch (error) {
            return error instanceof Error ? error.message : String(error);
        }
    }

    /** Move sheet `sheet` to stand before sheet `before`, or last with `null` —
     *  a drop beside it moving nothing. */
    async function moveSheet(sheet: number, before: number | null): Promise<void> {
        const to = reorderTo([sheet], before ?? store.getState().sheetPlanes.length);
        if (to !== null) await editSheet(sheet, (id) => Command.reorderSheets([id], to));
    }

    /** Colour the tab of sheet `sheet` `color` (`#rrggbb`), or with `null` take
     *  its colour away. */
    async function colorSheetTab(sheet: number, color: string | null): Promise<void> {
        const rgb =
            color === null ? null : { value: { rgb: 0xff000000 + Number.parseInt(color.slice(1), 16) }, tint: 0 };
        await editSheet(sheet, (id) => Command.setSheetTabColor([id], rgb));
    }

    /** Show hidden sheet `sheet`, and go to it, as Excel's Unhide does. */
    async function unhideSheet(sheet: number): Promise<void> {
        await editSheet(sheet, (id) => Command.setSheetState([id], "visible"));
        store.dispatch({ type: "SET_CURRENT_PLANE", plane: planeOfSheet(store.getState(), sheet) });
    }

    // Execute an arbitrary UDocCommand — the generic write seam a host drives
    // with commands it builds. Same committing-edit path; it resolves with what
    // the command did, which rides back with the layout.
    async function execute(command: UDocCommand): Promise<UDocOutcome | undefined> {
        let outcome: UDocOutcome | undefined;
        await commit(async () => {
            const layout = await client.execute(command);
            outcome = layout.outcome;
            return layout;
        });
        return outcome;
    }

    // Run a udoc-tools tool on the document, telling it the name the document
    // was opened under, and the name of the agent and the mode it's in that
    // `agent` gives. One that edits it is followed by what follows any edit;
    // one that only reads may have laid pages out, as a search does, so the
    // layout after it is taken up as a search's is.
    async function callTool(
        name: string,
        input: unknown,
        agent: Pick<ToolContext, "agentName" | "mode">,
    ): Promise<unknown> {
        const context: ToolContext = {
            ...(agent.agentName !== undefined ? { agentName: agent.agentName } : {}),
            ...(agent.mode !== undefined ? { mode: agent.mode } : {}),
            ...(sourceFilename !== undefined ? { fileName: sourceFilename } : {}),
        };
        const reply = await client.callTool(name, input, context);
        if (reply.readOnly) takeLayout(reply.layout);
        else edited(reply.layout);
        if ("toolError" in reply) throw new ToolError(reply.toolError.code, reply.toolError.message);
        if ("error" in reply) throw new UDocError(reply.error.code, reply.error.message, reply.error.detail);
        return reply.output;
    }

    // Insert a drawn annotation: build it (the canvas mapped the gesture into
    // page-local points) and issue an `InsertAnnotations` command on the page's
    // id. The engine mints its id, generates its
    // appearance and selects it. Its author is the name the host gave
    // {@link setUserInfo} — the one peers see on this one's selection. A
    // stamp is the one the Stamp dropdown last picked; a text box's text is set
    // in {@link textBoxFont}.
    async function insertAnnotation(tool: AnnotationTool, page: number, points: ShapePoint[]): Promise<void> {
        const state = store.getState();
        const style = annotationStyle(tool, state.annotationStyles);
        const font = tool === "textBox" ? await textBoxFont() : null;
        const annotation = annotationFor(tool, points, style, userName, new Date(), state.stamp, font);
        if (!annotation) return;
        const pageId = await pageIdByIndex(page);
        if (pageId === undefined) return;
        // The insert selects the note, whose popup then opens editing.
        focusPlacedComment = tool === "note";
        try {
            await commit(() => client.execute(Command.insertAnnotations(pageId, [annotation])));
        } catch (error) {
            focusPlacedComment = false;
            throw error;
        }
    }

    // The font list's id for the font a text box's text is set in: the one the
    // document holds — the standard font, not embedded — or, when it holds
    // none, one added under an id minted here, an undo step of its own. Null
    // with no document ready.
    async function textBoxFont(): Promise<string | null> {
        if (store.getState().status !== "ready") return null;
        const { fonts } = await client.portable.fontInfoList();
        const held = fonts.find((font) => font.standard === TEXT_BOX_FONT);
        if (held) return held.id;
        const id = await mintId();
        if (id === null) return null;
        await commit(() => client.execute(Command.insertStandardFont(id, TEXT_BOX_FONT)));
        return id;
    }

    // Save `richContents` as the text of a comment in a thread — the popup's or
    // the comments panel's — its `/RC` and `/Contents` at once; the engine
    // generates its appearance afresh where that shows the text, a free text's.
    function saveComment(comment: Comment, richContents: string): Promise<void> {
        if (comment.source.kind === "office") {
            return editOfficeComment(comment, { setCommentBody: { body: richContents } }, "announcement.commentSaved");
        }
        const { page, annotation } = comment.source;
        const id = annotation.id;
        if (id === undefined) return Promise.resolve();
        const modified = dateTime(new Date());
        return commit(
            () => client.execute(Command.setAnnotationRichContents(page, id, richContents, modified)),
            "announcement.commentSaved",
        );
    }

    // Answer `comment` with a reply holding `richContents`, by this user. The
    // insert selects the reply, which isn't on the page; what was selected is
    // selected again, sent straight behind the insert so the selection reads
    // its report prompts already see it — the thread stays open where it was.
    function replyToComment(comment: Comment, richContents: string): Promise<void> {
        if (comment.source.kind === "office") return replyToOfficeComment(comment, richContents);
        const { page, annotation } = comment.source;
        const reply = replyTo(annotation, richContents, userName, new Date());
        if (!reply) return Promise.resolve();
        const selected = store.getState().selectedAnnotations;
        const done = commit(
            () => client.execute(Command.insertAnnotations(page, [reply])),
            "announcement.commentSaved",
        );
        const ids = selected?.annotations.flatMap((a) => (a.id === undefined ? [] : [a.id])) ?? [];
        if (selected && ids.length > 0) setSelection({ portable: { annotations: { page: selected.page, ids } } });
        else clearSelection();
        return done;
    }

    // Delete `comment` — a PDF's, which no reply answers, as the thread offers
    // only those; a Word, Excel or PowerPoint one with the replies under it, a
    // thread's first comment taking the thread.
    function deleteComment(comment: Comment): Promise<void> {
        if (comment.source.kind === "office") {
            const ids: string[] = [];
            const gather = (c: Comment): void => {
                ids.push(c.id);
                for (const reply of c.replies) gather(reply);
            };
            gather(comment);
            return runOnOfficeComments(
                comment,
                {
                    document: () => Command.deleteDocumentComments(ids),
                    slide: (slide) => Command.deleteSlideComments(slide, ids),
                    sheet: (sheet) => Command.deleteSheetComments(sheet, ids),
                },
                "announcement.deleted",
            );
        }
        const { page, annotation } = comment.source;
        const id = annotation.id;
        if (id === undefined) return Promise.resolve();
        return commit(() => client.execute(Command.deleteAnnotations(page, [id])), "announcement.deleted");
    }

    // Edit the Office comment `comment` with `command`.
    function editOfficeComment(
        comment: Comment,
        command: CommentCommand,
        announcement?: AnnouncementKey,
    ): Promise<void> {
        return runOnOfficeComments(
            comment,
            {
                document: () => Command.editDocumentComment(comment.id, command),
                slide: (slide) => Command.editSlideComment(slide, comment.id, command),
                sheet: (sheet) => Command.editSheetComment(sheet, comment.id, command),
            },
            announcement,
        );
    }

    // Run the command the open doc type builds on the Office comment part
    // `comment` is in: the document's, a slide's or a sheet's.
    function runOnOfficeComments(
        comment: Comment,
        build: {
            document: () => UDocCommand;
            slide: (slide: string) => UDocCommand;
            sheet: (sheet: string) => UDocCommand;
        },
        announcement?: AnnouncementKey,
    ): Promise<void> {
        const { source } = comment;
        if (source.kind !== "office") return Promise.resolve();
        const owner = source.owner;
        switch (store.getState().docType) {
            case "wordprocessing":
                return commit(() => client.execute(build.document()), announcement);
            case "presentation":
                if (owner === null) return Promise.resolve();
                return commit(() => client.execute(build.slide(owner)), announcement);
            case "spreadsheet":
                if (owner === null) return Promise.resolve();
                return commit(() => client.execute(build.sheet(owner)), announcement);
            default:
                return Promise.resolve();
        }
    }

    // Open a thread holding `richContents`, by this user, now, its id minted
    // here, on what is selected where the engine grants it — a document's
    // text; a slide's text selected in a shape, else its shape, else the
    // slide; a sheet's active cell — and with nothing selected on a slide, on
    // the slide shown. The thread opens in the panel.
    async function newOfficeComment(richContents: string): Promise<void> {
        const state = store.getState();
        const docType = state.docType;
        if (docType !== "wordprocessing" && docType !== "presentation" && docType !== "spreadsheet") return;
        if (!commentable(state.selectionCaps, docType, state.presentationView, state.features)) return;
        const id = await mintId();
        if (id === null) return;
        const comment = {
            id,
            author: { name: userName ?? "" },
            created: dateTime(new Date()),
            body: richContents,
        };
        if (state.selectionCaps.allowed.includes("insertComment")) {
            await commit(
                () => client.executeOnSelection({ kind: "insertComment", comment }),
                "announcement.commentSaved",
            );
        } else {
            const slide = await client.presentation.slideId(state.pageIndex);
            if (slide === null) return;
            await commit(
                () => client.execute(Command.insertSlideComment(slide, { slide: {} }, comment)),
                "announcement.commentSaved",
            );
        }
        store.dispatch({ type: "OPEN_OFFICE_COMMENT", id });
    }

    // Answer the Office thread `comment` is in with a reply holding
    // `richContents`, by this user, now — its id minted here, and its body's
    // by the engine, which builds the body.
    async function replyToOfficeComment(comment: Comment, richContents: string): Promise<void> {
        const id = await mintId();
        if (id === null) return;
        const reply = {
            id,
            author: { name: userName ?? "" },
            created: dateTime(new Date()),
            body: richContents,
        };
        await runOnOfficeComments(
            comment,
            {
                document: () => Command.insertDocumentCommentReply(comment.id, reply),
                slide: (slide) => Command.insertSlideCommentReply(slide, comment.id, reply),
                sheet: (sheet) => Command.insertSheetCommentReply(sheet, comment.id, reply),
            },
            "announcement.commentSaved",
        );
    }

    // Fill in the form field whose widget is `widget` on page `page`, a press
    // landed on: read the field as the form holds it now, then toggle a check
    // box or radio button straight away, or open the control the field is
    // filled in with over the widget.
    // Whether players stand over the elements that play media: over a
    // presentation, in view mode.
    function mediaPlayersShow(): boolean {
        const state = store.getState();
        return state.status === "ready" && state.docType === "presentation" && state.mode === VIEW_MODE;
    }

    // Ask for the media of each page on screen not asked for since the document
    // last changed; a reply from before a later change is dropped.
    function askPageMedia(): void {
        if (!mediaPlayersShow()) return;
        for (const { index } of mediaViews) {
            if (pageMediaAsked.get(index) === pageMediaGeneration) continue;
            const generation = pageMediaGeneration;
            pageMediaAsked.set(index, generation);
            void client.presentation.pageMedia(index).then((media) => {
                if (generation !== pageMediaGeneration) return;
                pageMedia.set(index, media);
                canvas.setOverlay("udoc:media", mediaSource, { aboveSelection: true });
            });
        }
    }

    // The object URL of the media file `data`, read the first time a player
    // asks for it — null when it doesn't load, or the document closed while
    // it was read.
    function mediaFile(data: string): Promise<string | null> {
        const asked = mediaFiles.get(data);
        if (asked) return asked;
        const files = mediaFiles;
        const file = client.presentation.mediaData(data).then((read) => {
            if (!read || files !== mediaFiles) return null;
            return URL.createObjectURL(new Blob([read.bytes], { type: read.contentType }));
        });
        files.set(data, file);
        return file;
    }

    // Forget the closed document's media: the players go, and the files with
    // them.
    function resetMedia(): void {
        for (const file of mediaFiles.values()) {
            void file.then((url) => {
                if (url) URL.revokeObjectURL(url);
            });
        }
        mediaFiles = new Map();
        pageMedia = new Map();
        pageMediaAsked = new Map();
        pageMediaGeneration += 1;
        canvas.setOverlay("udoc:media", mediaSource, { aboveSelection: true });
    }

    async function fillFormField(page: string, widget: string): Promise<void> {
        const form = await client.portable.formWidget(page, widget);
        if (!form || store.getState().status !== "ready") return;
        if (fillKind(form.field) === "toggle") {
            const fill = form.on === null ? null : toggled(form.field, form.on);
            if (fill) await commit(() => client.execute(Command.fillAcroFormFields([fill])));
            return;
        }
        filling = { widget, form };
        canvas.setOverlay("udoc:form-field", formFieldSource, { aboveSelection: true });
    }

    // Whether `destroy` has run: the worker it tears down rejects whatever was
    // still asked of it, which is no failure to report.
    let destroyed = false;

    // Follow a clicked link, or run a widget's action: a destination in the
    // document lands the view, a URL opens (`openUrl`), a named action moves a
    // page, and a hide action hides or shows its annotations.
    function followLink(target: Pick<LinkAnnotation, "action" | "destination">): void {
        follow(client, store, target, openUrl).catch((err: unknown) => {
            // A worker torn down under the call took the viewer with it.
            if (!destroyed) console.error("following a link failed:", err);
        });
    }

    // The slide the last link jump left — where a jump to the last slide
    // viewed goes back to.
    let slideLeftByLink: number | null = null;

    // Follow a text run's link clicked on page `page`: a URL opens (`openUrl`),
    // a bookmark lands the view on its start, and a slide jump or a move within
    // the show goes to its slide — the next and the previous counted from
    // `page`, the last viewed being the one the last link jump left.
    function followTextLink(link: TextHyperlink, page: number): void {
        if (!textLinkFollows(link)) return;
        const url = textLinkUrl(link);
        if (url !== null) {
            openUrl(url);
            return;
        }
        const { target, action } = link;
        const jump = typeof action === "object" && action !== null && "showJump" in action ? action.showJump : null;
        if (jump === null) {
            if (target == null || "url" in target) return;
            if ("anchor" in target) {
                client.wordprocessing.goToBookmark(target.anchor, store.getState().navigationScrollAlignment);
            } else goToLinkedSlide(target.slide.slideId, page);
            return;
        }
        if (typeof jump === "object") {
            goToLinkedSlide(jump.slide.slideId, page);
            return;
        }
        const last = store.getState().pageCount - 1;
        const index =
            jump === "firstSlide"
                ? 0
                : jump === "lastSlide"
                  ? last
                  : jump === "nextSlide"
                    ? page + 1
                    : jump === "previousSlide"
                      ? page - 1
                      : jump === "lastSlideViewed"
                        ? slideLeftByLink
                        : null;
        // The steps step over the slides the deck doesn't show; a jump to one
        // of those does nothing, as a link to a page left out does.
        const { pageSubset } = store.getState();
        const shown =
            index === null || index < 0
                ? null
                : jump === "firstSlide" || jump === "nextSlide"
                  ? nextShownPage(pageSubset, index)
                  : jump === "lastSlide" || jump === "previousSlide"
                    ? previousShownPage(pageSubset, index)
                    : showsPage(pageSubset, index)
                      ? index
                      : null;
        if (shown !== null && shown >= 0 && shown <= last && shown !== page) goToSlide(shown, page);
    }

    // Go to the slide a link on slide `from` names by its id, wherever it
    // stands now: nowhere once it was deleted, or where the deck doesn't show
    // it.
    function goToLinkedSlide(id: string, from: number): void {
        client.presentation.slideIndex(id).then(
            (index) => {
                if (destroyed || index === null || index === from) return;
                if (showsPage(store.getState().pageSubset, index)) goToSlide(index, from);
            },
            (err: unknown) => {
                // A worker torn down under the call took the viewer with it.
                if (!destroyed) console.error("following a link failed:", err);
            },
        );
    }

    // Go to slide `index` from slide `from`, remembering `from` as the slide
    // the jump left.
    function goToSlide(index: number, from: number): void {
        slideLeftByLink = from;
        store.dispatch({ type: "NAVIGATE_TO_PAGE", pageIndex: index });
    }

    // Open the URL a clicked link or outline item names: through the host's
    // `onLinkClick` when it gave one, else in a new browser tab where it is of
    // a kind a link is for (`openLink`).
    function openUrl(url: string): void {
        openLink(url, shellOptions.onLinkClick);
    }

    // Read the open PDF's form for its widgets, how a press fills a field in
    // through each, and the alternate name a hover over each shows.
    async function refreshFormWidgets(): Promise<void> {
        const form = await client.portable.acroForm();
        formWidgets = widgetFills(form);
        formAlternateNames = widgetAlternateNames(form);
    }

    // Go to a comment chosen in the comments panel — by the least scroll that
    // shows it, as a search match lands, none where it shows already — and
    // select it. An Office thread chosen again, while it's open, closes.
    function chooseComment(comment: Comment): void {
        if (store.getState().status !== "ready") return;
        if (comment.source.kind === "office") {
            if (store.getState().openOfficeComment === comment.id) {
                store.dispatch({ type: "OPEN_OFFICE_COMMENT", id: null });
                return;
            }
            store.dispatch({ type: "OPEN_OFFICE_COMMENT", id: comment.id });
            void goToOfficeComment(comment.id, comment.source.at);
            return;
        }
        const { page, annotation } = comment.source;
        const id = annotation.id;
        if (id === undefined) return;
        client.goToRect(comment.group.order, annotation.rect, "nearest");
        setSelection({ portable: { annotations: { page, ids: [id] } } });
    }

    // Go to a Word, Excel or PowerPoint comment's thread `id`, standing on
    // `at`: the least scroll shows its text's first line there, or the box
    // it's on — on a sheet not shown, once the sheet is.
    async function goToOfficeComment(id: string, at: { plane: number; page: number }): Promise<void> {
        const geometry = (await client.commentGeometry(at.plane, at.page)).find((m) => geometryComment(m) === id);
        const rect = geometry && geometryRect(geometry);
        if (!rect || store.getState().status !== "ready") return;
        landOn(at.plane, at.page, rect, "nearest");
    }

    // Go to `rect` on page `page` of `plane`, which is shown first. The store
    // asks for the switch in the microtask the dispatch queues, and sends the
    // pane's size under the headings the plane shows or hides in the one after;
    // the landing queues behind both, to place the rect in the view as it will
    // be.
    function landOn(plane: number, page: number, rect: PageRect, alignment: ScrollAlignment): void {
        const land = (): void => client.goToRect(page, rect, alignment);
        if (plane === store.getState().currentPlane) {
            land();
            return;
        }
        store.dispatch({ type: "SET_CURRENT_PLANE", plane });
        queueMicrotask(() => queueMicrotask(land));
    }

    // A search runs batch by batch: each request asks the engine for the batch
    // after the last one's continuation, so no batch searches again what one
    // before it did, and the worker answers other requests between batches.
    // The run is the shell's; the engine and the worker keep nothing. A newer
    // search or a clear retires a run, and an edit, an open or fonts landing —
    // each can move text — run the search in force again.
    let searchGeneration = 0;

    // Take up `layout`, the layout a read that lays pages out — a search, a
    // docx comment's page — answers with, where it differs from the store's.
    function takeLayout(layout: DocumentLayout): void {
        const { pageCount, pageCountKnown, firstUncomposedPage, scrollSize } = store.getState();
        if (
            layout.pageCount !== (pageCountKnown ? pageCount : undefined) ||
            layout.firstUncomposedPage !== firstUncomposedPage ||
            layout.scrollSize.width !== scrollSize.width ||
            layout.scrollSize.height !== scrollSize.height
        ) {
            store.dispatch({
                type: "DOC_RELAYOUT",
                pageCount: layout.pageCount ?? null,
                firstUncomposedPage: layout.firstUncomposedPage,
                scrollSize: layout.scrollSize,
            });
        }
    }

    // The search's latest run, which a replace waits for.
    let searchRun: Promise<readonly SearchMatch[]> = Promise.resolve([]);

    // The frame a run of the search in force waits for.
    let searchRerun: number | null = null;

    // A run waiting for the next frame is dropped: this one finds what it
    // would, and would be retired by it.
    function runSearch(): Promise<readonly SearchMatch[]> {
        if (searchRerun !== null) cancelAnimationFrame(searchRerun);
        searchRerun = null;
        searchRun = findSearchMatches();
        return searchRun;
    }

    async function findSearchMatches(): Promise<readonly SearchMatch[]> {
        const run = ++searchGeneration;
        const state = store.getState();
        const query = state.searchQuery;
        if (state.status !== "ready" || query === "") {
            store.dispatch({ type: "SEARCH_DONE" });
            return [];
        }
        const options = {
            caseSensitive: state.searchCaseSensitive,
            fuzzy: state.searchFuzzy,
            regex: state.searchRegex,
        };
        let from: SearchContinuation | null = null;
        try {
            for (;;) {
                const { batch, layout } = await client.search(query, options, state.searchScope, from);
                if (run !== searchGeneration) return [];
                // A search lays out the pages its matches are drawn on.
                takeLayout(layout);
                store.dispatch({ type: "SEARCH_BATCH", matches: batch.matches, first: from === null });
                if (batch.next === null) break;
                from = batch.next;
            }
        } catch (error) {
            if (run !== searchGeneration) return [];
            // The engine reads a regular expression before anything else, and
            // refuses one it can't read: the search stands with no matches,
            // the panel saying why, and the call that ran it rejects.
            if (from === null && options.regex && error instanceof UDocError && error.code === "invalidRequest") {
                store.dispatch({ type: "SEARCH_DONE", invalidPattern: true });
                throw error;
            }
            // Worker gone or document closed: the matches found so far stand.
        }
        store.dispatch({ type: "SEARCH_DONE" });
        return store.getState().searchMatches;
    }

    function search(
        query: string,
        options: SearchOptions & { scope?: UDocSearchScope } = {},
    ): Promise<readonly SearchMatch[]> {
        const regex = options.regex ?? false;
        store.dispatch({
            type: "SET_SEARCH",
            query,
            caseSensitive: options.caseSensitive ?? false,
            // The engine runs a regular expression over the text as it is, so
            // fuzzy doesn't apply to one.
            fuzzy: !regex && (options.fuzzy ?? false),
            regex,
            scope: options.scope ?? null,
        });
        return runSearch();
    }

    function clearSearch(): void {
        ++searchGeneration;
        store.dispatch({ type: "CLEAR_SEARCH" });
    }

    // Whether the Search panel offers Replace and Replace All in `state`: in
    // the extension's modes, with a document open it can type over the matches
    // of.
    function replacesSearchMatches(state: UIState): boolean {
        return (
            extension !== null &&
            state.mode !== VIEW_MODE &&
            state.status === "ready" &&
            !openedCheckpoint &&
            extension.replacesSearchMatches(state)
        );
    }

    // Let the search settle: a run going is waited for, and one waiting for
    // the next frame after an edit runs now, so the matches name the document
    // as it stands — a match found before an edit may no longer be where it
    // says.
    async function settleSearch(): Promise<void> {
        for (;;) {
            if (searchRerun !== null) runSearch().catch(() => undefined);
            const run = searchRun;
            await run.catch(() => undefined);
            if (run === searchRun && searchRerun === null) return;
        }
    }

    // Announce what the search in force found, or why it couldn't run, once it is over.
    function announceSearchResults(): void {
        const { status, searchRunning, searchQuery: query, searchMatches, searchInvalidPattern } = store.getState();
        if (status !== "ready" || searchRunning || query === "") return;
        const count = searchMatches.length;
        if (searchInvalidPattern) announcer.announce(i18n.t("search.invalidPattern"));
        else if (count === 0) announcer.announce(i18n.t("announcement.noResults", { query }));
        else announcer.announce(i18n.plural("announcement.results", count, { query }));
    }

    // The Search panel's latest search, which alone is announced.
    let panelSearchGeneration = 0;

    // Search as the Search panel asks, and announce what it found, unless another search
    // has taken its place.
    async function searchFromPanel(query: string, options: SearchOptions): Promise<void> {
        const generation = ++panelSearchGeneration;
        // The panel shows a pattern the engine refuses from the state.
        search(query, options).catch(() => undefined);
        await settleSearch();
        if (generation === panelSearchGeneration && query === store.getState().searchQuery) announceSearchResults();
    }

    // Make another match current by `action`, and announce which it is, unless `announce`
    // is false, or that there is none.
    function goToMatch(action: SearchMatchAction, announce = true): void {
        store.dispatch(action);
        const { searchActiveIndex, searchMatches } = store.getState();
        const total = searchMatches.length;
        if (total === 0) return announceSearchResults();
        if (announce) {
            announcer.announce(i18n.t("announcement.result", { current: searchActiveIndex + 1, total }));
        }
    }

    // Replace and Replace All, one at a time: a press while one is typing is
    // dropped.
    let replacing = false;

    // Replace: type the Replace field's text over the current match, one undo
    // step, then make the match after it current and go to it — the one in
    // its place once the search has run again, or past it where the
    // replacement is a match itself, round to the first after the last.
    async function replaceSearchMatch(): Promise<void> {
        if (extension === null || replacing) return;
        replacing = true;
        try {
            await settleSearch();
            const before = store.getState();
            const index = before.searchActiveIndex;
            const match = before.searchMatches[index];
            if (!match || !replacesSearchMatches(before)) return;
            await extension.replaceSearchMatches([match], before.searchReplacement);
            await settleSearch();
            const { searchQuery, searchMatches } = store.getState();
            if (searchQuery !== before.searchQuery) return;
            if (searchMatches.length === 0) return announceSearchResults();
            const next = searchMatches.length < before.searchMatches.length ? index : index + 1;
            goToMatch({ type: "SET_SEARCH_ACTIVE_INDEX", index: next < searchMatches.length ? next : 0 });
        } finally {
            replacing = false;
        }
    }

    // Replace All: type the Replace field's text over every match, one undo
    // step — waiting for a search still running, so none is left out — and
    // say how many.
    async function replaceAllSearchMatches(): Promise<void> {
        if (extension === null || replacing) return;
        replacing = true;
        try {
            await settleSearch();
            const state = store.getState();
            if (state.searchMatches.length === 0 || !replacesSearchMatches(state)) return;
            const count = await extension.replaceSearchMatches(state.searchMatches, state.searchReplacement);
            store.dispatch({ type: "SEARCH_REPLACED", count });
            announcer.announce(i18n.plural("search.replaced", count));
        } finally {
            replacing = false;
        }
    }

    // Show only some of the document's pages. The view goes to the page shown
    // nearest the one it was on, and a search in force runs again, so its
    // matches on the pages left out go.
    async function setPageSubset(pages: readonly number[] | null): Promise<void> {
        const state = store.getState();
        if (state.status !== "ready") throw new Error("setPageSubset: no document is open");
        if (state.extensionDocument !== null) {
            throw new UDocError(
                "unsupported",
                `setPageSubset: a "${state.extensionDocument.docType}" document shows every page`,
            );
        }
        const set =
            pages === null ? null : pageSubsetOf("setPageSubset", pages, state.pageCountKnown ? state.pageCount : null);
        takeLayout(await client.setPageSubset(set));
        store.dispatch({ type: "SET_PAGE_SUBSET", pages: set });
        const { pageIndex } = store.getState();
        if (!showsPage(set, pageIndex)) store.dispatch({ type: "NAVIGATE_TO_PAGE", pageIndex });
        rerunSearch();
    }

    // Run `query` as `search` does, but out of sight: its matches alone, batch
    // after batch, with no highlight, current match, scroll or Search panel,
    // and the standing search left as it was. Only the pages it lays out are
    // taken up, as a search's are.
    async function find(
        query: string,
        options: SearchOptions & { scope?: UDocSearchScope } = {},
    ): Promise<readonly SearchMatch[]> {
        if (store.getState().status !== "ready" || query === "") return [];
        const regex = options.regex ?? false;
        const searchOptions = {
            caseSensitive: options.caseSensitive ?? false,
            fuzzy: !regex && (options.fuzzy ?? false),
            regex,
        };
        const matches: SearchMatch[] = [];
        let from: SearchContinuation | null = null;
        for (;;) {
            const { batch, layout } = await client.search(query, searchOptions, options.scope ?? null, from);
            takeLayout(layout);
            matches.push(...batch.matches);
            if (batch.next === null) return matches;
            from = batch.next;
        }
    }

    // A PDF page's text, and the highlight of a range of it: each lays the page
    // out, so the layout after it is taken up, as a search's is.
    async function getPageText(page: number): Promise<string | null> {
        const { text, layout } = await client.pageText(page);
        takeLayout(layout);
        return text;
    }

    async function getPageTextQuads(page: number, start: number, end: number): Promise<SearchQuad[]> {
        const { quads, layout } = await client.pageTextQuads(page, start, end);
        takeLayout(layout);
        return quads;
    }

    // Run the search in force again, once a frame however many changes land.
    function rerunSearch(): void {
        if (store.getState().searchQuery === "" || searchRerun !== null) return;
        searchRerun = requestAnimationFrame(() => {
            // A pattern the engine refuses shows in the panel; nobody waits
            // on a run again.
            runSearch().catch(() => undefined);
        });
    }
    const unsubSearchEdited = client.onDocumentChanged(rerunSearch);
    const unsubSearchFonts = client.onFontsRefreshed(rerunSearch);
    const unsubSearchOpened = subscribeSelector(
        store,
        (s) => (s.status === "ready" ? s.docGeneration : -1),
        (generation) => {
            if (generation >= 0) rerunSearch();
        },
    );
    // A schedule's search finds what the table of the view shown holds.
    const unsubSearchProjectView = subscribeSelector(store, projectViewOf, rerunSearch);

    // Each time a match is made current, go to it: its first quad at the
    // viewport's top-left, as a chosen comment lands — on its own sheet, which
    // is shown first.
    const unsubSearchNav = subscribeSelector(
        store,
        (s) => s.searchNavGen,
        () => {
            const state = store.getState();
            const match = state.searchMatches[state.searchActiveIndex];
            const quad = match?.quads[0];
            if (!match || !quad) return;
            const alignment = state.searchNavAlignment ?? state.searchScrollAlignment;
            landOn(match.plane, quad.page, quadBounds(quad), alignment);
        },
    );

    // The comments the threads are built from: the selected annotation's page
    // for its popup, and every page while the comments panel is open — read
    // again whenever the document changes, and otherwise only when what is
    // shown needs a page not read yet. The latest read wins, and changes in one
    // frame are read once. A Word, Excel or PowerPoint document's are read
    // whole while the panel is open, its layout taken up after, as a search's.
    let commentsGeneration = 0;
    let commentsPending: number | null = null;
    function refreshComments(changed: boolean): void {
        const shown = (state: UIState) => ({
            everyPage: state.activePanel === "comments",
            page: state.selectedAnnotations?.page,
        });
        const state = store.getState();
        if (state.status !== "ready") return;
        const office = OFFICE_COMMENT_DOC_TYPES.has(state.docType ?? "");
        if (state.docType !== "portable" && !office) return;
        const { everyPage, page } = shown(state);
        const missing = office
            ? everyPage && state.officeComments === null
            : everyPage
              ? !state.allCommentsRead
              : page !== undefined && !state.comments.has(page);
        if (!changed && !missing) return;
        if (office && !everyPage) return;
        if (commentsPending !== null) cancelAnimationFrame(commentsPending);
        commentsPending = requestAnimationFrame(() => {
            commentsPending = null;
            const generation = ++commentsGeneration;
            const reading = shown(store.getState());
            if (office) {
                void client
                    .officeComments()
                    .then(({ comments, layout }) => {
                        if (generation !== commentsGeneration) return;
                        takeLayout(layout);
                        store.dispatch({ type: "SET_OFFICE_COMMENTS", comments });
                    })
                    .catch(() => {
                        // Worker gone or document closed — nothing to show.
                    });
                return;
            }
            void (async () => {
                const pages = reading.everyPage ? await pageIds() : reading.page !== undefined ? [reading.page] : [];
                const read = pages.length > 0 ? await client.portable.pageComments(pages) : [];
                if (generation !== commentsGeneration) return;
                store.dispatch({
                    type: "SET_COMMENTS",
                    comments: new Map(read.map((comments) => [comments.page, comments])),
                    everyPage: reading.everyPage,
                });
            })().catch(() => {
                // Worker gone or document closed — nothing to show.
            });
        });
    }
    const unsubDocumentChanged = client.onDocumentChanged(() => refreshComments(true));
    const unsubCommentsShown = subscribeSelector(
        store,
        (s) => ({
            status: s.status,
            generation: s.docGeneration,
            panel: s.activePanel === "comments",
            page: s.selectedAnnotations?.page,
        }),
        () => refreshComments(false),
        { equality: shallowEqual },
    );

    // The Revisions panel's list: read as the panel opens, and again whenever
    // the document changes while it is open. The latest read wins, and changes
    // in one frame are read once.
    let revisionsGeneration = 0;
    let revisionsPending: number | null = null;
    function refreshRevisionGroups(): void {
        const state = store.getState();
        if (state.status !== "ready" || state.docType !== "wordprocessing" || state.activePanel !== "revisions") return;
        if (revisionsPending !== null) cancelAnimationFrame(revisionsPending);
        revisionsPending = requestAnimationFrame(() => {
            revisionsPending = null;
            const generation = ++revisionsGeneration;
            void client.wordprocessing
                .revisions()
                .then(({ groups, layout }) => {
                    if (generation !== revisionsGeneration) return;
                    takeLayout(layout);
                    store.dispatch({ type: "SET_REVISION_GROUPS", groups });
                })
                .catch(() => {
                    // Worker gone or document closed — nothing to show.
                });
        });
    }
    const unsubRevisionsChanged = client.onDocumentChanged(refreshRevisionGroups);
    const unsubRevisionsShown = subscribeSelector(
        store,
        (s) => ({ status: s.status, generation: s.docGeneration, panel: s.activePanel === "revisions" }),
        () => {
            refreshRevisionGroups();
            refreshSelectionRevisionIds();
        },
        { equality: shallowEqual },
    );

    // The changes the selection touches, whose cards the Revisions panel
    // marks: read as the panel opens and on every selection report while it
    // is open — an edit's echo among them. The latest read wins, and reports
    // in one frame are read once.
    let selectionRevisionsGeneration = 0;
    let selectionRevisionsPending: number | null = null;
    function refreshSelectionRevisionIds(): void {
        const state = store.getState();
        if (state.status !== "ready" || state.docType !== "wordprocessing" || state.activePanel !== "revisions") return;
        if (selectionRevisionsPending !== null) cancelAnimationFrame(selectionRevisionsPending);
        selectionRevisionsPending = requestAnimationFrame(() => {
            selectionRevisionsPending = null;
            const generation = ++selectionRevisionsGeneration;
            void client.wordprocessing
                .selectionRevisionIds()
                .then((ids) => {
                    if (generation !== selectionRevisionsGeneration) return;
                    const before = store.getState().selectionRevisionIds;
                    if (ids.length === before.length && ids.every((id, i) => id === before[i])) return;
                    store.dispatch({ type: "SET_SELECTION_REVISION_IDS", ids });
                })
                .catch(() => {
                    // Worker gone or document closed — nothing to mark.
                });
        });
    }
    const unsubSelectionRevisions = client.onSelection(refreshSelectionRevisionIds);

    // The open deck's or Word document's automation part: read as it opens
    // and again after each edit, for the Data panel's role and the Automation
    // tab's Make Template. The latest read wins, and one reading as the last
    // did changes nothing.
    let automationGeneration = 0;
    function refreshAutomation(): void {
        const state = store.getState();
        if (state.status !== "ready" || !automates(state.docType)) return;
        const generation = ++automationGeneration;
        void client
            .automation()
            .then((automation) => {
                if (generation !== automationGeneration) return;
                if (JSON.stringify(automation) === JSON.stringify(store.getState().automation)) return;
                store.dispatch({ type: "SET_AUTOMATION", automation });
            })
            .catch(() => {
                // Worker gone or document closed — nothing to show.
            });
    }
    const unsubAutomationChanged = client.onDocumentChanged(refreshAutomation);
    const unsubAutomationOpened = subscribeSelector(
        store,
        (s) => ({ status: s.status, generation: s.docGeneration }),
        refreshAutomation,
        { equality: shallowEqual },
    );

    // The Data panel's bindings, as the engine reads them out of the deck's or
    // the Word document's text: read as the panel opens, and again whenever
    // the document changes while it is open. The latest read wins, and changes
    // in one frame are read once.
    let dataBindingsGeneration = 0;
    let dataBindingsPending: number | null = null;
    function refreshDataBindings(): void {
        const state = store.getState();
        if (state.status !== "ready" || state.activePanel !== "data") return;
        if (dataBindingsPending !== null) cancelAnimationFrame(dataBindingsPending);
        dataBindingsPending = requestAnimationFrame(() => {
            dataBindingsPending = null;
            const generation = ++dataBindingsGeneration;
            void client
                .automationBindings()
                .then((bindings) => {
                    if (generation !== dataBindingsGeneration) return;
                    store.dispatch({ type: "SET_DATA_BINDINGS", bindings });
                })
                .catch(() => {
                    // Worker gone or document closed — nothing to show.
                });
        });
    }
    const unsubDataBindingsChanged = client.onDocumentChanged(refreshDataBindings);
    const unsubDataBindingsShown = subscribeSelector(
        store,
        (s) => ({ status: s.status, generation: s.docGeneration, panel: s.activePanel === "data" }),
        refreshDataBindings,
        { equality: shallowEqual },
    );

    // Which entry of each row the Data panel chose last, by the row: choosing
    // it again goes on to the next, round to the first after the last. Kept
    // while the bindings are read again after an edit, and dropped with the
    // document.
    const dataEntryChosen = new Map<string, number>();
    const unsubDataBindingsOpened = subscribeSelector(
        store,
        (s) => s.docGeneration,
        () => dataEntryChosen.clear(),
    );

    // Select the next of the entries a Data panel row `key` stands for, and
    // bring it into view: a binding place whole, a tag where it is — a deck's
    // slide, the least scroll that shows a Word document's selection.
    async function chooseDataEntry(key: string, entries: readonly BindingEntry[]): Promise<void> {
        if (entries.length === 0) return;
        const index = ((dataEntryChosen.get(key) ?? -1) + 1) % entries.length;
        dataEntryChosen.set(key, index);
        const entry = entries[index]!;
        const fields = entryFields(entry);
        if ("slide" in fields) client.goToPage(fields.slide);
        const selection =
            "place" in entry
                ? await client.bindingPlaceSelection(entry.place.bindingPlace)
                : entry.tag.location
                  ? await client.searchMatchSelection(entry.tag.location)
                  : null;
        if (!selection) return;
        setSelection(selection);
        if ("slide" in fields) return;
        const landing = selectionStart(await client.portable.selectionGeometry());
        if (landing) client.goToRect(landing.page, landing.rect, "nearest");
    }

    // Give the template the sample data the Data panel's form now holds, one
    // undo step.
    function setSampleData(data: BindingData): void {
        void commit(() => client.execute({ automation: { setSampleData: { data } } }));
    }

    // Select a change the Revisions panel lists and bring it into view with
    // the least scroll, as Next lands on one — or, where the display hides all
    // of it and the selection on it draws nothing, a deletion in Simple
    // Markup, where its geometry stands on its page.
    async function chooseRevisionGroup(group: RevisionGroup): Promise<void> {
        const landing =
            selectionStart(await client.wordprocessing.selectRevisionGroup(group.ids)) ??
            (await revisionLanding(group));
        if (landing) client.goToRect(landing.page, landing.rect, "nearest");
    }

    // The box around the first of `group`'s geometry on the page its card is
    // listed under; null where it has none there.
    async function revisionLanding(
        group: RevisionGroup,
    ): Promise<{ page: number; rect: { x0: number; y0: number; x1: number; y1: number } } | null> {
        const key = group.ids.join();
        const page = store.getState().revisionGroups?.find((listed) => listed.group.ids.join() === key)?.page;
        if (page === undefined || page === null) return null;
        const geometry = await client.wordprocessing.revisionGeometry(0, page);
        const quad = geometry.find((m) => m.ids.join() === key)?.quads[0];
        return quad ? { page: quad.page, rect: quadBounds(quad) } : null;
    }

    // The Review tab's Next and Previous: move the selection to the tracked
    // change after it or before it, and bring it into view with the least
    // scroll. As Word's, they show the changes they step through: No Markup
    // and Original turn to All Markup, and Simple Markup stays, the engine
    // passing by the deletions it hides.
    async function moveToRevisionGroup(forward: boolean): Promise<void> {
        const display = revisionDisplayOf(store.getState());
        if (display && (display.mode === "noMarkup" || display.mode === "original")) {
            store.dispatch({ type: "SET_REVISION_DISPLAY", display: { ...display, mode: "allMarkup" } });
        }
        const landing = selectionStart(await client.wordprocessing.moveToRevisionGroup(forward));
        if (landing) client.goToRect(landing.page, landing.rect, "nearest");
    }
    const unsubRevisionGroupMove = subscribeSelector(
        store,
        (s) => s.revisionGroupMove.seq,
        () => void moveToRevisionGroup(store.getState().revisionGroupMove.forward),
    );

    // Mark the selected text with `tool`: read the selection's final geometry —
    // the read waits on the last select, as the streamed reports don't — and
    // insert one markup per page its text runs cross, over their quads. Whether
    // there was text to mark.
    async function markText(tool: MarkupTool): Promise<boolean> {
        if (store.getState().status !== "ready") return false;
        const geometry = await client.portable.selectionGeometry();
        if (geometry.text.length === 0) return false;
        const style = annotationStyle(tool, store.getState().annotationStyles);
        const now = new Date();
        const byPage = new Map<number, SelectionQuad[]>();
        for (const quad of geometry.text) byPage.set(quad.page, [...(byPage.get(quad.page) ?? []), quad]);
        for (const [page, quads] of byPage) {
            const pageId = await pageIdByIndex(page);
            const annotation = markupFor(tool, quads, style, userName, now);
            if (pageId === undefined || !annotation) continue;
            await commit(() => client.execute(Command.insertAnnotations(pageId, [annotation])));
        }
        return true;
    }

    // An Annotate-tab text markup's button: put the armed tool down; else mark
    // the text already selected; else arm the tool to mark the text the next
    // drag selects, after which it returns to select.
    async function markupCommand(tool: MarkupTool): Promise<void> {
        const pointer = store.getState().pointerMode;
        if (pointer.kind === "place" && pointer.tool.kind === "annotation" && pointer.tool.tool === tool) {
            store.dispatch({ type: "SET_POINTER_MODE", pointer: { kind: "select" } });
            return;
        }
        if (await markText(tool)) return;
        store.dispatch({ type: "ARM_PLACE", tool: { kind: "annotation", tool }, sticky: false });
    }

    // Mint a fresh CRDT-safe id for a new object — a pure read; the host stamps
    // it into the object it builds before inserting it.
    function mintId(): Promise<string | null> {
        if (store.getState().status !== "ready") return Promise.resolve(null);
        return client.mintId();
    }

    // The id of the page at `index` — a pure read; undefined past the last page
    // or with no document ready.
    function pageIdByIndex(index: number): Promise<string | undefined> {
        if (store.getState().status !== "ready") return Promise.resolve(undefined);
        return client.portable.pageIdByIndex(index);
    }

    // Every page's id, in page order — a pure read; empty with no document ready.
    function pageIds(): Promise<string[]> {
        if (store.getState().status !== "ready") return Promise.resolve([]);
        return client.portable.pageIds();
    }

    // The ids of the current selection — a pure read, the source of truth for
    // "what is selected" (vs a host-side cached copy that can drift).
    async function selectedObjectIds(): Promise<string[]> {
        if (store.getState().status !== "ready") return [];
        return client.portable.selectedObjectIds();
    }

    // Select objects by id — presence only, like a click-select: the worker
    // reports the new geometry with `localChanged: true`, so {@link onSelectionEdit}
    // fires and a sync transport broadcasts it as this peer's selection.
    function selectObjects(page: number, ids: string[]): void {
        if (store.getState().status !== "ready") return;
        client.portable.selectObjects(page, ids);
    }

    // Set the selection to a doc-type-tagged UDocSelection (presentation shapes,
    // etc.) — presence only, the agnostic twin of {@link selectObjects}; the
    // worker reports the new geometry with `localChanged: true`.
    function setSelection(selection: UDocSelection): void {
        if (store.getState().status !== "ready") return;
        client.setSelection(selection);
    }

    // The current selection as the tagged UDocSelection (or `null`) — a pure,
    // doc-type-agnostic read (portable objects, presentation shapes, …).
    async function selection(): Promise<UDocSelection | null> {
        if (store.getState().status !== "ready") return null;
        return client.selection();
    }

    // Clear the selection — presence only, the doc-type-agnostic root verb.
    function clearSelection(): void {
        if (store.getState().status !== "ready") return;
        client.clearSelection();
    }

    // Select a workbook's cells by A1 text — presence, as a click is: the
    // worker reports the selection with `localChanged: true`. The sheet they name
    // is shown, and the selection scrolled into view (`followCell`), as Excel's
    // Name Box does; a refusal rejects, and scrolls nothing.
    async function selectCells(ranges: readonly string[], activeCell?: string): Promise<void> {
        followCell = true;
        let plane: number | null;
        try {
            plane = await client.selectCellAddresses([...ranges], activeCell);
        } catch (error) {
            followCell = false;
            throw error;
        }
        if (plane !== null && plane !== store.getState().currentPlane) await goToPlane(plane);
    }

    function selectedRanges(): readonly string[] {
        return cellAddresses.ranges;
    }

    function activeCellAddress(): string | null {
        return cellAddresses.activeCell;
    }

    // Read the cells an A1 range names, as plain values — a pure read.
    function getCellContent(range: string): Promise<GridCellContentPlain[][]> {
        return client.cellContent(range);
    }

    // Where the cells an A1 range names stand, on the sheet shown or, with
    // `anySheet`, on any.
    function getCellRects(
        range: string,
        options?: { anySheet?: boolean },
    ): Promise<{ range: string; rects: { page: number; rect: PageRect }[] }> {
        return client.cellRects(range, options?.anySheet);
    }

    // Delete / reorder / group / ungroup the current selection (the ribbon's
    // Delete and Arrange commands). Like the canvas drags, these act on the live
    // selection, so they ride the agnostic `executeOnSelection` seam — a no-op
    // worker-side when the selection doesn't suit the edit, so safe to call
    // unconditionally.
    // A page edit from the thumbnails — their menu, a drop, Delete — then the
    // first page it leaves selected brought into view: the page that took a
    // deleted one's place, a new page, the copies, the pages moved.
    async function editPages(edit: SelectionEdit): Promise<void> {
        await commit(() => client.executeOnSelection(edit), announcementOf(edit));
        const pages = store.getState().selectedPages;
        if (pages.length > 0) store.dispatch({ type: "NAVIGATE_TO_PAGE", pageIndex: Math.min(...pages) });
    }

    /** Rename section `id` to `name` — addressed by id, as the header being
     *  edited names it whatever is selected by the time it commits. */
    function renameSlideSection(id: string, name: string): Promise<void> {
        return commit(() => client.execute(Command.renameSlideSection(id, name)));
    }

    /** Start an untitled section at the selected slides, then edit its name in
     *  its header, as the engine leaves it selected. */
    async function addSlideSection(): Promise<void> {
        await editPages({ family: "slide", kind: "createSlideSection", name: i18n.t("thumbnails.untitledSection") });
        const [id] = store.getState().selectedSlideSections;
        if (id !== undefined) store.dispatch({ type: "SET_RENAMING_SLIDE_SECTION", id });
    }

    function deleteSelection(): Promise<void> {
        let edit: SelectionEdit;
        const state = store.getState();
        // A workbook deletes here only what is selected of the text typed into
        // a cell; its grid's cells, rows and columns delete through their own
        // keys and rows.
        if (state.docType === "spreadsheet") {
            if (typingCell()) editCellEntry({ text: { edit: { deleteText: { forward: true } } } });
            return Promise.resolve();
        }
        // A section selection holds its slides' pages too: Delete removes the
        // sections, their slides joining the section before.
        if (state.selectedSlideSections.length > 0) {
            if (!allowsEdit(state.selectionCaps, "slideSection.deleteSlideSections")) return Promise.resolve();
            return editPages({ family: "slideSection", kind: "deleteSlideSections" });
        }
        if (state.selectedPages.length > 0) {
            // The engine keeps a PDF's last page: with every page selected the
            // delete isn't offered, and Delete does nothing.
            if (!allowsEdit(state.selectionCaps, "slide.deleteSlides", "page.deletePages")) return Promise.resolve();
            return editPages(
                state.docType === "presentation"
                    ? { family: "slide", kind: "deleteSlides" }
                    : { family: "page", kind: "deletePages" },
            );
        }
        // Animations go alone: the shapes they play on aren't selected.
        if (allowsEdit(state.selectionCaps, "animation.deleteAnimations"))
            return commit(
                () => client.executeOnSelection({ family: "animation", kind: "deleteAnimations" }),
                "announcement.deleted",
            );
        // A range of text deletes as text. The shape it sits in keeps its own
        // delete live while it holds a caret — it moves and restyles with one
        // in it — but deleting what is selected in it must not take it.
        if (allowsTextEdit(state.selectionCaps, "deleteText")) return deleteSelectionText(true);
        // A block of cells in a table loses its text, whatever rows, columns or
        // table it covers — rows, columns and the table go from the Table tab —
        // and never takes the frame holding it.
        if (allowsTableEdit(state.selectionCaps, "clearCellText"))
            return deleteTableSelection({ client, commit, docType: state.docType });
        if (shapeDocType()) edit = { family: "shape", kind: "deleteShapes" };
        else if (annotationsSelected()) edit = { family: "annotation", kind: "deleteAnnotations" };
        else edit = { family: "object", kind: "deleteObjects" };
        const deletes = allowsEdit(
            state.selectionCaps,
            "shape.deleteShapes",
            "annotation.deleteAnnotations",
            "object.deleteObjects",
        );
        return commit(() => client.executeOnSelection(edit), deletes ? "announcement.deleted" : undefined);
    }

    // Typing at the text caret — the hidden text input's keystrokes and IME
    // commits. The same agnostic executeOnSelection seam: the engine binds the live
    // text selection worker-side, so no offsets cross the boundary. A PDF's page
    // text has its own edits, carried in an `object` edit; a free text's is
    // drawing text, like a slide's, carried in a `common` edit inside an
    // `annotation` one.
    function insertSelectionText(text: string): Promise<void> {
        let edit: SelectionEdit;
        const state = store.getState();
        // A workbook types into the cell being typed into, and text on a
        // selected cell begins an entry there, as a typed character does.
        if (state.docType === "spreadsheet") {
            if (typingCell()) editCellEntry({ text: { edit: { insertText: { text } } } });
            else beginCellEntry("enter", text);
            return Promise.resolve();
        }
        if (shapeDocType()) edit = { family: "text", kind: "insertText", text };
        else if (annotationsSelected()) edit = { family: "text", kind: "insertText", text };
        else edit = { family: "object", kind: "insertObjectText", text };
        const math = typedMathEdit(text, state.selectionCaps);
        if (!math) return commit(() => client.executeOnSelection(edit));
        // Sent with the typing, so no key typed after can come between the two.
        return commit(async () => {
            const [, layout] = await Promise.all([client.executeOnSelection(edit), client.executeOnSelection(math)]);
            return layout;
        });
    }

    function deleteSelectionText(forward: boolean): Promise<void> {
        let edit: SelectionEdit;
        if (shapeDocType()) edit = { family: "text", kind: "deleteText", forward };
        else if (annotationsSelected()) edit = { family: "text", kind: "deleteText", forward };
        else edit = { family: "object", kind: "deleteObjectText", forward };
        return commit(() => client.executeOnSelection(edit));
    }

    // The Annotate tab's Format controls: set the armed annotation tool's style,
    // or restyle the selected annotations — each read back after the last
    // selection report, changed where the control edits, and sent back in one
    // `UpdateAnnotations` without its appearance, which the engine generates
    // afresh. An annotation the change doesn't reach is left out.
    function restyleAnnotations(change: AnnotationStyleChange): Promise<void> {
        const state = store.getState();
        const target = formatTarget(state);
        if (target?.kind === "tool") {
            const style = restyle(annotationStyle(target.tool, state.annotationStyles), change);
            store.dispatch({ type: "SET_ANNOTATION_STYLE", tool: target.tool, style });
            return Promise.resolve();
        }
        if (target?.kind !== "selection") return Promise.resolve();
        const now = new Date();
        const updated = target.annotations.flatMap((annotation) => restyled(annotation, change, now) ?? []);
        if (updated.length === 0) return Promise.resolve();
        return commit(() => client.execute(Command.updateAnnotations(target.page, updated)));
    }

    async function snapshot(): Promise<Uint8Array> {
        return client.snapshot();
    }

    /** The format `call` saves as: `format` when given, else the open document's source format. */
    function formatToSave(call: string, format: FileFormat | undefined): FileFormat {
        const saved = format ?? store.getState().sourceFormat;
        if (saved === null) throw new Error(`${call}: there is no open document with a source format to save as`);
        return saved;
    }

    async function saveToBytes({ format, ...options }: SaveOptions = {}): Promise<Uint8Array> {
        return client.saveToBytes(formatToSave("saveToBytes", format), options);
    }

    async function saveImpact({ format, strategy }: SaveImpactOptions = {}): Promise<SaveImpact> {
        return client.saveImpact(formatToSave("saveImpact", format), strategy);
    }

    async function saveToPackage({ version }: SavePackageOptions = {}): Promise<Uint8Array> {
        return client.saveToPackage(version);
    }

    async function requestRemoteCopy({ format, ...options }: SaveOptions = {}): Promise<Uint8Array> {
        const packageUrl = remotePackageOf("requestRemoteCopy");
        // The last edits made here are on their way there by another connection.
        await collaboration?.sent();
        return remoteCopy(packageUrl, formatToSave("requestRemoteCopy", format), options);
    }

    /**
     * The open document saved as `format`, one of its doc type's, by the
     * engine's strategy for it, a PDF's signatures left out where that is
     * needed and `breakSignatures` lets it. Both saves read their bytes into an
     * ArrayBuffer, never a shared one.
     */
    async function savedCopy(format: FileFormat, breakSignatures = false): Promise<Uint8Array<ArrayBuffer>> {
        // Only the server holds the original of a document opened from it.
        const bytes =
            remotePackage === undefined
                ? await client.saveToBytes(format, { breakSignatures })
                : await requestRemoteCopy({ format, breakSignatures });
        return bytes as Uint8Array<ArrayBuffer>;
    }

    const downloadListeners = new Set<(filename: string) => void>();
    function onDownload(listener: (filename: string) => void): () => void {
        downloadListeners.add(listener);
        return () => downloadListeners.delete(listener);
    }

    async function download({ filename, breakSignatures }: DownloadOptions = {}): Promise<void> {
        // What's typed into a cell is in the file, as it is in one Excel saves.
        if (store.getState().activeCell?.entry != null && !(await saveCellEntry(false, null))) {
            throw new Error("download: what is typed into the active cell can't be saved in it");
        }
        const source = store.getState().sourceFormat;
        if (source === null) throw new Error("download: there is no open document with a source format to save as");
        // Named before the reads, which another open could overtake.
        const opened = sourceFilename;
        const service = localService;
        // The file it was opened from while it is still that file — which only
        // its local collaboration service holds, for one opened from there,
        // asked only while no edit here could still be on its way to it; else
        // a save, in an Office format where its own can't hold the change.
        const original = ((await client.unmodifiedOriginal()) ??
            (service !== undefined && !(await client.isModified())
                ? await localServiceOriginal(service)
                : null)) as Uint8Array<ArrayBuffer> | null;
        const format = original ? source : changedFormat(source);
        const name =
            filename ??
            (format === source ? opened : opened?.replace(/(\.[^.]+)?$/, `.${fileExtension(format)}`)) ??
            `document.${fileExtension(format)}`;
        const bytes = original ?? (await savedCopy(format, breakSignatures));
        const file = new File([bytes], name, { type: mediaType(format) });
        if (shellOptions.onDownload) await shellOptions.onDownload(file);
        else {
            const url = URL.createObjectURL(file);
            const link = document.createElement("a");
            link.href = url;
            link.download = name;
            link.click();
            // Revoked once the click has started the download, not under it.
            setTimeout(() => URL.revokeObjectURL(url));
        }
        for (const listener of downloadListeners) listener(name);
    }

    /** Compose every page left to compose, as compose-ahead would, without waiting for the reader to pause. */
    async function composeAll(): Promise<void> {
        let count = store.getState().firstUncomposedPage;
        for (;;) {
            const layout = await client.updateLayout(count + COMPOSE_BATCH - 1);
            store.dispatch({
                type: "DOC_RELAYOUT",
                pageCount: layout.pageCount ?? null,
                firstUncomposedPage: layout.firstUncomposedPage,
                scrollSize: layout.scrollSize,
            });
            // The pump's safety net: a page that fails to compose never reports
            // complete.
            const grew = layout.firstUncomposedPage > count;
            count = layout.firstUncomposedPage;
            if (layout.complete || !grew) return;
        }
    }

    /**
     * Compose through page index `page` where the document's page count isn't
     * known to reach it, and check there is one: what `method` needs of a page
     * first. Where the engine knows the count up front, the page composes when
     * `method` asks for it.
     */
    async function composeThrough(method: string, page: number): Promise<void> {
        const { pageCountKnown, firstUncomposedPage } = store.getState();
        let { pageCount } = store.getState();
        // Elsewhere a page is known only once composed: compose through it first.
        if (Number.isInteger(page) && !pageCountKnown && page >= firstUncomposedPage) {
            const layout = await client.updateLayout(page);
            store.dispatch({
                type: "DOC_RELAYOUT",
                pageCount: layout.pageCount ?? null,
                firstUncomposedPage: layout.firstUncomposedPage,
                scrollSize: layout.scrollSize,
            });
            pageCount = layout.pageCount ?? layout.firstUncomposedPage;
        }
        checkPage(method, page, pageCount);
    }

    /** Throw, for `method`, unless `page` is the index of one of `pageCount` pages. */
    function checkPage(method: string, page: number, pageCount: number): void {
        if (!Number.isInteger(page) || page < 0 || page >= pageCount) {
            throw new Error(`${method}: there is no page at index ${page}, of ${pageCount}`);
        }
    }

    /**
     * The plane `method` draws page `page` of — the one shown, or the one that
     * going to sheet `sheet` would show — once it's known to have the page.
     */
    async function planeToDraw(method: string, page: number, sheet: number | undefined): Promise<number> {
        const { currentPlane, sheetPlanes } = store.getState();
        if (sheet !== undefined && !(sheet in sheetPlanes)) {
            throw new UDocError(
                "invalidRequest",
                `${method}: there is no sheet at index ${sheet}, of ${sheetPlanes.length}`,
            );
        }
        const plane = sheet === undefined ? currentPlane : await client.sheetPlane(sheet);
        if (plane === currentPlane) await composeThrough(method, page);
        // A sheet's grid is one page, and its paper what it prints on.
        else checkPage(method, page, plane < sheetPlanes.length ? 1 : await client.printPageCount(plane));
        return plane;
    }

    async function renderPage(page: number, scale: number, sheet?: number): Promise<ImageBitmap> {
        if (store.getState().status !== "ready") throw new Error("renderPage: there is no open document to render");
        if (!(scale > 0)) throw new Error(`renderPage: scale ${scale} is not a positive number`);
        return client.renderPagePreview(await planeToDraw("renderPage", page, sheet), page, scale);
    }

    /**
     * Compose by `compose`, then wait for the fonts the composing put on order,
     * and compose again, until none is left — so an export draws the
     * document's own fonts, never the stand-in of one still on order. A landed
     * font lays the composed pages out again, which can move page breaks. Fonts
     * on order already land first: one that landed while `compose` drew would
     * leave none on order to say it drew a stand-in.
     */
    async function composeSettled(compose: () => Promise<void>): Promise<void> {
        await client.settleFonts();
        do await compose();
        while (await client.settleFonts());
    }

    async function exportToBytes(format: ExportFormat, options?: ExportOptions): Promise<Uint8Array> {
        if (store.getState().status !== "ready") throw new Error("exportToBytes: there is no open document to export");
        const printed = printedBy("exportToBytes", options);
        // What shows composes first, a batch at a time, with most of the
        // fonts; then the export itself, which composes whatever else it
        // draws, again if that put more on order.
        await composeSettled(composeAll);
        let bytes!: Uint8Array;
        await composeSettled(async () => {
            bytes = await client.exportToBytes(format, printed);
        });
        return bytes;
    }

    async function exportPageToBytes(
        page: number,
        format: PageExportFormat,
        { sheet, rect }: ExportPageOptions = {},
    ): Promise<Uint8Array> {
        if (store.getState().status !== "ready") {
            throw new Error("exportPageToBytes: there is no open document to export");
        }
        if (format !== "svg" && !(format.png.scale > 0)) {
            throw new Error(`exportPageToBytes: scale ${format.png.scale} is not a positive number`);
        }
        let bytes!: Uint8Array;
        await composeSettled(async () => {
            const plane = await planeToDraw("exportPageToBytes", page, sheet);
            bytes = await client.exportPageToBytes(plane, page, format, rect);
        });
        return bytes;
    }

    async function setPrintSetup(setup: PrintSetup): Promise<void> {
        if (store.getState().status !== "ready") throw new Error("setPrintSetup: there is no open document to print");
        await applyPrintSetup(setup);
        await countProjectPaper();
    }

    /** Set the fields `setup` gives of how the document prints, resolving
     *  once the store has them all. */
    async function applyPrintSetup(setup: PrintSetup): Promise<void> {
        store.dispatch({ type: "SET_PRINT_SETUP", setup: await client.setPrintSetup(setup) });
    }

    /**
     * `options`, `call`'s, as the engine takes them: a deck prints the view named
     * by its print layout, and a schedule's is named as it is. With none named, a
     * deck prints its slides and a schedule its tasks, whichever view shows.
     * Throws for a view the open document has no print of.
     */
    function printedBy(
        call: string,
        { view, ...options }: ExportOptions = {},
    ): NonNullable<Parameters<typeof client.exportToBytes>[1]> {
        const { docType } = store.getState();
        if (docType !== "presentation" && docType !== "project") return options;
        const named = view ?? (docType === "project" ? "task" : "normal");
        if (docType === "project" && isProjectView(named)) return { ...options, view: named };
        if (docType === "presentation" && named === "normal") return { ...options, layout: "slides" };
        if (docType === "presentation" && named === "notesPage") return { ...options, layout: "notesPages" };
        throw new UDocError("invalidRequest", `${call}: the open document doesn't print a view "${String(view)}"`);
    }

    const printListeners = new Set<(pageCount: number) => void>();
    function onPrint(listener: (pageCount: number) => void): () => void {
        printListeners.add(listener);
        return () => printListeners.delete(listener);
    }

    /**
     * The paper a print goes on by `options`: composed with the fonts its pages
     * name, as an export's are. Where they are the ones on screen, they compose a
     * batch at a time, so the reader's page count is the one printed — but for a
     * sheet's, which is cut without composing it whole.
     */
    async function printPaper(options: ExportOptions = {}): Promise<Paper> {
        const by = printedBy("print", options);
        const state = store.getState();
        const { docType, currentPlane: shown, sheetPlanes, planeKinds } = state;
        // A sheet's index is its grid's plane, and any other document prints the
        // same from each plane of a view.
        const viewed = by.view ? planeOfProjectView(by.view, "normal") : shown;
        const planes = docType === "spreadsheet" ? new Set(options.sheets ?? sheetPlanes.keys()) : [viewed];
        for (const sheet of docType === "spreadsheet" ? planes : []) {
            if (!(sheet in sheetPlanes)) {
                throw new UDocError(
                    "invalidRequest",
                    `print: there is no sheet at index ${sheet}, of ${sheetPlanes.length}`,
                );
            }
        }
        const onScreen = (await client.printPlane(viewed, by)) === shown;
        const pages: PaperPage[] = [];
        await composeSettled(async () => {
            if (onScreen && docType !== "spreadsheet") await composeAll();
            pages.length = 0;
            for (const plane of planes) {
                const count = await client.printPageCount(plane, by);
                for (let page = 0; page < count; page++) pages.push({ plane, page });
            }
        });
        // A deck prints a page a slide, so in any view it's the slide shown: in
        // its Slide Master view, the one that was entered from. Elsewhere none is
        // shown by a sheet's grid, a word document's pageless view or a
        // schedule's table.
        if (docType !== "presentation" && !onScreen) return { pages, current: null };
        const plane = docType === "spreadsheet" ? currentSheetOf(state) : viewed;
        const at = viewOfPlane(planeKinds, shown) === "slideMaster" ? slideBeforeMasters : store.getState().pageIndex;
        const current = pages.findIndex((paper) => paper.plane === plane && paper.page === at);
        return { pages, current: current < 0 ? null : current };
    }

    async function print(options?: PrintOptions): Promise<void> {
        const state = store.getState();
        const { status, docType, pageSubset, printSetup, planeVisibility } = state;
        if (status !== "ready") throw new Error("print: there is no open document to print");
        const chosen = options ?? (headless ? {} : undefined);
        // The dialog opens on the current sheet, as Excel's print does, on the
        // view of a schedule shown, as MS Project's does, and on a deck's slides.
        const current = { sheets: [currentSheetOf(state)] };
        const view = docType === "presentation" ? "normal" : projectViewOf(state);
        const finding = printPaper(chosen ?? (view === null ? current : { view }));
        if (!(await busyModal.hold(i18n.t("busy.preparingPrint"), finding))) return;
        const paper = await finding;
        if (paper.pages.length === 0) throw new Error("print: the open document has no pages to print");
        if (chosen) {
            await printPages(chosen, paper);
            return;
        }
        const { paper: size, timescale } = printSetup;
        printModal.open({
            paper,
            pageSubset,
            pageNoun: profileFor(docType).pageNoun,
            firstSlideNumber: state.firstSlideNumber,
            setup: docType === "project" ? { paper: size, timescale } : {},
            onSetup: applyPrintSetup,
            view,
            onView: (view) => printPaper({ view }),
            onSheets:
                docType === "spreadsheet"
                    ? // All of them are those with a tab.
                      (sheets) =>
                          printPaper(
                              sheets === "current"
                                  ? current
                                  : {
                                        sheets: [...planeVisibility.keys()].filter(
                                            (sheet) => planeVisibility[sheet] === "visible",
                                        ),
                                    },
                          )
                    : null,
            onPrint: (chosen, paper) =>
                void printPages(chosen, paper).catch((error: unknown) => console.error("udoc: printing failed", error)),
        });
    }

    /** Print the pages `options` names of `paper`, which a print goes on. */
    async function printPages(options: PrintOptions, paper: Paper): Promise<void> {
        // A workbook shows every page, so the pages shown are a document's.
        const { sourceFormat, pageSubset } = store.getState();
        const pageCount = paper.pages.length;
        const pages = options.pages ?? pageSubset ?? [...paper.pages.keys()];
        if (pages.length === 0) throw new Error("print: no pages to print");
        const missing = pages.find((page) => !Number.isInteger(page) || page < 0 || page >= pageCount);
        if (missing !== undefined) throw new Error(`print: there is no page at index ${missing}, of ${pageCount}`);
        const left = pages.find((page) => !showsPage(pageSubset, page));
        if (left !== undefined) throw new Error(`print: page ${left} is not one the document shows`);
        const quality = options.quality ?? "standard";
        const title = sourceFilename?.replace(/\.[^.]+$/, "");
        // Every page of a PDF at standard quality prints as the PDF itself,
        // through the browser's own viewer — vectors, not a rendering — as the
        // viewer's print did.
        // A watermark is drawn, not saved: with one set, the print is rendered.
        // So are the pages shown, with some left out: the PDF holds them all.
        if (
            sourceFormat === "pdf" &&
            options.pages === undefined &&
            pageSubset === null &&
            quality === "standard" &&
            !watermarked
        ) {
            const saving = savedCopy("pdf");
            if (!(await busyModal.hold(i18n.t("busy.preparingPrint"), saving))) return;
            // A PDF that can't be saved — one opened from a package keeps no
            // original to save over — prints rendered instead.
            const bytes = await saving.catch(() => null);
            if (bytes !== null) {
                await printPdf(bytes, title);
                for (const listener of printListeners) listener(pages.length);
                return;
            }
        }
        await printRendered(
            pages.map((page) => paper.pages[page]!),
            PRINT_DPI[quality],
            title,
            printedBy("print", options),
        );
    }

    /** Render `pages`, the paper's printed `by`, at `dpi`, one at a time under the
     *  busy hold, and print them. */
    async function printRendered(
        pages: readonly PaperPage[],
        dpi: number,
        title: string | undefined,
        by: ReturnType<typeof printedBy>,
    ): Promise<void> {
        const printed: PrintPage[] = [];
        let cancelled = false;
        const preparing =
            profileFor(store.getState().docType).pageNoun === "Slide" ? "busy.preparingSlide" : "busy.preparingPage";
        const rendering = (async () => {
            for (const [i, { plane, page }] of pages.entries()) {
                if (cancelled) return;
                busyModal.relabel(i18n.t(preparing, { page: i + 1, count: pages.length }));
                // Again where it named a font not here yet: counting a sheet's
                // pages composes none but the first.
                let bitmap: ImageBitmap | undefined;
                await composeSettled(async () => {
                    bitmap?.close();
                    bitmap = await client.renderPrintPage(plane, page, dpi / 72, by);
                });
                printed.push(await printPageOf(bitmap!, dpi));
            }
        })();
        cancelled = !(await busyModal.hold(i18n.t(preparing, { page: 1, count: pages.length }), rendering));
        try {
            await rendering;
        } catch (error) {
            for (const page of printed) URL.revokeObjectURL(page.url);
            throw error;
        }
        if (cancelled) {
            for (const page of printed) URL.revokeObjectURL(page.url);
            return;
        }
        await printImages(printed, title);
        for (const listener of printListeners) listener(pages.length);
    }

    async function requestRemoteCheckpoint(): Promise<RemoteCheckpointResponse> {
        if (openedCheckpoint) throw new Error("requestRemoteCheckpoint: the open document is a checkpoint already");
        return remoteCheckpoint(remotePackageOf("requestRemoteCheckpoint"));
    }

    /** The package resource the open document was opened from, for `call`, which asks its server. */
    function remotePackageOf(call: string): string {
        if (remotePackage === undefined) throw new Error(`${call}: the open document wasn't opened from a server`);
        return remotePackage;
    }

    async function versionVector(): Promise<Uint8Array> {
        return client.versionVector();
    }

    async function patchSince(peer: Uint8Array): Promise<Uint8Array> {
        return client.patchSince(peer);
    }

    async function presence(): Promise<Uint8Array> {
        return client.presence();
    }

    async function mergePresence(data: Uint8Array): Promise<void> {
        if (store.getState().status !== "ready") return;
        // No layout refresh: presence changes no document state. The merged
        // peer selections ride back on the worker's selection report.
        await client.mergePresence(data);
    }

    async function refreshPresence(): Promise<void> {
        if (store.getState().status !== "ready") return;
        await client.refreshPresence();
    }

    async function withdrawPresence(): Promise<Uint8Array> {
        return client.withdrawPresence();
    }

    // This one's pointer, shared with the collaboration joined while the
    // store's `pointerSharing` says so. Each move is sent latest-wins: one
    // `setPointer` in flight, and the newest point (or a clear, `null`) queued
    // behind it, so a fast pointer never queues a backlog.
    let pointerSending = false;
    /** The point waiting to be sent, `null` for a clear, `undefined` for none. */
    let pointerQueued: { x: number; y: number } | null | undefined;
    const pointerListeners = new Set<(presence: Uint8Array) => void>();
    function onPointer(listener: (presence: Uint8Array) => void): () => void {
        pointerListeners.add(listener);
        return () => pointerListeners.delete(listener);
    }

    /** Share the pointer at canvas-local `at`, or clear it (`null`), while sharing. */
    function sharePointer(at: { x: number; y: number } | null): void {
        if (store.getState().pointerSharing) queuePointer(at);
    }

    /** Send the pointer at `at`, or its clear, while joined. */
    function queuePointer(at: { x: number; y: number } | null): void {
        if (collaboration === undefined || store.getState().status !== "ready") return;
        pointerQueued = at;
        if (!pointerSending) sendQueuedPointer();
    }

    function sendQueuedPointer(): void {
        if (pointerQueued === undefined) return;
        const at = pointerQueued;
        pointerQueued = undefined;
        pointerSending = true;
        void (at ? client.setPointer(at.x, at.y) : client.clearPointer())
            .then(
                (presence) => {
                    for (const listener of pointerListeners) listener(presence);
                },
                (err: unknown) => console.error("udoc: sharing the pointer failed", err),
            )
            .finally(() => {
                pointerSending = false;
                sendQueuedPointer();
            });
    }

    function setEnablePointerSharing(enabled: boolean): void {
        store.dispatch({ type: "SET_POINTER_SHARING", enabled });
    }

    // Let a press in view mode select text, or not. Turned off, a text
    // selection the user made goes, unless it is back on by the time the
    // selection is read; a selection of anything else stays.
    function setEnableTextSelection(enabled: boolean): void {
        store.dispatch({ type: "SET_TEXT_SELECTION_ENABLED", enabled });
        if (enabled || textSelectable(store.getState()) || store.getState().status !== "ready") return;
        void client
            .selection()
            .then((selection) => {
                if (isTextSelection(selection) && !textSelectable(store.getState())) clearSelection();
            })
            .catch(() => {});
    }

    function setShowPeerPointers(show: boolean): void {
        store.dispatch({ type: "SET_PEER_POINTERS_VISIBLE", visible: show });
    }

    // Sharing stopped — by the host or the people menu — clears the pointer
    // for the others.
    const unsubPointerSharing = subscribeSelector(
        store,
        (state) => state.pointerSharing,
        (sharing) => {
            if (!sharing) queuePointer(null);
        },
    );

    // The local user's display name, from {@link setUserInfo}: the author of
    // the annotations drawn here. Null until the host sets one.
    let userName: string | null = null;

    // Whether a print must be rendered to carry one, from {@link setWatermarks}.
    let watermarked = false;

    async function setWatermarks(watermarks: readonly Watermark[]): Promise<void> {
        await client.setWatermarks(watermarks);
        watermarked = watermarks.length > 0;
    }

    function setUserInfo(name: string): void {
        // Sticky in the worker, so it's fine before a document is open — it
        // applies to whatever opens next, and the host re-broadcasts presence.
        userName = name;
        client.setUserInfo(name);
        store.dispatch({ type: "SET_USER_NAME", name });
    }

    async function opaquePartsSince(peer: Uint8Array): Promise<Uint8Array> {
        return client.opaquePartsSince(peer);
    }

    async function mergeOpaqueParts(data: Uint8Array): Promise<void> {
        if (store.getState().status !== "ready") return;
        // Content, not an edit: a picture whose image just arrived repaints.
        const layout = await client.mergeOpaqueParts(data);
        store.dispatch({
            type: "DOC_RELAYOUT",
            pageCount: layout.pageCount ?? null,
            firstUncomposedPage: layout.firstUncomposedPage,
            scrollSize: layout.scrollSize,
        });
    }

    async function merge(data: Uint8Array): Promise<void> {
        if (store.getState().status !== "ready") return;
        const layout = await client.merge(data);
        store.dispatch({
            type: "DOC_RELAYOUT",
            pageCount: layout.pageCount ?? null,
            firstUncomposedPage: layout.firstUncomposedPage,
            scrollSize: layout.scrollSize,
        });
        // Note: deliberately no editListeners fire — a merge is a remote edit,
        // and re-broadcasting it would ping-pong between synced peers.
    }

    // The collaboration the open document is in, if any, as it was joined: the
    // channel to it, the name joined as, and the release of what joining held —
    // a local collaboration service, kept while this one is paused. It belongs
    // to that document: opening another, closing it, or destroying the UI
    // leaves it.
    let joinedTo:
        | { openChannel: OpenChannel; name: string; release: () => void; catchUp: (() => Promise<void>) | undefined }
        | undefined;
    // The connection to it while joined; none while paused.
    let collaboration: Collaboration | undefined;
    const collaborationListeners = new Set<(event: CollaborationEvent) => void>();
    function onCollaboration(listener: (event: CollaborationEvent) => void): () => void {
        collaborationListeners.add(listener);
        return () => collaborationListeners.delete(listener);
    }

    function joinRemoteCollaboration(url: string, name: string): void {
        const target = new URL(url, location.href);
        join(webSocketChannel(target), name, undefined, () => catchUpTo(target));
    }

    /** Come back from behind the log's cut of the document at udoc-server's collaboration `url`. */
    async function catchUpTo(url: URL): Promise<void> {
        const { logs, version } = await fetchCutLogs(url, (await client.baselineVersion()) ?? 0);
        const layout = await client.catchUp(logs, version);
        store.dispatch({
            type: "DOC_RELAYOUT",
            pageCount: layout.pageCount ?? null,
            firstUncomposedPage: layout.firstUncomposedPage,
            scrollSize: layout.scrollSize,
        });
    }

    function joinLocalCollaboration(id: string, name: string): void {
        const service = localCollaborationService(id);
        join(
            (events) => service.openChannel(events),
            name,
            () => service.hold(),
        );
    }

    /**
     * Join the collaboration `openChannel` connects to, as `name`, leaving any
     * other first — holding what `hold` holds until this one leaves.
     */
    function join(
        openChannel: OpenChannel,
        name: string,
        hold?: () => () => void,
        catchUp?: () => Promise<void>,
    ): void {
        if (store.getState().status !== "ready") throw new Error("joining a collaboration needs an open document");
        if (openedCheckpoint) throw new Error("the open document is a checkpoint, which joins no collaboration");
        void leaveCollaboration();
        joinedTo = { openChannel, name, release: hold?.() ?? (() => {}), catchUp };
        connect(joinedTo);
    }

    /** Connect to the collaboration `to` — on joining it, and on resuming. */
    function connect(to: { openChannel: OpenChannel; name: string; catchUp: (() => Promise<void>) | undefined }): void {
        setUserInfo(to.name);
        const joined = joinCollaboration(
            {
                versionVector,
                patchSince,
                merge,
                opaquePartsSince,
                mergeOpaqueParts,
                presence,
                mergePresence,
                refreshPresence,
                withdrawPresence,
                onEdit,
                onSelectionEdit,
                onPointer,
            },
            to.openChannel,
            (event) => {
                // A leave sets its own status: `paused`, or `none`.
                if (collaboration === joined && event.type !== "left") {
                    if (event.type === "failed") {
                        collaboration = undefined;
                        joinedTo?.release();
                        joinedTo = undefined;
                    }
                    const status = event.type === "failed" ? "none" : event.type;
                    store.dispatch({ type: "SET_COLLABORATION", collaboration: status });
                }
                for (const listener of collaborationListeners) listener(event);
            },
            to.catchUp,
        );
        collaboration = joined;
        store.dispatch({ type: "SET_COLLABORATION", collaboration: "joined" });
    }

    /** Pause co-editing: leave the collaboration, keeping how to join it again. */
    function pauseCollaboration(): void {
        const joined = collaboration;
        if (!joined) return;
        collaboration = undefined;
        void joined.leave();
        store.dispatch({ type: "SET_COLLABORATION", collaboration: "paused" });
    }

    /** Resume co-editing: join the collaboration paused out of again. */
    function resumeCollaboration(): void {
        if (collaboration || !joinedTo || store.getState().status !== "ready") return;
        connect(joinedTo);
    }

    /**
     * Leave the collaboration, joined or paused, releasing what joining held.
     * Returns the leave under way while joined — the withdrawal of this one's
     * presence, sent before the channel closes.
     */
    function leaveCollaboration(): Promise<void> | undefined {
        const leaving = collaboration?.leave();
        collaboration = undefined;
        joinedTo?.release();
        joinedTo = undefined;
        store.dispatch({ type: "SET_COLLABORATION", collaboration: "none" });
        return leaving;
    }

    function close(): void {
        openInFlight?.abort();
        openInFlight = null;
        void leaveCollaboration();
        passwordModal.dismiss();
        delimiterModal.dismiss();
        signaturesModal.dismiss();
        remotePackage = undefined;
        localService = undefined;
        openedCheckpoint = false;
        sourceFilename = undefined;
        formWidgets = new Map();
        formAlternateNames = new Map();
        filling = null;
        canvas.setOverlay("udoc:form-field", formFieldSource, { aboveSelection: true });
        resetMedia();
        closeExtensionDocument();
        client.close();
        store.dispatch({ type: "CLOSE_DOC" });
    }

    /** Run a ribbon menu row's intent: an Annotate tab restyle, or the
     *  extension's own. */
    function runMenuAction(action: MenuAction): void {
        switch (action.kind) {
            case "extension":
                extension?.menuAction(action.action);
                break;
            case "setLayoutMode":
                store.dispatch({ type: "SET_LAYOUT_MODE", mode: action.mode });
                break;
            case "startSlideShow":
                store.dispatch({
                    type: "START_SLIDE_SHOW",
                    slide: action.fromCurrent ? store.getState().pageIndex : null,
                });
                break;
            case "setRevisionDisplayMode":
            case "toggleRevisionFilter": {
                const display = revisionDisplayOf(store.getState());
                if (!display) break;
                const change =
                    action.kind === "setRevisionDisplayMode"
                        ? { mode: action.mode }
                        : { [action.filter]: !display[action.filter] };
                store.dispatch({ type: "SET_REVISION_DISPLAY", display: { ...display, ...change } });
                toDocument();
                break;
            }
            case "setProjectView":
                store.dispatch({
                    type: "SET_CURRENT_PLANE",
                    plane: planeOfProjectView(action.view, projectLayoutOf(store.getState()) ?? "normal"),
                });
                break;
            case "setProjectBaseline":
                client.project.setBaseline(action.project, action.shown);
                store.dispatch({ type: "SET_PROJECT_BASELINE", project: action.project, shown: action.shown });
                break;
            case "setGanttTimescale":
                ganttPane.setTimescale(action.unit);
                // Its pages take the zoom, in place of fitting a page's width.
                if (projectLayoutOf(store.getState()) === "pageLayout") void setPrintSetup({ timescale: "asShown" });
                break;
            case "setProjectColumnShown": {
                const view = projectViewOf(store.getState());
                if (view === null) break;
                client.project.setColumnShown(view, action.field, action.shown);
                store.dispatch({ type: "SET_PROJECT_COLUMN_SHOWN", field: action.field, shown: action.shown });
                break;
            }
            case "setProjectDateFormat":
                client.project.setDateFormat(action.pattern);
                store.dispatch({ type: "SET_PROJECT_DATE_FORMAT", pattern: action.pattern });
                break;
            case "setProjectDurationUnit":
                client.project.setDurationUnit(action.unit);
                store.dispatch({ type: "SET_PROJECT_DURATION_UNIT", unit: action.unit });
                break;
            case "setProjectCostFormat":
                client.project.setCostFormat(action.costs);
                store.dispatch({ type: "SET_PROJECT_COST_FORMAT", costs: action.costs });
                break;
            case "setPrintSetup":
                void setPrintSetup(action.setup);
                break;
            case "copy":
                clipboard.copy();
                break;
            case "selectionEdit":
                if (isRefusableSheetEdit(action.edit)) void editSheetGrid(action.edit);
                else void editPages(action.edit);
                break;
            case "toggleSlidesHidden":
                // Show the slides again when every one is hidden, else hide
                // them all — a selection of both hides the shown ones.
                void editPages({
                    family: "slide",
                    kind: "setSlideHidden",
                    hidden: !store.getState().selectedSlidesHidden,
                });
                break;
            case "addSlideSection":
                void addSlideSection();
                break;
            case "renameSlideSection": {
                const [id] = store.getState().selectedSlideSections;
                if (id !== undefined) store.dispatch({ type: "SET_RENAMING_SLIDE_SECTION", id });
                break;
            }
            case "moveSlideSections": {
                // The first selected section a place up or down, the rest
                // following it as one run.
                const [first] = commandContext(store.getState()).slideSections.selected;
                if (first !== undefined)
                    void editPages({ family: "slideSection", kind: "reorderSlideSections", to: first + action.by });
                break;
            }
            case "collapseSlideSections": {
                const ids = store.getState().slideSections.map((section) => section.id);
                store.dispatch({ type: "SET_SLIDE_SECTIONS_COLLAPSED", ids, collapsed: action.collapsed });
                break;
            }
            case "removeAllSlideSections": {
                // Every section by id, keeping the slides — a deck-wide act,
                // whatever is selected.
                const ids = store.getState().slideSections.map((section) => section.id);
                void commit(() => client.execute(Command.deleteSlideSections(ids, false)), "announcement.deleted");
                break;
            }
            // The sheet tab menu's, on the current sheet. Insert puts the
            // worksheet before it, as Excel's does.
            case "insertSheet":
                void insertSheet(true);
                break;
            case "deleteSheet":
                void editSheet(
                    currentSheetOf(store.getState()),
                    (id) => Command.deleteSheets([id]),
                    "announcement.deleted",
                );
                break;
            case "renameSheet":
                store.dispatch({ type: "SET_RENAMING_SHEET", sheet: currentSheetOf(store.getState()) });
                break;
            case "setSheetTabColor":
                void colorSheetTab(currentSheetOf(store.getState()), action.color);
                break;
            case "hideSheet":
                void editSheet(currentSheetOf(store.getState()), (id) => Command.setSheetState([id], "hidden"));
                break;
            case "unhideSheet":
                void unhideSheet(action.sheet);
                break;
        }
    }

    // Undo / redo are routed from the top toolbar's history buttons; a menu
    // row's intent runs on the selection.
    ribbon.setCallbacks({
        onHistory: (op) => void history(op),
        onMenuAction: runMenuAction,
        onAnnotationStyle: (change) => void restyleAnnotations(change),
        onMarkup: (tool) => void markupCommand(tool),
    });
    // The document the toolbar's Download and Print act on in place of the
    // shell's own while the extension shows it — a template's preview.
    let standIn: DocumentStandIn | null = null;
    toolbar.setCallbacks({
        onHistory: (op) => void history(op),
        onPauseCollaboration: pauseCollaboration,
        onResumeCollaboration: resumeCollaboration,
        onDownload: () =>
            void (
                standIn ? standIn.download() : downloadAsking({ download, saveImpact, ask: signaturesModal.ask })
            ).catch((error: unknown) => console.error("udoc: the download failed", error)),
        onPrint: () =>
            void (standIn ? standIn.print() : print()).catch((error: unknown) =>
                console.error("udoc: printing failed", error),
            ),
        onMenuAction: runMenuAction,
    });

    // The copy half of the clipboard, in view mode as in edit — a viewer copies
    // the text it selects; the extension's cut and paste build on it.
    const clipboard = createClipboardCopy(client, store, canvas.clipboardSink, canvas.focusClipboardSink);

    // The canvas context menu, opened by a right-click on the canvas in either
    // mode — the extension's rows, else the shell's. Parented on the root (it
    // positions against the whole shell, like the dialogs) rather than in the
    // viewport, so it can overhang the canvas near an edge.
    const contextMenu = createContextMenu(i18n);
    contextMenu.mount(layout, store);
    contextMenu.setCallbacks({ onMenuAction: runMenuAction });

    // The extension, onto the shell built whole.
    const unmountExtension = extension?.mount({
        root: layout,
        modeSlot: toolbar.modeSlot,
        store,
        client,
        commit,
        announce: announcer.announce,
        hold: (message, work) => busyModal.hold(message, work),
        annotationsSelected,
        deleteSelection,
        runMenuAction,
        openContextMenu: contextMenu.open,
        openMenuFrom: contextMenu.openFrom,
        insertSelectionText,
        followTextLink: (link) => followTextLink(link, store.getState().pageIndex),
        setStandIn: (next) => {
            standIn = next;
            store.dispatch({ type: "SET_STAND_IN", standIn: next !== null });
        },
        filename: () => sourceFilename,
        remotePackage: () => remotePackage,
        clipboardSink: canvas.clipboardSink,
        focusClipboardSink: canvas.focusClipboardSink,
        toDocument,
        clipboard,
        recentPaint: ribbon.recentPaint,
        pushRecent: ribbon.pushRecent,
        setOverlay: canvas.setOverlay,
        removeOverlay: canvas.removeOverlay,
        hoveredPage: canvas.hoveredPage,
        pageView: canvas.pageView,
        selectionKeepOut: canvas.selectionKeepOut,
    });

    store.dispatch({ type: "__INIT__" });

    function destroy(): void {
        destroyed = true;
        openInFlight?.abort();
        closeExtensionDocument();
        pageAnnotations.destroy();
        pageAnnotationListeners.clear();
        unsubComposed();
        // The worker outlives the rest until the leave has sent the withdrawal
        // of this one's presence, which the worker makes — so the others drop it
        // at once rather than on its timeout.
        const leaving = leaveCollaboration();
        unsubSystemTheme();
        layout.removeEventListener("keydown", handleKeyDown);
        for (const type of ACTIVITY_INPUTS) layout.removeEventListener(type, noteInput, { capture: true });
        panelOverlay.removeEventListener("click", handleOverlayClick);
        unsubChrome();
        unsubPanelFocus();
        unsubSelectionEdit();
        unsubDocumentChanged();
        unsubPageMedia();
        unsubDocumentChangedMedia();
        unsubCommentMarkers();
        unsubDocumentChangedMarkers();
        unsubFontsMarkers();
        unsubResizedMarkers();
        unsubDocumentOpenedMarkers();
        unsubShowComments();
        unsubOpenCommentMarkers();
        unsubMediaMode();
        unsubCommentsShown();
        if (commentsPending !== null) cancelAnimationFrame(commentsPending);
        unsubRevisionsChanged();
        unsubRevisionsShown();
        unsubAutomationChanged();
        unsubAutomationOpened();
        unsubDataBindingsChanged();
        unsubDataBindingsShown();
        unsubDataBindingsOpened();
        if (dataBindingsPending !== null) cancelAnimationFrame(dataBindingsPending);
        unsubRevisionGroupMove();
        unsubRevisionStart();
        unsubSelectionRevisions();
        if (selectionRevisionsPending !== null) cancelAnimationFrame(selectionRevisionsPending);
        if (revisionsPending !== null) cancelAnimationFrame(revisionsPending);
        unsubSearchEdited();
        unsubSlideSectionsEdited();
        unsubSlideSectionsOpened();
        unsubCurrentSlidePlaysEdited();
        unsubCurrentSlidePlaysShown();
        unsubSearchFonts();
        unsubSearchOpened();
        unsubSearchProjectView();
        unsubSearchNav();
        if (searchRerun !== null) cancelAnimationFrame(searchRerun);
        unsubHistory();
        unsubPeers();
        unsubPointerSharing();
        unsubPlaneLoaded();
        unsubPlanes();
        unsubPlacement();
        unsubViewControlsComposition();
        unsubStatusBar();
        unsubSpacing();
        unmountExtension?.();
        contextMenu.destroy();
        clipboard.destroy();
        unsubCommentPopup();
        unsubNav();
        unsubScrollMode();
        unsubDefaultScrollMode();
        unsubLayoutMode();
        unsubPageRotation();
        unsubFormattingMarks();
        unsubRevisionDisplay();
        unsubDefaultFit();
        unsubDpi();
        unsubPlane();
        unsubPaintedPlane();
        unsubProjectColumns();
        unsubPlaneStatus();
        unsubPageBorder();
        unsubPagelessBackdrop();
        unsubPageWidth();
        unsubPerf();
        unsubPerfToggle();
        effects.destroy();
        vScrollbar.destroy();
        hScrollbar.destroy();
        viewControls.destroy();
        floatingToolbar.destroy();
        sheetTabs.destroy();
        notesPane.destroy();
        ganttPane.destroy();
        formulaBar.destroy();
        statusBar.destroy();
        for (const tether of tethers) tether.destroy();
        rightPanel.destroy();
        leftPanel.destroy();
        canvas.destroy();
        printModal.destroy();
        busyModal.destroy();
        loadingOverlay.destroy();
        announcer.destroy();
        focusTooltip.destroy();
        passwordModal.destroy();
        delimiterModal.destroy();
        signaturesModal.destroy();
        licenseNotice.destroy();
        unwatchScreens();
        unsubSlideShowSetup();
        slideShowSetupModal.destroy();
        slideShow.destroy();
        ribbon.destroy();
        annotationBar.destroy();
        toolbar.destroy();
        if (leaving) void leaving.finally(() => client.destroy());
        else client.destroy();
        ownForm.remove();
    }

    return {
        store,
        getState: store.getState,
        dispatch: store.dispatch,
        onPageViews: (listener) => client.onPageViews(listener),
        openSource,
        openRemote,
        openLocal,
        registerFonts: (fonts) => client.registerFonts(fonts),
        registerExtensionDocument: (registered) => extensionDocuments.register(registered),
        history,
        mintId,
        selectedObjectIds,
        selectObjects,
        setSelection,
        selection,
        selectCells,
        selectedRanges,
        activeCellAddress,
        getCellContent,
        getCellRects,
        clearSelection,
        execute,
        listTools: (options) => client.listTools(options),
        callTool,
        snapshot,
        saveToBytes,
        saveImpact,
        saveToPackage,
        requestRemoteCopy,
        download,
        onDownload,
        print,
        setPrintSetup,
        onPrint,
        renderPage,
        exportToBytes,
        exportPageToBytes,
        pageAnnotations,
        onPageAnnotationEvent: (listener) => {
            pageAnnotationListeners.add(listener);
            return () => pageAnnotationListeners.delete(listener);
        },
        search,
        clearSearch,
        find,
        getPageText,
        getPageTextQuads,
        setPageSubset,
        searchNext: (scrollAlignment) =>
            store.dispatch({ type: "SEARCH_NEXT", ...(scrollAlignment ? { scrollAlignment } : {}) }),
        searchPrev: (scrollAlignment) =>
            store.dispatch({ type: "SEARCH_PREV", ...(scrollAlignment ? { scrollAlignment } : {}) }),
        setSearchActiveIndex: (index, scrollAlignment) =>
            store.dispatch({ type: "SET_SEARCH_ACTIVE_INDEX", index, ...(scrollAlignment ? { scrollAlignment } : {}) }),
        setSearchScrollAlignment: (alignment) => store.dispatch({ type: "SET_SEARCH_SCROLL_ALIGNMENT", alignment }),
        setNavigationScrollAlignment: (alignment) =>
            store.dispatch({ type: "SET_NAVIGATION_SCROLL_ALIGNMENT", alignment }),
        goToDestination: (destination, scrollAlignment) =>
            follow(client, store, { action: null, destination }, openUrl, scrollAlignment),
        goToRect: (page, rect, scrollAlignment) => client.goToRectAndWait(page, rect, scrollAlignment),
        goToSheet,
        searchMatchSelection: (match) => client.searchMatchSelection(match.location),
        requestRemoteCheckpoint,
        versionVector,
        patchSince,
        merge,
        opaquePartsSince,
        mergeOpaqueParts,
        presence,
        mergePresence,
        setUserInfo,
        setWatermarks,
        onEdit,
        onSelectionEdit,
        joinRemoteCollaboration,
        joinLocalCollaboration,
        leaveCollaboration,
        pauseCollaboration,
        resumeCollaboration,
        onCollaboration,
        setEnablePointerSharing,
        setEnableTextSelection,
        setShowPeerPointers,
        setOverlay: canvas.setOverlay,
        removeOverlay: canvas.removeOverlay,
        setTheme: (theme) => store.dispatch({ type: "SET_THEME", theme }),
        // The toolbar's fullscreenchange listener keeps `isFullscreen` in step.
        setFullscreen: (fullscreen) => {
            if (fullscreen === (document.fullscreenElement === layout)) return Promise.resolve();
            return fullscreen ? layout.requestFullscreen() : document.exitFullscreen();
        },
        startSlideShow: (slide, { fill, presenterView, noExit }) =>
            store.dispatch({ type: "START_SLIDE_SHOW", slide, fill, presenterView, noExit }),
        endSlideShow: () => store.dispatch({ type: "END_SLIDE_SHOW" }),
        setScrollMode: (mode) => {
            store.dispatch({ type: "SET_DEFAULT_SCROLL_MODE", mode });
            store.dispatch({
                type: "SET_SCROLL_MODE",
                mode: mode ?? defaultScrollModeForDocType(store.getState().docType ?? undefined),
            });
        },
        setLayoutMode: (mode) => store.dispatch({ type: "SET_LAYOUT_MODE", mode }),
        setPageRotation: (rotation) => store.dispatch({ type: "SET_PAGE_ROTATION", rotation }),
        setShowFormattingMarks: (visible) => store.dispatch({ type: "SET_SHOW_FORMATTING_MARKS", visible }),
        setRevisionDisplay: (display) => store.dispatch({ type: "SET_REVISION_DISPLAY", display }),
        setPageGap: (gap) => store.dispatch({ type: "SET_PAGE_GAP", gap }),
        setFit: (fit) => {
            store.dispatch({ type: "SET_DEFAULT_FIT", fit });
            if (store.getState().status !== "ready") return;
            store.dispatch({
                type: "SET_FIT",
                fit: fit ?? defaultFitForDocType(store.getState().docType ?? undefined),
            });
        },
        setZoom: (zoom) => store.dispatch({ type: "SET_ZOOM", zoom }),
        zoomIn: () => store.dispatch({ type: "ZOOM_IN" }),
        zoomOut: () => store.dispatch({ type: "ZOOM_OUT" }),
        setMinZoom: (zoom) => store.dispatch({ type: "SET_MIN_ZOOM", zoom }),
        setMaxZoom: (zoom) => store.dispatch({ type: "SET_MAX_ZOOM", zoom }),
        setDpi: (dpi) => store.dispatch({ type: "SET_DPI", dpi }),
        openPanel: (panel) => store.dispatch({ type: "OPEN_PANEL", panel }),
        closePanel: () => store.dispatch({ type: "CLOSE_PANEL" }),
        openNotesPanel: () => store.dispatch({ type: "SET_NOTES_OPEN", open: true }),
        closeNotesPanel: () => store.dispatch({ type: "SET_NOTES_OPEN", open: false }),
        setPresentationView,
        setWordprocessingView,
        setSheetView,
        setProjectView,
        setProjectLayout,
        setViewControlsPlacement: (placement) => store.dispatch({ type: "SET_VIEW_CONTROLS_PLACEMENT", placement }),
        setRibbonTabStyle: (style) => store.dispatch({ type: "SET_RIBBON_TAB_STYLE", style }),
        close,
        destroy,
    };
}

/** Whether `edit` is a workbook grid edit Excel refuses where it would break
 *  the sheet, as a refusal under the formula bar: an insert or a delete of
 *  sheet rows or columns, or a merge. */
function isRefusableSheetEdit(edit: SelectionEdit): boolean {
    return (
        "family" in edit &&
        edit.family === "worksheet" &&
        (edit.kind === "createRows" ||
            edit.kind === "createColumns" ||
            edit.kind === "deleteRows" ||
            edit.kind === "deleteColumns" ||
            edit.kind === "mergeCells")
    );
}
