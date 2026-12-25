/**
 * Per-document-type UI profiles.
 *
 * A document type (`"portable"`, `"presentation"`, …) selects a
 * {@link DocProfile} that declares the chrome
 * that doc type gets: its view-mode toolbar tabs and which built-in overlays
 * apply. The shell and toolbars read the profile for the open document's
 * `docType` instead of hardcoding a single (PDF) shape — the TS analog of the
 * facade's per-doc-type modules.
 *
 * Each editable doc type gets its own entry ({@link PORTABLE_PROFILE},
 * {@link PRESENTATION_PROFILE}, {@link WORDPROCESSING_PROFILE}, …); an unknown
 * or not-yet-profiled doc type falls back to {@link FALLBACK_PROFILE}. Adding a
 * doc type is one entry here — the rest of the UI doesn't change.
 */
import { ICON_TAB_ANNOTATE, ICON_TAB_PRESENT, ICON_TAB_REVIEW, ICON_TAB_VIEW } from "./icons.js";
import { ANNOTATE_COMMANDS, LEFT_PANEL_TABS, RIGHT_PANEL_TABS } from "./state.js";
import type {
    CommandId,
    UIState,
    LayoutMode,
    ExtensionPanelTab,
    LeftPanelTab,
    PanelTab,
    RightPanelTab,
    ToolbarTab,
    ViewControlsPlacement,
} from "./state.js";
import type { Feature, UDocType } from "@docmentis/udoc-wasm";

/**
 * The Annotate tab — the tools that draw a PDF annotation over the page (see
 * {@link ANNOTATE_COMMANDS}). An edit of the document's annotations, not its
 * content, so it serves both edit mode and view mode.
 */
export const ANNOTATE_TAB: ToolbarTab = {
    id: "annotate",
    label: "ribbon.annotate",
    icon: ICON_TAB_ANNOTATE,
    commands: ANNOTATE_COMMANDS,
    feature: "annotation",
};

/** How a paged document scrolls: a page at a time, or one after another. */
const SCROLL: readonly CommandId[] = ["singleScroll", "continuousScroll"];

/** How a word document's pages are arranged: how they pair up, and the gaps
 *  between them. */
const ARRANGEMENT: readonly CommandId[] = ["pageLayout", "gapless"];

/** How a PDF's pages are arranged: as a word document's, and the turn they're
 *  shown at. */
const PORTABLE_ARRANGEMENT: readonly CommandId[] = ["pageLayout", "rotateViewLeft", "rotateViewRight", "gapless"];

/**
 * `docType`'s Present tab, as PowerPoint's Slide Show tab: the document
 * played a page at a time over the screen — a deck's slides, a PDF's pages —
 * started from the Present dropdown, From Beginning or From Current Slide, or
 * with the Presenter View; then Set Up Presentation, how Present plays it;
 * and last, a deck's alone, Preview, which plays the slide shown in place,
 * no part of the show.
 * Its commands are never edits, as the View tab's aren't; it stands before
 * it, in view mode and in edit mode, as a dropdown on the toolbar's right
 * ({@link ToolbarTab.menu}).
 */
export function presentTab(docType: UDocType): ToolbarTab {
    const preview: readonly CommandId[] = docType === "presentation" ? ["previewSlide"] : [];
    return {
        id: PRESENT_TAB_ID,
        label: "ribbon.slideShow",
        icon: ICON_TAB_PRESENT,
        commands: ["slideShow", "presenterView", "setUpSlideShow", ...preview],
        menu: true,
    };
}

/** The id of every doc type's {@link presentTab}. */
export const PRESENT_TAB_ID = "present";

/** Each doc type's View tab, around the guides an extension adds: before them
 *  its own views and how its pages scroll and are arranged, after them what
 *  shows beside the document. */
