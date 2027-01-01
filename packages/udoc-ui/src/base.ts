import { WorkerClient } from "./worker/WorkerClient.js";
import type { Wrapper } from "./worker/WorkerClient.js";
import type { WasmLocateOptions } from "./worker/wasm-loader.js";
import type { UIExtension } from "./extension.js";
import { UDocError } from "@docmentis/udoc-wasm/error";
import type { ToolContext, ToolDefinition, ToolInput, ToolListOptions, ToolOutput } from "@docmentis/udoc-tools";
import { mountUIShell } from "./app/shell.js";
import { createLoadingOverlay } from "./app/components/LoadingOverlay.js";
import type { LoadingOverlay } from "./app/components/LoadingOverlay.js";
import { loadingOverlayShows } from "./app/loading-overlay-shows.js";
import { createI18n, MESSAGE_PACKS } from "./app/i18n/index.js";
import type { UIShell } from "./app/shell.js";
import type { RemoteCheckpointResponse } from "./app/remote.js";
import type { AnnotationPatch } from "./app/annotation-patch.js";
import {
    currentSheetOf,
    pageStep,
    renderZoom,
    revisionDisplayOf,
    isPresentationView,
    isProjectLayout,
    isProjectView,
    projectLayoutOf,
    projectViewOf,
    sheetViewOf,
    viewDpi,
    viewOfPlane,
    wordprocessingViewOf,
} from "./app/state.js";
import { showsPage } from "./app/page-subset.js";
import type {
    PanelTab,
    PresentationView,
    RibbonTabStyle,
    ProjectLayout,
    SheetView,
    SlideShowFill,
    ThemeMode,
    UIState,
    ViewControlsPlacement,
    WordprocessingView,
} from "./app/state.js";
import { profileFor } from "./app/profiles.js";
import { SCROLLBAR_THICKNESS_PX } from "./app/components/Scrollbar.js";
import { cssPxPerPt, pagesOnScreen } from "./geometry.js";
import type {
    Fit,
    LayoutMode,
    PageGap,
    PageRect,
    PageViewsFrame,
    ScrollAlignment,
    ScrollMode,
    VisiblePage,
} from "./geometry.js";
import type {
    Annotation,
    GridCellAddress,
    GridCellContentPlain,
    GridRangeAddress,
    UDocCommand,
    UDocOutcome,
    UDocSearchScope,
    UDocSelection,
    Destination,
    ExportFormat,
    FileFormat,
    GoogleFontFamily,
    PageExportFormat,
    ProjectView,
    SaveImpact,
    SaveStrategy,
    SearchMatch,
    SearchOptions,
    SearchQuad,
    SheetState,
    UDocType,
    UrlFont,
    Watermark,
    RevisionDisplay,
} from "@docmentis/udoc-wasm";
import type { OverlayOptions, OverlaySource } from "./app/components/OverlayManager.js";
import type { ExtensionDocument } from "./app/extension-documents.js";
import type { ExportOptions, PrintOptions, PrintSetup } from "./app/print.js";
import type { Messages } from "./app/i18n/index.js";
import { subscribeSelector } from "./framework/index.js";

/** Options for creating a {@link UDocBase}. Every field is optional; each says its default. */
export interface UDocOptions {
    /** Commercial license key, verified locally. Default none: free mode, where
     *  each time a document opens, the engine activates with a free permit from
     *  docMentis and reports usage. */
    license?: string;
    /** Ask for no docMentis mark to be shown: no "Powered by docMentis" decal
     *  or link to docmentis.com in the corner, and no wordmark on the loading
     *  overlay, which shows its progress bar alone. Honored only with a
     *  license. Default `false`. */
    hideAttribution?: boolean;
    /** Ask for usage not to be reported. Honored only with a license. Default
     *  `false`. */
    disableTelemetry?: boolean;

    /** The color theme. Default `"light"`; {@link UDocBase.setTheme} changes it. */
    theme?: ThemeMode;
    /** The language the chrome speaks, a BCP 47 tag such as `"zh-CN"`: `en`,
     *  `zh-CN`, `zh-TW`, `ja`, `ko`, `es`, `fr`, `de`, `pt-BR`, `ar` or `ru`. Any
     *  other tag reads the pack in its language and script — `zh-HK` reads
     *  `zh-TW`, `pt-PT` reads `pt-BR` — then English. Default the browser's
     *  (`navigator.language`). */
    locale?: string;
    /** Strings that replace the built-in ones, by key — the host's own wording,
     *  or a language not shipped. Default none. */
    translations?: Partial<Messages>;

    /** Show the top toolbar and the ribbon under it. Default `true`. */
    showToolbar?: boolean;
    /** Show the left side panel — thumbnails, outline and the other navigators.
     *  Default `true`. */
    showLeftPanel?: boolean;
    /** Show the right side panel — search and comments. Default `true`. */
    showRightPanel?: boolean;
    /** Show the Thumbnails panel. Default `true`; a document type with no
     *  such panel shows none, whatever this says — as for each panel below. */
    showThumbnailPanel?: boolean;
    /** Show the Outline panel. Default `true`. */
    showOutlinePanel?: boolean;
    /** Show the Layers panel. Default `true`. */
    showLayersPanel?: boolean;
    /** Show the Search panel. Default `true`. */
    showSearchPanel?: boolean;
    /** Join the current search match on the document to its result in the
     *  Search panel with a line, which follows both as they scroll. Default
     *  `true`. */
    showSearchTether?: boolean;
    /** Show the Comments panel. Default `true`. */
    showCommentsPanel?: boolean;
    /** Join the open comment on the document — a Word, Excel or PowerPoint
     *  thread's marker, or a PDF's annotation selected — to its card in the
     *  Comments panel with a line, which follows both as they scroll. Default
     *  `true`. */
    showCommentTether?: boolean;
    /** Show the Revisions panel, a word document's tracked changes. Default
     *  `true`. */
    showRevisionsPanel?: boolean;
    /** Join the tracked change the selection is in, from the top-left corner
     *  of its text, to its card in the Revisions panel with a line, which
     *  follows both as they scroll. Default `true`. */
    showRevisionTether?: boolean;
    /** Show a Word, Excel or PowerPoint document's comments on its pages —
     *  each thread's marker and the highlight of the text it is on. Default
     *  `true`; the View tab's Hide Comment Markup changes it. */
    showCommentMarkup?: boolean;
    /** Cover the document area while a document opens — the docMentis wordmark,
     *  unless {@link hideAttribution} takes it away, and how far the open has
     *  got — once it has taken 300ms; the toolbar stays as it is. Before that,
     *  the same covers the container while the UI starts, the engine loading.
     *  `false` is honored only with a license, as the logo is the brand.
     *  Default `true`. */
    showLoadingOverlay?: boolean;
    /** The side panel open at start — not one hidden by the options above, or
     *  by its side's. Default `null`, none; {@link UDocBase.openPanel} and
     *  {@link UDocBase.closePanel} change it. Left out, a PDF that asks to be
     *  opened with its outline, thumbnails or layers showing opens with that
     *  panel; given, `null` included, it holds for every document. */
    activePanel?: PanelTab | null;
    /** Start the notes panel — a deck's speaker notes, under its slides —
     *  open, as PowerPoint's Normal view does. Default `false`: it starts
     *  closed to its edge, which the reader drags open;
     *  {@link UDocBase.openNotesPanel}, {@link UDocBase.closeNotesPanel}, the
     *  View tab's Notes and the panel's edge change it. The panel shows while a
     *  deck's slides show one at a time in its Normal view; other document
     *  types have no notes, and no panel. */
    showNotesPanel?: boolean;
    /** How a deck shows: `"normal"`, its slides; `"notesPage"`, the page each
     *  slide's notes print on; or `"slideMaster"`, its slide masters, each
     *  followed by its slide layouts — as PowerPoint's views of those names do.
     *  Default `"normal"`; {@link UDocBase.setPresentationView} and the View
     *  tab change it. Other document types keep it for the next deck. */
    presentationView?: PresentationView;
    /** How a word document shows: `"pages"`, its pages; or `"pageless"`, its
     *  body flowed to the pane's width on one page as tall as its text, with
     *  no headers, footers or page breaks. Each word document opens in it,
     *  whatever view it was saved in. Default: none, so each opens in the view
     *  it was saved in: its pages, unless saved in Web Layout, and pageless for
     *  a text, Markdown, HTML or email file. {@link UDocBase.setWordprocessingView}
     *  and the View tab choose one from then on. Other document types keep it
     *  for the next word document. */
    wordprocessingView?: WordprocessingView;
    /** What a word document's tracked changes show. Each opens on it. Default:
     *  none, so each opens on what it asks for: Simple Markup, the final version
     *  with a bar beside each change, unless saved with markup off.
     *  {@link UDocBase.setRevisionDisplay} and the Review tab choose one from then
     *  on. */
    revisionDisplay?: RevisionDisplay;
    /** @deprecated Renamed {@link UDocOptions.revisionDisplay}. */
    revisionView?: RevisionDisplay;
    /** Show a workbook's formula bar above its grid: the active cell's
     *  reference and its contents, which in edit mode it edits. Default
     *  `true`; the View tab's Formula Bar changes it. */
    showFormulaBar?: boolean;
    /** Show the theme button in the toolbar's menu. Default `true`. */
    showThemeButton?: boolean;
    /** Show the fullscreen button in the toolbar's menu. Default `true`. */
    showFullscreenButton?: boolean;
    /** Show the print button in the toolbar's menu. Default `true`. */
    showPrintButton?: boolean;
    /** Show the download button in the toolbar's menu. Default `true`. */
    showDownloadButton?: boolean;
    /** Show the developer button in the toolbar's menu — the diagnostics
     *  dialog: the performance counter, the repaint area. Default `false`. */
    showDeveloperButton?: boolean;
    /** Let the user copy what they select to the system clipboard — Ctrl/Cmd+C
     *  and the context menu's Copy — in view mode. `false` leaves the
     *  selection to highlight only; edit mode copies whatever this says.
     *  Default `true`. */
    enableCopy?: boolean;
    /** Let the user select text in view mode: a drag over it, a double or
     *  triple click, a Shift+click. `false` leaves a press on text doing what
     *  it does anywhere else on the page: a click follows a link, picks an
     *  annotation or runs a form field's action, and a drag selects nothing —
     *  for a host's own drawing over the page, say. No I-beam shows over text.
     *  A workbook's cells and a deck's shapes still select, the Annotate tab's
     *  Highlight and the other text markups still select the text they mark,
     *  and {@link UDocBase.setSelection} still selects what it is given; edit
     *  mode selects text whatever this says. Default `true`;
     *  {@link UDocBase.setEnableTextSelection} changes it. */
    enableTextSelection?: boolean;
    /** Let the user annotate a PDF and comment on any document: the Annotate
     *  tab's tools; writing, answering, resolving and deleting comments, a
     *  PDF's and a Word, Excel or PowerPoint document's; and moving, resizing,
     *  restyling and deleting an annotation. `false` still shows the
     *  document's annotations and comments, to read, and
     *  {@link UDocBase.addPageAnnotation} and the rest still change them.
     *  Default `true`. */
    enableAnnotation?: boolean;
    /** Let the user fill in a PDF form's fields. `false` shows them as the
     *  document has them filled in. Default `true`. */
    enableFormFilling?: boolean;
    /** Share this one's pointer with the collaboration it joins: the others
     *  see it move over the pages, under its name — for presenting remotely.
     *  Default `false`; the people button's menu and
     *  {@link UDocBase.setEnablePointerSharing} change it. */
    enablePointerSharing?: boolean;
    /** Show the pointers the others in the collaboration share, each under
     *  its name. Default `true`; the people button's menu and
     *  {@link UDocBase.setShowPeerPointers} change it. */
    showPeerPointers?: boolean;
    /** Where the view controls (page nav + zoom) dock: `"floating"` over the
     *  pages, `"top-toolbar"` or `"status-bar"`. Default, or `null`, each doc
     *  type's own — the status bar for a spreadsheet, beside its sheet tabs,
     *  floating for the rest; {@link UDocBase.setViewControlsPlacement}
     *  changes it. */
    viewControlsPlacement?: ViewControlsPlacement | null;
    /** How the ribbon's tabs show: `"auto"`, by name while every tab fits the
     *  toolbar so and by glyph when not; `"icon"`, each as a glyph with its
     *  name in the tooltip, which leaves the toolbar more room; or `"text"`,
     *  each under its name. Default `"auto"`;
     *  {@link UDocBase.setRibbonTabStyle} changes it. */
    ribbonTabStyle?: RibbonTabStyle;
    /** How every document opens scrolling: `"spread"`, one spread at a time,
     *  or `"continuous"`. Default each doc type's own — one slide at a time for
     *  a presentation, continuous for the rest; {@link UDocBase.setScrollMode}
     *  changes it. */
    scrollMode?: ScrollMode;
    /** How the pages group into spreads, shown side by side: `"singlePage"`,
     *  `"doublePage"` (1|2, 3|4, …), `"doublePageOddRight"` (the first page alone
     *  on the right, as a cover) or `"doublePageOddLeft"` (alone on the left, for
     *  a book read right to left). PDF and Word documents only; any other
     *  shows single pages. Default `"singlePage"`;
     *  {@link UDocBase.setLayoutMode} changes it. */
    layoutMode?: LayoutMode;
    /** The turn, in degrees clockwise, every page is shown at on top of its
     *  own — a view setting: the document is unchanged. PDF documents only.
     *  Default `0`; {@link UDocBase.setPageRotation} changes it. */
    pageRotation?: 0 | 90 | 180 | 270;
    /** The gaps between pages, in document points — `horizontal` between the
     *  pages of a spread, `vertical` from one spread to the next. Default
     *  the built-in gaps; {@link UDocBase.setPageGap} changes it. */
    pageGap?: PageGap;
    /** The fit every document opens with: its `mode` (`"width"`, `"height"`,
     *  `"both"` to contain, `"either"` to cover, `"none"` for the explicit
     *  {@link zoom}) and the `zoomCap` its zoom never passes (`null` for none).
     *  Default each doc type's own — fit width capped at 100% for PDF and DOCX,
     *  fit page for slides and images; {@link UDocBase.setFit} changes it. */
    fit?: Fit;
    /** The explicit zoom every document opens at while its {@link fit} is
     *  `"none"` — `1` is 100%. Default `1`; {@link UDocBase.setZoom} zooms the
     *  open document. */
    zoom?: number;
    /** CSS px per physical inch on this screen, which 100% is measured
     *  against, as the host has calibrated it — say by the user matching a
     *  ruler on screen to a real one — so 100% shows a page at its real size, a
     *  Letter page as wide as the paper beside the screen. The browser can't
     *  measure it. Default each doc type's own: `72` for a spreadsheet, whose
     *  100% is Mac Excel's, a point drawn as a CSS px; `96`, the CSS inch, for
     *  the rest. {@link UDocBase.setDpi} changes it. */
    dpi?: number;
    /** The zooms {@link UDocBase.zoomIn}, {@link UDocBase.zoomOut} and the
     *  zoom menu step through, ascending. Default `[0.1, 0.25, 0.5, 0.75, 1,
     *  1.25, 1.5, 2, 3, 4, 5]`. */
    zoomSteps?: readonly number[];
    /** The lowest explicit zoom — set, stepped, wheeled or pinched to. A fit
     *  goes lower when a page is too large to fit above it. Default `0.02`;
     *  {@link UDocBase.setMinZoom} changes it. */
    minZoom?: number;
    /** The highest explicit zoom, a marquee zoom's included — which also stops
     *  at the engine's own `16`. Default `16`; {@link UDocBase.setMaxZoom}
     *  changes it. */
    maxZoom?: number;
    /** Where a followed link or outline item lands in the view: `"top"` (its
     *  top-left at the viewport's top-left, where a PDF destination puts it),
     *  `"center"`, `"bottom"`, or `"nearest"` (the least scroll that shows it,
     *  none when it already shows). Default `"top"`;
     *  {@link UDocBase.setNavigationScrollAlignment} changes it, and
     *  {@link UDocBase.goToDestination} takes one per call. */
    navigationScrollAlignment?: ScrollAlignment;
    /** Where a search match lands when it becomes current, in the same terms.
     *  Default `"nearest"`, so stepping through matches already in view moves
     *  nothing; {@link UDocBase.setSearchScrollAlignment} changes it, and the
     *  calls that step to a match take one per call. */
    searchScrollAlignment?: ScrollAlignment;

