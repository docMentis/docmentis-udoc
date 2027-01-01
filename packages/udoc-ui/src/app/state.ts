import { EMPTY_SELECTION_CAPABILITIES } from "../geometry.js";
import type { Peer, Scrollbars, SelectionCapabilities, Size } from "../geometry.js";
import { defaultDpiForDocType } from "../worker/protocol.js";
import type {
    BindingEntry,
    ListedRevisionGroup,
    OfficeComment,
    PageComments,
    SelectedAnnotations,
    SlideSectionRun,
} from "../worker/protocol.js";
import type { AnnotationStyles } from "./annotations.js";
import { nextShownPage, previousShownPage } from "./page-subset.js";
import type { MessageKey } from "./i18n/index.js";
import type { PrintSetup } from "./print.js";
import type {
    Automation,
    BindingData,
    BindingReport,
    CellEntryMode,
    Feature,
    FileFormat,
    PresentationPlaneKind,
    ProjectBaselineChoice,
    ProjectColumnChoice,
    ProjectCell,
    ProjectView,
    RevisionDisplay,
    SearchMatch,
    SheetState,
    SlideMasterSummary,
    SlideShowPreview,
    StampIcon,
    StartError,
    ProjectCostFormat,
    TaskDurationUnit,
    TimescaleUnit,
    UDocSearchScope,
    UDocType,
} from "@docmentis/udoc-wasm";
import type { Fit, LayoutMode, PageGap, ScrollAlignment, ScrollMode } from "../geometry.js";

export type { LayoutMode, ScrollMode };

/** Status of the current document load: `"extension"` once an extension
 *  document is open, which the engine holds nothing of — `"ready"` is an
 *  engine document's. */
export type LoadStatus = "empty" | "loading" | "ready" | "extension" | "error";

// -----------------------------------------------------------------------------
// Theme
// -----------------------------------------------------------------------------

export type ThemeMode = "light" | "dark" | "system";

// -----------------------------------------------------------------------------
// Slide show
// -----------------------------------------------------------------------------

/**
 * What a slide show covers: `"screen"`, the whole screen, the browser's full
 * screen; `"window"`, the browser window the page shows in, over everything
 * on the page, or the iframe the page is in; `"container"`, the viewer or the
 * editor, over its own box on the page.
 */
export type SlideShowFill = "screen" | "window" | "container";

// -----------------------------------------------------------------------------
// View controls placement
// -----------------------------------------------------------------------------

/**
 * Where the view-state controls (page nav + zoom + view mode) are docked:
 *
 * - `top-toolbar` — inline in the top command bar's left zone.
 * - `floating` — a bar hovering over the bottom-center of the viewport that
 *   auto-hides when idle.
 * - `status-bar` — pinned to the right edge of the bottom status bar.
 *
 * Named none, they dock in the status bar for a spreadsheet, beside its sheet
 * tabs, and float for every other document.
 *
 * When `top-toolbar` is selected but the top toolbar is hidden (chromeless
 * embeds), the controls fall back to `floating` so they stay reachable.
 */
export type ViewControlsPlacement = "top-toolbar" | "floating" | "status-bar";

/**
 * How the ribbon's tabs show: `"text"`, each under its name; `"icon"`, each as
 * a glyph with its name in the tooltip, which takes less of the toolbar; or
 * `"auto"`, by name while every tab fits the toolbar so, and by glyph when not.
 */
export type RibbonTabStyle = "text" | "icon" | "auto";

// -----------------------------------------------------------------------------
// Zoom
// -----------------------------------------------------------------------------

/** No fit: the zoom is the explicit one the controls set. */
export const NO_FIT: Fit = { mode: "none", zoomCap: null };

/** Whether `a` and `b` are the same fit — the same mode under the same cap. */
export function sameFit(a: Fit, b: Fit): boolean {
    return a.mode === b.mode && a.zoomCap === b.zoomCap;
}

/**
 * The default bounds of the explicit (no-fit) zoom — the manual zoom-out floor
 * and zoom-in ceiling, which the host's `minZoom` / `maxZoom` replace
 * ({@link UIState.minZoom}). Fit modes are not clamped by them: the engine
 * derives their zoom (it can go below the floor to fit a very large image) and
 * the UI shows it verbatim as `effectiveZoom`.
 */
export const MIN_ZOOM = 0.02;
export const MAX_ZOOM = 16;

/**
 * The faithful zoom currently on screen: the fit's derived zoom while fitting,
 * else the explicit one. This — not `zoom`, which holds the last explicit value
 * and goes stale under a fit — is the scale all scroll, scrollbar, and pointer
 * math must use.
 */
export function renderZoom(state: { zoom: number; effectiveZoom: number | null }): number {
    return state.effectiveZoom ?? state.zoom;
}

/**
 * The CSS px per inch the open document shows at: the host's {@link UIState.dpi},
 * else its doc type's default ({@link defaultDpiForDocType}). This — not `dpi` —
 * is what every pt ↔ CSS-px conversion takes, as the worker hands the engine.
 */
export function viewDpi(state: { dpi: number | null; docType: UDocType | null }): number {
    return state.dpi ?? defaultDpiForDocType(state.docType ?? undefined);
}

/**
 * The page index a step to the next (`1`) or previous (`-1`) page lands on:
 * in spread mode the next or previous spread's, past the shown spread
 * ({@link UIState.shownPages}), since a page of the shown spread is already
 * in view; otherwise the adjacent page — stepping over the pages the host
 * left out ({@link UIState.pageSubset}). `null` past either end of the
 * composed pages, or of the pages shown.
 */
export function pageStep(state: UIState, by: 1 | -1): number | null {
    const { start, end } = state.shownPages;
    const bySpread = state.scrollMode === "spread" && end > start;
    const target = !bySpread ? state.pageIndex + by : by > 0 ? end : start - 1;
    if (target < 0) return null;
    const shown = by > 0 ? nextShownPage(state.pageSubset, target) : previousShownPage(state.pageSubset, target);
    return shown !== null && shown < state.pageCount ? shown : null;
}

/** Discrete zoom steps the in/out buttons and the zoom dropdown snap to. */
export const DEFAULT_ZOOM_STEPS = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 5] as const;

// -----------------------------------------------------------------------------
// Side panels
// -----------------------------------------------------------------------------

/** Tabs that live in the left side panel. */
export type LeftPanelTab = "thumbnail" | "outline" | "layers" | "attachments";
/** Tabs that live in the right side panel. `data` lists the tags a deck's
 *  text holds — `{{customer.name}}` — for the automation that fills it. */
export type RightPanelTab = "search" | "comments" | "revisions" | "data" | "details";
/** The editor's own tabs of the right side panel: `animation`, the Animation
 *  Panel, which lists the animations of a deck's slide while it is edited, and
 *  `format`, the Format panel, which edits the fill, line and effects of what is
 *  selected. */
export type ExtensionPanelTab = "animation" | "format";
/** A side panel's tab, left or right. */
export type PanelTab = LeftPanelTab | RightPanelTab | ExtensionPanelTab;

// -----------------------------------------------------------------------------
// Cells
// -----------------------------------------------------------------------------

/** A workbook's active cell, as the formula bar shows it. */
export interface ActiveCell {
    /** Its reference — `B3`, a merge's its anchor's. */
    reference: string;
    /** Its contents — `=` and its formula, else its value — or what is typed
     *  into it while an entry is open. */
    input: string;
    /** How it is being typed into, or `null` while it isn't. */
    entry: CellEntryMode | null;
}

// -----------------------------------------------------------------------------
// Presentation views
// -----------------------------------------------------------------------------

/**
 * How a deck shows: `"normal"`, its slides, as PowerPoint's Normal view does;
 * `"notesPage"`, the page each slide's notes print on, the slide drawn above
 * them, as its Notes Page view does; `"slideMaster"`, its slide masters, each
 * followed by its slide layouts, as its Slide Master view does.
 */
export type PresentationView = "normal" | "notesPage" | "slideMaster";

/** The plane kind of a deck that shows each view. */
const VIEW_PLANES: Readonly<Record<PresentationView, PresentationPlaneKind>> = {
    normal: "slides",
    notesPage: "notesPages",
    slideMaster: "slideMasters",
};