const VIEW_COMMANDS: Readonly<Record<UDocType, { pages: readonly CommandId[]; shows: readonly CommandId[] }>> = {
    portable: { pages: [...SCROLL, ...PORTABLE_ARRANGEMENT], shows: ["layers"] },
    wordprocessing: {
        pages: ["pagesView", "pagelessView", ...SCROLL, ...ARRANGEMENT],
        shows: ["formattingMarks", "hideCommentMarkup"],
    },
    presentation: {
        pages: ["normalView", "notesPageView", "slideMasterView", ...SCROLL],
        shows: ["notes", "formattingMarks", "hideCommentMarkup"],
    },
    image: { pages: [...SCROLL, "gapless"], shows: [] },
    spreadsheet: { pages: ["sheetNormalView", "sheetPageLayoutView"], shows: ["formulaBar", "hideCommentMarkup"] },
    project: {
        pages: ["projectView", "projectNormalLayout", "projectPageLayout"],
        shows: ["projectPaper", "ganttBaseline", "tableColumns", "projectFormat", "ganttTimescale", "taskDetails"],
    },
};

/** The views only edit mode's View tab offers: a deck's Slide Master, where
 *  its slide masters and slide layouts are edited. */
const EDIT_VIEWS: ReadonlySet<string> = new Set<CommandId>(["slideMasterView"]);

/**
 * `docType`'s View tab — how the document is shown, never an edit of it, so
 * the last tab of view mode and of edit mode, `edit`'s. Its groups, each where
 * the doc type has one: its own views (a deck's Normal, Notes Page and, in
 * edit mode, Slide Master, a word document's Pages and Pageless, a workbook's
 * Normal and Page Layout of its current sheet, and a schedule's views and their
 * layouts), how the
 * pages scroll, how they pair up, the turn they're shown at, the gaps between
 * them, `edit`'s `guides` (an extension's, edit mode's ruler), then what shows
 * beside the document — a PDF's layers, a deck's notes, a deck's or a word document's formatting
 * marks, a workbook's formula bar, and Hide Comment Markup for an Office
 * document. A menu on the toolbar's left ({@link ToolbarTab.menu}), but a
 * schedule's, its tools always shown under the toolbar, with no tab
 * ({@link ToolbarTab.tabless}).
 */
export function viewTab(docType: UDocType, edit?: { guides: readonly string[] }): ToolbarTab {
    const { pages, shows } = VIEW_COMMANDS[docType];
    const shown = edit ? pages : pages.filter((id) => !EDIT_VIEWS.has(id));
    return {
        id: VIEW_TAB_ID,
        label: "ribbon.view",
        icon: ICON_TAB_VIEW,
        commands: [...shown, ...(edit?.guides ?? []), ...shows],
        // A schedule's tools stay out: its views, columns and timescale are what
        // a schedule is read by, changed as it's read.
        ...(docType === "project" ? { tabless: true, opensOnEntry: true } : { menu: true }),
    };
}

/** The id of every doc type's {@link viewTab}. */
export const VIEW_TAB_ID = "view";

/** A word document's Review tab: the Revisions panel, which version of its
 *  tracked changes shows, which of them are shown as such, and New Comment, on
 *  the text selected, named beside its icon — a comment is an annotation, so
 *  the tab is the same in view mode and edit mode. */
export const REVIEW_TAB: ToolbarTab = {
    id: "review",
    label: "ribbon.review",
    icon: ICON_TAB_REVIEW,
    commands: [
        "revisions",
        "revisionDisplay",
        "markupOptions",
        "previousRevisionGroup",
        "nextRevisionGroup",
        "newComment",
    ],
    labeled: ["newComment"],
};

/** The ids of the tabs whose commands are never edits — every doc type's
 *  {@link viewTab} and {@link presentTab}, and {@link REVIEW_TAB}, whose New
 *  Comment opens the Comments panel's field, where the thread is written — so a
 *  strip with none other has nothing to undo but the comments the session may
 *  write. */
export const VIEWING_TAB_IDS: ReadonlySet<string> = new Set([VIEW_TAB_ID, PRESENT_TAB_ID, REVIEW_TAB.id]);

/**
 * The chrome one document type gets. Selected by `docType` (see
 * {@link profileFor}); read by the toolbars (tabs) and the shell (overlays).
 */