    /** Receives the URL of a link or outline item the user clicks, in place of
     *  its being opened — to confirm it first, say, or open it somewhere
     *  else. It comes as the document has it, whatever its scheme but
     *  `javascript:`, so check that it is one you open. A link that goes to a
     *  place in the document never reaches it. Default: an `http`, `https`,
     *  `ftp`, `mailto`, `tel` or `sms` URL opens in a new browser tab, and any
     *  other does nothing. */
    onLinkClick?: (url: string) => void;
    /** Receives the file that {@link UDocBase.download} or the toolbar's
     *  Download makes of the document, in place of its being handed to the
     *  browser — where the page may download nothing, as in a sandboxed
     *  iframe, or to name it or send it somewhere else. The download lasts as
     *  long as the promise it returns, and fails as that rejects. Default: the
     *  browser downloads it. */
    onDownload?: (file: File) => void | Promise<void>;

    /** Fonts of the host's own, offered to every document from the first —
     *  each a font file's bytes or a {@link UrlFont}, as
     *  {@link UDocBase.registerFonts} takes them, which adds more later.
     *  Default none. */
    fonts?: ReadonlyArray<Uint8Array | UrlFont>;
    /** Fetch from Google Fonts the families a document names that no font of
     *  its own or the host's ({@link UDocBase.registerFonts}) covers.
     *  `false` offers no Google font family at all, so nothing is ever asked of
     *  Google. Default `true`. */
    enableGoogleFonts?: boolean;
    /** The Google font families offered, each its name, the `[bold, italic]`
     *  faces Google serves for it and its subsets — to narrow the catalog
     *  `@docmentis/udoc-wasm` ships (`GOOGLE_FONT_CATALOG`), extend it or keep it
     *  current. Ignored when {@link enableGoogleFonts} is `false`. Default that
     *  catalog. */
    googleFontFamilies?: GoogleFontFamily[];
    /** Where the Google Fonts css2 API is asked for a family's faces — a
     *  mirror's, for a host that can't or won't reach Google. The font files
     *  are fetched from the URLs its `@font-face` blocks give, so a mirror that
     *  also stands in for `fonts.gstatic.com` rewrites them. An absolute URL.
     *  Ignored when {@link enableGoogleFonts} is `false`. Default
     *  `https://fonts.googleapis.com/css2`. */
    googleFontEndpoint?: string | URL;
    /** Use the fonts available to the user's browser. A family a document
     *  names that is neither registered ({@link fonts}) nor served online
     *  (Google Fonts) then renders in the copy installed on the end user's
     *  machine, which is better quality than a substitute. A character no font
     *  here covers then renders in whatever the browser falls back to, rather
     *  than as a blank, while its font downloads and for good if none is found.
     *  It depends on the device, though: the same document may render
     *  differently here than on a server or on another device.
     *  Default `true`. */
    enableCanvasFonts?: boolean;

    /** Where to load the WASM from, for a host that serves it itself. Default
     *  the copy bundled with `@docmentis/udoc-wasm`, then jsDelivr's. */
    wasm?: WasmLocateOptions;

    /** Kinds of document the engine doesn't read, which open here view only
     *  — each an {@link ExtensionDocument}, asked in this order ahead of the
     *  engine. {@link UDocBase.registerExtensionDocument} adds more later.
     *  Default none: the built-in ones alone, asked after any registered —
     *  `"canva"` and `"google"`, which frame a link to a Canva design or a
     *  Google Docs, Sheets or Slides file on that service's read-only page; the
     *  media document; and a `webpageDocument` with no rule, which frames a URL
     *  only given `format: "url"`. One of a built-in's doc type replaces it. */
    extensionDocuments?: readonly ExtensionDocument[];
}

/** Options for {@link UDocBase.renderPage}. Every field is optional; each says its default. */
export interface RenderPageOptions {
    /** Image pixels per document point: `1` renders at 72 DPI, `2` at 144.
     *  Default `1`. */
    scale?: number;
    /** The sheet of the open workbook to render a page of, a 0-based index as
     *  {@link UDocBase.sheets} lists it, hidden ones too: in the view
     *  {@link UDocBase.goToSheet} would show it in, without showing it. Default
     *  the sheet on screen. */
    sheet?: number;
}

/** Options for {@link UDocBase.exportPageToBytes}. Every field is optional; each says its default. */
export interface ExportPageOptions {
    /** The sheet of the open workbook to export a page of, as
     *  {@link RenderPageOptions.sheet} names it. Default the sheet on screen. */
    sheet?: number;
    /** The part of the page to export, as a PNG only: a worksheet's grid runs
     *  from cell A1, and may be cut past the part of it in use. A page too large
     *  for an image exports a part at a time. Default the whole page. */
    rect?: PageRect;
}

/** Options for {@link UDocBase.open}. Every field is optional; each says its default. */
export interface OpenOptions {
    /** The source's format, for one detection gets wrong: given, it skips
     *  detection outright — the extension document whose `formats` hold it
     *  opens it, else the engine, which takes its own formats alone —
     *  `"url"` frames a URL as a web page (`webpageDocument`). Default
     *  detected — an extension document's `canOpen`, then the engine: a CSV, a
     *  TSV, a PSV, a text file or a Markdown file, which has no signature, and
     *  an HTML file, by the file's name — and a `.udoc` file is detected
     *  too. */
    format?: FileFormat | (string & {});
    /** The file's name — what {@link UDocBase.download} names the saved
     *  document. Default a `File`'s own name, or a URL's last path segment,
     *  else `document` with the format's extension (`.xml` for an MSPDI or a
     *  PMXML). */
    filename?: string;
    /** The character a CSV's fields are split by, `";"`, `"|"`, …, which
     *  skips detection. Default the comma, semicolon, tab or vertical bar that
     *  splits the file's first records alike; where no one or more than one
     *  does, a dialog asks the reader, the likeliest picked, and a headless UI
     *  takes the likeliest. Saving back to CSV keeps it. No other format takes
     *  one. */
    delimiter?: string;
    /** The password a protected document opens with, for a host that holds
     *  it: tried first, and the user is asked only when it doesn't open the
     *  document. Default none — the user is asked. A headless UI has no user to
     *  ask: `open` rejects with a `passwordRequired` `UDocError` instead. */
    password?: string;
    /** Show only these of the document's pages — 0-based indices, in any
     *  order, a repeat counted once — as {@link UDocBase.setPageSubset}
     *  does, set before the document first shows, so a page left out never
     *  does. Default every page. `open` rejects for no pages or one past the
     *  last, and with a `UDocError` whose `code` is `"unsupported"` for a
     *  document that shows every page: a workbook, a Word document, or an
     *  extension's document. */
    pageSubset?: readonly number[];
}

/**
 * Options for {@link UDocBase.saveToBytes} and
 * {@link UDocBase.requestRemoteCopy}. Every field is optional; each says its
 * default.
 */
export interface SaveOptions {
    /** The format to save as, one of the open doc type's own: a PDF saves to
     *  `"pdf"`, a presentation to `"pptx"` or another of PowerPoint's.
     *  Default {@link UDocBase.sourceFormat}, the document saved back as the
     *  format it was opened from. */
    format?: FileFormat;
    /** How much of the file the document was opened from, the original, the
     *  saved bytes keep: a `"delta"` or `"incremental"` save writes over it,
     *  which a document opened from a package or with
     *  {@link UDocBase.openRemote} doesn't hold, and `"rewrite"` writes the
     *  document afresh. Default the one keeping the most of it that the
     *  format saves by (`"incremental"` for a PDF, `"rewrite"` for a CSV, a
     *  TSV, a PSV, a text file, a Markdown file, an HTML file or an image,
     *  else `"delta"`), and `"rewrite"` with nothing to keep: as another
     *  format than {@link UDocBase.sourceFormat}, or with no original held. */
    strategy?: SaveStrategy;
    /** The character a CSV's fields are split by, `";"`, `"|"`, …. Default
     *  the one the document was opened with, else a comma. No other format
     *  takes one. */
    delimiter?: string;
    /** Whether to save a signed PDF even where that leaves it without its
     *  signatures, as every save but an `"incremental"` one does. Default
     *  `false`: such a save rejects with a `UDocError` whose `code` is
     *  `"signaturesWouldBreak"`. {@link UDocBase.saveImpact} says beforehand which
     *  signatures would go. */
    breakSignatures?: boolean;
}

/** Options for {@link UDocBase.saveImpact}: the save asked about. Every field is optional; each means what it does in {@link SaveOptions}. */
export type SaveImpactOptions = Pick<SaveOptions, "format" | "strategy">;

/** Options for {@link UDocBase.saveToPackage}. Every field is optional; each says its default. */
export interface SavePackageOptions {
    /** Makes the package a checkpoint, baseline `v<version>`, which keeps the
     *  edit log a reopen replays. Default none: the package is a flat
     *  baseline — the whole document and no log. */
    version?: number;
}

/** Options for {@link UDocBase.download}. Every field is optional; each says its default. */
export interface DownloadOptions {
    /** The downloaded file's name, used as given. Default the name
     *  {@link UDocBase.open} was given — its extension the new format's where
     *  the download changes the format — else `document` with the format's
     *  extension (`.xml` for an MSPDI or a PMXML). */
    filename?: string;
    /** Whether to download a signed PDF even without its signatures, as
     *  {@link SaveOptions.breakSignatures} says: needed only where the original
     *  isn't held, for a document opened from a package or changed after
     *  {@link UDocBase.openLocal}. Default `false`. The toolbar's Download
     *  button asks the user before it sets this. */
    breakSignatures?: boolean;
}

/** Options for {@link UDocBase.startSlideShow}. Every field is optional; one
 *  left out plays as the Present tab's Set Up Presentation has it. */
export interface SlideShowOptions {
    /** The slide it starts from, 0-based, even one hidden from the show — a
     *  PDF's page. Default the first slide the show shows. */
    slide?: number;
    /**
     * What the show covers: `"screen"`, the whole screen, as the browser's
     * full screen; `"window"`, the browser window the page shows in, over
     * everything on the page, or the iframe the page is in; `"container"`,
     * the viewer or the editor, over its own box on the page.
     */
    fill?: SlideShowFill;
    /** Whether the presenter view opens beside the show, in a window of its own. */
    presenterView?: boolean;
    /**
     * Whether nothing on the show's own screen ends it: Escape, and a click
     * or a key past its last slide, do nothing, and the black there reads
     * "End of presentation" without "click to exit". The browser always lets
     * Escape leave the full screen; a show that filled it then covers the
     * browser window. The presenter view still ends it, as does
     * {@link UDocBase.endSlideShow} — call it from a control of your own,
     * since with `fill` `"window"` the user otherwise has no way out but
     * leaving the page. Not one of Set Up Presentation's: default `false`.
     */
    noExit?: boolean;
}

/** A sheet of the open workbook, as {@link UDocBase.sheets} lists it. */
export interface SheetInfo {
    /** The sheet's name, as its tab shows it; `""` for one the workbook left unnamed. */
    name: string;
    /**
     * Whether the sheet shows: `"visible"`, or one with no tab — `"hidden"`,
     * which Excel lets its user unhide, or `"veryHidden"`, which it doesn't.
     * Only a visible sheet can be shown, by its tab or {@link UDocBase.goToSheet}.
     */
    visibility: "visible" | "hidden" | "veryHidden";
    /**
     * Its tab's color as `#rrggbb`, or `null` for a tab in no color. A sheet's
     * color is known once the sheet has loaded, `undefined` until then: the
     * workbook's sheets load in the background once it opens, a sheet shown
     * at once, and `"sheets:changed"` fires as each color becomes known.
     */
    color: string | null | undefined;
    /**
     * What the sheet is: `"worksheet"`, cells in a grid, or `"chartsheet"`, a
     * chart filling the sheet, with no cells to select, read or measure. Known
     * once the sheet has loaded, `undefined` until then, as its `color` is.
     */
    kind: "worksheet" | "chartsheet" | undefined;
}

/**
 * The public event map: event name → payload. Subscribe with
 * {@link UDocBase.on}.
 */