/** The plane of a deck that shows `view` — its slides', its notes pages' or
 *  its slide masters' — or `-1` when no plane in `kinds` does: not a deck, or
 *  no roster yet. */
export function planeOfView(kinds: UIState["planeKinds"], view: PresentationView): number {
    return kinds.indexOf(VIEW_PLANES[view]);
}

/** Whether a deck has a view `view`, as a host names one. */
export function isPresentationView(view: string): view is PresentationView {
    return Object.hasOwn(VIEW_PLANES, view);
}

/** The view of a deck its plane `plane` shows, or null for a plane that
 *  shows none: the notes text, which the notes pane shows beside a view. */
export function viewOfPlane(kinds: UIState["planeKinds"], plane: number): PresentationView | null {
    const kind = kinds[plane];
    if (kind === "slides") return "normal";
    if (kind === "notesPages") return "notesPage";
    if (kind === "slideMasters") return "slideMaster";
    return null;
}

/** Whether `view` shows a page per slide, in the slide order — the slides, or
 *  their notes pages — where the Slide Master view shows the masters. */
export function showsSlides(view: PresentationView | null): boolean {
    return view === "normal" || view === "notesPage";
}

/** The plane the thumbnails show in `state`: the slide masters' in a deck's
 *  Slide Master view, else the first — a deck's slides, any other document's
 *  pages. */
export function thumbnailPlane(state: Pick<UIState, "planeKinds" | "currentPlane">): number {
    return viewOfPlane(state.planeKinds, state.currentPlane) === "slideMaster" ? state.currentPlane : 0;
}

/** The number of the first page the plane shown has, as a reader sees it: a
 *  deck's first slide number over its slides and their notes pages, and 1 over
 *  its slide masters, which are no slides, and in any other document. */
export function firstPageNumber(state: Pick<UIState, "planeKinds" | "currentPlane" | "firstSlideNumber">): number {
    return viewOfPlane(state.planeKinds, state.currentPlane) === "slideMaster" ? 1 : state.firstSlideNumber;
}

/** The plane a word document shows pageless: its body flowed to the pane's
 *  width, on one page as tall as its text, with no headers, footers or page
 *  breaks. Its pages are plane 0. */
export const PAGELESS_PLANE = 1;

/** Whether New Comment can open a thread on what is selected: a selection
 *  that takes one — a document's text, a slide's shape or the text in one, a
 *  sheet's active cell — or, on a deck's slides in Normal view with nothing
 *  selected, the slide shown. Opening a thread is `annotation`'s: the
 *  selection's capabilities say so of what is selected, and `features` of the
 *  slide. */
export function commentable(
    selection: SelectionCapabilities,
    docType: UDocType | null,
    presentationView: PresentationView,
    features: readonly Feature[],
): boolean {
    return (
        selection.allowed.includes("insertComment") ||
        (docType === "presentation" &&
            presentationView === "normal" &&
            selection.count === 0 &&
            features.includes("annotation"))
    );
}

/** Whether `state` shows a word document pageless. */
export function showsPageless(state: { docType: UDocType | null; currentPlane: number }): boolean {
    return state.docType === "wordprocessing" && state.currentPlane === PAGELESS_PLANE;
}

/**
 * How a word document shows: `"pages"`, its pages, as Word's Print Layout view
 * does; `"pageless"`, its body flowed to the pane's width on one page as tall
 * as its text, with no headers, footers or page breaks, as its Web Layout view
 * does.
 */
export type WordprocessingView = "pages" | "pageless";

/** The plane of a word document that shows `view`, or `-1` when no plane does:
 *  no view chosen, not a word document, or no roster yet. */
export function planeOfWordprocessingView(
    state: { docType: UDocType | null; planeCount: number },
    view: WordprocessingView | null,
): number {
    if (view === null || state.docType !== "wordprocessing") return -1;
    const plane = view === "pageless" ? PAGELESS_PLANE : 0;
    return plane < state.planeCount ? plane : -1;
}

/** Whether `docType`'s text shows formatting marks when they are asked for:
 *  a word document's and a deck's, as Word's and an editor's do. A PDF's text
 *  is drawn as it was printed, and a workbook's cells take none. */
export function marksShownIn(docType: UDocType | null): boolean {
    return docType === "wordprocessing" || docType === "presentation";
}

/** What a word document's tracked changes show in `state`: the display chosen, else
 *  the one the open document opened on, else none. */
export function revisionDisplayOf(state: {
    revisionDisplay: RevisionDisplay | null;
    openedRevisionDisplay: RevisionDisplay | null;
}): RevisionDisplay | null {
    return state.revisionDisplay ?? state.openedRevisionDisplay;
}

/** How a word document shows in `state`: the view chosen, else the one the
 *  open document opened in, else its pages. */
export function wordprocessingViewOf(state: {
    docType: UDocType | null;
    currentPlane: number;
    wordprocessingView: WordprocessingView | null;
}): WordprocessingView {
    return state.wordprocessingView ?? (showsPageless(state) ? "pageless" : "pages");
}

/**
 * The sheet of the open workbook plane `plane` shows — its grid, or the paper
 * it prints on — or `-1` for any other document. The planes are the sheets'
 * grids, in tab order, then their paper in the same order, so a sheet's index
 * is its grid's plane.
 */
export function sheetOfPlane(state: { sheetPlanes: readonly number[] }, plane: number): number {
    const count = state.sheetPlanes.length;
    return count > 0 ? plane % count : -1;
}

/** The sheet the open workbook shows, or `-1` for any other document. */
export function currentSheetOf(state: { currentPlane: number; sheetPlanes: readonly number[] }): number {
    return sheetOfPlane(state, state.currentPlane);
}

/** The plane the open workbook shows sheet `sheet` on. */
export function planeOfSheet(state: { sheetPlanes: readonly number[] }, sheet: number): number {
    return state.sheetPlanes[sheet] ?? sheet;
}

/**
 * How a worksheet shows: `"normal"`, its grid, as Excel's Normal view does;
 * `"pageLayout"`, the paper it prints on, as its Page Layout view does.
 */
export type SheetView = "normal" | "pageLayout";

/** The plane that shows the current sheet of the open workbook as `view`. */
export function planeOfSheetView(state: Parameters<typeof currentSheetOf>[0], view: SheetView): number {
    return currentSheetOf(state) + (view === "pageLayout" ? state.sheetPlanes.length : 0);
}

/** The view of the current sheet of a workbook, or null for a chartsheet, a
 *  sheet not loaded yet, or any other doc type. */
export function sheetViewOf(state: {
    currentPlane: number;
    sheetPlanes: readonly number[];
    planeChartsheets: readonly (boolean | undefined)[];
}): SheetView | null {
    const sheet = currentSheetOf(state);
    if (state.planeChartsheets[sheet] !== false) return null;
    return state.currentPlane === sheet ? "normal" : "pageLayout";
}

/**
 * How a schedule's view is laid out: `"normal"`, its table, beside the Gantt
 * of its tasks or the work over time of any other view with it, or its network
 * diagram; `"pageLayout"`, the sheets of paper it prints on, as Page Layout view shows
 * a worksheet's.
 */
export type ProjectLayout = "normal" | "pageLayout";

/** The plane of a schedule that shows each of its views in each layout, and
 *  the one under a timescale beside its table in the normal one, which a pane
 *  of its own shows: the tasks' Gantt, a usage view's grid of work, or the
 *  histogram's chart of it. */
const PROJECT_PLANES: Readonly<
    Record<ProjectView, Readonly<Record<ProjectLayout, number> & { timescale: number | null }>>
> = {
    task: { normal: 0, pageLayout: 2, timescale: 1 },
    taskUsage: { normal: 8, pageLayout: 10, timescale: 9 },
    resource: { normal: 3, pageLayout: 4, timescale: null },
    resourceUsage: { normal: 5, pageLayout: 7, timescale: 6 },
    resourceHistogram: { normal: 11, pageLayout: 13, timescale: 12 },
    networkDiagram: { normal: 14, pageLayout: 15, timescale: null },
    calendar: { normal: 16, pageLayout: 17, timescale: null },
};

/** The plane of a schedule that shows its `view` laid out as `layout`. */
export function planeOfProjectView(view: ProjectView, layout: ProjectLayout): number {
    return PROJECT_PLANES[view][layout];
}