export interface DocProfile {
    /** The toolbar's tab strip in view mode for this doc type; an extension's
     *  modes bring their own. */
    viewTabs: readonly ToolbarTab[];
    /**
     * Whether this doc type shows the bottom sheet-tab bar — one tab per layout
     * plane, switching the viewer's current plane. Spreadsheets only (a workbook
     * is the multi-plane document); every other doc type is single-plane and
     * hides it. When set, the shell keeps the status bar visible to host the
     * tabs even when the view controls dock elsewhere.
     */
    sheetTabs: boolean;
    /**
     * The left-panel navigator tabs this doc type offers, in render order — a
     * subset of {@link LEFT_PANEL_TABS}. A PDF exposes the full strip
     * (thumbnails, outline, layers, attachments); a word document the thumbnails
     * and the outline of its headings; a deck and an image only the thumbnails,
     * the rest reading PDF parts they don't have; a spreadsheet offers none — its
     * navigation is the bottom sheet-tab bar (see {@link sheetTabs}) and the
     * page/PDF-shaped navigators don't map to a grid — so its left panel and the
     * toolbar's side panel button drop out entirely.
     * Any tab outside this list is treated as disabled (hidden from the UI).
     */
    leftPanels: readonly LeftPanelTab[];
    /**
     * The right panel's tabs this doc type offers — a subset of
     * {@link RIGHT_PANEL_TABS}, treated as {@link leftPanels} is. Comments are a
     * PDF's annotations, so only the portable type offers them; an image, with
     * no text to search, offers none. Revisions lists a word document's tracked
     * changes, so only the word type offers it; Data the tags a deck's or a
     * word document's text holds, for the automation that fills it, which only
     * they have yet; Details a schedule's selected row, which only it has.
     */
    rightPanels: readonly RightPanelTab[];
    /**
     * Whether this doc type's text is editable in place — a caret in a shape
     * accepts typing (the hidden text input activates). Presentation, PDF
     * (the portable engine's line-structured text) and an image's drawn
     * shapes today; the rest is selection-only until their text model lands.
     */
    textEditing: boolean;
    /**
     * Whether the view controls carry page navigation. A page/slide stack
     * (PDF, PPTX) shows page-nav + zoom. A grid document (spreadsheet) has no
     * page stack to step through, so it shows zoom only.
     */
    pagedViewControls: boolean;
    /**
     * Where the view controls dock when the embedder names no placement: a
     * grid document's in the status bar, beside its sheet tabs; a schedule's
     * in the top toolbar, clear of its Gantt; the rest's floating over the
     * pages. A placement the embedder names applies to every doc type.
     */
    viewControlsPlacement: ViewControlsPlacement;
    /**
     * Whether the View tab offers Page Layout, the pages paired into spreads. A
     * document read as a book of pages (PDF, Word) does; a deck and an image
     * keep their pages single, whatever it holds (see {@link arrangementFor}).
     */
    pageArrangement: boolean;
    /**
     * Whether the View tab offers Rotate View, every page shown turned. A PDF
     * does, as a scan's pages may lie sideways; any other document shows its
     * pages upright, whatever it holds (see {@link arrangementFor}).
     */
    viewRotation: boolean;
    /**
     * Whether the View tab offers its Gapless, the pages butted together or the
     * gaps between them shown: a stack of pages a reader runs down (PDF, Word, a
     * multi-page image) does; a deck keeps its slides apart, whatever it holds
     * (see {@link arrangementFor}).
     */
    pageGapToggle: boolean;
    /**
     * Whether the shapes this doc type selects are a drawing's — a slide's, a
     * word document's drawings, or the shapes drawn over an image — whose
     * edits (move, delete, fill, the text typed into them) are the drawing
     * families', where a PDF's are its page objects' and annotations'.
     */
    drawingShapes: boolean;
    /**
     * Whether the thumbnails pick whole pages outside view mode — the pages a
     * PDF or an image, and the slides a deck, are selected and edited as:
     * deleted, duplicated, moved. A flow document's pages are where its text
     * fell, and a sheet has none to pick.
     */
    pageSelection: boolean;
    /**
     * Whether the document plays as a presentation, a page at a time over the
     * screen — its {@link presentTab}'s show: a deck's slides, and a PDF's
     * pages.
     */
    presentable: boolean;
    /**
     * The guide band this doc type reserves around the content pane — a
     * spreadsheet's row/column `"header"`, a schedule table's column titles
     * (`"columns"`) — or `null` for one with none of its
     * own (an extension's band may still be drawn there). Host-static: it's
     * what the engine's `guide()` projects for this type, known from the type
     * alone, so the host reserves the band strip up front — before the first
     * painted frame — and the content pane is measured once.
     */
    guide: "header" | "columns" | null;
    /**
     * Whether this doc type's scrollbars take gutters beside the document
     * instead of floating over it: the engine keeps a strip clear along the
     * pane's right / bottom edge while a bar shows, in the frame it paints, and
     * centres the page beside it (see the canvas's `applyScrollbarMode`). A page
     * stack (PDF, Word, PowerPoint) or an image takes them, so a bar never
     * covers the page edge — where selection handles and the page rail live. A
     * grid keeps floating bars: its cells run to the pane's edge at every zoom,
     * so a gutter would read as a blank strip cut out of the sheet.
     *
     * Host-static like {@link guide}: known from the doc type alone, applied with
     * the band reservation, never flipped mid-document.
     */
    scrollbarGutters: boolean;
    /**
     * What the chrome calls one page of this doc type — "Slide" in a deck,
     * "Page" everywhere else: the thumbnails, the page navigation, the search
     * results and the print dialog all name it.
     */
    pageNoun: "Page" | "Slide";
}