export interface UDocEvents {
    /**
     * Fires when the current page changes — scrolled to, navigated to, or a
     * document opened. `page` and `previousPage` are 0-based page indices, as
     * {@link UDocBase.currentPage} is.
     */
    "currentPage:changed": { page: number; previousPage: number };
    /**
     * Fires when the sheet shown changes — a tab clicked, {@link UDocBase.goToSheet},
     * a search result on another sheet, or a workbook opened or closed.
     * `sheet` and `previousSheet` are 0-based indices, as
     * {@link UDocBase.currentSheet} is: `-1` for none.
     */
    "currentSheet:changed": { sheet: number; previousSheet: number };
    /**
     * Fires when {@link UDocBase.sheets} changes — a workbook opened or closed,
     * and a sheet's tab color becoming known as the sheet loads.
     */
    "sheets:changed": { sheets: readonly SheetInfo[] };
    /**
     * Fires when the view moves — scrolled, zoomed or laid out again — once the
     * frame showing it has painted, and only when what it reports has changed.
     * `firstVisiblePage` / `lastVisiblePage` are the 0-based indices of the
     * first and last pages at least partly on screen (the shown spread in
     * spread scrolling; both `-1` with none on screen), `zoom` is
     * {@link UDocBase.zoom}, and `scrollTop` how far down the view is
     * scrolled, in CSS px.
     */
    "viewport:changed": { firstVisiblePage: number; lastVisiblePage: number; zoom: number; scrollTop: number };
    /**
     * Fires when the pages on screen change — scrolled, zoomed or laid out
     * again, once the frame showing them has painted, and when a document
     * closes or another starts opening. `pages` are the 0-based indices of
     * the pages at least partly on screen, ascending — the pages
     * {@link UDocBase.visiblePages} lists — and `previousPages` those it last
     * reported; both are empty with none. Unlike
     * `"viewport:changed"`, it doesn't fire for a scroll or zoom that leaves
     * the same pages on screen, and lists only pages on screen: zoomed in on
     * two pages side by side, not those in the column scrolled off, nor the
     * shown spread's page scrolled off in spread scrolling.
     */
    "visiblePages:changed": { pages: readonly number[]; previousPages: readonly number[] };
    /**
     * Fires as {@link UDocBase.open} reads a document's bytes — fetching its
     * URL, reading its `Blob`, or once for bytes given whole: `loaded` of
     * `total` (`0` when the size isn't known), and `percent` (`null` then).
     */
    "document:loading": { loaded: number; total: number; percent: number | null };
    /**
     * Fires when the document is handed to the browser as a download, or to
     * {@link UDocOptions.onDownload} — by {@link UDocBase.download} or the
     * toolbar's Download — with the download's file name.
     */
    "document:downloaded": { filename: string };
    /**
     * Fires when pages are handed to the browser's print dialog — by
     * {@link UDocBase.print} or the toolbar's Print, after its own
     * print dialog — with how many; not for a print cancelled while its pages
     * render.
     */
    "document:printed": { pageCount: number };
    /** Fires when a side panel opens, closes or switches — by the host, the user or a document asking for its outline. */
    "panel:changed": { panel: PanelTab | null; previousPanel: PanelTab | null };
    /** Fires when the notes panel opens or closes — by the host, the View tab's Notes, or its edge dragged. */
    "notesPanel:changed": { open: boolean };
    /** Fires when a deck's view changes — by the host, the View tab, or a search match on the slides from its notes pages. */
    "presentationView:changed": { view: PresentationView; previousView: PresentationView };
    /** Fires when {@link UDocBase.wordprocessingView} changes — by the host, the View tab, or a word document opening or closing in another view. */
    "wordprocessingView:changed": { view: WordprocessingView; previousView: WordprocessingView };
    /** Fires when {@link UDocBase.revisionDisplay} changes — by the host, the Review tab, or a word document opening or closing on another display. */
    "revisionDisplay:changed": { display: RevisionDisplay | null; previousDisplay: RevisionDisplay | null };
    /** @deprecated Renamed `"revisionDisplay:changed"`, whose payload names them `display` and `previousDisplay`. */
    "revisionView:changed": { view: RevisionDisplay | null; previousView: RevisionDisplay | null };
    /** Fires when {@link UDocBase.sheetView} changes — by the host, the View tab, a move to a sheet in another view, or a workbook opening or closing. */
    "sheetView:changed": { view: SheetView | null; previousView: SheetView | null };
    /** Fires when {@link UDocBase.projectView} changes — by the host, the View tab, or a schedule opening or closing. */
    "projectView:changed": { view: ProjectView | null; previousView: ProjectView | null };
    /** Fires when {@link UDocBase.projectLayout} changes — by the host, the View tab, a search match going back to the table, or a schedule opening or closing. */
    "projectLayout:changed": { layout: ProjectLayout | null; previousLayout: ProjectLayout | null };
    /** Fires when a deck's or a PDF's slide show starts or ends — by the host, the Present tab, Escape, or a step past its last slide or page. */
    "slideShow:changed": { playing: boolean };
    /**
     * Fires after a *local* edit is applied (page edits, undo/redo) — not on
     * merges, so a sync listener that pushes a snapshot to a peer can't loop.
     * Wire it to `peer.merge(await this.snapshot())` to keep two instances in sync.
     */
    "document:edited": { pageCount: number };
    /**
     * Fires after a *local* selection change — a click, a drag, a key, a call
     * such as {@link UDocBase.selectCells} — not on presence merges, so a sync
     * listener can't loop. Wire it to `peer.mergePresence(await this.presence())`
     * so collaborators see this one's selection.
     *
     * `selection` is the selection itself, the engine's by ids, as
     * {@link UDocBase.selection} reads it. On a workbook's cells, `ranges` are
     * the ranges selected as A1 text, each naming its sheet
     * (`"Calculations!B3:D7"`) — a block grown to hold whole the merged cells it
     * meets, as Excel's selection is — and `activeCell` is the active cell
     * (`"Calculations!B3"`); elsewhere they are `[]` and `null`. `dragging` is
     * `true` while a drag is still choosing the selection, and `false` on the
     * change its release makes — a click's too — and on every other.
     */
    "selection:changed": {
        selection: UDocSelection | null;
        ranges: GridRangeAddress[];
        activeCell: GridCellAddress | null;
        dragging: boolean;
    };
    /**
     * Fires when the search's matches or its current match change — as each
     * batch of a running {@link UDocBase.search} lands, when it runs again
     * after an edit, and when the current match moves.
     */
    "search:changed": { matches: readonly SearchMatch[]; activeIndex: number };
    /**
     * Fires when this one's join of a collaboration is answered
     * ({@link UDocBase.joinRemoteCollaboration},
     * {@link UDocBase.joinLocalCollaboration}): on joining, and again on each
     * rejoin after `"collaboration:interrupted"`.
     */
    "collaboration:joined": Record<string, never>;
    /**
     * Fires when the connection to a server's collaboration is lost; it
     * rejoins by itself, and edits made meanwhile are sent then. `code` and
     * `reason` are the connection's close — docs/design/node-collaboration.md
     * lists the server's; the reason is empty for a connection lost without one.
     * Closed for being behind a cut of the document's edit log, it catches up
     * before it rejoins; with edits unsent, that empties its undo stack.
     * A local collaboration is never interrupted.
     */
    "collaboration:interrupted": { code: number; reason: string };
    /**
     * Fires when an error ends the collaboration: the server refused or ended
     * this one, or couldn't be reached to join; or the local collaboration
     * service ended it — an edit its engine couldn't take, or its worker
     * failing. `code` and `reason` are as for `"collaboration:interrupted"`.
     * Not rejoined.
     */
    "collaboration:failed": { code: number; reason: string };
    /**
     * Fires when this one leaves the collaboration: through
     * {@link UDocBase.leaveCollaboration}, or by opening another document or
     * closing this one.
     */
    "collaboration:left": Record<string, never>;
    /**
     * Fires for each annotation added to a PDF — by the Annotate tab's tools,
     * {@link UDocBase.addPageAnnotation}, an undo or redo, or a collaborator —
     * once per annotation, a reply too, in page order. The annotation is read
     * without its appearance.
     */
    "annotation:inserted": { pageIndex: number; annotation: Annotation };
    /** Fires for each annotation changed, by any of the means `"annotation:inserted"` names. */
    "annotation:updated": { pageIndex: number; annotation: Annotation };
    /** Fires for each annotation removed, by any of the means `"annotation:inserted"` names, with the annotation as it was. */
    "annotation:removed": { pageIndex: number; annotation: Annotation };
    /** Fires when the selected annotation changes — `null` when none is selected any more. */
    "annotation:selected": { pageIndex: number; annotation: Annotation } | null;
    /**
     * Fires when the pointer comes to rest on an annotation, in any pointer
     * mode, or leaves it (`null`). `clientX` / `clientY` are browser-viewport
     * coordinates at the change, for placing a tooltip in screen space.
     */
    "annotation:hovered": { pageIndex: number; annotation: Annotation; clientX: number; clientY: number } | null;
    /**
     * Fires for a click on an annotation, whatever the pointer mode, before
     * the click is handled (a link followed, the annotation picked).
     * `clientX` / `clientY` are browser-viewport coordinates at the click.
     */
    "annotation:clicked": { pageIndex: number; annotation: Annotation; clientX: number; clientY: number };
}

/** A handler for event `K` of the event map `E`, as {@link UDocBase.on} takes
 *  it: called with that event's payload. */
export type EventHandler<E, K extends keyof E> = (payload: E[K]) => void;

type Viewport = UDocEvents["viewport:changed"];

/** What `"viewport:changed"` reports of `frame`, painted on a screen of `dpi` CSS px per inch. */
function viewportOf(frame: PageViewsFrame, dpi: number): Viewport {
    const indices = frame.views.map((view) => view.index);
    return {
        firstVisiblePage: indices.length > 0 ? Math.min(...indices) : -1,
        lastVisiblePage: indices.length > 0 ? Math.max(...indices) : -1,
        zoom: frame.scale / cssPxPerPt(dpi),
        scrollTop: frame.scroll.y * frame.scale,
    };
}

/** How many sheets the open document has; `0` for anything but a workbook. */
function sheetCountOf(state: UIState): number {
    return state.status === "ready" ? state.sheetPlanes.length : 0;
}

/** What {@link UDocBase.sheets} lists for a document without sheets. */
const NO_SHEETS: readonly SheetInfo[] = [];

function sameViewport(a: Viewport, b: Viewport): boolean {
    return (
        a.firstVisiblePage === b.firstVisiblePage &&
        a.lastVisiblePage === b.lastVisiblePage &&
        a.zoom === b.zoom &&
        a.scrollTop === b.scrollTop
    );
}

/**
 * The pages `frame` shows some of, as {@link UDocBase.visiblePages} lists them:
 * through the canvas of `state`, less the strips the engine kept clear for the
 * frame's scrollbars, where it keeps them.
 */
function visiblePagesOf(frame: PageViewsFrame, state: UIState): readonly VisiblePage[] {
    const gutters = profileFor(state.docType).scrollbarGutters;
    const strip = (shown: boolean): number => (gutters && shown ? SCROLLBAR_THICKNESS_PX : 0);
    const width = state.viewportWidth - strip(frame.scrollbars.y);
    const height = state.viewportHeight - strip(frame.scrollbars.x);
    return Object.freeze(pagesOnScreen(frame.views, width, height));
}

/** What {@link UDocBase.visiblePages} lists with no page on screen. */
const NO_VISIBLE_PAGES: readonly VisiblePage[] = Object.freeze([]);

/** Whether `a` and `b` list the same pages, however much of each shows. */
function samePages(a: readonly VisiblePage[], b: readonly VisiblePage[]): boolean {
    return a.length === b.length && a.every((shown, i) => shown.page === b[i]?.page);
}

/**
 * Mount a document UI into `container`, or with `null` mount it nowhere, for a
 * headless one, run as `wrapper` — the docMentis
 * package embedding it, which the engine reports with every permit request and
 * usage event — on the render worker `startWorker` starts (the package's own,
 * serving the requests its UI sends), with the package's extension of the
 * shell `extend` builds, if any, and hand both to `construct`, the package's own
 * class. `extend` runs once the runtime is known to support the UI, as an
 * extension can need the DOM, so a runtime without it still rejects as
 * `unsupported`. Exported from the `./internal` entry only: the wrapper is a
 * docMentis package's to declare, never an embedder's option.
 */
export async function createAs<T, X extends UIExtension | null>(
    container: HTMLElement | null,
    options: UDocOptions,
    wrapper: Wrapper,
    startWorker: () => Worker,
    extend: () => X,
    construct: (shell: UIShell, extension: X) => T,
): Promise<T> {
    // The loading overlay covers the container while the engine starts, which
    // on a first visit takes longer than any open, and the shell takes it over.
    // With no container it waits for the engine: the runtime may have no DOM,
    // which WorkerClient.create rejects as `unsupported`.
    let client: WorkerClient | null = null;
    const createOverlay = () =>
        createLoadingOverlay(createI18n(MESSAGE_PACKS, options.locale, options.translations), () =>
            loadingOverlayShows(options, client?.entitlements ?? null),
        );
    let loadingOverlay: LoadingOverlay | null = null;
    if (container) {
        loadingOverlay = createOverlay();
        loadingOverlay.start(container, options.theme);
    }
    try {
        client = await WorkerClient.create(options, wrapper, startWorker);
        loadingOverlay ??= createOverlay();
        const extension = extend();
        // The deprecated `revisionView` stands in for `revisionDisplay` it names.
        const shellOptions =
            options.revisionDisplay === undefined && options.revisionView !== undefined
                ? { ...options, revisionDisplay: options.revisionView }
                : options;
        const shell = mountUIShell(container, client, shellOptions, extension, loadingOverlay);
        return construct(shell, extension);
    } catch (error) {
        loadingOverlay?.destroy();
        throw error;
    }
}

/**
 * The document UI every docMentis package's public class extends — driven with
 * `open` / `close` / `destroy`. `E` is the package's event map, the common one
 * and any of its own.
 *
 * Internally it spins up a render worker (a `WorkerClient` on this thread
 * talking to a worker that owns the OffscreenCanvas and the WASM), then mounts
 * the shell (store / reducer / effects / toolbar / canvas). None of that is
 * exposed.
 */
export abstract class UDocBase<E extends UDocEvents = UDocEvents> {
    protected readonly shell: UIShell;
    readonly #eventHandlers = new Map<keyof E, Set<EventHandler<E, keyof E>>>();
    readonly #unsubscribes: Array<() => void> = [];
    /** The pages on screen as of the last painted frame. */
    #visiblePages: readonly VisiblePage[] = NO_VISIBLE_PAGES;

    /**
     * Fetch and compile the engine now, ahead of the first viewer or editor,
     * so that it starts without waiting for it: call it as the page loads,
     * with the `wasm` option they will be created with. The engine is kept for
     * the page's life, and every viewer and editor on the page shares it.
     * Resolves once it is ready, or once it has failed to load, which `create`
     * then reports. Does nothing in a browser `create` rejects as
     * `unsupported`.
     */
    static preload(options: Pick<UDocOptions, "wasm"> = {}): Promise<void> {
        return WorkerClient.preload(options);
    }

