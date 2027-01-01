import type {
    AnimationId,
    Automation,
    BindingData,
    BindingReport,
    Feature,
    FileFormat,
    PresentationPlaneKind,
    ProjectBaselineChoice,
    ProjectColumnChoice,
    ProjectBaselineSource,
    ProjectCell,
    RevisionDisplay,
    SearchMatch,
    SheetState,
    SlideMasterSummary,
    StampIcon,
    StartError,
    ProjectCostFormat,
    TaskDurationUnit,
    TimescaleUnit,
    UDocSearchScope,
    UDocType,
} from "@docmentis/udoc-wasm";
import type {
    BindingEntry,
    ListedRevisionGroup,
    OfficeComment,
    PageComments,
    SelectedAnnotations,
    SlideSectionRun,
} from "../worker/protocol.js";
import type { AnnotationStyle } from "./annotations.js";
import type { PrintSetup } from "./print.js";
import type { Peer, Scrollbars, SelectionCapabilities, Size } from "../geometry.js";
import type {
    ActiveCell,
    AnnotationTool,
    CollaborationStatus,
    DeveloperOptions,
    PanelTab,
    PlaceTool,
    PointerMode,
    PresentationView,
    SlideBindingRun,
    SlideShowFill,
    ThemeMode,
    WordprocessingView,
    LayoutMode,
    RibbonTabStyle,
    ScrollMode,
    ViewControlsPlacement,
} from "./state.js";
import type { Fit, PageGap, ScrollAlignment } from "../geometry.js";

/**
 * The UI's action union. Events express intent by dispatching one of these;
 * the reducer is the only place state changes. Keep actions coarse and
 * declarative — "scroll by this delta", not "set scrollTop to N device px".
 */
