// Public API shared by the docMentis packages built on this one: the class
// each package's own extends, and the types its calls take and return.
import type { RevisionDisplay, RevisionDisplayMode } from "@docmentis/udoc-wasm";

export { UDocBase } from "./base.js";
export type {
    DownloadOptions,
    EventHandler,
    ExportPageOptions,
    OpenOptions,
    RenderPageOptions,
    SaveImpactOptions,
    SaveOptions,
    SavePackageOptions,
    SheetInfo,
    SlideShowOptions,
    UDocEvents,
    UDocOptions,
} from "./base.js";
export type {
    ExtensionDocument,
    ExtensionDocumentHost,
    ExtensionDocumentViewer,
    ExtensionDocumentOpenRequest,
} from "./app/extension-documents.js";
// The web page document, which a host registers with its own rule.
export { webpageDocument } from "./app/webpage-document.js";
export type { WebpageDocumentOptions } from "./app/webpage-document.js";
// A PDF's annotations, as the page-annotation calls and events hand them to a
// host and take them back (generated from the Rust serde), and the partial one
// `patchPageAnnotation` merges in.
export type { Annotation, AnnotationId, AnnotationKind } from "@docmentis/udoc-wasm";
export type { AnnotationPatch } from "./app/annotation-patch.js";
export type { LocalCollaborationServiceOptions } from "./worker/LocalCollaborationService.js";
export type {
    ExportOptions,
    PrintOptions,
    PrintPaper,
    PrintQuality,
    PrintSetup,
    PrintTimescale,
    PrintView,
} from "./app/print.js";
export type { RemoteCheckpointResponse } from "./app/remote.js";
export type {
    ExtensionPanelTab,
    LeftPanelTab,
    PanelTab,
    PresentationView,
    ProjectLayout,
    RightPanelTab,
    SheetView,
    SlideShowFill,
    ThemeMode,
    WordprocessingView,
} from "./app/state.js";
// The chrome's words: `Messages` keys the `translations` option.
export type { Messages } from "./app/i18n/index.js";
// The error every failure is reported as.
export { UDocError } from "@docmentis/udoc-wasm/error";
export type { UDocErrorCode, UDocErrorDetail } from "@docmentis/udoc-wasm/error";
// A tool's own failure, which `callTool` rejects with.
export { ToolError } from "@docmentis/udoc-tools/error";
// What a tool returned, as content for a model: its text, its pictures, and
// the document's text it read, as sources a model cites and a host finds again.
export { parseSource, textRangeOf, toolContent } from "@docmentis/udoc-tools/content";
export type { TextSource, ToolContent, ToolContentOptions, ToolImage, ToolSource } from "@docmentis/udoc-tools/content";
// What a model is to know with the tools, and the guides to doing a task well
// with them, for a host to give it.
export { agentBriefing } from "@docmentis/udoc-tools/briefing";
export type { BriefingOptions } from "@docmentis/udoc-tools/briefing";
export { listGuides, readGuide } from "@docmentis/udoc-tools/guide";
export type { Guide } from "@docmentis/udoc-tools/guide";
export type { WasmLocateOptions } from "./worker/wasm-loader.js";

// The view's geometry, as the calls and overlay sources take and give it.
// `PageView` is viewport (CSS px) space — the unit overlay sources consume;
// `PageRect` a page's own space, in points, as an annotation's rect is.
export type {
    Fit,
    FitMode,
    LayoutMode,
    PageGap,
    PageRect,
    PageView,
    Rect,
    ScrollAlignment,
    ScrollMode,
    VisiblePage,
} from "./geometry.js";

// A document in and out (generated from the Rust serde): the doc type it opened
// as, the file format it opens from and saves to, and the strategy it saves by —
// `UDocBase.open`, `saveToBytes`, and `docType` / `sourceFormat` — and the
// formats it and its pages export to, `exportToBytes` and `exportPageToBytes`.
export type {
    ExportFormat,
    FileFormat,
    PageExportFormat,
    SaveImpact,
    SaveSignature,
    SaveStrategy,
    UDocType,
} from "@docmentis/udoc-wasm";