    protected constructor(shell: UIShell) {
        this.shell = shell;
        // Bridge internal store/shell signals to public events.
        this.#unsubscribes.push(
            subscribeSelector(
                shell.store,
                (s) => s.pageIndex,
                (page, previousPage) => this.#emit("currentPage:changed", { page, previousPage }),
            ),
            subscribeSelector(shell.store, currentSheetOf, (sheet, previousSheet) =>
                this.#emit("currentSheet:changed", { sheet, previousSheet }),
            ),
            subscribeSelector(
                shell.store,
                (s) => this.#sheetsOf(s),
                (sheets) => this.#emit("sheets:changed", { sheets }),
            ),
            this.#watchViewport(),
            this.#watchVisiblePages(),
            subscribeSelector(
                shell.store,
                (s) => s.loadProgress,
                (progress) => {
                    if (!progress) return;
                    const { loaded, total } = progress;
                    const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : null;
                    this.#emit("document:loading", { loaded, total, percent });
                },
            ),
            subscribeSelector(
                shell.store,
                (s) => s.activePanel,
                (panel, previousPanel) => this.#emit("panel:changed", { panel, previousPanel }),
            ),
            subscribeSelector(
                shell.store,
                (s) => s.notesOpen,
                (open) => this.#emit("notesPanel:changed", { open }),
            ),
            subscribeSelector(
                shell.store,
                (s) => s.presentationView,
                (view, previousView) => this.#emit("presentationView:changed", { view, previousView }),
            ),
            subscribeSelector(shell.store, wordprocessingViewOf, (view, previousView) =>
                this.#emit("wordprocessingView:changed", { view, previousView }),
            ),
            subscribeSelector(shell.store, revisionDisplayOf, (display, previousDisplay) => {
                this.#emit("revisionDisplay:changed", { display, previousDisplay });
                this.#emit("revisionView:changed", { view: display, previousView: previousDisplay });
            }),
            subscribeSelector(shell.store, sheetViewOf, (view, previousView) =>
                this.#emit("sheetView:changed", { view, previousView }),
            ),
            subscribeSelector(shell.store, projectViewOf, (view, previousView) =>
                this.#emit("projectView:changed", { view, previousView }),
            ),
            subscribeSelector(shell.store, projectLayoutOf, (layout, previousLayout) =>
                this.#emit("projectLayout:changed", { layout, previousLayout }),
            ),
            subscribeSelector(
                shell.store,
                (s) => s.slideShowPlaying,
                (playing) => this.#emit("slideShow:changed", { playing }),
            ),
            shell.onEdit(() => this.#emit("document:edited", { pageCount: shell.getState().pageCount })),
            shell.onSelectionEdit((change) =>
                this.#emit("selection:changed", {
                    selection: change.selection,
                    ranges: [...change.ranges],
                    activeCell: change.activeCell,
                    dragging: change.dragging,
                }),
            ),
            shell.onDownload((filename) => this.#emit("document:downloaded", { filename })),
            shell.onPrint((pageCount) => this.#emit("document:printed", { pageCount })),
            shell.onPageAnnotationEvent((event, payload) => this.#emit(event, payload as UDocEvents[typeof event])),
            subscribeSelector(
                shell.store,
                (s) => ({ matches: s.searchMatches, activeIndex: s.searchActiveIndex }),
                (change) => this.#emit("search:changed", change),
                { equality: (a, b) => a.matches === b.matches && a.activeIndex === b.activeIndex },
            ),
            shell.onCollaboration((event) => {
                if (event.type === "interrupted" || event.type === "failed") {
                    this.#emit(`collaboration:${event.type}`, { code: event.code, reason: event.reason });
                } else {
                    this.#emit(`collaboration:${event.type}`, {});
                }
            }),
        );
    }

    /**
     * Offer fonts of the host's own to every document opened after this call.
     * Each is either a font file's bytes — TrueType, OpenType, a collection,
     * WOFF, WOFF2 or EOT — which name their own family and faces, or a
     * {@link UrlFont}: a family and face, and the URL its file is fetched from
     * once a document's text asks for it. A relative URL resolves against the
     * page, as a link's does. Bytes that aren't a font register nothing.
     *
     * A document's own embedded fonts still come first; registered bytes, then
     * URLs, come ahead of Google Fonts and the bundled fonts. Each call adds to
     * the last. The document already open keeps the fonts it opened with — its
     * text was shaped as it opened — so register before {@link open}.
     */
    registerFonts(fonts: ReadonlyArray<Uint8Array | UrlFont>): void {
        this.shell.registerFonts(fonts);
    }

    /**
     * Register `document`, a kind of document the engine doesn't read, for
     * every open after this call. {@link open} asks it, after the extension
     * documents registered before it and ahead of the engine — by its
     * `formats` when given a `format`, else by its `canOpen` — and when it
     * takes the source, it renders it into the document area, view only. One
     * of a doc type already registered replaces that one, a built-in's
     * included. Throws an `invalidRequest` `UDocError` for one of the
     * engine's doc types.
     */
    registerExtensionDocument(document: ExtensionDocument): void {
        this.shell.registerExtensionDocument(document);
    }

    /**
     * Open a document — `source` its URL, which is fetched, a `Blob`
     * such as a `File`, which it reads, or its bytes — as {@link OpenOptions}
     * says: its format, detected unless given, its file's name, and the
     * password a protected one opens with. While it
     * opens, `"document:loading"` reports how far its bytes have been read,
     * and the loading overlay shows once it has taken long enough to notice.
     * The opened document's doc type and source format are then
     * {@link docType} and {@link sourceFormat}, and a workbook's sheets
     * {@link sheetCount} and {@link currentSheet}.
     *
     * An extension document ({@link registerExtensionDocument}) that takes
     * the source opens it in place of the engine, rendered in the document
     * area, view only: it has no pages, so the calls that need them reject. A
     * headless UI has no document area, so `open` rejects with an `unsupported`
     * `UDocError`.
     *
     * Rejects with a `UDocError` when the document doesn't open — an `io` one
     * when its URL can't be fetched — after showing it, with the
     * license notice for a licensing refusal.
     */
    open(source: string | URL | Blob | Uint8Array, options: OpenOptions = {}): Promise<void> {
        return this.shell.openSource(source, options);
    }

    /**
     * Open the document a udoc server keeps, part by part: `url` is its package
     * resource, `…/documents/{documentId}/package`. The engine fetches each part
     * the first time the document needs it, so only the parts it reaches are
     * downloaded. The doc type and source format are then {@link docType} and
     * {@link sourceFormat}, and a failure rejects, as for {@link open}.
     *
     * `url` can instead be one checkpoint's package,
     * `…/documents/{documentId}/checkpoints/{version}/package`, which opens the
     * document as it was at that version, read-only: it stays in view mode, its
     * editing tools aren't offered, an edit rejects, and it can't join a
     * collaboration. {@link download} and {@link requestRemoteCopy} ask its server
     * for a copy of that version, as for any document opened this way.
     * `GET …/documents/{documentId}/checkpoints` lists the versions. In an editor,
     * the next document to open stays in view mode too, until `setMode` says
     * otherwise.
     */
    openRemote(url: string): Promise<void> {
        return this.shell.openRemote(url);
    }

    /**
     * Open the document the local collaboration service `id` keeps (the id
     * the class's static `startLocalCollaborationService` resolves with): its
     * package, with every edit the service has merged. The doc type and source
     * format are then {@link docType} and {@link sourceFormat}, and a failure
     * rejects, as for {@link open}.
     */
    openLocal(id: string): Promise<void> {
        return this.shell.openLocal(id);
    }

    /** Undo the last edit. Resolves once the layout has been refreshed. */
    undo(): Promise<void> {
        return this.shell.history("undo");
    }

    /** Redo the last undone edit. Resolves once the layout has been refreshed. */
    redo(): Promise<void> {
        return this.shell.history("redo");
    }

    /**
     * Mint one fresh, CRDT-safe id (its 32-char hex key) — id allocation is the
     * session's, so a minted id can't collide with a loader or peer id. An
     * `InsertObjects` command carries the ids of the objects it inserts, so the
     * host mints one here, stamps it into the object it builds, and names it in
     * the command (and can select by it afterward). Resolves to `null` with no
     * open document or a doc type that mints no ids.
     */
    mintId(): Promise<string | null> {
        return this.shell.mintId();
    }

    /**
     * The hex keys of the graphics objects currently selected here —
     * empty when nothing is selected. The read that lets a host act on the
     * current selection by id, e.g. read one instance's selection and
     * {@link selectObjects} the same ids in another.
     */
    selectedObjectIds(): Promise<string[]> {
        return this.shell.selectedObjectIds();
    }

    /**
     * Select the graphics objects named by `ids` (their 32-char hex keys) on the
     * page at index `page` — id-addressed selection, the programmatic counterpart
     * of a pointer click. A portable selection is confined to one page, so the
     * page rides with the ids. Presence only (no edit, no undo step), so it fires
     * `"selection:changed"` and a sync transport broadcasts it as this one's
     * selection — collaborators see it in this peer's color. Unknown ids are
     * skipped; an empty list clears the selection.
     */
    selectObjects(page: number, ids: string[]): void {
        this.shell.selectObjects(page, ids);
    }

    /**
     * Set the selection to a doc-type-tagged {@link UDocSelection} — the
     * agnostic, id-addressed presence path used where {@link selectObjects}
     * (portable objects only) can't express the selection, e.g. presentation
     * shapes: `{ presentation: { shapes: { slide, selection: { shapes: ids } } } }`. Presence only (no
     * undo step); fires `"selection:changed"` and a sync transport broadcasts it
     * as this peer's selection. Pass `{ presentation: "none" }` (or the doc type's
     * empty variant) to clear.
     */
    setSelection(selection: UDocSelection): void {
        this.shell.setSelection(selection);
    }

    /**
     * Select a workbook's cells by A1 text, as typing them into Excel's Name
     * Box does. `ranges` is one range or an array of them on one sheet, each
     * naming it (`"Calculations!B3:D7"`, `"'Q1 Sales'!C:E"`) or none for the
     * sheet shown; that sheet is shown if it isn't. `options.activeCell` is the
     * active cell, else the first range's top-left. Resolves once the cells are
     * selected and scrolled into view. Presence only, as a click is: no undo
     * step, `"selection:changed"` fires, and collaborators see the selection.
     *
     * A sheet's name matches without case, and `$` and lowercase letters read
     * as Excel reads them. The active cell stands at a corner of its range — at
     * one end of each axis the range doesn't span whole — as a Shift-click
     * extends from it.
     *
     * Rejects with no workbook open, or for text that isn't an A1 address, a
     * name no sheet has, a hidden sheet, cells on more than one sheet, more
     * than one range (not yet supported), an address past the sheet's last row
     * or column, or an active cell off its range's corners.
     */
    async selectCells(
        ranges: GridRangeAddress | readonly GridRangeAddress[],
        options: { activeCell?: GridCellAddress } = {},
    ): Promise<void> {
        if (this.shell.getState().docType !== "spreadsheet") {
            throw new Error("selectCells: the open document isn't a workbook");
        }
        await this.shell.selectCells(typeof ranges === "string" ? [ranges] : ranges, options.activeCell);
    }

    /**
     * Read the content of a workbook's cells by A1 text, row by row: `range`
     * names a block, whole columns or whole rows, naming its sheet
     * (`"Calculations!B3:D7"`) or none for the sheet shown; a hidden sheet
     * reads too. Each cell comes as a {@link GridCellContentPlain}: its value,
     * or its formula's result, as a plain value (a date its serial number, as
     * Excel's `Value2` gives it); its text as displayed, through its number
     * format; and its formula as the formula bar shows it, or `null`. An empty
     * cell reads as `null`, `""` and `null`.
     *
     * A block reads every cell it covers. Whole columns or rows reach only as
     * far as a cell is used across them, so `"C:C"` reads the rows it uses, and
     * an unused one reads `[]`.
     *
     * Rejects with no workbook open, or for text that isn't an A1 range, a name
     * no sheet has, a chartsheet, a range past the sheet's last row or column,
     * or more than a million cells in one read.
     */
    async getCellContent(range: GridRangeAddress): Promise<GridCellContentPlain[][]> {
        if (this.shell.getState().docType !== "spreadsheet") {
            throw new Error("getCellContent: the open document isn't a workbook");
        }
        return this.shell.getCellContent(range);
    }

    /**
     * Where a workbook's cells stand on the sheet shown, for an overlay to draw
     * over them with {@link setOverlay}: `range` names a block, whole columns
     * or whole rows by A1 text, naming its sheet (`"Calculations!B3:D7"`) or
     * none for the sheet shown.
     *
     * Resolves to the range measured — grown to hold whole the merged cells it
     * meets, as a selection is, and naming its sheet — and its rectangles, each
     * with the index of the page it is on and in that page's points, the space
     * an overlay frame and {@link goToRect} take: one in Normal view, one per
     * printed page the range reaches in Page Layout view. A range on a sheet
     * that isn't shown has none, as no page shows it, unless
     * `options.anySheet`: then it is measured where it stands on its own sheet,
     * which is laid out for it, as it will show once its sheet is shown. The
     * rectangles hold until the sheet changes — a column widened, a row
     * inserted, its view switched — so read them again on `"document:edited"`
     * and `"sheetView:changed"`.
     *
     * Rejects with no workbook open, or for text that isn't an A1 range, a name
     * no sheet has, a chartsheet, or a range past the sheet's last row or
     * column.
     */
    async getCellRects(
        range: GridRangeAddress,
        options?: { anySheet?: boolean },
    ): Promise<{ range: GridRangeAddress; rects: { page: number; rect: PageRect }[] }> {
        if (this.shell.getState().docType !== "spreadsheet") {
            throw new Error("getCellRects: the open document isn't a workbook");
        }
        return this.shell.getCellRects(range, options);
    }

    /**
     * The current selection as the tagged {@link UDocSelection}, or
     * `null` when nothing is selected / no document — the doc-type-agnostic read
     * (portable objects, presentation shapes, …). The counterpart of
     * {@link selectedObjectIds} for doc types beyond portable; lets a host read
     * its own or a peer's selection whatever the doc type.
     */
    selection(): Promise<UDocSelection | null> {
        return this.shell.selection();
    }

    /** Clear the selection (presence only; fires `"selection:changed"`). */
    clearSelection(): void {
        this.shell.clearSelection();
    }

    /**
     * Let the user select text in view mode, or stop them — say while the
     * host's own drawing over the page is on; see the `enableTextSelection`
     * option for what still selects. Turned off, a text selection the user
     * made goes; a selection of anything else stays.
     */
    setEnableTextSelection(enabled: boolean): void {
        this.shell.setEnableTextSelection(enabled);
    }

    /**
     * Execute one arbitrary, doc-type-tagged {@link UDocCommand} — the **single
     * write seam**. Every edit is a command: page structure (`InsertPage` /
     * `DeletePage` / `ReorderPage`, addressed by index), object content
     * (`InsertObjects` / `TransformObjects` / `DeleteObjects`, addressed by
     * `PageId` + object ids), and their presentation twins. A host crafts the
     * strongly-typed command from the declared type (`UDocCommand`, in the
     * wasm's `udoc.d.ts`) — there are no per-verb methods; this is how all
     * writes happen, so the same shape is loggable and replayable. Build the
     * object payloads the host's own way and mint their ids with
     * {@link mintId}. One committing edit (one undo step); resolves, once the
     * layout has refreshed, with what the command did — a {@link UDocOutcome}:
     * what it inserted, deleted, reordered or changed, the ids it minted — or
     * `undefined` where it found nothing to act on. It leaves the selection
     * where it was. Rejects if the command is invalid for the open document.
     */
    execute(command: UDocCommand): Promise<UDocOutcome | undefined> {
        return this.shell.execute(command);
    }

    /**
     * The tools of `@docmentis/udoc-tools` for the open document, to hand a
     * model or a program: each a name, a description written for a model, and
     * the JSON Schema of its input, for {@link callTool}. `readOnly` lists only
     * those that only read. None with no document open, or with one the engine
     * doesn't open, such as a web page.
     */
    listTools(options: ToolListOptions = {}): Promise<ToolDefinition[]> {
        return this.shell.listTools(options);
    }

    /**
     * Call the tool `name` of `@docmentis/udoc-tools` on the open document,
     * with `input`: one of those {@link listTools} lists. `context` names the
     * agent calling it, whose name what it writes is signed with, such as its
     * comments, and its `mode`, which `get_editor_state` tells it: `shared`
     * where this is the person's own viewer or editor, which the agent works
     * with them as two people at one keyboard and mouse, so the selection in
     * it is theirs both; `dedicated` where it's the agent's own, such as a
     * headless editor joined to the person's as a collaborator. Resolves with what the tool returns, typed by its name when
     * that's written in the call, in which case a name no tool has doesn't
     * compile. Rejects with a {@link ToolError} for the tool's own failure, its
     * code one the tool declares, and with a `UDocError` otherwise, saying why:
     * no document open, no such tool, input its schema rejects, or the engine
     * failing. A tool that edits the document does so as {@link execute} does,
     * so the edit undoes, saves and reaches collaborators as any other.
     */
    callTool<Name extends string>(
        name: Name,
        input: ToolInput<Name>,
        context: Pick<ToolContext, "agentName" | "mode"> = {},
    ): Promise<ToolOutput<Name>> {
        return this.shell.callTool(name, input, context) as Promise<ToolOutput<Name>>;
    }

    // --- Page annotations (the calls of @docmentis/udoc-viewer 0.7) ----------------

    /**
     * Get the annotations on a page of a PDF, in paint order — the engine's
     * model of each (`Annotation`), read without its appearance (`null`). A
     * reply is an annotation of its own, naming the one it answers in its
     * markup's `inReplyTo`.
     *
     * Every geometry field is in the page's unrotated MediaBox space — origin
     * top-left, PDF points, +y downward — whatever the page's `/Rotate`.
     * `[]` for a document that isn't a PDF.
     *
     * @param page - Page index (0-based)
     */
    getPageAnnotations(page: number): Promise<Annotation[]> {
        return this.shell.pageAnnotations.getPageAnnotations(page);
    }

    /**
     * Add a new annotation to a page.
     *
     * If `annotation.name` (its `/NM`) is omitted, a UUID is generated and
     * assigned — the key the other calls take, which a save writes and a reopen
     * reads back, where an annotation's `id` is minted afresh each time a file
     * is read. Its `id` is minted too where it has none, and its appearance is
     * generated where it has none. The returned value is the annotation as
     * inserted (with `id` and `name` populated). The selection is left as it was.
     *
     * Pass `ephemeral: true` to create one that shows but is never saved or
     * printed; `updatePageAnnotation` can flip the flag to promote a preview
     * into a saved annotation (or demote a saved one).
     *
     * Annotations are supported on PDF documents only. Resolves once
     * `"annotation:inserted"` has fired for it.
     *
     * @param page - Page index (0-based)
     * @returns The inserted annotation (with `id` and `name` populated).
     */
    async addPageAnnotation(page: number, annotation: Annotation): Promise<Annotation> {
        const [inserted] = await this.shell.pageAnnotations.addPageAnnotations(page, [annotation]);
        return inserted!;
    }

    /**
     * Add several annotations to one page in a single edit — one undo step.
     * Use it when importing or restoring annotations. `"annotation:inserted"`
     * still fires once per annotation, in input order.
     *
     * @param page - Page index (0-based)
     * @param annotations - Annotations to insert (may mix ephemeral and saved)
     * @returns The inserted annotations (with `id` and `name` populated), in input order.
     */
    addPageAnnotations(page: number, annotations: Annotation[]): Promise<Annotation[]> {
        return this.shell.pageAnnotations.addPageAnnotations(page, annotations);
    }

    /**
     * Replace an existing annotation, identified by its `name` (NM), with
     * `annotation` whole — a field it omits is cleared. Its `id` and `name`
     * are kept even where `annotation` gives others. Its appearance is
     * generated afresh where `annotation` gives none — but a stamp's picture,
     * which stays while its icon and colour do.
     *
     * @param page - Page index (0-based)
     * @param name - The annotation's `name` (NM).
     * @returns The updated annotation.
     * @throws If no annotation with the given `name` is found on the page.
     */
    async updatePageAnnotation(page: number, name: string, annotation: Annotation): Promise<Annotation> {
        const [updated] = await this.shell.pageAnnotations.updatePageAnnotations(page, [{ name, annotation }]);
        return updated!;
    }

    /**
     * Replace several annotations on one page, as {@link updatePageAnnotation}
     * does each. Validation is atomic: if any `name` is missing on the page
     * the call throws before any change is applied. `"annotation:updated"`
     * fires once per entry.
     *
     * @param page - Page index (0-based)
     * @returns The updated annotations, in input order.
     */
    updatePageAnnotations(
        page: number,
        updates: Array<{ name: string; annotation: Annotation }>,
    ): Promise<Annotation[]> {
        return this.shell.pageAnnotations.updatePageAnnotations(page, updates);
    }

    /**
     * Patch an existing annotation, identified by its `name` (NM).
     *
     * Unlike {@link updatePageAnnotation}, which replaces the entire
     * annotation, this only overwrites the fields present in `patch`, and
     * merges an object field into the annotation's, all the way down — so
     * `{ kind: { highlight: { markup: { author } } } }` keeps the quads and
     * every other markup entry.
     *
     * Semantics:
     * - `id` and `name` in the patch are ignored; a `kind` of another subtype
     *   replaces the kind whole.
     * - An array is replaced whole.
     * - `undefined` values are skipped, not treated as "clear this field";
     *   `null` clears.
     *
     * @param page - Page index (0-based)
     * @param name - The annotation's `name` (NM).
     * @param patch - Fields to merge into the existing annotation.
     * @returns The patched annotation.
     * @throws If no annotation with the given `name` is found on the page.
     */
    async patchPageAnnotation(page: number, name: string, patch: AnnotationPatch): Promise<Annotation> {
        const [patched] = await this.shell.pageAnnotations.patchPageAnnotations(page, [{ name, patch }]);
        return patched!;
    }

    /**
     * Patch several annotations on one page, as {@link patchPageAnnotation}
     * does each. Validation is atomic, as {@link updatePageAnnotations}'.
     *
     * @param page - Page index (0-based)
     * @returns The patched annotations, in input order.
     */
    patchPageAnnotations(
        page: number,
        patches: Array<{ name: string; patch: AnnotationPatch }>,
    ): Promise<Annotation[]> {
        return this.shell.pageAnnotations.patchPageAnnotations(page, patches);
    }

    /**
     * Remove an annotation, identified by its `name` (NM), with what answers
     * it — its replies, state notes and group members — and its popup.
     *
     * @param page - Page index (0-based)
     * @param name - The annotation's `name` (NM).
     * @throws If no annotation with the given `name` is found on the page.
     */
    removePageAnnotation(page: number, name: string): Promise<void> {
        return this.shell.pageAnnotations.removePageAnnotation(page, name);
    }

    /**
     * Scroll the viewport to page index `page` (0-based, clamped to the
     * document's pages). On a document still composing pages whose total isn't
     * known yet, as a Word document is just after it opens, a page past
     * {@link pageCount} composes first, and one past the document's end goes to
     * its last page; {@link currentPage} reads `page` until the view lands.
     */
    goToPage(page: number): void {
        const left = this.#leftOut("goToPage", page);
        if (left) throw left;
        this.shell.dispatch({ type: "NAVIGATE_TO_PAGE", pageIndex: page });
    }

    /**
     * Show only `pages` of the open document's pages — 0-based indices, in
     * any order, a repeat counted once — or every page again with `null`.
     *
     * A page left out stays in the document. {@link pageCount}, every page
     * index this API takes and every event's page stay the document's own, so
     * an index stored against the whole document needs no offset, and
     * {@link saveToBytes} and {@link download} keep every page. But nothing
     * shows or reaches it: the view and the thumbnails show the pages shown
     * one after another, a search finds nothing on the others, the view
     * controls and keys step over them, and {@link print} and
     * {@link exportToBytes} leave them out. {@link goToPage},
     * {@link goToRect}, {@link renderPage}, {@link exportPageToBytes},
     * {@link getPageText} and {@link getPageTextQuads} reject for one, as
     * {@link print} does given one; a link to one does nothing. A two-page
     * layout keeps each page on its own side, so one whose facing page is left
     * out stands alone.
     *
     * The set names indices: an edit that adds, removes or moves pages leaves
     * it naming the same ones. The view goes to the page shown nearest the one
     * it was on, the next one shown first. Pages left out are hidden, not
     * withheld: the browser holds the whole file. To keep pages from a reader,
     * serve a document without them.
     *
     * A PDF, an image and a deck show a set — a deck's notes with its slides.
     * Rejects with no document open, for no pages or one past the last, and
     * with a `UDocError` whose `code` is `"unsupported"` for a workbook, a
     * Word document or an extension's document, which show every page.
     */
    setPageSubset(pages: readonly number[] | null): Promise<void> {
        return this.shell.setPageSubset(pages);
    }

    /** The pages the open document shows, as 0-based indices, ascending —
     *  `null` for every page, as until {@link setPageSubset}, or the
     *  `pageSubset` option of {@link open}, sets fewer. */
    get pageSubset(): readonly number[] | null {
        return this.shell.getState().pageSubset;
    }

    /** The error `call` fails with for page `page`, one of the document's the
     *  host left out of {@link pageSubset}; null for any other page, as a page
     *  of a deck's Slide Master view, which the set says nothing of. */
    #leftOut(call: string, page: number): Error | null {
        const { pageSubset, pageCount, planeKinds, currentPlane } = this.shell.getState();
        if (!Number.isInteger(page) || page < 0 || page >= pageCount || showsPage(pageSubset, page)) return null;
        if (viewOfPlane(planeKinds, currentPlane) === "slideMaster") return null;
        return new Error(`${call}: page ${page} is not one the document shows`);
    }