/**
 * The doc type with no specific profile — an unknown/empty `docType`, or any
 * format without its own entry yet. Keeps the standard authoring tabs but no
 * page-control overlay (page reordering is portable-only for now).
 */
export const FALLBACK_PROFILE: DocProfile = {
    viewTabs: [],
    sheetTabs: false,
    leftPanels: LEFT_PANEL_TABS,
    rightPanels: ["search"],
    textEditing: false,
    pagedViewControls: true,
    viewControlsPlacement: "floating",
    pageArrangement: false,
    viewRotation: false,
    pageGapToggle: false,
    drawingShapes: false,
    pageSelection: false,
    presentable: false,
    // No band for an unprofiled type; a known paged type opts into the ruler
    // explicitly below.
    guide: null,
    // Gutters, like the page stacks.
    scrollbarGutters: true,
    // Unknown type: no theme model to offer, so standard colors only.
    pageNoun: "Page",
};

/**
 * The image document type — a stack of image pages, which the thumbnails pick
 * whole, with the shapes drawn over them as its only text, and no page-control
 * overlay.
 */
export const IMAGE_PROFILE: DocProfile = {
    viewTabs: [viewTab("image")],
    sheetTabs: false,
    // The outline, layers and attachments read PDF parts.
    leftPanels: ["thumbnail"],
    // An image has no text to search.
    rightPanels: [],
    // A caret in a shape drawn over a page accepts typing, as on a slide.
    textEditing: true,
    pagedViewControls: true,
    viewControlsPlacement: "floating",
    pageArrangement: false,
    viewRotation: false,
    pageGapToggle: true,
    drawingShapes: true,
    pageSelection: true,
    presentable: false,
    // An image projects no guide.
    guide: null,
    // Gutters, like the page stacks.
    scrollbarGutters: true,
    // Device colors, no theme model — standard swatches only.
    pageNoun: "Page",
};

/** The portable (PDF) document type — the only one with real editing today. */
export const PORTABLE_PROFILE: DocProfile = {
    viewTabs: [ANNOTATE_TAB, presentTab("portable"), viewTab("portable")],
    sheetTabs: false,
    leftPanels: LEFT_PANEL_TABS,
    rightPanels: ["search", "comments"],
    // A caret in a text object accepts typing / backspace / delete — the
    // portable text model edits in place (v0: within one line; arrow-key caret
    // movement and Enter/line-splitting are still deferred, see TODO.md).
    textEditing: true,
    pagedViewControls: true,
    viewControlsPlacement: "floating",
    pageArrangement: true,
    viewRotation: true,
    pageGapToggle: true,
    drawingShapes: false,
    pageSelection: true,
    presentable: true,
    guide: null,
    scrollbarGutters: true,
    // PDF carries device colors, not a DrawingML theme — standard swatches only.
    pageNoun: "Page",
};

/**
 * The presentation (PPTX) document type. Carries the Text and Shape tabs (its
 * free-floating shapes) but no page-control overlay — slide structure lives in
 * the Thumbnails navigator, not a page-control strip.
 */