/** Whether a schedule has a view `view`, as a host names one. */
export function isProjectView(view: string): view is ProjectView {
    return Object.hasOwn(PROJECT_PLANES, view);
}

/** Whether a schedule's views have a layout `layout`, as a host names one. */
export function isProjectLayout(layout: string): layout is ProjectLayout {
    return Object.hasOwn(PROJECT_PLANES.task, layout);
}

/** The view of the open schedule, or null for any other doc type. */
export function projectViewOf(state: { docType: UDocType | null; currentPlane: number }): ProjectView | null {
    if (state.docType !== "project") return null;
    const views = Object.keys(PROJECT_PLANES) as ProjectView[];
    const shows = (view: ProjectView, layout: ProjectLayout) => planeOfProjectView(view, layout) === state.currentPlane;
    return views.find((view) => shows(view, "normal") || shows(view, "pageLayout")) ?? "task";
}

/** The layout of the open schedule's view, or null for any other doc type. */
export function projectLayoutOf(state: Parameters<typeof projectViewOf>[0]): ProjectLayout | null {
    const view = projectViewOf(state);
    return view && (state.currentPlane === PROJECT_PLANES[view].pageLayout ? "pageLayout" : "normal");
}

/** Whether a schedule's `view` has a timescale: a Gantt, or work over time. */
export function hasTimescale(view: ProjectView): boolean {
    return PROJECT_PLANES[view].timescale !== null;
}

/** Whether a schedule's `view` has a table, under its column titles: all but the
 *  network diagram and the calendar, which draw each task in a place of its own. */
export function hasTable(view: ProjectView): boolean {
    return view !== "networkDiagram" && view !== "calendar";
}

/** The plane under a timescale `state` shows beside a schedule's table, or null
 *  for a view with the document's whole width, and for the paper a view prints
 *  on. */
export function timescalePlaneOf(state: Parameters<typeof projectViewOf>[0]): number | null {
    const view = projectViewOf(state);
    return view && projectLayoutOf(state) === "normal" ? PROJECT_PLANES[view].timescale : null;
}

/** Whether `state` shows a worksheet or a schedule in Page Layout, as the paper
 *  it prints on. */
export function showsPaper(state: Parameters<typeof sheetViewOf>[0] & Parameters<typeof projectLayoutOf>[0]): boolean {
    return sheetViewOf(state) === "pageLayout" || projectLayoutOf(state) === "pageLayout";
}

/** Canonical render order for the left-panel tab strip. */
export const LEFT_PANEL_TABS: readonly LeftPanelTab[] = ["thumbnail", "outline", "layers", "attachments"];

/** Canonical order of the right panel's tabs. */
export const RIGHT_PANEL_TABS: readonly RightPanelTab[] = ["search", "comments", "revisions", "data", "details"];

/** The right panel's tabs an extension of the shell may offer, after its own. */
export const EXTENSION_PANEL_TABS: readonly ExtensionPanelTab[] = ["animation", "format"];

const EXTENSION_TABS_SET: ReadonlySet<PanelTab> = new Set(EXTENSION_PANEL_TABS);
export function isExtensionPanelTab(tab: PanelTab): tab is ExtensionPanelTab {
    return EXTENSION_TABS_SET.has(tab);
}

const LEFT_TABS_SET: ReadonlySet<PanelTab> = new Set(LEFT_PANEL_TABS);
export function isLeftPanelTab(tab: PanelTab): tab is LeftPanelTab {
    return LEFT_TABS_SET.has(tab);
}

/** Whether `panel` can be opened: neither it nor its side is hidden, by the
 *  host, or for the open doc type and the mode. */
export function panelOpenable(state: UIState, panel: PanelTab): boolean {
    const sideVisible = isLeftPanelTab(panel) ? state.leftPanelVisible : state.rightPanelVisible;
    return sideVisible && !state.disabledPanels.has(panel);
}

// -----------------------------------------------------------------------------
// Mode
// -----------------------------------------------------------------------------

/** The mode every session may be in: reading — navigation, filling in a form,
 *  and a PDF's annotations (its Annotate tab). An extension may add its own
 *  (`UIExtension.modes`). */
export const VIEW_MODE = "view";

/** Whether `state` lets a copy reach the system clipboard: always in an
 *  extension's modes, and in view mode where the host leaves copy on
 *  ({@link UIState.copyEnabled}). */
export function copyAllowed(state: UIState): boolean {
    return state.mode !== VIEW_MODE || state.copyEnabled;
}

/** Whether a press in `state` may select text: always in an extension's
 *  modes, and in view mode where the host leaves text selection on
 *  ({@link UIState.textSelectionEnabled}). */
export function textSelectable(state: UIState): boolean {
    return state.mode !== VIEW_MODE || state.textSelectionEnabled;
}

// -----------------------------------------------------------------------------
// Pointer mode & placement
// -----------------------------------------------------------------------------

/** The shapes a placement drags out — an annotation's, or an extension's tool's. */
export type ShapeKind = "rectangle" | "ellipse" | "line" | "arrow";

/** The Annotate-tab tools that mark text: each drags a text selection across
 *  the page's objects and marks what it covers. */
export type MarkupTool = "highlight" | "underline" | "strikeOut" | "squiggly";

/**
 * What an Annotate-tab tool makes — each a PDF annotation (see `annotations.ts`
 * for the subtype each makes). A {@link MarkupTool} marks the text a drag
 * selects; `pen` is a freehand stroke; `rectangle`, `ellipse`, `line` and
 * `arrow` are dragged out; `polygon`, `polyline` and `cloud` are clicked out a
 * corner at a time and finished with a double-click; `note` is a sticky note
 * and `stamp` a rubber stamp, each dropped with a click; `textBox` is a box of
 * text, dragged out or dropped with a click.
 */
export type AnnotationTool =
    | MarkupTool
    | "note"
    | "textBox"
    | "stamp"
    | "pen"
    | "rectangle"
    | "ellipse"
    | "line"
    | "arrow"
    | "polygon"
    | "polyline"
    | "cloud";

/**
 * What a `place` pointer mode is currently dropping: an Annotate-tab tool, or a
 * tool of the extension's, named by its own id — the canvas asks the extension
 * what it drags out (`UIExtension.placedShape`) and hands it the drag
 * (`UIExtension.place`). Placement is armed by a command and returns to
 * `select` on commit.
 */
export type PlaceTool = { kind: "annotation"; tool: AnnotationTool } | { kind: "extension"; tool: string };

/**
 * What the pointer does on the canvas. `select` is the permanent default;
 * `pan`/`marqueeZoom` are navigation utilities; `place` is the transient
 * insertion state armed by an Insert command (returns to `select` on commit
 * unless `sticky`).
 */
export type PointerMode =
    | { kind: "select" }
    | { kind: "pan" }
    | { kind: "marqueeZoom" }
    | { kind: "place"; tool: PlaceTool; sticky: boolean };

/**
 * Where this one stands in a collaboration: in `none`; `joined`; joined but
 * `interrupted`, rejoining after a lost connection; or `paused` — left, to
 * join again.
 */
export type CollaborationStatus = "none" | "joined" | "interrupted" | "paused";

// -----------------------------------------------------------------------------
// Commands
// -----------------------------------------------------------------------------

/**
 * Identifier of a toolbar command. The catalog (labels, icons, effects) and the
 * per-mode command lists live in `commands.ts`; `disabledCommands` keys on these
 * for host-level overrides.
 */
export type CommandId =
    | "undo"
    | "redo"
    | "annotateHighlight"
    | "annotateUnderline"
    | "annotateStrikeOut"
    | "annotateSquiggly"
    | "annotateNote"
    | "annotateTextBox"
    | "annotateStamp"
    | "annotatePen"
    | "annotateShape"
    | "annotationColor"
    | "annotationFill"
    | "annotationOpacity"
    | "previewSlide"
    | "slideShow"
    | "presenterView"
    | "setUpSlideShow"
    | "normalView"
    | "notesPageView"
    | "slideMasterView"
    | "notes"
    | "pagesView"
    | "pagelessView"
    | "revisionDisplay"
    | "markupOptions"
    | "revisions"
    | "previousRevisionGroup"
    | "nextRevisionGroup"
    | "sheetNormalView"
    | "sheetPageLayoutView"
    | "projectView"
    | "projectNormalLayout"
    | "projectPageLayout"
    | "projectPaper"
    | "singleScroll"
    | "continuousScroll"
    | "pageLayout"
    | "rotateViewLeft"
    | "rotateViewRight"
    | "gapless"
    | "layers"
    | "formattingMarks"
    | "hideCommentMarkup"
    | "newComment"
    | "formulaBar"
    | "ganttTimescale"
    | "ganttBaseline"
    | "tableColumns"
    | "projectFormat"
    | "taskDetails";