export type Action =
    // Lifecycle
    | { type: "__INIT__" }
    // Document load
    | { type: "OPEN_START" }
    | {
          type: "OPEN_SUCCESS";
          /** The document's page count once the engine knows it. */
          pageCount: number | null;
          firstUncomposedPage: number;
          scrollSize: Size;
          /** The features the document's session is entitled to. */
          features: readonly Feature[];
          docType?: UDocType;
          sourceFormat?: FileFormat;
          /** The pages the host lets show, ascending — none for every page. */
          pageSubset?: readonly number[] | null;
          /** The number of a deck's first slide — none for any other document. */
          firstSlideNumber?: number;
      }
    | {
          type: "OPEN_EXTENSION_SUCCESS";
          docType: string;
          sourceFormat: string;
          /** The features the document's session is entitled to. */
          features: readonly Feature[];
      }
    | { type: "OPEN_FAILURE"; error: string; refusal?: StartError["code"] }
    | { type: "CLOSE_DOC" }
    // How far the document being opened has been read; `null` once the engine
    // has its bytes
    | { type: "SET_LOAD_PROGRESS"; progress: { loaded: number; total: number } | null }
    // The current slide's resolved theme color palette (the color picker's
    // "Theme Colors"). Pulled from the engine on open and on slide change, since
    // a multi-master deck re-themes per slide; null for doc types without a theme.
    // The whole picker list — set once on open, cached (stable across the session).
    // Layout changed on the *same* document (e.g. an edit added/removed pages or
    // resized content). Updates page count + content size without resetting the
    // viewport or bumping the document generation.
    | { type: "DOC_RELAYOUT"; pageCount: number | null; firstUncomposedPage: number; scrollSize: Size }
    // What each project of an open schedule offers its Gantt to compare its
    // bars against, read once the Gantt is laid out; and the reader's pick of
    // one project's, which the shell has told the engine.
    | { type: "SET_PROJECT_BASELINES"; baselines: readonly ProjectBaselineChoice[] }
    | { type: "SET_PROJECT_BASELINE"; project: string; shown: ProjectBaselineSource | null }
    // The columns the table of an open schedule's view can show, read once it
    // has painted; and the reader's showing or hiding one, which the shell has
    // told the engine.
    | { type: "SET_PROJECT_COLUMNS"; columns: readonly ProjectColumnChoice[] }
    | { type: "SET_GANTT_TIMESCALE"; unit: TimescaleUnit | null }
    // The pattern an open schedule's table writes its dates by, which the
    // shell has told the engine.
    | { type: "SET_PROJECT_DATE_FORMAT"; pattern: string }
    // The unit an open schedule's table shows its durations in, `null` for
    // each in its own, which the shell has told the engine.
    | { type: "SET_PROJECT_DURATION_UNIT"; unit: TaskDurationUnit | null }
    // How an open schedule's table writes its amounts of money, which the
    // shell has told the engine.
    | { type: "SET_PROJECT_COST_FORMAT"; costs: ProjectCostFormat }
    // How the open document prints, as the engine has it.
    | { type: "SET_PRINT_SETUP"; setup: Required<PrintSetup> }
    | { type: "SET_PROJECT_COLUMN_SHOWN"; field: string; shown: boolean }
    // The cells of the row an open schedule's selection ends on, from the
    // selection's properties.
    | { type: "SET_FOCUS_ROW_CELLS"; cells: readonly ProjectCell[] }
    // The document's plane roster — count, active plane, and each sheet's name,
    // tab colour, kind, visibility and the plane it shows on. Pulled from the
    // engine on open.
    | {
          type: "SET_PLANES";
          count: number;
          current: number;
          names: readonly string[];
          colors: readonly (string | null | undefined)[];
          chartsheets: readonly (boolean | undefined)[];
          visibility: readonly SheetState[];
          kinds: readonly (PresentationPlaneKind | null)[];
          sheetPlanes: readonly number[];
      }
    // One sheet's tab colour, whether it is a chartsheet, and the plane it opens
    // on — a sheet the worker loaded in the background, after the open.
    | {
          type: "PLANE_LOADED";
          sheet: number;
          color: string | null;
          chartsheet: boolean;
          plane: number;
      }
    // Switch the active plane — a sheet-tab click, or a sheet's, a deck's or a
    // schedule's other view. Optimistically sets
    // `currentPlane`; the shell watches it and tells the worker to switch,
    // reconciling the new plane's pages via a follow-up DOC_RELAYOUT.
    | { type: "SET_CURRENT_PLANE"; plane: number }
    // Undo/redo availability changed (pushed by the worker after every edit, and
    // on open/merge). Drives the history buttons' enablement.
    | { type: "HISTORY_CHANGED"; canUndo: boolean; canRedo: boolean }
    // Where this one stands in the collaboration — set by the shell as it joins,
    // pauses, resumes and leaves, and from the collaboration's events.
    | { type: "SET_COLLABORATION"; collaboration: CollaborationStatus }
    // The remote peers present (pushed by the worker's peer reports).
    | { type: "SET_PEERS"; peers: readonly Peer[] }
    // This one's name in a collaboration (the host's `setUserInfo`).
    | { type: "SET_USER_NAME"; name: string }
    // Share this one's pointer, or stop — the host's setter, the people menu's toggle.
    | { type: "SET_POINTER_SHARING"; enabled: boolean }
    // Let a press in view mode select text, or not — the host's setter.
    | { type: "SET_TEXT_SELECTION_ENABLED"; enabled: boolean }
    // Draw the others' pointers, or not — the host's setter, the people menu's toggle.
    | { type: "SET_PEER_POINTERS_VISIBLE"; visible: boolean }
    // The engine's selection-command capability verdict (pushed from the worker's
    // selection reports). Drives every selection-gated control (Delete, Arrange).
    | { type: "SET_SELECTION_CAPABILITIES"; capabilities: SelectionCapabilities }
    // A workbook's active cell as the formula bar shows it (pushed from the
    // worker's selection reports).
    | { type: "SET_ACTIVE_CELL"; cell: ActiveCell | null }
    // The whole pages the selection holds (pushed from the worker's selection
    // reports). Drives the thumbnails' tint.
    | { type: "SET_SELECTED_PAGES"; pages: readonly number[] }
    // Whether every selected slide is hidden (read back after the worker's
    // selection reports). Drives Hide Slide's check.
    | { type: "SET_SELECTED_SLIDES_HIDDEN"; hidden: boolean }
    // Whether a slide show plays anything on the slide shown (read back at
    // each open, edit and slide shown). Drives Preview's enablement.
    | { type: "SET_CURRENT_SLIDE_PLAYS"; plays: boolean }
    // The open deck's sections (read back after each change of the document).
    // Drives the thumbnails' section headers.
    | { type: "SET_SLIDE_SECTIONS"; sections: readonly SlideSectionRun[] }
    | { type: "SET_SLIDE_BINDING_RUNS"; runs: readonly SlideBindingRun[] }
    // The open deck's slide masters (read when its Slide Master view first
    // shows). Lays out the thumbnails of that view.
    | { type: "SET_SLIDE_MASTERS"; slideMasters: readonly SlideMasterSummary[] }
    // The sections the selection holds (pushed from the worker's selection
    // reports). Drives the headers' tint and the section menu.
    | { type: "SET_SELECTED_SLIDE_SECTIONS"; ids: readonly string[] }
    // Fold the slides of the sections `ids` under their headers, or unfold them.
    | { type: "SET_SLIDE_SECTIONS_COLLAPSED"; ids: readonly string[]; collapsed: boolean }
    // Edit the name of section `id` in its header, or stop editing (`null`).
    | { type: "SET_RENAMING_SLIDE_SECTION"; id: string | null }
    // Edit the name of sheet `sheet` in its tab, or stop editing (`null`).
    | { type: "SET_RENAMING_SHEET"; sheet: number | null }
    // The current selection's resolved character format (font / bold / italic),
    // projected from the engine's selection properties — the Text tab mirrors it.
    // Pushed on the same cadence as the capabilities.
    // Adopt the engine's authoritative view state from a fresh painted frame.
    // With screen-fixed (px) page spacing the content extent — and, across a
    // re-arrangement, the clamped scroll — depend on zoom in ways the reducer
    // can't derive, so the engine's values are taken verbatim (no re-clamping:
    // they may include the viewer's centering, which is a negative scroll).
    | {
          type: "SYNC_VIEW";
          scrollSize: Size;
          scrollUsedSize: Size;
          scrollbars: Scrollbars;
          scrollX: number;
          scrollY: number;
          zoom: number;
      }
    // Viewport — synthetic scroll & zoom, all in document space
    | { type: "SCROLL_BY"; dx: number; dy: number }
    | { type: "SCROLL_TO"; x: number; y: number }
    | { type: "SET_ZOOM"; zoom: number; anchorX?: number; anchorY?: number }
    | { type: "ZOOM_IN" }
    | { type: "ZOOM_OUT" }
    // The screen's CSS px per physical inch, which 100% is measured against
    | { type: "SET_DPI"; dpi: number }
    // The bounds of the explicit zoom; one that now excludes it re-clamps it.
    | { type: "SET_MIN_ZOOM"; zoom: number }
    | { type: "SET_MAX_ZOOM"; zoom: number }
    // The fit's own `zoomCap` caps its derived zoom (`null` uncapped); the
    // open default caps at `1` to never enlarge past natural size.
    // `reframe` (default `true`) bumps `refitSeq` so the Canvas re-sends
    // `setFit` and the engine re-centers the current page; the open path passes
    // `false` — the worker already fitted at open, and a re-send would re-center
    // on a stale `current_page`, scrolling a fresh document off the top.
    | { type: "SET_FIT"; fit: Fit; reframe?: boolean }
    // The fit every document opens with in place of its doc type's default
    // (`null` restores the doc type's); the shell pushes it to the worker
    | { type: "SET_DEFAULT_FIT"; fit: Fit | null }
    | { type: "RESIZE_VIEWPORT"; width: number; height: number }
    // Derived / navigation
    | { type: "SET_PAGE_INDEX"; pageIndex: number }
    // The pages the last painted frame showed (0-based, `end` exclusive)
    | { type: "SET_SHOWN_PAGES"; start: number; end: number }
    | { type: "NAVIGATE_TO_PAGE"; pageIndex: number }
    // The pages the host lets show (ascending), or null for every page; the
    // shell has already told the worker
    | { type: "SET_PAGE_SUBSET"; pages: readonly number[] | null }
    // Arrangement — scroll mode, layout mode, page rotation and the reading
    // page gap; the shell pushes each to the worker
    | { type: "SET_SCROLL_MODE"; mode: ScrollMode }
    | { type: "SET_DEFAULT_SCROLL_MODE"; mode: ScrollMode | null }
    | { type: "SET_LAYOUT_MODE"; mode: LayoutMode }
    | { type: "SET_PAGE_ROTATION"; rotation: 0 | 90 | 180 | 270 }
    | { type: "SET_PAGE_GAP"; gap: PageGap | null }
    | { type: "SET_SHOW_PAGE_GAP"; showPageGap: boolean }
    // Show/hide the page ruler (paged doc types); the shell pushes the
    // mode-combined visibility to the worker
    // Show/hide formatting marks (the ribbon toggle); the shell pushes the
    // mode- and doc-type-combined visibility to the worker
    | { type: "SET_EXTENSION_STATE"; extension: unknown }
    // Where the view-state controls are docked
    | { type: "SET_VIEW_CONTROLS_PLACEMENT"; placement: ViewControlsPlacement | null }
    // How the ribbon's tabs show
    | { type: "SET_RIBBON_TAB_STYLE"; style: RibbonTabStyle }
    // Side panels
    | { type: "TOGGLE_PANEL"; panel: PanelTab }
    // Open `panel` — unless it, or its side, is hidden
    | { type: "OPEN_PANEL"; panel: PanelTab }
    | { type: "CLOSE_PANEL" }
    | { type: "SET_LEFT_PANEL_WIDTH"; width: number }
    | { type: "SET_RIGHT_PANEL_WIDTH"; width: number }
    // How a deck shows: its slides, or its notes pages
    | { type: "SET_PRESENTATION_VIEW"; view: PresentationView }
    // How a word document shows, and each opened after it: its pages, or
    // pageless
    | { type: "SET_WORDPROCESSING_VIEW"; view: WordprocessingView }
    // Preview the slide shown — its transition, then its animations — over
    // the view, switched to Normal, a slide at a time (bumps
    // `slidePreviewSeq`, which the Canvas plays it on)
    | { type: "PREVIEW_SLIDE" }
    // Preview the transition of the slide shown alone, as it is given one, over
    // the view as it stands
    | { type: "PREVIEW_TRANSITION" }
    // Preview `animations` of the slide shown alone, each played at once after
    // the one before, as they are given or changed, over the view as it stands
    | { type: "PREVIEW_ANIMATIONS"; animations: readonly AnimationId[] }
    // Stop the slide preview playing, or mark one played to its end
    | { type: "STOP_SLIDE_PREVIEW" }
    // Play the deck from slide `slide` (0-based), or from the first slide the
    // show shows when `null`, covering what `fill` says and with the presenter
    // view as `presenterView` says, each else as Set Up Presentation has it,
    // and with nothing on its own screen ending it when `noExit` (bumps
    // `slideShowRequest`, which the slide show plays it on)
    | {
          type: "START_SLIDE_SHOW";
          slide: number | null;
          fill?: SlideShowFill | undefined;
          presenterView?: boolean | undefined;
          noExit?: boolean | undefined;
      }
    // End the slide show playing, or mark one ended
    | { type: "END_SLIDE_SHOW" }
    // The browser lets the UI place windows on each screen, or no longer does
    | { type: "SET_SCREENS_SET_UP"; setUp: boolean }
    // Open the Set Up Presentation dialog (bumps `slideShowSetupSeq`)
    | { type: "OPEN_SLIDE_SHOW_SETUP" }
    // Play a slide show as Set Up Presentation chose: with the presenter view or
    // not, covering the screen, the browser window or the UI, and full screen
    // on this screen, by its key, or on the first but the UI's
    | {
          type: "SET_SLIDE_SHOW_SETUP";
          presenterView: boolean;
          fill: SlideShowFill;
          audienceScreen: string | null;
      }
    // A deck's notes pane: open (at its default height) or closed to its edge,
    // and open at the height its splitter left
    | { type: "SET_NOTES_OPEN"; open: boolean }
    | { type: "SET_NOTES_HEIGHT"; height: number }
    // What shows beside the document: a workbook's formula bar, a word
    // document's formatting marks, and whether the open PDF has layers
    | { type: "SET_FORMULA_BAR_VISIBLE"; visible: boolean }
    | { type: "SET_SHOW_FORMATTING_MARKS"; visible: boolean }
    | { type: "SET_SHOW_COMMENTS"; visible: boolean }
    // New Comment, a toolbar's or the panel's: the comments panel opens its
    // field, and the thread open closes.
    | { type: "NEW_COMMENT" }
    | { type: "SET_HAS_LAYERS"; hasLayers: boolean }
    // What a word document's tracked changes show: the display chosen, and the one
    // the open document opened on
    | { type: "SET_REVISION_DISPLAY"; display: RevisionDisplay }
    | { type: "SET_OPENED_REVISION_DISPLAY"; display: RevisionDisplay }
    | { type: "ENABLE_PANEL_TRANSITIONS" }
    // Theme & fullscreen
    | { type: "SET_THEME"; theme: ThemeMode }
    | { type: "SET_FULLSCREEN"; isFullscreen: boolean }
    // Mode
    | { type: "SET_MODE"; mode: string }
    // Tab strip (null folds the ribbon)
    | { type: "SET_TAB"; tab: string | null }
    // Pointer mode & placement
    | { type: "SET_POINTER_MODE"; pointer: PointerMode }
    | { type: "ARM_PLACE"; tool: PlaceTool; sticky: boolean }
    | { type: "PLACEMENT_COMMITTED" }
    | { type: "TOGGLE_STICKY" }
    // Flip the Align dropdown's reference between the page/slide and the selection
    // The style an annotation tool draws with (the Format controls, tool armed)
    | { type: "SET_ANNOTATION_STYLE"; tool: AnnotationTool; style: AnnotationStyle }
    // The stamp the Stamp tool drops (its dropdown's pick)
    | { type: "SET_STAMP"; stamp: StampIcon }
    // Open or close annotation `id`'s comment popup (its bar's comment button)
    | { type: "SET_COMMENT_POPUP"; id: string; open: boolean }
    // The selection's annotations, read back after a selection report
    | { type: "SET_SELECTED_ANNOTATIONS"; selected: SelectedAnnotations | null }
    // The comments read, by page key — every page's when `everyPage`
    | { type: "SET_COMMENTS"; comments: ReadonlyMap<string, PageComments>; everyPage: boolean }
    // A Word, Excel or PowerPoint document's comments, read
    | { type: "SET_OFFICE_COMMENTS"; comments: readonly OfficeComment[] }
    // A word document's tracked changes, read for the revisions panel
    | { type: "SET_REVISION_GROUPS"; groups: readonly ListedRevisionGroup[] }
    // The bindings a deck's or a Word document's text writes, read for the
    // Data panel
    | { type: "SET_DATA_BINDINGS"; bindings: BindingReport<BindingEntry> | null }
    // The binding places of the Data panel's name the pointer is over, by their
    // ids
    | { type: "SET_DATA_HOVER"; bindingPlaces: readonly string[] }
    | { type: "SET_DATA_DRAFT"; data: BindingData | null }
    | { type: "SET_STAND_IN"; standIn: boolean }
    // The open deck's automation part, read as it opens and on each edit
    | { type: "SET_AUTOMATION"; automation: Automation | null }
    // The records of the changes the selection touches, read for the
    // revisions panel's marked cards
    | { type: "SET_SELECTION_REVISION_IDS"; ids: readonly string[] }
    // The Review tab's Next, or Previous unless `forward` (bumps
    // `revisionGroupMove`, which the shell moves the selection on)
    | { type: "MOVE_TO_REVISION_GROUP"; forward: boolean }
    // Open an Office comment thread — its marker's, or the panel's choice — or
    // none
    | { type: "OPEN_OFFICE_COMMENT"; id: string | null }
    // A new search: its query and how it matches. Drops the matches found
    // before; the shell runs it.
    | {
          type: "SET_SEARCH";
          query: string;
          caseSensitive: boolean;
          fuzzy: boolean;
          regex: boolean;
          scope: UDocSearchScope | null;
      }
    // A batch of the running search's matches — the first of a run replaces
    // what an earlier run found, the rest append
    | { type: "SEARCH_BATCH"; matches: readonly SearchMatch[]; first: boolean }
    // The running search found its last match — or, with `invalidPattern`,
    // none, the engine refusing its query as a regular expression
    | { type: "SEARCH_DONE"; invalidPattern?: boolean }
    // Make match `index` current (a result clicked), and go to it — by
    // `scrollAlignment` when given, else the standing search alignment
    | { type: "SET_SEARCH_ACTIVE_INDEX"; index: number; scrollAlignment?: ScrollAlignment }
    // Make the next / previous match current, wrapping, and go to it, as above
    | { type: "SEARCH_NEXT"; scrollAlignment?: ScrollAlignment }
    | { type: "SEARCH_PREV"; scrollAlignment?: ScrollAlignment }
    // Where a search match, and a followed link, outline item or comment, lands
    | { type: "SET_SEARCH_SCROLL_ALIGNMENT"; alignment: ScrollAlignment }
    | { type: "SET_NAVIGATION_SCROLL_ALIGNMENT"; alignment: ScrollAlignment }
    // Drop the search: no query, no matches
    | { type: "CLEAR_SEARCH" }
    // What the Search panel's Replace field holds
    | { type: "SET_SEARCH_REPLACEMENT"; text: string }
    // Replace All typed over `count` matches, which the panel says
    | { type: "SEARCH_REPLACED"; count: number }
    // Developer options (More menu → "Developer" dialog)
    | { type: "SET_DEVELOPER_OPTION"; key: keyof DeveloperOptions; value: boolean };