    /** Step to the next page, as the view controls' arrow does — the next
     *  spread's in spread scrolling. Nothing past the last page composed. */
    goToNextPage(): void {
        this.#stepPage(1);
    }

    /** Step to the previous page, as the view controls' arrow does — the
     *  previous spread's in spread scrolling. Nothing before the first. */
    goToPrevPage(): void {
        this.#stepPage(-1);
    }

    #stepPage(by: 1 | -1): void {
        const page = pageStep(this.shell.getState(), by);
        if (page !== null) this.shell.dispatch({ type: "NAVIGATE_TO_PAGE", pageIndex: page });
    }

    /**
     * Show a sheet of the open workbook, as clicking its tab does: `sheet` is
     * its 0-based index, as {@link currentSheet} counts it, or its name.
     * Resolves once a frame showing it has painted, so an overlay drawn then
     * lands on it; or once the view has moved on without it, another sheet
     * chosen first or the document closed. Each sheet's pages count from 0,
     * so {@link goToPage} moves within the sheet shown.
     *
     * Rejects with no workbook open, an index past the last sheet, a name no
     * sheet has, or a sheet that isn't visible — hidden or very hidden, it has
     * no tab, and Excel shows it only once unhidden.
     */
    async goToSheet(sheet: number | string): Promise<void> {
        const state = this.shell.getState();
        const count = sheetCountOf(state);
        if (count === 0) throw new Error("goToSheet: the open document has no sheets");
        const index = typeof sheet === "string" ? state.planeNames.indexOf(sheet) : sheet;
        if (typeof sheet === "string" && (sheet === "" || index < 0)) {
            throw new Error(`goToSheet: no sheet is named ${JSON.stringify(sheet)}`);
        }
        if (!Number.isInteger(index) || index < 0 || index >= count) {
            throw new Error(`goToSheet: there is no sheet at index ${index}, of ${count}`);
        }
        const visibility = state.planeVisibility[index];
        if (visibility !== "visible") {
            throw new Error(
                `goToSheet: the sheet at index ${index} is ${visibility === "hidden" ? "hidden" : "very hidden"}`,
            );
        }
        await this.shell.goToSheet(index);
    }

    /**
     * Follow a PDF `destination`, as clicking a link to it does: a named one
     * resolves through the document's named destinations, a structure element's
     * goes to the page its content is on, and the view lands
     * as its view asks — the point it lands where `options.scrollAlignment`
     * says, else where {@link setNavigationScrollAlignment} does. Resolves
     * once it has landed, or not: a name the document doesn't define, an element
     * it no longer has, or a document that isn't a PDF, leaves the view.
     */
    goToDestination(destination: Destination, options?: { scrollAlignment?: ScrollAlignment }): Promise<void> {
        return this.shell.goToDestination(destination, options?.scrollAlignment);
    }

    /**
     * Bring `rect` on page `page` (0-based) into view, as choosing a comment
     * in the Comments panel brings its annotation: the page becomes the
     * current one, and the view scrolls, across as well as down, keeping the
     * zoom, to land the rect where `options.scrollAlignment` says, in the
     * terms of the `navigationScrollAlignment` option. Default `"nearest"`:
     * the least scroll that shows it, and none when it already shows.
     *
     * `rect` is a {@link PageRect}, in the page's own space whatever turn the
     * page is shown at, so an annotation's `rect` passes straight in. In a
     * workbook, `page` counts within the sheet shown, as {@link goToPage}'s
     * does.
     *
     * On a document still laying out its pages, their total not known yet —
     * a Word document just after it opens — a page past {@link pageCount}
     * is laid out first, as {@link goToPage} lays it out.
     *
     * Resolves once the view has landed. Rejects with no document open, or a
     * page index the document doesn't have: past its last page, which a
     * document still laying out its pages finds once it reaches its end, and
     * where, unlike {@link goToPage}, the view stays.
     */
    async goToRect(page: number, rect: PageRect, options?: { scrollAlignment?: ScrollAlignment }): Promise<void> {
        const state = this.shell.getState();
        if (state.status !== "ready") throw new Error("goToRect: no document is open");
        // A page past those laid out so far, their total not known yet, is
        // checked once the jump has laid them out up to it.
        if (!Number.isInteger(page) || page < 0 || (state.pageCountKnown && page >= state.pageCount)) {
            throw new Error(`goToRect: there is no page at index ${page}, of ${state.pageCount}`);
        }
        const left = this.#leftOut("goToRect", page);
        if (left) throw left;
        if (!(await this.shell.goToRect(page, rect, options?.scrollAlignment ?? "nearest"))) {
            throw new Error(`goToRect: there is no page at index ${page}, of ${this.pageCount}`);
        }
    }

    /** Set where a followed link or outline item lands; see the `navigationScrollAlignment` option. */
    setNavigationScrollAlignment(alignment: ScrollAlignment): void {
        this.shell.setNavigationScrollAlignment(alignment);
    }

    /**
     * Serialize this one's CRDT for sync with a peer — feed the bytes to the
     * peer's {@link merge}. The unit of collaboration; the transport
     * is the caller's concern.
     */
    snapshot(): Promise<Uint8Array> {
        return this.shell.snapshot();
    }

    /**
     * Save the open document faithfully — the bytes reopen as the same
     * document — as {@link SaveOptions} says: as its {@link sourceFormat}
     * unless given another format, by the strategy that keeps the most of the
     * original unless given one, and a CSV split by the delimiter it was
     * opened with unless given one. Rejects with no format given and no source
     * format to save as, for a format its doc type doesn't save to, a format
     * that never saves by the strategy, a delimiter for a format that takes
     * none, a `"delta"` or `"incremental"` save with no original to write over
     * or as another format, one that would leave a PDF without its signatures
     * unless told it may, or a save that isn't built yet.
     */
    saveToBytes(options?: SaveOptions): Promise<Uint8Array>;
    /** @deprecated Pass the format and the strategy as {@link SaveOptions}: `saveToBytes({ format, strategy })`. */
    saveToBytes(format: FileFormat, strategy?: SaveStrategy): Promise<Uint8Array>;
    saveToBytes(options?: SaveOptions | FileFormat, strategy?: SaveStrategy): Promise<Uint8Array> {
        return this.shell.saveToBytes(
            typeof options === "string" ? { format: options, ...(strategy !== undefined && { strategy }) } : options,
        );
    }

    /**
     * What {@link saveToBytes} with the same format and strategy would cost the
     * document beyond what its author changed, for your app to ask about first:
     * the signatures a PDF would be left without, which `breakSignatures` lets
     * it, those it keeps that don't permit what was changed, the rights its
     * author gave readers of it, and an XFA form an edit has outdated. A
     * document of another kind has none of it to lose.
     * A document opened with {@link openRemote} holds no original here, so ask
     * with the strategy `"incremental"` for the copy its server makes of a PDF.
     * Only the server can say which signatures don't permit the changes.
     */
    saveImpact(options?: SaveImpactOptions): Promise<SaveImpact> {
        return this.shell.saveImpact(options);
    }

    /**
     * Save the open document in the `.udoc` format — the bytes of a `.udoc`
     * file, which {@link open} reopens — a checkpoint when {@link SavePackageOptions}
     * gives a `version`, else a flat baseline. It records the source format,
     * so a reopened package can still be saved back to it.
     *
     * The `.udoc` format is in beta and still changing: a later release may
     * not open a `.udoc` file this one saves. Don't keep one as a document's
     * record; keep the document in its own format, with {@link saveToBytes}.
     */
    saveToPackage(options?: SavePackageOptions): Promise<Uint8Array>;
    /** @deprecated Pass the version as {@link SavePackageOptions}' `version`: `saveToPackage({ version })`. */
    saveToPackage(version?: number): Promise<Uint8Array>;
    saveToPackage(options?: SavePackageOptions | number): Promise<Uint8Array> {
        return this.shell.saveToPackage(typeof options === "number" ? { version: options } : (options ?? {}));
    }

    /**
     * Save the open document as {@link saveToBytes} does, with the same
     * {@link SaveOptions}, but on the udoc server it was opened from
     * ({@link openRemote}), and resolve with the bytes it sends. The server
     * holds the original, so its copy can keep it: a `"delta"` or
     * `"incremental"` copy, which writes over the original, is one only the
     * server can save. Rejects for a document not opened with
     * {@link openRemote}, with no format given and no source format to copy
     * as, and with the server's message for what it refuses, which is what
     * {@link saveToBytes} refuses.
     */
    requestRemoteCopy(options?: SaveOptions): Promise<Uint8Array>;
    /** @deprecated Pass the strategy as {@link SaveOptions}' `strategy`: `requestRemoteCopy({ strategy })`. */
    requestRemoteCopy(strategy?: SaveStrategy): Promise<Uint8Array>;
    requestRemoteCopy(options?: SaveOptions | SaveStrategy): Promise<Uint8Array> {
        return this.shell.requestRemoteCopy(typeof options === "string" ? { strategy: options } : options);
    }

    /**
     * Hand the open document to the browser as a download, or to
     * {@link UDocOptions.onDownload}, named as {@link DownloadOptions} says.
     * What the toolbar's Download does.
     *
     * Unchanged, it is the file the document was opened from, byte for byte.
     * Changed — edited, annotated or commented on, here or by a collaborator —
     * it is saved by the strategy that keeps the most of the original the
     * format can: a PDF appends its edits as a new revision, so its signatures
     * stay valid; an OOXML document writes its modified parts over the
     * original; an image rewrites. A format that can't hold the change saves as
     * the Office format of its kind, its name's extension changed with it: a
     * Word 97–2003, RTF, OpenDocument or Pages document, a text, Markdown,
     * HTML or email file as `.docx`; an Excel 97–2003 workbook, an
     * OpenDocument or Numbers spreadsheet, a CSV, TSV or PSV file as `.xlsx`;
     * a PowerPoint 97–2003, OpenDocument or Keynote presentation or an
     * OpenDocument drawing as `.pptx`; and a template or a Keynote theme as
     * the Office template of its kind. A document opened from a
     * package is saved, and one opened with {@link openRemote} asks its server
     * for the copy ({@link requestRemoteCopy}). What is being typed into a cell
     * is saved in the workbook first. Rejects as {@link saveToBytes} does, and
     * where the cell can't take what is typed, such as a formula that doesn't
     * parse.
     */
    download(options?: DownloadOptions): Promise<void>;
    /** @deprecated Pass the name as {@link DownloadOptions}' `filename`: `download({ filename })`. */
    download(filename?: string): Promise<void>;
    download(options?: DownloadOptions | string): Promise<void> {
        return this.shell.download(typeof options === "string" ? { filename: options } : (options ?? {}));
    }

    /**
     * Print the open document through the browser's print dialog. Without
     * `options` it opens its own print dialog first, to choose the sheets, the
     * pages and the quality — what the toolbar's Print does; with them it prints
     * as they say. A headless UI has no dialog of its own to open: without
     * `options` it prints every page, at `"standard"` quality. A document
     * showing only some of its pages ({@link setPageSubset}) prints those,
     * and every page means every page shown.
     *
     * It prints the pages the document goes on paper as, and `options.pages`
     * counts those: a Word document's pages, a deck's slides, a schedule's tasks
     * beside their Gantt on sheets of paper, with the columns, rows, formats and
     * baseline they show, and for a workbook, the pages each sheet's Page Layout
     * view shows. Which of them print is for `options` to say, and never goes by
     * what's on screen. `options.sheets` names a workbook's sheets, every one by
     * default, and `options.view` the view of a deck or a schedule:
     * `print({ view: "notesPage" })` prints a deck's notes pages, and
     * `print({ view: "resource" })` a schedule's resources. The dialog opens on
     * the sheet or the view of a schedule that shows, which {@link currentSheet}
     * and {@link projectView} name. The paper a schedule prints on is as
     * {@link setPrintSetup} set it, but for what `options` picks for this print
     * alone. The fonts the document names are fetched first, so none is drawn in
     * a stand-in.
     *
     * Every page of a PDF at `"standard"` quality prints as the PDF itself,
     * saved as {@link download} saves it, through the browser's own viewer —
     * unless some of its pages are left out, which the PDF holds.
     * Anything else prints rendered: each page rendered at the quality's DPI,
     * one sheet each, with input held while they render — Cancel there
     * stops the print. The print job is named after the file {@link open} was
     * given. Rejects with no document open, one without pages, a sheet or a page
     * there isn't, a page the document doesn't show, or a view or another value
     * its doc type doesn't know.
     */
    print(options?: PrintOptions): Promise<void> {
        return this.shell.print(options);
    }

    /**
     * Have the open document go on paper as `setup` says: the paper a schedule
     * prints on, and how its timescale is spread over it. A field left out stays
     * as it is, and no other document has any.
     *
     * {@link print} and a PDF of {@link exportToBytes} go by it, but for what
     * their own options pick. A pick in the print dialog sets it as this does,
     * though the print is cancelled, and so does one in the View tab's Paper Size
     * or Timescale while a schedule shows in Page Layout
     * ({@link setProjectLayout}), the only thing on screen this changes, as it
     * shows the paper. Nothing is saved with the document: each opens with
     * {@link PrintSetup}'s defaults. Rejects with no document open, or for a value
     * the doc type doesn't know.
     */
    setPrintSetup(setup: PrintSetup): Promise<void> {
        return this.shell.setPrintSetup(setup);
    }

    /**
     * Render page `page` — a 0-based index, as {@link goToPage} takes it — to an
     * image, as the document now stands, at {@link RenderPageOptions}'
     * `scale`. It renders off the viewport, so nothing on screen changes; a
     * page not yet composed is composed first.
     *
     * The page is one of those on screen, which {@link pageCount} counts: in a
     * deck's Notes Page or Slide Master view, that view's; of a workbook, the
     * current sheet's, or those of the `sheet` named, hidden or not, whose grid
     * draws the part of it in use; of a schedule, the
     * table of its view shown, or in Page Layout, its sheets of paper. A Word
     * document's Pageless view is one page as tall as its text, which can be too
     * tall for an image, of 65,535 pixels at the most: show its pages first
     * ({@link setWordprocessingView}). Rejects with no document open, one without
     * pages, a page past its last, or a sheet there isn't.
     */
    renderPage(page: number, options: RenderPageOptions = {}): Promise<ImageBitmap> {
        const left = this.#leftOut("renderPage", page);
        if (left) return Promise.reject(left);
        return this.shell.renderPage(page, options.scale ?? 1, options.sheet);
    }

    /**
     * Export the open document as `format`, `"pdf"` — a rendering of it as the
     * document now stands, fixed and one-way, unlike {@link saveToBytes}, whose
     * bytes reopen as the same document. Its pages are those {@link print}
     * prints, on the paper {@link setPrintSetup} set, but for what `options`
     * picks for this export alone: of a workbook, those of the sheets
     * `options.sheets` names, every one by default; and those of the view
     * `options.view` names, by default a deck's slides and a schedule's tasks.
     * Every page is composed first, and the fonts it names fetched, so none is
     * drawn in a stand-in. Rejects with no document open, a sheet there isn't, or
     * a view or another value its doc type doesn't know.
     */
    exportToBytes(format: ExportFormat, options?: ExportOptions): Promise<Uint8Array> {
        return this.shell.exportToBytes(format, options);
    }

    /**
     * Export page `page` as the document now stands, as `format`:
     * `{ png: { scale } }`, the bytes of a PNG at `scale` image pixels per point
     * (`1` is 72 DPI), or `"svg"`, an SVG document sized in points. The page is
     * one of those on screen, as {@link renderPage}'s is, and like it, this
     * renders off the viewport, and composes a page not yet composed first;
     * unlike it, it fetches the fonts the page names first, so none is drawn in a
     * stand-in. {@link ExportPageOptions} names another sheet of a workbook, or a
     * part of the page. Rejects with no document open, a page past its last, a
     * sheet there isn't, a `scale` that isn't a positive number, or a `rect` of no
     * area or of an SVG.
     */
    exportPageToBytes(page: number, format: PageExportFormat, options: ExportPageOptions = {}): Promise<Uint8Array> {
        const left = this.#leftOut("exportPageToBytes", page);
        if (left) return Promise.reject(left);
        return this.shell.exportPageToBytes(page, format, options);
    }

    /**
     * The text of a PDF's page `page` (0-based) as {@link search} reads it:
     * its lines in reading order, one after another, joined by `"\n"`. `""`
     * for a page with no text. Lays the page out first, where it isn't yet.
     *
     * With {@link getPageTextQuads} it finds and marks text out of sight: find
     * a quotation in the text, say with `indexOf`, then highlight it with an
     * annotation over the quads of its offsets — nothing shows but the
     * annotation, where a {@link search} shows its matches and moves the view.
     *
     * Rejects with no document open, a page past its last, and with a
     * `UDocError` whose `code` is `"unsupported"` for a document that isn't a
     * PDF.
     */
    async getPageText(page: number): Promise<string> {
        this.#readsPageText("getPageText", page);
        const text = await this.shell.getPageText(page);
        if (text === null) throw new Error(`getPageText: there is no page at index ${page}, of ${this.pageCount}`);
        return text;
    }

    /**
     * The highlight of {@link getPageText}'s text on page `page` from `start`
     * to `end` (`end` exclusive): a quad over each run of text it covers, as
     * a {@link SearchMatch}'s `quads` are. The offsets are UTF-16 code units,
     * as `indexOf` and `slice` count them. The quads are in page points, the
     * space a {@link PageRect} is in, so they are a highlight annotation's
     * `quadPoints` as they are, and their bounds a rect for {@link goToRect}.
     * Empty for a range that covers no text.
     *
     * Rejects as {@link getPageText} does, and for a range that isn't one of
     * the page's text: `start` past `end`, or `end` past the text's end.
     */
    async getPageTextQuads(page: number, start: number, end: number): Promise<SearchQuad[]> {
        this.#readsPageText("getPageTextQuads", page);
        if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end) {
            throw new Error(`getPageTextQuads: ${start} to ${end} is no range of the page's text`);
        }
        return this.shell.getPageTextQuads(page, start, end);
    }

    /** Throw, as `call` rejects, unless page `page` of an open PDF can be read. */
    #readsPageText(call: string, page: number): void {
        const state = this.shell.getState();
        if (state.status !== "ready") throw new Error(`${call}: no document is open`);
        if (this.docType !== "portable") {
            throw new UDocError("unsupported", `${call}: reads a PDF's pages, not a ${this.docType} document's`);
        }
        if (!Number.isInteger(page) || page < 0 || page >= state.pageCount) {
            throw new Error(`${call}: there is no page at index ${page}, of ${state.pageCount}`);
        }
        const left = this.#leftOut(call, page);
        if (left) throw left;
    }

    /**
     * Search the open document for `query`, matching letter case only with
     * `caseSensitive`, and — with `fuzzy` — comparing with separators dropped
     * and typographic punctuation folded, so a quotation from another source
     * still finds its text. With `regex`, `query` is a regular expression,
     * matched against the text as it is, so `fuzzy` doesn't apply. `scope`
     * limits the search to part of the document (a PDF's pages, a deck's
     * slides, a workbook's sheet); without it the whole document is searched.
     *
     * The matches arrive in document order, batch by batch, each firing
     * `"search:changed"`; their highlights show on the pages, and the first match
     * becomes current and is brought into view. Resolves with every match once
     * the search has found them all — or with none when a newer search,
     * {@link clearSearch} or an edit retires it. The search stays in force: an
     * edit runs it again, and `"search:changed"` carries what that run finds.
     * Each match carries its page, its highlight and the words around it.
     *
     * Rejects with an `invalidRequest` `UDocError` when `regex` is on and
     * `query` isn't a regular expression; the search panel shows the pattern
     * as invalid, and nothing is found until the query changes.
     */
    search(query: string, options?: SearchOptions & { scope?: UDocSearchScope }): Promise<readonly SearchMatch[]> {
        return this.shell.search(query, options);
    }

    /**
     * Make the next match current, wrapping past the last, and bring it into
     * view — where `options.scrollAlignment` says, else where
     * {@link setSearchScrollAlignment} does.
     */
    searchNext(options?: { scrollAlignment?: ScrollAlignment }): void {
        this.shell.searchNext(options?.scrollAlignment);
    }

    /** Make the previous match current, wrapping past the first, and bring it into view, as {@link searchNext} does. */
    searchPrev(options?: { scrollAlignment?: ScrollAlignment }): void {
        this.shell.searchPrev(options?.scrollAlignment);
    }

    /** Make match `index` of {@link searchMatches} current and bring it into view, as {@link searchNext} does. */
    setSearchActiveIndex(index: number, options?: { scrollAlignment?: ScrollAlignment }): void {
        this.shell.setSearchActiveIndex(index, options?.scrollAlignment);
    }

    /** Set where a search match lands when it becomes current; see the `searchScrollAlignment` option. */
    setSearchScrollAlignment(alignment: ScrollAlignment): void {
        this.shell.setSearchScrollAlignment(alignment);
    }

    /** Drop the search: no query, no matches, no highlights. */
    clearSearch(): void {
        this.shell.clearSearch();
    }

    /** The matches the search has found so far, in document order. */
    get searchMatches(): readonly SearchMatch[] {
        return this.shell.getState().searchMatches;
    }

    /** The index of the current match in {@link searchMatches}; -1 for none. */
    get searchActiveIndex(): number {
        return this.shell.getState().searchActiveIndex;
    }

    /**
     * Run `query` as {@link search} does, with the same options, out of
     * sight: resolves with every match, each with its page, its highlight
     * quads and the words around it, and shows none of them. No highlight
     * shows, no match becomes current, the view stays, the Search panel
     * doesn't open, and a search standing is left as it was, its own
     * matches showing. Nothing stays in force: an edit doesn't run it again.
     *
     * Rejects with an `invalidRequest` `UDocError` when `regex` is on and
     * `query` isn't a regular expression. Resolves with none with no document
     * open, or an empty `query`.
     */
    find(query: string, options?: SearchOptions & { scope?: UDocSearchScope }): Promise<readonly SearchMatch[]> {
        return this.shell.find(query, options);
    }

    /**
     * The selection naming `match`'s text — hand it to {@link setSelection} to
     * select the match. Resolves null when nothing there can be selected (text
     * inside a PDF group, a document changed since the search).
     */
    searchMatchSelection(match: SearchMatch): Promise<UDocSelection | null> {
        return this.shell.searchMatchSelection(match);
    }

    /**
     * Ask the udoc server the open document was opened from
     * ({@link openRemote}) to checkpoint it: save its document as a new
     * baseline. Resolves with that baseline's version. Nothing reopens: the
     * document stays open as it was. Rejects for a document not opened with
     * {@link openRemote} or opened at one checkpoint, and with the server's
     * message for what it refuses.
     */
    requestRemoteCheckpoint(): Promise<RemoteCheckpointResponse> {
        return this.shell.requestRemoteCheckpoint();
    }

    /**
     * Read this one's version vector — the per-peer op counts it holds. Hand
     * the bytes to a peer's {@link patchSince} so it returns only the ops this
     * one is missing; that delta goes to {@link merge}. The incremental
     * counterpart to shipping a whole {@link snapshot}.
     */
    versionVector(): Promise<Uint8Array> {
        return this.shell.versionVector();
    }

    /**
     * Compute the ops this one holds that a peer — identified by its
     * {@link versionVector} bytes — does not. Feed the returned patch to that
     * peer's {@link merge}.
     */
    patchSince(peer: Uint8Array): Promise<Uint8Array> {
        return this.shell.patchSince(peer);
    }

    /** Merge a peer's {@link snapshot} or {@link patchSince} and refresh the layout. */
    merge(data: Uint8Array): Promise<void> {
        return this.shell.merge(data);
    }

    /**
     * The content of every opaque part — an inserted picture's image, which the
     * CRDT names but does not carry — this one holds whose write a peer,
     * identified by its {@link versionVector} bytes, lacks. Send it ahead of
     * the {@link patchSince} patch that names them, to the peer's
     * {@link mergeOpaqueParts}; empty when there is nothing to send.
     */
    opaquePartsSince(peer: Uint8Array): Promise<Uint8Array> {
        return this.shell.opaquePartsSince(peer);
    }

    /** Hold a peer's {@link opaquePartsSince} content and refresh the layout. */
    mergeOpaqueParts(data: Uint8Array): Promise<void> {
        return this.shell.mergeOpaqueParts(data);
    }

    /**
     * Serialize this one's presence — its selection — for sync with a peer:
     * the transient channel beside {@link snapshot} (last-write-wins, no
     * history, never part of a save). Feed the bytes to a peer's
     * {@link mergePresence}; see the `"selection:changed"` event for when.
     */
    presence(): Promise<Uint8Array> {
        return this.shell.presence();
    }

    /**
     * Merge a peer's {@link presence}. The peer's selection appears in the
     * selection overlay, in a stable per-peer color. Does not fire
     * `"selection:changed"`, so a sync listener can't loop.
     */
    mergePresence(data: Uint8Array): Promise<void> {
        return this.shell.mergePresence(data);
    }

    /**
     * Set the local user's info — currently a display name, the label peers
     * draw on this one's selection (beside the per-peer color), and the
     * author of the annotations drawn here. Sticky: it
     * survives a re-open and applies even when set before a document is open.
     * Rides the presence channel, so it fires `"selection:changed"` (the cue to
     * broadcast {@link presence}) and collaborators pick the name up on the next
     * merge. An avatar and other fields can join the signature later.
     */
    setUserInfo(name: string): void {
        this.shell.setUserInfo(name);
    }

    /**
     * Draw `watermarks` — text, a shape or an image each — over the pages they
     * target, the later on top, in place of any set before; `[]` clears them.
     * They show on screen, in thumbnails and a slide show, in a print, and in
     * {@link exportToBytes} and {@link exportPageToBytes}. Sticky: it applies
     * even when set before a document is open, from that document's first frame.
     *
     * **They are never saved.** {@link saveToBytes} and the Download button give
     * the document as it is, so set `showDownloadButton: false` if that shouldn't
     * be handed out. A watermark in a browser deters; it doesn't protect.
     *
     * **Where one lands**, measured on the page as it is shown, in points:
     *
     * `placement: { at: { anchor, offsetX, offsetY, rotation } }` places one copy:
     * 1. Rotate the watermark about its own centre by `rotation` degrees; positive
     *    is clockwise, so `-45` is the diagonal rising to the right.
     * 2. Take the upright rectangle just holding the rotated watermark.
     * 3. Align that rectangle to the page by `anchor`, which names the same point
     *    on both: `"center"` puts its centre on the page's centre, `"topRight"`
     *    its top-right corner on the page's top-right corner.
     * 4. Move it by `offsetX` to the right and `offsetY` down; negative goes the
     *    other way. So `"topRight"` with `(-24, 24)` sits 24 points in from the
     *    right and from the top.
     *
     * `placement: { tile: { gapX, gapY, rotation } }` fills the page with copies:
     * the first copy's rectangle in the top-left corner, each next one `gapX` to
     * the right of the last, each next row `gapY` below.
     *
     * Rejects, leaving those set before in place, if one can't be drawn: an
     * opacity past 0 to 1, a size or scale that isn't positive, or pixels that
     * aren't `width * height * 4` bytes.
     *
     * @example
     * ```ts
     * await viewer.setWatermarks([{
     *     content: { text: {
     *         fontFamily: "Arial", bold: true, italic: false, size: 72,
     *         color: { colorSpace: "srgb", components: [0.5, 0.5, 0.5] },
     *         text: "CONFIDENTIAL",
     *     } },
     *     opacity: 0.2,
     *     target: "all",
     *     placement: { at: { anchor: "center", offsetX: 0, offsetY: 0, rotation: -45 } },
     * }]);
     * ```
     */
    setWatermarks(watermarks: readonly Watermark[]): Promise<void> {
        return this.shell.setWatermarks(watermarks);
    }

    /**
     * Join the collaboration a udoc server keeps for the open document, as
     * `name` — the label peers draw on this one's selection, set as
     * {@link setUserInfo} sets it. `url` is its collaboration resource,
     * `…/documents/{documentId}/collaboration`. This one's edits and
     * selection reach everyone else in it, and theirs reach this one; a lost
     * connection is rejoined. The `collaboration:*` events say how it goes.
     *
     * Leaves any collaboration already joined. The collaboration belongs to the
     * open document: opening another or closing this one leaves it. Throws with
     * no document open.
     */
    joinRemoteCollaboration(url: string, name: string): void {
        this.shell.joinRemoteCollaboration(url, name);
    }

    /**
     * Join the collaboration of the local collaboration service `id`, as
     * `name` — as {@link joinRemoteCollaboration} joins a server's, with the
     * document {@link openLocal} opened from it. Over the page, not a network,
     * so it is never interrupted.
     *
     * Leaves any collaboration already joined; opening another document or
     * closing this one leaves it. Throws with no document open, or no service
     * `id` — never started, or ended.
     */
    joinLocalCollaboration(id: string, name: string): void {
        this.shell.joinLocalCollaboration(id, name);
    }

    /**
     * Leave the collaboration, local or remote — joined or paused; fires
     * `"collaboration:left"` if joined. This one's selection and pointer leave
     * the others' views at once, and theirs this one's. The last one joined to
     * a local collaboration service leaving ends the service.
     */
    leaveCollaboration(): void {
        this.shell.leaveCollaboration();
    }

    /**
     * Pause co-editing — what the people button's Pause does: leave the
     * collaboration as {@link leaveCollaboration} does, firing
     * `"collaboration:left"`, but keep how to join it again; a local
     * collaboration service stays up for it. Edits go on here, and there, apart.
     * Does nothing unless joined.
     */
    pauseCollaboration(): void {
        this.shell.pauseCollaboration();
    }

    /**
     * Resume co-editing paused: join the collaboration again, firing
     * `"collaboration:joined"` once answered. What each side edited meanwhile
     * merges both ways, so a pause loses no edit. Does nothing unless paused.
     */
    resumeCollaboration(): void {
        this.shell.resumeCollaboration();
    }

    /**
     * Share this one's pointer with the collaboration it joins, or stop sharing
     * it — when it stops, the others' copy of it disappears. The initial value
     * is set at construction via `enablePointerSharing`; the people button's
     * menu switches it too.
     */
    setEnablePointerSharing(enabled: boolean): void {
        this.shell.setEnablePointerSharing(enabled);
    }

    /**
     * Show the pointers the others in the collaboration share, or hide them
     * here — they go on sharing them, and each shows again where it is now.
     * The initial value is set at construction via `showPeerPointers`; the
     * people button's menu switches it too.
     */
    setShowPeerPointers(show: boolean): void {
        this.shell.setShowPeerPointers(show);
    }

    /**
     * Register (or replace) a page-anchored HTML overlay under `id`: DOM
     * chrome (corner buttons, inter-page dividers, comment pins) positioned
     * over the canvas and kept pinned to the pages as they scroll and zoom.
     * The viewport is painted in Rust; this is how a host adds interactive
     * HTML on top of it. Multiple overlays render at once, stacked in
     * registration order. The built-in chrome — the annotation bar and the
     * comment popup among it — registers through this same surface under
     * `udoc:`-prefixed ids, so a host can
     * {@link removeOverlay} or replace the built-ins exactly like its own.
     * Write an {@link OverlaySource} mapping each frame's pages to elements.
     *
     * The overlay is drawn at once and on every frame painted after. Setting
     * another source under the same `id` replaces its elements with the new
     * source's; setting the same source again draws it again, keeping its
     * elements, for when what it shows changed with no frame painted.
     *
     * An overlay paints under the selection's boxes and handles, as the page
     * chrome does; `aboveSelection` puts it over them, for chrome that belongs
     * over the selected object — as the built-in annotation bar and comment
     * popup do.
     */
    setOverlay(id: string, source: OverlaySource, options?: OverlayOptions): void {
        this.shell.setOverlay(id, source, options);
    }

    /**
     * Remove the overlay registered under `id` — including the built-ins
     * (e.g. `"udoc:annotation-bar"`). Returns false if unknown.
     */
    removeOverlay(id: string): boolean {
        return this.shell.removeOverlay(id);
    }

    /**
     * Set the color theme: `"light"`, `"dark"`, or `"system"` (follows the OS
     * `prefers-color-scheme`). Restyles the chrome and recolors the
     * engine-painted viewport backdrop to match. In Windows' high contrast
     * mode the OS's colors show instead, whichever is set.
     */
    setTheme(theme: ThemeMode): void {
        this.shell.setTheme(theme);
    }

    /**
     * Fill the screen with the document UI, or leave it, as the toolbar menu's
     * Fullscreen button does. The browser enters fullscreen only in answer to a
     * user gesture, so call it from the host's own click handler; the promise
     * rejects when the browser refuses, as it does for a headless UI, which
     * isn't on the page. Leaving resolves at once when it isn't fullscreen.
     */
    setFullscreen(fullscreen: boolean): Promise<void> {
        return this.shell.setFullscreen(fullscreen);
    }

    /**
     * Scroll the open document one spread at a time (`"spread"`) or
     * continuously (`"continuous"`), and open every later one so; `null`
     * restores each doc type's default. The View tab's Single and Continuous
     * still pick a scroll mode for the open document alone.
     */
    setScrollMode(mode: ScrollMode | null): void {
        this.shell.setScrollMode(mode);
    }

    /**
     * Group the pages into spreads, shown side by side, as `mode` says — the
     * View tab's Page Layout. PDF and Word documents only; any other
     * shows single pages.
     */
    setLayoutMode(mode: LayoutMode): void {
        this.shell.setLayoutMode(mode);
    }

    /**
     * Turn every page `rotation` degrees clockwise on top of its own, as the
     * View tab's Rotate View buttons do. A view setting: the document is unchanged,
     * and nothing is saved or shared with collaborators. PDF documents only;
     * any other shows its pages upright.
     */
    setPageRotation(rotation: 0 | 90 | 180 | 270): void {
        this.shell.setPageRotation(rotation);
    }

    /**
     * Set the gaps between pages, in document points — `horizontal` between
     * the pages of a spread, `vertical` from one spread to the next; `null`
     * restores the built-in gaps.
     */
    setPageGap(gap: PageGap | null): void {
        this.shell.setPageGap(gap);
    }

    /**
     * Show or hide formatting marks — `¶` at each paragraph end, a dot in each
     * space, an arrow in each tab, `↵` at each line break — on word documents
     * and decks, as the View tab's Formatting Marks and Ctrl+Shift+8 do. Off
     * by default, and kept for every document opened after.
     */
    setShowFormattingMarks(visible: boolean): void {
        this.shell.setShowFormattingMarks(visible);
    }

    /**
     * Choose what a word document's tracked changes show, on the one open and each
     * opened after, as the Review tab does: which version of it (`mode`), which
     * changes are marked (`insertionsAndDeletions`, `formatting`) and whose
     * (`hiddenAuthors`). A display setting: the document is unchanged.
     */
    setRevisionDisplay(display: RevisionDisplay): void {
        this.shell.setRevisionDisplay(display);
    }

    /** @deprecated Renamed {@link setRevisionDisplay}. */
    setRevisionView(view: RevisionDisplay): void {
        this.setRevisionDisplay(view);
    }

    /**
     * Fit the open document by `fit`, and open every later one by it; `null`
     * restores each doc type's default fit. The zoom menu still picks a fit for
     * the open document alone.
     */
    setFit(fit: Fit | null): void {
        this.shell.setFit(fit);
    }

    /**
     * Zoom the open document to `zoom` — `1` is 100% — dropping its fit, as the
     * zoom menu does. Clamped to the bounds {@link setMinZoom} and
     * {@link setMaxZoom} set.
     */
    setZoom(zoom: number): void {
        this.shell.setZoom(zoom);
    }

    /** Zoom to the next zoom step above the zoom on screen; a no-op at the top step. */
    zoomIn(): void {
        this.shell.zoomIn();
    }

    /** Zoom to the next zoom step below the zoom on screen; a no-op at the bottom step. */
    zoomOut(): void {
        this.shell.zoomOut();
    }

    /** Set the lowest explicit zoom; an explicit zoom below it rises to it. */
    setMinZoom(zoom: number): void {
        this.shell.setMinZoom(zoom);
    }

    /** Set the highest explicit zoom; an explicit zoom above it drops to it. */
    setMaxZoom(zoom: number): void {
        this.shell.setMaxZoom(zoom);
    }

    /**
     * Set the screen's CSS px per physical inch, which 100% is measured
     * against — the `dpi` option, for a calibration made while it
     * runs. The zoom stays, so the page shows at the same zoom in its new size.
     */
    setDpi(dpi: number): void {
        this.shell.setDpi(dpi);
    }

    /**
     * Open the side panel `panel`, in place of whichever is open.
     * Ignored for a panel the options hide — or the open document's type
     * offers none of, or whose whole side is hidden; the editor's own, as the
     * Animation Panel is, also outside the modes that edit.
     */
    openPanel(panel: PanelTab): void {
        this.shell.openPanel(panel);
    }

    /** Close the open side panel, if any. */
    closePanel(): void {
        this.shell.closePanel();
    }

    /**
     * Open the notes panel — a deck's speaker notes, under its slides — at its
     * default height, as the View tab's Notes does. Kept while a document of
     * another type, which has no notes, is open: the next deck opens with the
     * panel.
     */
    openNotesPanel(): void {
        this.shell.openNotesPanel();
    }

    /** Close the notes panel to its edge, which the reader drags open again. */
    closeNotesPanel(): void {
        this.shell.closeNotesPanel();
    }

    /**
     * Show a deck as `view` — its slides, the pages their notes print on, or
     * its slide masters and their slide layouts — as the View tab's Normal,
     * Notes Page and Slide Master do. The slides and the notes pages open on
     * the slide shown; the slide masters on the slide layout of the slide
     * shown, and leaving them goes back to that slide. Resolves once the view
     * has painted. Kept while a document of another type is open, which
     * resolves at once: the next deck opens in it. Rejects for a view there
     * isn't.
     */
    async setPresentationView(view: PresentationView): Promise<void> {
        if (!isPresentationView(view)) throw new Error(`setPresentationView: a deck has no view "${String(view)}"`);
        await this.shell.setPresentationView(view);
    }

    /**
     * Show a word document as `view` — its pages, or its body pageless, flowed
     * to the pane's width on one page as tall as its text, with no headers,
     * footers or page breaks — as the View tab's Pages and Pageless do. The view
     * starts over from the document's top. Resolves once the view has painted.
     * Each word document opened after opens in it, whatever view it was saved
     * in. With no word document open, it resolves at once, and the next one to
     * open is the first in it. Rejects for a view there isn't.
     */
    async setWordprocessingView(view: WordprocessingView): Promise<void> {
        if (view !== "pages" && view !== "pageless") {
            throw new Error(`setWordprocessingView: a word document has no view "${String(view)}"`);
        }
        await this.shell.setWordprocessingView(view);
    }

    /**
     * Show the sheet shown as `view` — its grid, or the paper it prints on — as
     * the View tab's Normal and Page Layout do. That sheet alone, as in Excel:
     * each sheet has its own view, which it opens in as its file left it, and
     * {@link goToSheet} moves to another in that one's. The sheet's view starts
     * over from A1 or its first page. Not an edit: nothing to undo, and no
     * `"document:edited"`. Resolves once the view has painted, or once the view
     * has moved on without it: another sheet chosen first or the document closed.
     *
     * What's typed into a cell is saved first, as before {@link goToSheet} moves
     * on. Refused, the entry stays open, the sheet stays in its view, and this
     * resolves.
     *
     * Rejects with no workbook open, for a view there isn't, on a chartsheet,
     * which has no views, or on a sheet not loaded yet: await {@link goToSheet}
     * before calling this.
     */
    async setSheetView(view: SheetView): Promise<void> {
        const state = this.shell.getState();
        if (sheetCountOf(state) === 0) throw new Error("setSheetView: the open document has no sheets");
        if (sheetViewOf(state) === null) {
            throw new Error(
                `setSheetView: the sheet at index ${currentSheetOf(state)} is ${
                    state.planeChartsheets[currentSheetOf(state)] ? "a chartsheet" : "not loaded yet"
                }`,
            );
        }
        if (view !== "normal" && view !== "pageLayout") {
            throw new Error(`setSheetView: a worksheet has no view "${String(view)}"`);
        }
        await this.shell.setSheetView(view);
    }

    /**
     * Show `view` of the open schedule, as the View tab's Tasks, Task Usage,
     * Network Diagram, Calendar, Resources, Resource Usage and Resource Histogram do,
     * in the layout {@link setProjectLayout} left, from its top:
     *
     * - `"task"`, its tasks in a table beside their bars on a timescale, which
     *   each schedule opens in.
     * - `"taskUsage"`, its tasks, each with the resources assigned to it under it,
     *   in a table beside their hours of work by day, week, month, quarter or year,
     *   which add up from tasks to the groups and projects they are in.
     * - `"resource"`, its resources in a table.
     * - `"resourceUsage"`, its resources, each with the tasks it is assigned to
     *   under it, beside their hours in the same way. Red marks work past what the
     *   resource can do on some day, by its units and calendar, where the file says
     *   its units.
     * - `"resourceHistogram"`, its resources beside a chart of each one's hours, a
     *   bar for each day, week, month, quarter or year, its part past what the
     *   resource can do in red, and a line at what it can do.
     * - `"networkDiagram"`, its tasks, each in a box with its ID, duration, name and
     *   dates, joined by an arrow for each dependency and running left to right, the
     *   critical ones in red. A summary has a box only where a dependency joins it.
     * - `"calendar"`, its tasks, each a bar over the days it runs, or a diamond for a
     *   milestone, month by month, the critical ones in red. A summary has no bar.
     *
     * Each view has columns and collapsed rows of its own, but for the network
     * diagram and the calendar, which have neither, and a search finds what the
     * shown one's table, its boxes or its bars hold; they share their timescale's
     * zoom, their formats and print setup. {@link renderPage} draws the view shown,
     * while {@link print} and a PDF of {@link exportToBytes} take the one their
     * `view` names. Not an edit: nothing to undo, and no `"document:edited"`.
     * Resolves once the view has painted, or once it has
     * moved on without it: the other view chosen first or the document closed.
     * Rejects with no schedule open, or for a view there isn't.
     */
    async setProjectView(view: ProjectView): Promise<void> {
        if (projectViewOf(this.shell.getState()) === null) {
            throw new Error("setProjectView: the open document is not a schedule");
        }
        if (!isProjectView(view)) throw new Error(`setProjectView: a schedule has no view "${String(view)}"`);
        await this.shell.setProjectView(view);
    }

    /**
     * Lay the view the open schedule shows out as `layout` — its table, with the
     * Gantt or the hours of work beside it, or its network diagram or calendar, or the
     * sheets of paper it prints on,
     * as {@link setPrintSetup} has them — as the View tab's Normal and Page
     * Layout do. The sheets are the pages {@link pageCount} counts, {@link goToPage}
     * goes to and {@link renderPage} draws; the table is one. They sit in rows
     * and columns, as they cut the schedule, counted down and then across. They
     * show the columns, the formats, the baseline and the collapsed rows that
     * layout does; rows are selected and collapsed in `"normal"`. Each schedule
     * opens in `"normal"`, and a layout starts over from its top. Not an edit:
     * nothing to undo, and no `"document:edited"`. Resolves once the layout has
     * painted, or once the view has moved on without it: the other layout chosen
     * first or the document closed. Rejects with no schedule open, or for a layout
     * there isn't.
     */
    async setProjectLayout(layout: ProjectLayout): Promise<void> {
        if (projectLayoutOf(this.shell.getState()) === null) {
            throw new Error("setProjectLayout: the open document is not a schedule");
        }
        if (!isProjectLayout(layout)) {
            throw new Error(`setProjectLayout: a schedule has no layout "${String(layout)}"`);
        }
        await this.shell.setProjectLayout(layout);
    }

    /**
     * Play the open deck as a slide show, as the Present tab's From
     * Beginning and From Current Slide do: a slide at a time, each slide's
     * transition and animations playing, stepped on by a click or a key and
     * ended by Escape — or, with `noExit`, only as that option says — from
     * `options`' `slide`. A PDF plays alike, a page at a time. In place of a
     * show playing; nothing for a document that is neither.
     *
     * It plays as `options` says, and as the Present tab's Set Up
     * Presentation has it for the `fill` and `presenterView` `options`
     * leaves out. With `fill`
     * `"screen"`, as at first, it fills the screen — the one Display on
     * chose, where the screens are set up (Chrome's and Edge's) — and leaving
     * the full screen ends it; where the browser won't fill the screen, it
     * covers the browser window. With `"window"`, it covers the browser
     * window, over everything on the page, or the iframe the page is in; with
     * `"container"`, the viewer or the editor's own box. Either has a button
     * in its corner that fills the screen with it, and leaving that full
     * screen goes back to what it covered. With `presenterView`, off at
     * first, the presenter view — the slide, the next one, a deck's notes and
     * a timer — opens in a window of its own, on another screen where the
     * screens are set up. Its Swap Screens trades the places the show and the
     * presenter view stand in, each filling the screen or not as it did.
     *
     * The browser fills the screen, or opens that window, only in answer to a
     * user gesture, so call it from the host's own click handler; without
     * one, a show that would fill the screen covers the browser window. Where
     * the screens aren't set up, the presenter view's window takes the
     * gesture, and the show covers the browser window.
     * `"slideShow:changed"` fires as it starts and ends, and once it ends the
     * view shows the slide it was on.
     */
    startSlideShow(options?: SlideShowOptions): void;
    /** @deprecated Pass the slide as {@link SlideShowOptions}' `slide`: `startSlideShow({ slide })`. */
    startSlideShow(slide?: number): void;
    startSlideShow(options?: SlideShowOptions | number): void {
        const { slide, fill, presenterView, noExit } =
            typeof options === "number" ? { slide: options } : (options ?? {});
        this.shell.startSlideShow(slide ?? null, { fill, presenterView, noExit });
    }

    /** End the slide show playing, if one is, as Escape does. */
    endSlideShow(): void {
        this.shell.endSlideShow();
    }

    /** The open document's doc type — the engine's, `"portable"` and the
     *  rest, or an extension document's — or `null` with no document open. */
    get docType(): UDocType | (string & {}) | null {
        const state = this.shell.getState();
        return state.extensionDocument?.docType ?? state.docType;
    }

    /**
     * The format the open document came from — an engine document's file
     * format, what saving it back means, or the one an extension document's
     * viewer reports — or `null` with no document open, or for a package that
     * recorded none.
     */
    get sourceFormat(): FileFormat | (string & {}) | null {
        const state = this.shell.getState();
        return state.extensionDocument?.sourceFormat ?? state.sourceFormat;
    }

    /**
     * How many pages the open document has in the view that shows it: its total
     * where the engine knows it up front (a PDF, a presentation), else the
     * pages composed so far — not the document's total until composing
     * finishes, so it grows as pages compose ahead. After an edit it stays what
     * it was until the pages the edit moved compose again. `0` with no document
     * open, or for a doc type without pages. A Word document's Pageless view, a
     * worksheet's grid and a schedule's table are each one page, however many
     * they print on.
     */
    get pageCount(): number {
        return this.shell.getState().pageCount;
    }

    /** The current page's 0-based index, as {@link goToPage} takes it; `"currentPage:changed"` fires when it changes. */
    get currentPage(): number {
        return this.shell.getState().pageIndex;
    }

    /**
     * The number of the open presentation's first slide, from which the rest
     * count on: 1, unless the file starts from another ("Number slides from" in
     * PowerPoint). A slide's 0-based index, such as {@link currentPage}, plus
     * this is the number the slide and the interface show. In the Slide Master
     * view {@link currentPage} is a slide master's or a layout's, which has no
     * such number. `1` with any other document, or none, open.
     */
    get firstSlideNumber(): number {
        return this.shell.getState().firstSlideNumber;
    }

    /**
     * The pages at least partly on screen as of the last painted frame, in
     * page order, each with how much of its area shows; empty with none, or
     * no document open. It changes with every scroll and zoom, so read it
     * when you need it, on `"viewport:changed"` or a timer;
     * `"visiblePages:changed"` fires only when the pages themselves change.
     */
    get visiblePages(): readonly VisiblePage[] {
        return this.#visiblePages;
    }

    /**
     * How many sheets the open workbook has, hidden ones included, so that an
     * index counts the workbook's own sheets in order. `0` with no
     * document open, or one without sheets.
     */
    get sheetCount(): number {
        return sheetCountOf(this.shell.getState());
    }

    /**
     * The sheet shown: its 0-based index, as {@link goToSheet} takes it, or
     * `-1` with no document open, or one without sheets.
     * `"currentSheet:changed"` fires when it changes.
     */
    get currentSheet(): number {
        return currentSheetOf(this.shell.getState());
    }

    /**
     * The ranges selected on a workbook's cells as A1 text, each naming its
     * sheet (`"Calculations!B3:D7"`), as `"selection:changed"` last gave them;
     * empty outside a workbook's cells, and while objects are selected. One
     * range for now.
     */
    get selectedRanges(): readonly GridRangeAddress[] {
        return this.shell.selectedRanges();
    }

    /**
     * The active cell of a workbook's selection as A1 text, naming its sheet
     * (`"Calculations!B3"`), as `"selection:changed"` last gave it; `null`
     * outside a workbook's cells, and while objects are selected.
     */
    get activeCell(): GridCellAddress | null {
        return this.shell.activeCellAddress();
    }

    /**
     * The open workbook's sheets, in its own order — hidden ones too —
     * so that a sheet's index here is the one {@link goToSheet} takes and
     * {@link currentSheet} reports. Empty with no document open, or one
     * without sheets. The same array until it changes, when
     * `"sheets:changed"` fires.
     */
    get sheets(): readonly SheetInfo[] {
        return this.#sheetsOf(this.shell.getState());
    }

    /** The roster {@link sheets} last listed, and the list, kept while the roster is unchanged. */
    #sheetList: {
        names: readonly string[];
        visibility: readonly SheetState[];
        colors: readonly (string | null | undefined)[];
        chartsheets: readonly (boolean | undefined)[];
        sheets: readonly SheetInfo[];
    } | null = null;

    #sheetsOf(state: UIState): readonly SheetInfo[] {
        const count = sheetCountOf(state);
        if (count === 0) return NO_SHEETS;
        const {
            planeNames: names,
            planeVisibility: visibility,
            planeColors: colors,
            planeChartsheets: chartsheets,
        } = state;
        const kept = this.#sheetList;
        if (
            kept?.names === names &&
            kept.visibility === visibility &&
            kept.colors === colors &&
            kept.chartsheets === chartsheets
        ) {
            return kept.sheets;
        }
        const kindOf = (chartsheet: boolean | undefined) =>
            chartsheet === undefined ? undefined : chartsheet ? ("chartsheet" as const) : ("worksheet" as const);
        const sheets = Array.from({ length: count }, (_, i) => ({
            name: names[i] ?? "",
            visibility: visibility[i] ?? "visible",
            color: colors[i],
            kind: kindOf(chartsheets[i]),
        }));
        this.#sheetList = { names, visibility, colors, chartsheets, sheets };
        return sheets;
    }

    /** The color theme, as {@link setTheme} or the toolbar's theme button last set it. */
    get theme(): ThemeMode {
        return this.shell.getState().theme;
    }

    /** Whether the document UI fills the screen, by {@link setFullscreen} or the toolbar menu's Fullscreen button. */
    get isFullscreen(): boolean {
        return this.shell.getState().isFullscreen;
    }

    /** How the open document scrolls, as it opened or {@link setScrollMode} or the View tab last set it. */
    get scrollMode(): ScrollMode {
        return this.shell.getState().scrollMode;
    }

    /** How the pages group into spreads, as {@link setLayoutMode} or the View tab last set it. */
    get layoutMode(): LayoutMode {
        return this.shell.getState().layoutMode;
    }

    /** The turn every page is shown at, as {@link setPageRotation} or the View tab last set it. */
    get pageRotation(): 0 | 90 | 180 | 270 {
        return this.shell.getState().pageRotation;
    }

    /** The gaps between pages, as {@link setPageGap} last set them; `null` for the built-in gaps. */
    get pageGap(): PageGap | null {
        return this.shell.getState().pageGap;
    }

    /**
     * The fit the open document is shown by, as {@link setFit}, the zoom menu,
     * or an explicit zoom (`"none"`) last set it.
     */
    get fit(): Fit {
        return this.shell.getState().fit;
    }

    /** The zoom on screen, `1` being 100% — the fit's derived zoom while one is active. */
    get zoom(): number {
        return renderZoom(this.shell.getState());
    }

    /** The CSS px per inch the open document shows at: the `dpi` option or
     *  {@link setDpi}'s, else its doc type's default. */
    get dpi(): number {
        return viewDpi(this.shell.getState());
    }

    /** The open side panel, or `null` for none; `"panel:changed"` fires when it changes. */
    get activePanel(): PanelTab | null {
        return this.shell.getState().activePanel;
    }

    /** Whether the notes panel is open, not closed to its edge; `"notesPanel:changed"` fires when it changes. */
    get notesPanelOpen(): boolean {
        return this.shell.getState().notesOpen;
    }

    /** How a deck shows, as {@link setPresentationView} last set it; `"presentationView:changed"` fires when it changes. */
    get presentationView(): PresentationView {
        return this.shell.getState().presentationView;
    }

    /**
     * What a word document's tracked changes show: the display chosen by
     * {@link setRevisionDisplay}, the `revisionDisplay` option or the Review tab; with
     * none chosen, the one the open word document opened on; with no word document
     * open either, `null`. `"revisionDisplay:changed"` fires when it changes.
     */
    get revisionDisplay(): RevisionDisplay | null {
        return revisionDisplayOf(this.shell.getState());
    }

    /** @deprecated Renamed {@link revisionDisplay}. */
    get revisionView(): RevisionDisplay | null {
        return this.revisionDisplay;
    }

    /**
     * How a word document shows: the view chosen by {@link setWordprocessingView},
     * the `wordprocessingView` option or the View tab; with none chosen, the
     * view the open word document opened in; with no word document open either,
     * `"pages"`. `"wordprocessingView:changed"` fires when it changes.
     */
    get wordprocessingView(): WordprocessingView {
        return wordprocessingViewOf(this.shell.getState());
    }

    /**
     * How the sheet shown shows, as {@link setSheetView}, the View tab or its
     * file left it; `null` for a chartsheet, a sheet not loaded yet, or with no
     * workbook open. `"sheetView:changed"` fires when it changes.
     */
    get sheetView(): SheetView | null {
        return sheetViewOf(this.shell.getState());
    }

    /**
     * The view of the open schedule that shows, as {@link setProjectView} or
     * the View tab left it; `null` with no schedule open. `"projectView:changed"`
     * fires when it changes.
     */
    get projectView(): ProjectView | null {
        return projectViewOf(this.shell.getState());
    }

    /**
     * How the open schedule is laid out, as {@link setProjectLayout} or the View tab
     * left it; `null` with no schedule open. `"projectLayout:changed"` fires when
     * it changes.
     */
    get projectLayout(): ProjectLayout | null {
        return projectLayoutOf(this.shell.getState());
    }

    /** Whether a slide show plays, by {@link startSlideShow} or the Present tab; `"slideShow:changed"` fires when it starts or ends. */
    get isSlideShowPlaying(): boolean {
        return this.shell.getState().slideShowPlaying;
    }

    /** Where a followed link or outline item, or a chosen comment, lands, as {@link setNavigationScrollAlignment} last set it. */
    get navigationScrollAlignment(): ScrollAlignment {
        return this.shell.getState().navigationScrollAlignment;
    }

    /** Where a search match lands, as {@link setSearchScrollAlignment} last set it. */
    get searchScrollAlignment(): ScrollAlignment {
        return this.shell.getState().searchScrollAlignment;
    }

    /**
     * Dock the view-state controls (page nav + zoom) in the top
     * toolbar (`"top-toolbar"`), the bottom floating bar (`"floating"`), or
     * the bottom status bar (`"status-bar"`), for every document; `null`
     * restores each doc type's own — the status bar for a spreadsheet,
     * floating for the rest. The initial value is set at construction via
     * `viewControlsPlacement`.
     */
    setViewControlsPlacement(placement: ViewControlsPlacement | null): void {
        this.shell.setViewControlsPlacement(placement);
    }

    /**
     * Show the ribbon's tabs by name while they fit the toolbar and as glyphs
     * when not (`"auto"`, the default), always as glyphs with their names in the
     * tooltips (`"icon"`), or always by name (`"text"`). The initial value is set
     * at construction via `ribbonTabStyle`.
     */
    setRibbonTabStyle(style: RibbonTabStyle): void {
        this.shell.setRibbonTabStyle(style);
    }

    /**
     * Subscribe to an event (e.g. `"currentPage:changed"`). Returns an
     * unsubscribe function. See {@link UDocEvents} for events + payloads.
     */
    on<K extends keyof E>(event: K, handler: EventHandler<E, K>): () => void {
        let handlers = this.#eventHandlers.get(event);
        if (!handlers) {
            handlers = new Set();
            this.#eventHandlers.set(event, handlers);
        }
        handlers.add(handler as EventHandler<E, keyof E>);
        this.#watchAnnotationChanges();
        return () => this.off(event, handler);
    }

    /** Unsubscribe a handler previously registered with {@link on}. */
    off<K extends keyof E>(event: K, handler: EventHandler<E, K>): void {
        this.#eventHandlers.get(event)?.delete(handler as EventHandler<E, keyof E>);
        this.#watchAnnotationChanges();
    }

    /** Read the annotations after each change only while a host listens for what changed. */
    #watchAnnotationChanges(): void {
        const listening = (["annotation:inserted", "annotation:updated", "annotation:removed"] as const).some(
            (event) => (this.#eventHandlers.get(event)?.size ?? 0) > 0,
        );
        this.shell.pageAnnotations.watch(listening);
    }

    /**
     * Fire `"viewport:changed"` for a painted frame that shows the view
     * otherwise than the last one it fired for. Returns the unsubscribe.
     */
    #watchViewport(): () => void {
        let last: Viewport | null = null;
        return this.shell.onPageViews((frame) => {
            // A frame painted for a viewport since moved on from is stale.
            if (!frame.fresh || this.shell.getState().status !== "ready") return;
            const next = viewportOf(frame, viewDpi(this.shell.getState()));
            if (last !== null && sameViewport(last, next)) return;
            last = next;
            this.#emit("viewport:changed", next);
        });
    }

    /**
     * Fire `"visiblePages:changed"` for a painted frame that shows other pages
     * than the last one it fired for, and with none once the document leaves
     * the screen. Returns the unsubscribe.
     */
    #watchVisiblePages(): () => void {
        const pagesOf = (visible: readonly VisiblePage[]): number[] => visible.map((shown) => shown.page);
        const report = (visible: readonly VisiblePage[]): void => {
            const previous = this.#visiblePages;
            this.#visiblePages = visible;
            if (samePages(previous, visible)) return;
            this.#emit("visiblePages:changed", { pages: pagesOf(visible), previousPages: pagesOf(previous) });
        };
        const offFrames = this.shell.onPageViews((frame) => {
            // A frame painted for a viewport since moved on from is stale.
            const state = this.shell.getState();
            if (!frame.fresh || state.status !== "ready") return;
            report(visiblePagesOf(frame, state));
        });
        const offStatus = subscribeSelector(
            this.shell.store,
            (s) => s.status === "ready",
            (ready) => {
                if (!ready) report(NO_VISIBLE_PAGES);
            },
        );
        return () => {
            offFrames();
            offStatus();
        };
    }

    /** Fire one of the common events — the bridge above. */
    #emit<K extends keyof UDocEvents>(event: K, payload: UDocEvents[K]): void {
        this.emit(event, payload as E[K]);
    }

    /** Fire `event` to its handlers — a package's own events too. */
    protected emit<K extends keyof E>(event: K, payload: E[K]): void {
        const handlers = this.#eventHandlers.get(event);
        if (!handlers) return;
        for (const handler of handlers) {
            try {
                handler(payload);
            } catch (error) {
                console.error(`Error in "${String(event)}" handler:`, error);
            }
        }
    }

    /** Close the current document. */
    close(): void {
        this.shell.close();
    }

    /** Tear down components, listeners, and the render worker. A call still in flight rejects. */
    destroy(): void {
        for (const unsub of this.#unsubscribes) unsub();
        this.#unsubscribes.length = 0;
        this.#eventHandlers.clear();
        this.shell.destroy();
    }
}