/**
 * A tab in the ribbon's tab strip. Selecting a tab swaps the ribbon's tool
 * surface to that tab's commands. The catalog (icons / effects) lives in
 * `commands.ts`; tabs reference commands by id.
 */
export interface ToolbarTab<K extends string = MessageKey> {
    id: string;
    /** Its label: a key of the shell's messages — udoc-ui's, or an extension's. */
    label: K;
    /** The SVG markup it shows in place of its label under the `"icon"`
     *  {@link RibbonTabStyle}. */
    icon: string;
    /** Its commands, by id: the shell's {@link CommandId}s, or an extension's. */
    commands: readonly string[];
    /**
     * When set, the tab is *contextual*: it shows only the commands whose
     * capability predicate is live for the current selection (capability-driven
     * show/hide), instead of showing every command and greying the inapplicable
     * ones. An image's Image tab uses this to trade its page commands for crop
     * mode's controls while a crop lasts; the Text / Shape / Object tabs leave
     * it unset — they keep every command and enable/disable per selection.
     */
    contextual?: boolean;
    /**
     * The selection the tab is for: a selection it holds for opens the tab —
     * folded ribbon or not — as the selection becomes one, a caret in text the
     * Text tab, a picked shape the Shape tab. The first tab of the strip it
     * holds for wins, so a caret in a shape's text opens Text, ahead of Shape.
     */
    opensFor?: (selection: SelectionCapabilities) => boolean;
    /**
     * Whether a selection {@link opensFor} holds for leaves the tab open, where a
     * tab ahead of it on the strip would otherwise open for that selection. The
     * Table tab's: a caret in a cell keeps it, ahead of Text, so working through a
     * table stays on it until the selection leaves the table.
     */
    staysOpen?: boolean;
    /**
     * Whether its strip opens on this tab, rather than folded, as a document opens
     * in its mode or its mode is entered — a PDF's Page tab in edit mode.
     */
    opensOnEntry?: boolean;
    /** The feature the tab's commands need. A session not entitled to it does
     *  not see the tab. */
    feature?: Feature;
    /** The commands the tab shows with their labels beside their icons, where
     *  other tabs show them as icons alone — the Review tab's New Comment. */
    labeled?: readonly string[];
    /** Whether the toolbar shows the tab as a dropdown of its commands, off the
     *  strip: the View tab, its settings of how the window shows the
     *  document, at its left, and the Present tab, the ways to start its
     *  show, on its right before Search. Their commands act on
     *  how the document shows, not on what is selected, and are picked once
     *  rather than worked with. */
    menu?: boolean;
    /** Whether it has no tab on the strip: its tools always show under the
     *  toolbar, with no tab to open or fold them — a strip's only tab, open on
     *  entry, as a schedule's View tab is. */
    tabless?: boolean;
}

/**
 * The Annotate tab's commands — the tools that make a PDF annotation: the four
 * text markups; the Note, the Text Box and the Stamp dropdown (the standard
 * stamps); the Pen, then the Shapes dropdown (rectangle, ellipse, line,
 * arrow, polygon, polyline, cloud); then the Format group, which styles the
 * armed tool or the selected annotations: Color (with the line's weight, dashes
 * and ends), Fill and Opacity. Only a PDF carries annotations, so only
 * the portable profile shows it.
 */
export const ANNOTATE_COMMANDS: readonly CommandId[] = [
    "annotateHighlight",
    "annotateUnderline",
    "annotateStrikeOut",
    "annotateSquiggly",
    "annotateNote",
    "annotateTextBox",
    "annotateStamp",
    "annotatePen",
    "annotateShape",
    "annotationColor",
    "annotationFill",
    "annotationOpacity",
];

// -----------------------------------------------------------------------------
// UI state
// -----------------------------------------------------------------------------

/**
 * The UI's single source of truth. Kept flat and serializable (no DOM
 * nodes, no worker handles) so the reducer stays pure and the state is easy to
 * inspect/snapshot.
 *
 * Scroll/zoom live here in **document space** and are the input to the worker's
 * viewport — the canvas itself never scrolls (synthetic scrolling). The UI
 * chrome fields (panels, theme, tools) were adopted from the viewer so the two
 * share a look and feel.
 */
/**
 * A run of a deck's slides the thumbnails draw a bracket beside, as an
 * extension marks them: edit mode's slide binding places, and the options and
 * the otherwise of a choice of slides, each drawn as a step of its choice's
 * bracket.
 */
export interface SlideBindingRun {
    /** Its id — the binding place's, or the option's or otherwise's — which a
     *  press on its label hands the extension. */
    readonly id: string;
    /** Its slides, by index: from `start` up to, not through, `end`. */
    readonly start: number;
    readonly end: number;
    /** How many runs it stands inside of; a choice's part, its choice's. */
    readonly depth: number;
    /** What its label says. */
    readonly label: string;
    /** Whether it is a part of a choice, drawn as a step of the choice's
     *  bracket rather than a bracket of its own. */
    readonly part: boolean;
}

export interface UIState {
    // --- Document load ---------------------------------------------------
    status: LoadStatus;
    /**
     * How far the document being opened has been read: `loaded` bytes of
     * `total` — `0` when its size isn't known. `null` before reading starts,
     * once the engine has the bytes and is opening them, and with nothing
     * opening.
     */
    loadProgress: { loaded: number; total: number } | null;
    error: string | null;
    /**
     * Why the engine refused to start a session, by its code, when that is what
     * failed — an unusable key, a spent free allowance, or a check it could not
     * make. `null` for every other kind of open failure (a corrupt file, an
     * unsupported format), which is an ordinary error and not a licensing one.
     */
    refusal: StartError["code"] | null;

    /**
     * The open document's type (`"portable"`, `"presentation"`, …), or null with
     * no document open. Selects the per-doc-type UI profile (`profileFor` in
     * `profiles.ts`) that drives the toolbar tabs and which built-in overlays
     * apply.
     */
    docType: UDocType | null;

    /**
     * The file format the open document came from (`"pdf"`, `"pptx"`, …) — what
     * saving it back means — or null with no document open, or for a package
     * that recorded none.
     */
    sourceFormat: FileFormat | null;

    /**
     * The extension document open, by its doc type and its viewer's source
     * format, or null with none open — an engine document's are
     * {@link UIState.docType} and {@link UIState.sourceFormat}, both null
     * while one is.
     */
    extensionDocument: { docType: string; sourceFormat: string } | null;

    /**
     * The open document's page count — the count the page chrome shows and
     * pages are gone to by. Its total where the engine knows it (a PDF or a
     * presentation from the open, a flow document once a compose step reports
     * complete), so a page not composed yet can be gone to, and it composes
     * when reached; else {@link UIState.firstUncomposedPage}, or the count from
     * before an edit until its pages are composed again. Editing can add or
     * remove pages; 0 when no document is open.
     */
    pageCount: number;
    /**
     * Whether {@link UIState.pageCount} is the document's total, which the
     * engine knows, rather than the pages composed so far: false for a flow
     * document until a compose step reports it complete, again from an edit
     * until one does, and with no document open.
     */
    pageCountKnown: boolean;

    /**
     * The pages the host lets the document show, as 0-based indices,
     * ascending — null for every page. A page left out stays in the document,
     * {@link UIState.pageCount} and every index unchanged, but no view shows
     * it, nothing goes to it, and print doesn't print it. Null with no
     * document open, and set again by each open.
     */
    pageSubset: readonly number[] | null;

    /**
     * The number the open deck gives its first slide, from which the rest count
     * on: 1 unless the deck says another, and for any other document, whose
     * pages count from 1. A slide's index counts from 0 all the same: this is
     * only for what a reader sees and types (`slide-number.ts`).
     */
    firstSlideNumber: number;