// What a word document's tracked changes show (generated from the Rust serde):
// `UDocBase.revisionDisplay` and `setRevisionDisplay`.
export type { RevisionBalloons, RevisionDisplay, RevisionDisplayMode } from "@docmentis/udoc-wasm";
/** @deprecated Renamed `RevisionDisplay`. */
export type RevisionView = RevisionDisplay;
/** @deprecated Renamed `RevisionDisplayMode`. */
export type RevisionViewMode = RevisionDisplayMode;

// A view of a schedule (generated from the Rust serde): `UDocBase.projectView`
// and `setProjectView`.
export type { ProjectView } from "@docmentis/udoc-wasm";

// A watermark, for `UDocBase.setWatermarks` (generated from the Rust serde).
export type {
    Watermark,
    WatermarkAnchor,
    WatermarkContent,
    WatermarkImage,
    WatermarkPlacement,
    WatermarkShape,
    WatermarkTarget,
    WatermarkText,
} from "@docmentis/udoc-wasm";

// A PDF destination, for `UDocBase.goToDestination` (generated from the Rust
// serde): a page and the view it lands by, a name the document resolves, or a
// structure element, such as a heading.
export type { Destination, DestinationView, StructureDestination } from "@docmentis/udoc-wasm";

// Fonts (generated from the Rust serde): a font `UDocBase.registerFonts`
// fetches by URL, the family and face it serves, and a Google font family the
// `googleFontFamilies` option offers.
export type { FontDescriptor, GoogleFontFamily, UrlFont } from "@docmentis/udoc-wasm";

// Search (generated from the Rust serde): `UDocBase.search`'s options and
// scope, and what it finds — each match with its page, its highlight quads and
// the words around it.
export type {
    SearchMatch,
    SearchMatchLocation,
    SearchOptions,
    SearchQuad,
    UDocSearchScope,
} from "@docmentis/udoc-wasm";

// A selection, tagged by doc type (generated from the Rust serde):
// `UDocBase.setSelection` takes one, `selection` and `searchMatchSelection`
// give one.
export type { UDocSelection } from "@docmentis/udoc-wasm";

// A1 text naming a workbook's cells (generated from the Rust serde): what
// `UDocBase.selectCells` takes, and `selectedRanges`, `activeCell` and
// `"selection:changed"` give.
export type { GridCellAddress, GridRangeAddress } from "@docmentis/udoc-wasm";

// A workbook cell's content as plain values (generated from the Rust serde):
// what `UDocBase.getCellContent` reads.
export type { GridCellContentPlain, GridCellValuePlain } from "@docmentis/udoc-wasm";

// Command write contract (generated from the Rust serde). `UDocCommand` is the
// doc-type-tagged argument to `UDocBase.execute` — the generic write seam a
// host crafts from the declared type — and `UDocOutcome` what it resolves
// with, what the command did. The inner enums (`PortableCommand`,
// `PresentationCommand`, `ShapeCommand`) and the `Affine` field are re-exported
// for hosts that build commands directly.
export type {
    UDocCommand,
    UDocOutcome,
    PortableCommand,
    PresentationCommand,
    ShapeCommand,
    Affine,
} from "@docmentis/udoc-wasm";

// HTML overlay layer — page-anchored DOM chrome over the Rust-painted canvas.
// A registry: `UDocBase.setOverlay(id, source)` renders any number of
// overlays at once; the built-in ones register under `udoc:` ids through the
// same surface, so hosts can remove or replace them. Build a custom
// `OverlaySource` mapping each frame's `PageView`s + scale to elements.
export type { OverlayFrame, OverlayItem, OverlayOptions, OverlaySource } from "./app/components/OverlayManager.js";

// Where the view controls dock — `UDocBase.setViewControlsPlacement`.
export type { ViewControlsPlacement } from "./app/state.js";

// How the ribbon's tabs show — `UDocBase.setRibbonTabStyle`.
export type { RibbonTabStyle } from "./app/state.js";