export const PRESENTATION_PROFILE: DocProfile = {
    viewTabs: [presentTab("presentation"), viewTab("presentation")],
    sheetTabs: false,
    // The outline, layers and attachments read PDF parts.
    leftPanels: ["thumbnail"],
    // Data lists the tags its text holds, for the automation that fills it.
    rightPanels: ["search", "comments", "data"],
    textEditing: true,
    pagedViewControls: true,
    viewControlsPlacement: "floating",
    pageArrangement: false,
    viewRotation: false,
    pageGapToggle: false,
    drawingShapes: true,
    pageSelection: true,
    presentable: true,
    guide: null,
    scrollbarGutters: true,
    // A deck re-themes per slide; the picker shows the current slide's palette.
    pageNoun: "Slide",
};

/**
 * The spreadsheet (XLSX) document type. A workbook is the document of sheets,
 * each on planes of its own, so it's the only profile that turns on the bottom
 * sheet-tab bar. Keeps the standard authoring tabs; no page-control overlay
 * (a sheet is a scrolling grid, not a page stack). A grid has no page stack or
 * paged/continuous view, so its view controls are zoom-only, docked by default
 * in the status bar beside the sheet tabs rather than in a floating page-nav
 * bar.
 */
export const SPREADSHEET_PROFILE: DocProfile = {
    viewTabs: [viewTab("spreadsheet")],
    sheetTabs: true,
    // No left-panel navigators — a workbook is a grid, not a page/slide stack, so
    // thumbnails / outline / layers / attachments don't apply; its navigation is
    // the bottom sheet-tab bar (`sheetTabs`). With every tab omitted the left
    // panel and its toolbar side panel button drop out entirely.
    leftPanels: [],
    rightPanels: ["search", "comments"],
    textEditing: false,
    pagedViewControls: false,
    viewControlsPlacement: "status-bar",
    pageArrangement: false,
    viewRotation: false,
    pageGapToggle: false,
    drawingShapes: false,
    pageSelection: false,
    presentable: false,
    guide: "header",
    // The sheet fills the pane edge to edge, so its bars float over the grid
    // rather than carving gutters out of it.
    scrollbarGutters: false,
    // A workbook carries a DrawingML theme; its color pickers offer it.
    pageNoun: "Page",
};

/**
 * The wordprocessing (DOCX) document type. Its body is flow text that edits in
 * place — a caret in the text accepts caret movement / typing (the hidden text
 * input activates), so `textEditing` is on even though the caret sits in the
 * page flow, not a free-floating object. A page stack with the paged/continuous
 * view; no shape-authoring tab yet and no page-control overlay (pages derive
 * from the flow, they don't reorder).
 */
export const WORDPROCESSING_PROFILE: DocProfile = {
    viewTabs: [REVIEW_TAB, viewTab("wordprocessing")],
    sheetTabs: false,
    // The layers and attachments read PDF parts.
    leftPanels: ["thumbnail", "outline"],
    // Data lists the tags its text holds, for the automation that fills it.
    rightPanels: ["search", "comments", "revisions", "data"],
    textEditing: true,
    pagedViewControls: true,
    viewControlsPlacement: "floating",
    pageArrangement: true,
    viewRotation: false,
    pageGapToggle: true,
    drawingShapes: true,
    pageSelection: false,
    presentable: false,
    guide: null,
    scrollbarGutters: true,
    // Word carries a single DrawingML theme (`w:clrSchemeMapping`); the Text
    // Color picker offers it, resolved once at open (it doesn't re-theme).
    pageNoun: "Page",
};

/**
 * The project document type: a schedule from MS Project or P6, shown as its
 * table on the canvas, under its column titles, beside a Gantt pane of its
 * bars on a timescale (`GanttPane`), or in Page Layout as the sheets of
 * paper it prints on. Viewed, not edited: its View tools, always shown under
 * the toolbar, pick the layout and the baseline the Gantt draws, and its side panels are Search and Details, which
 * shows the selected row — a schedule has nothing yet to comment on. Its view
 * controls are in the top toolbar, where they cover neither pane: zoom alone
 * over the table, a scrolling grid like a sheet's, its bars floating over it,
 * and the pages to go to and to fit over the sheets.
 */