    /**
     * The open document's first page not composed — where the idle
     * compose-ahead pump goes on from. **Not constant**: it grows as the pump
     * fills the document in, and an edit that moves a flow document's pages
     * takes it back to the ones in view. Refreshed on load and on every
     * re-layout; 0 when no document is open.
     */
    firstUncomposedPage: number;

    /**
     * Number of planes — two for each sheet of a spreadsheet, its grid and the
     * paper it prints on. `1` for a single-plane doc type, `0` with no document
     * open. Pulled on open.
     */
    planeCount: number;
    /** The active plane (0-based) — the current sheet's, which
     *  {@link currentSheetOf} reads. Drives the sheet tabs' selected state; a tab
     *  click sets it (and the shell tells the engine). */
    currentPlane: number;
    /** The plane each sheet of a workbook shows on, indexed by sheet: its grid's,
     *  or its paper's, as it was last shown or its file left it. A sheet the
     *  worker hasn't loaded yet has its grid's. Empty for any other document. */
    sheetPlanes: readonly number[];
    /** Each sheet's name, indexed by sheet — the sheet-tab labels. Empty for any
     *  document but a workbook; `""` for an unnamed sheet. */
    planeNames: readonly string[];
    /** What each project of an open schedule offers its Gantt to compare its
     *  bars against, and which the Gantt draws — the View tab's Baseline.
     *  Read once the Gantt is laid out; empty until then, and for any other
     *  document. */
    projectBaselines: readonly ProjectBaselineChoice[];
    /** The columns the table of an open schedule's view can show, and whether
     *  each does — the View tab's Columns. Empty until the view has painted,
     *  and for any other document. */
    projectColumns: readonly ProjectColumnChoice[];
    /** The cells of the row an open schedule's selection ends on, which
     *  Shift moves, in every column its table can show — the Details
     *  panel's. Empty with no row selected, and for any other document. */
    focusRowCells: readonly ProjectCell[];
    /** The unit an open schedule's timescale counts in below, which the View
     *  tab's Timescale marks; `null` until its Gantt, or its grid of work, has
     *  drawn a timescale, and for any other document. */
    ganttTimescale: TimescaleUnit | null;
    /** The pattern an open schedule's table writes its dates by, which the
     *  View tab's Format marks: {@link DEFAULT_DATE_FORMAT} as it opens. */
    projectDateFormat: string;
    /** The unit an open schedule's table shows its durations in, which the
     *  View tab's Format marks: `null`, each in the unit it was entered in,
     *  as it opens. */
    projectDurationUnit: TaskDurationUnit | null;
    /** How an open schedule's table writes its amounts of money, which the
     *  View tab's Format marks: `"asSaved"`, to its currency's digits, as it
     *  opens. */
    projectCostFormat: ProjectCostFormat;
    /** How the open document prints, which the print dialog opens on and a
     *  schedule's Paper Size and Timescale mark in Page Layout. */
    printSetup: Required<PrintSetup>;
    /** Each sheet's tab colour as `#rrggbb`, indexed by sheet. Empty for any
     *  document but a workbook; `null` for a tab in no colour, and `undefined`
     *  for one whose sheet the worker hasn't loaded yet. */
    planeColors: readonly (string | null | undefined)[];
    /** Whether each sheet is a chartsheet, indexed by sheet — a sheet with no
     *  grid, so no header bands. Empty for any document but a workbook; `false`
     *  for a worksheet, and `undefined` for a sheet the worker hasn't loaded
     *  yet. */
    planeChartsheets: readonly (boolean | undefined)[];
    /** Each sheet's visibility, indexed by sheet — a hidden or very hidden
     *  sheet has no tab. Empty for any document but a workbook. */
    planeVisibility: readonly SheetState[];
    /** Which view of a deck each plane is, indexed by plane — its slides, their
     *  notes pages or notes text, its slide masters — `null` for any other doc
     *  type's. Empty with no document open. */
    planeKinds: readonly (PresentationPlaneKind | null)[];
    /** Full scrollable document size; drives scroll clamping. Also dynamic. */
    scrollSize: Size;
    /** Used content size the scrollbar is drawn from. Equals `scrollSize` for
     *  most doc types; for a spreadsheet it's the data range, which is smaller
     *  than the scrollable grid, so the thumb reflects the data and grows to the
     *  scroll position as the reader scrolls past it. Adopted via `SYNC_VIEW`. */
    scrollUsedSize: Size;
    /** The scrollbars the engine's last frame kept a strip clear for, where it
     *  keeps one (the profile's `scrollbarGutters`) — it decides them with the
     *  frame it paints, and the bars follow. None until the first `SYNC_VIEW`. */
    scrollbars: Scrollbars;
    /**
     * Whether the engine has reported its first real frame for the open
     * document. `false` from open until the first `SYNC_VIEW`: in that window
     * `scrollSize` is the document's full extent but `zoom`/`effectiveZoom`
     * are still the open defaults (the fit's derived zoom isn't known until the
     * first painted frame), so any scroll geometry computed from them is
     * meaningless. The scrollbar stays hidden until this is `true` rather than
     * flashing a phantom bar (a large image fitted to the page needs none).
     */
    viewSettled: boolean;
    /**
     * Bumped each time a *new* document is opened (not on re-layout), so async
     * effects can discard results that belong to a previous document.
     */
    docGeneration: number;

    /**
     * Whether an undo / redo would currently do anything — drives the history
     * buttons' enablement. Pushed by the worker after every edit (and on
     * open/merge), never derived here. Both false with no document open.
     */
    canUndo: boolean;
    canRedo: boolean;

    /**
     * Where this one stands in the collaboration the open document is joined
     * to — drives the people button, shown while it is not `none`. Set by the
     * shell as it joins, pauses, resumes and leaves, and from the
     * collaboration's events.
     */
    collaboration: CollaborationStatus;
    /** The remote peers present in it — the people button's roster. Pushed by
     *  the worker; empty out of one. */
    peers: readonly Peer[];
    /** This one's name in it — the host's `setUserInfo`; null until set. */
    userName: string | null;

    /**
     * The engine's verdict on which selection commands are live for the current
     * selection — drives every selection-gated control (Delete, Arrange ▸
     * z-order / group / ungroup). Pushed from the worker's selection reports,
     * never derived here; the host ANDs each flag with its own UI policy (mode,
     * host-disabled commands). {@link EMPTY_SELECTION_CAPABILITIES} with no
     * document open or an empty selection.
     */
    selectionCaps: SelectionCapabilities;

    /**
     * The whole pages (a deck's slides) the selection holds, as indices in page
     * order — what the thumbnails tint. Pushed from the worker's selection
     * reports; empty for any selection but a page selection.
     */
    selectedPages: readonly number[];

    /**
     * Whether every slide the selection holds is hidden from the slide show —
     * what Hide Slide reads checked by. Read back after each of the worker's
     * selection reports holding slides; `false` for any other selection.
     */
    selectedSlidesHidden: boolean;

    /**
     * Whether a slide show plays anything on the slide shown — a transition,
     * an animation — which Preview greys without. Read back at each open, edit
     * and slide shown; `false` for any other document, and in the Slide Master
     * view, which shows no slide.
     */
    currentSlidePlays: boolean;

    /**
     * A workbook's active cell as the formula bar shows it, from the worker's
     * selection reports — `null` with no cell selected, or another doc type.
     */
    activeCell: ActiveCell | null;

    /**
     * The open deck's sections, in order, each with the run of slides it holds
     * — what the thumbnails group the slides under. Read back after each change
     * of the document; empty for a deck without sections, or any other
     * document.
     */
    slideSections: readonly SlideSectionRun[];

    /**
     * The runs of the deck's slides the thumbnails draw a bracket beside: an
     * extension's, edit mode's slide binding places while their binding markup
     * shows. Empty for every other document, and in view mode.
     */
    slideBindingRuns: readonly SlideBindingRun[];

    /**
     * The open deck's slide masters, in order, each with its page on the slide
     * masters' plane and its slide layouts — what the Slide Master view's
     * thumbnails lay the pages out by. Read when that view first shows; empty
     * until then, and for any other document.
     */
    slideMasters: readonly SlideMasterSummary[];

    /**
     * The sections the selection holds, by id — picked by their headers in the
     * thumbnails. Pushed from the worker's selection reports; empty for any
     * other selection.
     */
    selectedSlideSections: readonly string[];

    /** The sections whose slides the thumbnails fold away under their header,
     *  by id. A view of this session's, reset on each open. */
    collapsedSlideSections: ReadonlySet<string>;

    /** The section whose name the thumbnails are editing, by id, or `null`. */
    renamingSlideSection: string | null;

    /** The sheet whose name its tab is editing, 0-based, or `null`. */
    renamingSheet: number | null;

    /**
     * The annotations the selection holds, with their page — read back after
     * each of the worker's selection reports, for the Annotate tab's Format
     * controls to show and restyle. Null when it holds none.
     */
    selectedAnnotations: SelectedAnnotations | null;
    /**
     * The comments read, by page key: each page's annotations with their rich
     * contents, which the comment threads are built from — the selected
     * annotation's page for its popup, and every page while the comments panel
     * is open. Read again whenever the document changes.
     */
    comments: ReadonlyMap<string, PageComments>;
    /** Whether {@link comments} holds every page's — the panel's read landed. */
    allCommentsRead: boolean;
    /**
     * A Word, Excel or PowerPoint document's comments, read while the comments
     * panel is open and again whenever the document changes; null until read.
     */
    officeComments: readonly OfficeComment[] | null;
    /**
     * A word document's tracked changes as the revisions panel lists them, read
     * while that panel is open and again whenever the document changes; null
     * until read.
     */
    revisionGroups: readonly ListedRevisionGroup[] | null;
    /**
     * The bindings a deck's text writes, as the Data panel shows them — the
     * schema they make and the binding places that bind it — read while that
     * panel is open and again whenever the document changes; null until read.
     */
    dataBindings: BindingReport<BindingEntry> | null;
    /**
     * The ids of the binding places that bind the Data panel's name the pointer
     * is over, which the slides outline as the caret's binding place is; none
     * while it is over none.
     */
    dataHover: readonly string[];
    /**
     * An instance's data as the Data panel holds it, changed there and not
     * yet filled into the deck: what its Refresh offers. Null while the panel
     * holds the data the instance was last filled with.
     */
    dataDraft: BindingData | null;
    /**
     * Whether a stand-in shows in the open document's place — a template's
     * preview — which the toolbar's Download and Print act on. The ribbon
     * shows its open tab alone, every command not made for the stand-in is
     * disabled, and the Data panel is read only, till it goes.
     */
    standIn: boolean;
    /**
     * The open deck's automation part, read as it opens and again on each
     * edit: whether the deck is a template or an instance filled from one.
     * Null for a plain deck, which has none, any other document, and until
     * read.
     */
    automation: Automation | null;
    /** The ids of the records of the tracked changes the selection touches,
     *  read while the Revisions panel is open, which marks their cards. */
    selectionRevisionIds: readonly string[];
    /** The Office comment thread open in the comments panel and on its marker,
     *  by its first comment's id; null for none. */
    openOfficeComment: string | null;

    // --- Search ------------------------------------------------------------
    /** The search's query; empty for none. Kept across documents, so a search
     *  in force runs again over the next one opened. */
    searchQuery: string;
    /** Whether the search matches letter case exactly. */
    searchCaseSensitive: boolean;
    /** Whether the search compares with separators dropped and punctuation
     *  folded — for a quotation from another source. Never with
     *  {@link searchRegex}, which folds nothing. */
    searchFuzzy: boolean;
    /** Whether the search reads its query as a regular expression. */
    searchRegex: boolean;
    /** Whether the engine refused the query as a regular expression, so the
     *  search finds nothing until it changes. */
    searchInvalidPattern: boolean;
    /** The part of the document the search covers; null for all of it. */
    searchScope: UDocSearchScope | null;
    /** The matches found, in document order — grown batch by batch while the
     *  search runs, and replaced when it runs again after an edit. */
    searchMatches: readonly SearchMatch[];
    /** The match shown as current; -1 for none. */
    searchActiveIndex: number;
    /** Bumped each time a match is made current, so the view goes to it. */
    searchNavGen: number;
    /** Where that landing puts the match when the call that made it current
     *  named an alignment of its own; `null` for {@link searchScrollAlignment}. */
    searchNavAlignment: ScrollAlignment | null;
    /** Where a search match lands — the host's `searchScrollAlignment`. */
    searchScrollAlignment: ScrollAlignment;
    /** Where a followed link or outline item lands — the host's
     *  `navigationScrollAlignment`. */
    navigationScrollAlignment: ScrollAlignment;
    /** Whether the search is still finding matches. */
    searchRunning: boolean;
    /** What the Search panel's Replace field holds, typed over a match by
     *  Replace and over every match by Replace All. */
    searchReplacement: string;
    /** How many matches the last Replace All typed over, which the panel says
     *  until the search changes; null for none since. */
    searchReplaced: number | null;

    // --- Viewport (document space) ---------------------------------------
    /** Document-space scroll offset of the viewport's top-left. */
    scrollX: number;
    scrollY: number;
    /** Faithful zoom; 1 == 100% (one document inch per {@link viewDpi} CSS px). */
    zoom: number;
    /**
     * CSS px per physical inch of the screen, as the host calibrated it so 100%
     * shows a page at its real size — the `dpi` option or `setDpi`. `null`
     * keeps the doc type's default ({@link viewDpi}).
     */
    dpi: number | null;
    /**
     * How the zoom is chosen: a fit the engine derives it from, under the fit's
     * own cap (the open default caps at 1 while a menu fit pick doesn't), or
     * {@link NO_FIT} for the explicit zoom.
     */
    fit: Fit;
    /**
     * The fit every document opens with in place of its doc type's default —
     * the host's `fit` option or `setFit`. `null` keeps the doc type's default.
     */
    defaultFit: Fit | null;
    /**
     * The explicit zoom every document opens at while its fit is
     * {@link NO_FIT} — the host's `zoom` option.
     */
    defaultZoom: number;
    /** Derived zoom while a fit is active (null under {@link NO_FIT}). */
    effectiveZoom: number | null;
    /** Discrete steps the zoom in/out buttons and the dropdown snap to. */
    zoomSteps: readonly number[];
    /**
     * The bounds every explicit zoom is clamped to — set, stepped, wheeled,
     * pinched or swept. A fit's derived zoom is not.
     */
    minZoom: number;
    maxZoom: number;
    /**
     * The pending zoom intent the Canvas forwards to the engine as a
     * cursor-anchored `zoomAtPoint` — the engine owns the resulting scroll, so the
     * reducer never computes it. `x`/`y` are the viewport anchor in CSS px (the
     * cursor for a wheel zoom, the viewport centre for the controls). `seq` bumps
     * on every zoom action so the Canvas re-fires even at an unchanged zoom;
     * `SYNC_VIEW` adopting the engine's zoom never bumps it, so there's no loop.
     */
    zoomRequest: { zoom: number; x: number; y: number; seq: number };

    /**
     * Bumps on every `SET_FIT` — including re-picking the active fit — so
     * the Canvas re-sends `setFit` and the engine re-frames (re-centers) the
     * current page even when the fit mode itself is unchanged.
     */
    refitSeq: number;

    /**
     * Bumps on every Preview, so the Canvas lays a preview of the slide shown
     * over the view and plays it — keyed on the seq, so a slide's Preview mark
     * pressed again plays it again.
     */
    slidePreviewSeq: number;
    /** What the latest preview plays: the whole slide, its transition alone, or
     *  some of its animations. */
    slidePreviewPlay: SlideShowPreview;
    /**
     * Whether a slide preview plays — from a Preview until it has played, or
     * is stopped: by Stop, by another slide shown, by another view.
     */
    slidePreviewing: boolean;