export const PROJECT_PROFILE: DocProfile = {
    viewTabs: [viewTab("project")],
    sheetTabs: false,
    leftPanels: [],
    rightPanels: ["search", "details"],
    textEditing: false,
    pagedViewControls: false,
    viewControlsPlacement: "top-toolbar",
    pageArrangement: false,
    viewRotation: false,
    pageGapToggle: false,
    drawingShapes: false,
    pageSelection: false,
    presentable: false,
    guide: "columns",
    scrollbarGutters: false,
    pageNoun: "Page",
};

/** Profiles by `docType`. */
const PROFILES: Partial<Record<UDocType, DocProfile>> = {
    image: IMAGE_PROFILE,
    portable: PORTABLE_PROFILE,
    wordprocessing: WORDPROCESSING_PROFILE,
    presentation: PRESENTATION_PROFILE,
    spreadsheet: SPREADSHEET_PROFILE,
    project: PROJECT_PROFILE,
};

/** The profile for `docType`, or {@link FALLBACK_PROFILE} when none matches. */
export function profileFor(docType: UDocType | null): DocProfile {
    return (docType !== null && PROFILES[docType]) || FALLBACK_PROFILE;
}

/**
 * The arrangement the open document is shown in: the View tab's layout where
 * its doc type offers it ({@link DocProfile.pageArrangement} — PDF, Word), else
 * single pages; its rotation where it offers that
 * ({@link DocProfile.viewRotation} — PDF), else upright pages; and its Gapless
 * where it offers that ({@link DocProfile.pageGapToggle} — PDF, Word, an
 * image), else the gaps.
 */
export function arrangementFor(state: UIState): {
    layoutMode: LayoutMode;
    pageRotation: 0 | 90 | 180 | 270;
    showPageGap: boolean;
} {
    const profile = profileFor(state.docType);
    return {
        layoutMode: profile.pageArrangement ? state.layoutMode : "singlePage",
        pageRotation: profile.viewRotation ? state.pageRotation : 0,
        showPageGap: profile.pageGapToggle ? state.showPageGap : true,
    };
}

/** The tab strip `docType` shows in `mode`: the profile's in view mode, an
 *  extension's in its own mode. */
export type TabSource = (docType: UDocType | null, mode: string) => readonly ToolbarTab<string>[];

/** The mode a session entitled to `features` is in when it asks for `mode`
 *  with a document of `docType` open, or none: `mode` where it may be in it —
 *  view mode always, an extension's as its feature and doc types say — else
 *  the mode `mode` gives way to. */
export type ModeFor = (mode: string, features: readonly Feature[], docType: UDocType | null) => string;

/** The right panel's tabs an extension adds for a document of `docType`, none
 *  open where null, in the mode `mode`. */
export type PanelSource = (docType: UDocType | null, mode: string) => readonly ExtensionPanelTab[];

/** `tabs` less the tabs whose feature a session entitled to `features` lacks. */
export function tabsFor(
    tabs: readonly ToolbarTab<string>[],
    features: readonly Feature[],
): readonly ToolbarTab<string>[] {
    const offered = (tab: ToolbarTab<string>) => tab.feature === undefined || features.includes(tab.feature);
    return tabs.every(offered) ? tabs : tabs.filter(offered);
}

/**
 * The side-panel tabs `docType` drops from its chrome — the doc-type share of
 * the state's `disabledPanels`, seeded when a document opens. Derived as the
 * complement of the profile's {@link DocProfile.leftPanels} and
 * {@link DocProfile.rightPanels}: a PDF drops no navigator, the other paged
 * and slide types all but the thumbnails, a spreadsheet the whole strip; an
 * unknown doc type drops Comments, and an image Search too.
 */
export function profileDisabledPanels(docType: UDocType | null): readonly PanelTab[] {
    const profile = profileFor(docType);
    const offered = new Set<PanelTab>([...profile.leftPanels, ...profile.rightPanels]);
    return [...LEFT_PANEL_TABS, ...RIGHT_PANEL_TABS].filter((tab) => !offered.has(tab));
}