    /**
     * Bumps on every start of a slide show, so the shell's slide show plays the
     * deck from `slide` — its index in the deck, or `null` for the first slide
     * the show shows — covering what `fill` says, with PowerPoint's presenter
     * view in a window of its own when `presenterView` says so, and with
     * nothing on its own screen ending it when `noExit` does.
     */
    slideShowRequest: {
        slide: number | null;
        fill: SlideShowFill;
        presenterView: boolean;
        noExit: boolean;
        seq: number;
    };
    /**
     * Bumps on every press of the Review tab's Next or Previous, so the shell
     * moves the selection to the tracked change after it, or the one before
     * unless `forward`.
     */
    revisionGroupMove: { forward: boolean; seq: number };
    /**
     * Whether a slide show plays — from its start until it ends: by Escape, by
     * a click past its last slide, by the host's `endSlideShow`, or by
     * another document opened.
     */
    slideShowPlaying: boolean;
    /**
     * Whether From Beginning and From Current Slide play a slide show with
     * PowerPoint's presenter view, in a window of its own — Set Up
     * Presentation's Presenter View, off at first. The Present tab's Presenter View
     * plays one with it whatever this says.
     */
    usePresenterView: boolean;
    /**
     * What a slide show covers, as Set Up Presentation's Show in has it: the
     * screen, at first — the one its Display on chose, where the screens are
     * set up — the browser window, or the UI's own box. One the browser won't
     * fill the screen with covers the browser window.
     */
    slideShowFill: SlideShowFill;
    /**
     * Whether the screens are set up: the browser lets the UI place windows
     * on each of the computer's screens — Set Up Presentation's Set Up
     * Screens — so a slide show fills the screen Display on chose, and opens
     * the presenter view on another, at a press.
     */
    screensSetUp: boolean;
    /**
     * The screen a full-screen slide show fills, as Set Up Presentation's
     * Display on chose it, by its name and where it stands (`screenKey`) —
     * `null` for the first but the one the UI's window is on.
     */
    audienceScreen: string | null;
    /** Bumps on every Set Up Presentation, so the shell opens its dialog. */
    slideShowSetupSeq: number;

    /** Visible canvas size in CSS px (updated by the Canvas on resize). */
    viewportWidth: number;
    viewportHeight: number;

    /**
     * The current page, 0-based: the engine's, adopted from each painted frame,
     * set ahead of it to the target of a "go to page" until the frame that
     * lands it.
     */
    pageIndex: number;
    /**
     * The pages the last painted frame showed, 0-based, `end` exclusive — in
     * spread mode, the shown spread, which {@link pageStep} steps past.
     */
    shownPages: { start: number; end: number };
    /**
     * A "go to page" request, as an event carried in state: `pageIndex` is the
     * target and `seq` bumps on every {@link Action} `NAVIGATE_TO_PAGE`
     * (even when the page is unchanged — re-centering after a fit change
     * re-requests the same page). The shell watches `seq` and forwards the
     * target to the worker, which owns per-page offsets and actually scrolls.
     */
    navRequest: { pageIndex: number; seq: number };

    // --- Arrangement -----------------------------------------------------
    /** How the view scrolls: one spread at a time, or continuously. */
    scrollMode: ScrollMode;
    /**
     * The scroll mode every document opens in in place of its doc type's
     * default — the host's `scrollMode` option or `setScrollMode`. `null` keeps
     * the doc type's default.
     */
    defaultScrollMode: ScrollMode | null;
    /** How the layout groups pages into spreads. */
    layoutMode: LayoutMode;
    /** The turn, in degrees clockwise, every page is shown at on top of its own. */
    pageRotation: 0 | 90 | 180 | 270;
    /**
     * The gaps between pages when the page controls aren't showing — the
     * host's `pageGap`. `null` keeps the built-in reading gap.
     */
    pageGap: PageGap | null;
    /**
     * Whether the gaps between pages show — off with the View tab's Gapless
     * on, which butts the pages together; the page controls keep their own
     * gap either way.
     */
    showPageGap: boolean;

    /**
     * The extension's own state — the package that extended the shell keeps
     * it here, so it changes and is read as the rest of the state is. Null
     * without an extension.
     */
    extension: unknown;

    /** Where the view-state controls (page nav + zoom + view mode) are docked;
     *  null for the doc type's own (its profile's `viewControlsPlacement`). */
    viewControlsPlacement: ViewControlsPlacement | null;

    /** How the ribbon's tabs show: by name, by {@link ToolbarTab.icon}, or by
     *  name while they fit and by glyph when not. */
    ribbonTabStyle: RibbonTabStyle;

    // --- Side panels -----------------------------------------------------
    /** The currently open panel tab, or null when no panel is open. */
    activePanel: PanelTab | null;
    /** Left panel width in pixels (null = use the CSS default). */
    leftPanelWidth: number | null;
    /** Right panel width in pixels (null = use the CSS default). */
    rightPanelWidth: number | null;
    /** Whether the left panel area is available. */
    leftPanelVisible: boolean;
    /** Whether the right panel area is available. */
    rightPanelVisible: boolean;
    /** Panel tabs that are disabled (hidden from the UI): the open doc type's
     *  (`profileDisabledPanels`), those the extension doesn't offer it in the
     *  mode, and the host's ({@link hostDisabledPanels}). */
    disabledPanels: ReadonlySet<PanelTab>;
    /** Panel tabs the host hid (its `show*Panel` options) — the share of
     *  {@link disabledPanels} that opening a document keeps. */
    hostDisabledPanels: ReadonlySet<PanelTab>;
    /** When true, panel open/close skips CSS transitions (reset after one frame). */
    panelTransitionsDisabled: boolean;

    // --- Notes ---------------------------------------------------------------
    /** How a deck shows — the View tab's Normal, Notes Page and Slide Master,
     *  the host's `presentationView`. Kept for every doc type, and across documents; a
     *  deck shows it on the plane {@link planeOfView} names, which
     *  `currentPlane` follows, and a move to another plane follows back. */
    presentationView: PresentationView;
    /** How a word document shows, once a view is chosen — the View tab's Pages
     *  and Pageless, the host's `wordprocessingView`. Kept for every doc type,
     *  and across documents; a word document shows it on the plane
     *  {@link planeOfWordprocessingView} names, and a move to its other plane
     *  follows back. `null` until then: each opens in the view it asks for. */
    wordprocessingView: WordprocessingView | null;
    /** What a word document's tracked changes show, once a display is chosen — the
     *  Review tab's, the host's `revisionDisplay`. Kept across documents, as Word
     *  keeps its own. `null` until then: each opens on the display it asks for. */
    revisionDisplay: RevisionDisplay | null;
    /** The display the open word document opened on, or `null` with none open. Read
     *  after the document opens. */
    openedRevisionDisplay: RevisionDisplay | null;
    /** Whether a deck's notes pane is open under its slides, or closed to its
     *  edge — the View tab's Notes, the host's `showNotesPanel`, the splitter
     *  dragged to the edge. Kept for every doc type; only a deck has notes to
     *  show, and only while its slides show one at a time in its Normal view. */
    notesOpen: boolean;
    /** The open notes pane's height in pixels, as its splitter left it (null =
     *  its default, which opening it returns to). */
    notesHeight: number | null;

    /** Whether a workbook shows its formula bar above the grid — the host's
     *  `showFormulaBar`, then the View tab's Formula Bar. */
    formulaBarVisible: boolean;
    /** Whether a word document or a deck shows its formatting marks — `¶` at
     *  each paragraph end, a dot in each space, an arrow in each tab, `↵` at
     *  each line break — as Word's toggle does. Kept across documents. */
    showFormattingMarks: boolean;
    /** Whether a Word, Excel or PowerPoint document shows its comments on the
     *  pages — each thread's marker and its text's highlight — the host's
     *  `showCommentMarkup`, then the View tab's Hide Comment Markup, reversed.
     *  Kept across documents. */
    showComments: boolean;
    /** Bumped by New Comment, a toolbar's or the comments panel's: the panel
     *  opens its field for a new thread on each change it hasn't seen. */
    newCommentGen: number;
    /** Whether the open PDF has layers to show or hide — what the View tab's
     *  Layers button shows for. Read after the document opens. */
    hasLayers: boolean;

    // --- Toolbar / chrome visibility -------------------------------------
    /**
     * Whether the top toolbar is visible. When hidden (chromeless / immersive
     * embeds), the bottom floating bar surfaces page-nav + zoom instead.
     */
    toolbarVisible: boolean;
    /** Whether the fullscreen button is shown in the toolbar. */
    fullscreenButtonVisible: boolean;
    /** Whether the download button is shown in the toolbar. */
    downloadButtonVisible: boolean;
    /** Whether the print button is shown in the toolbar. */
    printButtonVisible: boolean;
    /** Whether the developer button is shown in the toolbar. */
    developerButtonVisible: boolean;
    /** Whether the viewer is in browser fullscreen. */
    isFullscreen: boolean;

    // --- Theme -----------------------------------------------------------
    theme: ThemeMode;
    /** Whether the theme toggle button is hidden. */
    themeSwitchingDisabled: boolean;

    // --- Mode & tools ----------------------------------------------------
    /** The features the open document's session is entitled to
     *  (`entitlements().features`): what the UI may offer. Empty until a
     *  document opens. */
    features: readonly Feature[];
    /** The mode — {@link VIEW_MODE}, or one of the extension's own
     *  (`UIExtension.modes`). Scopes the toolbar's command set + pointer. */
    mode: string;
    /** The active tab in the top-bar tab strip, or null while the ribbon is
     *  folded (and in modes with no tabs). */
    activeTab: string | null;
    /** What the pointer is doing on the canvas. `select` is the default. */
    pointerMode: PointerMode;
    /** Commands disabled by the host (hidden from the toolbar). */
    disabledCommands: ReadonlySet<string>;
    /** Whether view mode copies the selection — the host's `enableCopy`. Edit
     *  mode copies whatever this says ({@link copyAllowed}). */
    copyEnabled: boolean;
    /** Whether a press in view mode selects text — the host's
     *  `enableTextSelection`, then its setter. Edit mode selects text whatever
     *  this says ({@link textSelectable}). */
    textSelectionEnabled: boolean;
    /** Whether this one's pointer is shared with the collaboration — the host's
     *  `enablePointerSharing` to start with, then the people menu's toggle. */
    pointerSharing: boolean;
    /** Whether the pointers the others in the collaboration share are drawn —
     *  the host's `showPeerPointers` to start with, then the people menu's
     *  toggle. */
    peerPointersVisible: boolean;
    /** The style each annotation tool draws with, as the Format controls set it
     *  while the tool is armed; a tool not here draws with its default. */
    annotationStyles: AnnotationStyles;
    /** The stamp the Stamp tool drops — the one its dropdown last picked. */
    stamp: StampIcon;
    /** Whether the selected annotation's comment popup is open, as its
     *  annotation bar's comment button last set it — null until pressed, when
     *  a note's is open and the rest closed. Cleared when the selection moves
     *  off the annotation it names. */
    commentPopup: { id: string; open: boolean } | null;

    // --- Developer options -----------------------------------------------
    /** Diagnostic toggles from the More menu's "Developer" dialog. */
    developerOptions: DeveloperOptions;
}

/**
 * Developer/diagnostic toggles, surfaced in the More menu's "Developer"
 * dialog. Session-only (not persisted).
 */
export interface DeveloperOptions {
    /** Show the on-screen performance counter (open / repaint timings). */
    performanceCounter: boolean;
    /** Outline the region of the canvas the engine's latest frame repainted —
     *  the compositor's dirty rect, streamed on every painted frame. */
    repaintArea: boolean;
}

/** The pattern a schedule's table writes its dates by as it opens, the
 *  engine's: `28-Jan-25`. */
export const DEFAULT_DATE_FORMAT = "dd-MMM-yy";

export const initialState: UIState = {
    status: "empty",
    loadProgress: null,
    error: null,
    refusal: null,
    docType: null,
    sourceFormat: null,
    extensionDocument: null,
    pageCount: 0,
    pageCountKnown: false,
    pageSubset: null,
    firstSlideNumber: 1,
    firstUncomposedPage: 0,
    planeCount: 0,
    currentPlane: 0,
    sheetPlanes: [],
    planeNames: [],
    projectBaselines: [],
    projectColumns: [],
    focusRowCells: [],
    ganttTimescale: null,
    projectDateFormat: DEFAULT_DATE_FORMAT,
    projectDurationUnit: null,
    projectCostFormat: "asSaved",
    printSetup: { paper: "letter", timescale: "fitted" },
    planeColors: [],
    planeChartsheets: [],
    planeVisibility: [],
    planeKinds: [],
    scrollSize: { width: 0, height: 0 },
    scrollUsedSize: { width: 0, height: 0 },
    scrollbars: { x: false, y: false },
    viewSettled: false,
    docGeneration: 0,
    canUndo: false,
    canRedo: false,
    collaboration: "none",
    peers: [],
    userName: null,
    selectionCaps: EMPTY_SELECTION_CAPABILITIES,
    selectedPages: [],
    selectedSlidesHidden: false,
    currentSlidePlays: false,
    activeCell: null,
    slideSections: [],
    slideBindingRuns: [],
    slideMasters: [],
    selectedSlideSections: [],
    collapsedSlideSections: new Set(),
    renamingSlideSection: null,
    renamingSheet: null,
    selectedAnnotations: null,
    comments: new Map(),
    allCommentsRead: false,
    officeComments: null,
    openOfficeComment: null,
    revisionGroups: null,
    selectionRevisionIds: [],
    dataBindings: null,
    dataHover: [],
    dataDraft: null,
    standIn: false,
    automation: null,

    searchQuery: "",
    searchCaseSensitive: false,
    searchFuzzy: false,
    searchRegex: false,
    searchInvalidPattern: false,
    searchScope: null,
    searchMatches: [],
    searchActiveIndex: -1,
    searchNavGen: 0,
    searchNavAlignment: null,
    searchScrollAlignment: "nearest",
    navigationScrollAlignment: "top",
    searchRunning: false,
    searchReplacement: "",
    searchReplaced: null,

    scrollX: 0,
    scrollY: 0,
    zoom: 1,
    dpi: null,
    fit: NO_FIT,
    defaultFit: null,
    defaultZoom: 1,
    effectiveZoom: null,
    zoomSteps: DEFAULT_ZOOM_STEPS,
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    zoomRequest: { zoom: 1, x: 0, y: 0, seq: 0 },
    refitSeq: 0,
    slidePreviewSeq: 0,
    slidePreviewPlay: "slide",
    slidePreviewing: false,
    slideShowRequest: { slide: null, fill: "screen", presenterView: false, noExit: false, seq: 0 },
    revisionGroupMove: { forward: true, seq: 0 },
    slideShowPlaying: false,
    usePresenterView: false,
    slideShowFill: "screen",
    screensSetUp: false,
    audienceScreen: null,
    slideShowSetupSeq: 0,
    viewportWidth: 0,
    viewportHeight: 0,
    pageIndex: 0,
    shownPages: { start: 0, end: 0 },
    navRequest: { pageIndex: 0, seq: 0 },

    // Match the engine's default arrangement (a scrolling single column). The
    // View tab switches them and the shell pushes each to the worker.
    scrollMode: "continuous",
    defaultScrollMode: null,
    layoutMode: "singlePage",
    pageRotation: 0,
    pageGap: null,
    showPageGap: true,
    // The paged ruler is on by default (matching the engine); the host toggles
    // it and it self-suppresses in view mode.
    extension: null,
    viewControlsPlacement: null,
    ribbonTabStyle: "auto",

    activePanel: null,
    leftPanelWidth: null,
    rightPanelWidth: null,
    leftPanelVisible: true,
    rightPanelVisible: true,
    disabledPanels: new Set(),
    hostDisabledPanels: new Set(),
    panelTransitionsDisabled: false,

    presentationView: "normal",
    wordprocessingView: null,
    revisionDisplay: null,
    openedRevisionDisplay: null,
    notesOpen: false,
    notesHeight: null,
    formulaBarVisible: true,
    showFormattingMarks: false,
    showComments: true,
    newCommentGen: 0,
    hasLayers: false,

    toolbarVisible: true,
    fullscreenButtonVisible: true,
    downloadButtonVisible: true,
    printButtonVisible: true,
    developerButtonVisible: false,
    isFullscreen: false,

    theme: "light",
    themeSwitchingDisabled: false,

    features: [],
    mode: VIEW_MODE,
    activeTab: null,
    pointerMode: { kind: "select" },
    disabledCommands: new Set(),
    copyEnabled: true,
    textSelectionEnabled: true,
    pointerSharing: false,
    peerPointersVisible: true,
    annotationStyles: {},
    stamp: "draft",
    commentPopup: null,

    developerOptions: { performanceCounter: false, repaintArea: false },
};
