// The requests edit mode sends its render worker beyond the engine's own —
// answered by the handlers in handlers.ts, sent by `EditClient`.
import type {
    Animation,
    AnimationCommand,
    AnimationId,
    MathContent,
    MathLatexProblem,
    PaintEffectList,
    PaintFill,
    PaintLine,
    PaintScene3d,
    PaintShape3d,
    Path,
    Point,
    SearchMatchLocation,
    ShapeNode,
    ShapeNodeId,
    UDocFragment,
    UDocOutcome,
} from "@docmentis/udoc-wasm";
import type { DocumentLayout } from "@docmentis/udoc-ui/internal";

/**
 * Set whether content overflowing the page bounds is drawn. When on, an object
 * that runs off the page stays visible within the spread (the viewport in paged
 * view, or the page plus half the inter-page gap in continuous); when off it is
 * clipped to the page. Sticky like the view mode — re-applied to every
 * subsequently opened document. Latest-wins, fire-and-forget.
 */
export interface SetOverflowVisibleRequest {
    type: "setOverflowVisible";
    visible: boolean;
}

/**
 * Toggle empty-placeholder authoring chrome — the dashed frame and "Click to
 * add …" prompt an empty presentation placeholder shows while being edited. On
 * in edit mode, off in a reading view (an empty placeholder then renders blank).
 * Sticky like the backdrop: re-applied to every subsequently opened document.
 * A no-op for doc types without placeholders. Latest-wins, fire-and-forget.
 */
export interface SetPlaceholderPromptsRequest {
    type: "setPlaceholderPrompts";
    on: boolean;
}

/**
 * Record the open word document's edits as tracked changes, or stop — review
 * mode's. Not an edit, and the open document's alone: each document opens with
 * it off, so it is sent again for each. A no-op for any other doc type.
 * Latest-wins, fire-and-forget.
 */
export interface SetTrackRevisionsRequest {
    type: "setTrackRevisions";
    on: boolean;
}

/**
 * Read the current slide's resolved theme color palette — the mapped scheme
 * slots the color picker shows as "Theme Colors" — a pure read. Replies with a
 * `ThemePalette`, or `null` for a doc type
 * without a theme (only presentations carry one). Re-pulled on open and
 * whenever the viewed slide changes, since a multi-master deck re-themes per
 * slide.
 */
export interface ThemePaletteRequest {
    type: "themePalette";
}

/**
 * Read every font family available to the open document, sorted by name, with
 * its `sourceType` and **without** its faces — the picker's list. Replies with a
 * `FontFamilySummary[]`; empty when no document is open or the doc type has no
 * text font registry (PDF composes its own embedded font programs; an image has
 * no text).
 *
 * A picker draws a row per family and needs two things: what to call it, and
 * which vendor it comes from — `Local` / `Url` / `Google` the browser can load
 * into its own text stack, and the rest go through
 * {@link RenderFontPreviewRequest}. {@link FontFamiliesRequest} is the same list
 * carrying the faces too, for a picker that greys out bold and italic per
 * family; at ~1800 families those are three quarters of the payload. Stable
 * across the session, so pull this once on open and cache it.
 */
export interface FontFamilySummariesRequest {
    type: "fontFamilySummaries";
}

/**
 * Read the open word document's paragraph styles, in its style gallery's
 * order — the default first, then by Word's priority — each flagged
 * `inGallery` where the gallery offers it. Replies with a
 * `ParagraphStyleSummary[]`; empty when no document is open, for any other doc
 * type, and for a document with no styles (a text file). Every style is
 * listed, so the picker can name the one a paragraph is in even where its menu
 * leaves that one out. Fixed for the document, so pull it once on open.
 */
export interface ParagraphStyleSummariesRequest {
    type: "paragraphStyleSummaries";
}

/**
 * Read the families that are **loaded** — parsed and in hand this moment — a
 * subset of {@link FontFamilySummariesRequest}'s answer, in the same order. Replies
 * with a `string[]`.
 *
 * The set the document has actually used: fonts materialize lazily, so a family
 * arrives here when something resolves to it, whether it was bundled all along
 * or just finished downloading. Unlike the full list this is **not** stable — it
 * grows as the document composes and as fonts are picked — so pull it whenever
 * the picker is about to be shown rather than caching it on open. It orders the
 * list and gates nothing.
 */
export interface LoadedFontFamilyNamesRequest {
    type: "loadedFontFamilyNames";
}

/**
 * Read every font family available to the open document, sorted by name, each
 * with its faces and its **default source type** — the picker's list when it
 * needs more than the names. Replies with a `FontFamily[]`; empty when no
 * document is open or the doc type has no text font registry.
 *
 * `sourceType` is what a picker showing specimens reads: `Local` / `Url` /
 * `Google` are families the browser can load into its own text stack, and
 * `Embedded` / `OfficeCompatible` / `AdobeStandard` have no bytes outside wasm
 * and go through {@link RenderFontPreviewRequest}. Stable across the session,
 * so pull it once on open and cache it.
 */
export interface FontFamiliesRequest {
    type: "fontFamilies";
}

/**
 * Draw one family's name in its own face, as a PNG **alpha mask** — the picker
 * row for a family the browser can't load itself. Replies with the PNG bytes
 * plus the CSS box to draw them in, or `null` when nothing shaped.
 *
 * The color is flat black and carries nothing; only the coverage matters. The
 * host points a CSS `mask-image` at it over `currentColor`, so the specimen
 * takes the theme's text color and a light/dark switch needs no redraw. The PNG
 * is rendered at the device pixel ratio behind the returned box.
 */
export interface RenderFontPreviewRequest {
    type: "renderFontPreview";
    family: string;
    bold: boolean;
    italic: boolean;
    /** What to draw — usually the family's own name. */
    text: string;
    /** The em, in CSS px. */
    size: number;
}

/** {@link RenderFontPreviewRequest}'s answer, and an equation's in an
 *  {@link EquationReading}: a PNG mask and its CSS box. */
export interface PreviewImage {
    /** PNG bytes whose alpha channel is the glyph coverage — transferred, like
     *  a thumbnail's pixels, rather than copied. */
    png: ArrayBuffer;
    /** The width to give the element, in CSS px. */
    width: number;
    /** The height to give the element, in CSS px. */
    height: number;
    /**
     * The transparent bleed baked into every side, in CSS px.
     *
     * The box is grown all round to hold ink that overhangs the advances (an
     * italic's ascender, a script face's tail), so the raster's left edge sits
     * one of these left of where the pen started. Offset the element by
     * `-bleed` to line the specimen up with ordinary text at the same em.
     */
    bleed: number;
}

/**
 * Read `latex` as an equation and draw it at `size` CSS px to the em — what the
 * Equation dialog shows as its source is typed. A pure read. Replies with an
 * {@link EquationReading}.
 */
export interface ReadEquationRequest {
    type: "readEquation";
    latex: string;
    size: number;
}

/** What {@link ReadEquationRequest} read: the equation, as an `insertMath` edit
 *  takes it, and its picture, `null` where it draws nothing — or what is wrong
 *  with the source, and where in it as a codepoint offset. */
export type EquationReading =
    | { content: MathContent; image: PreviewImage | null }
    | { problem: MathLatexProblem; at: number };

/**
 * Read the LaTeX of the equation selected, where the selection is one and may be
 * replaced by another — what a double-click opens the Equation dialog with. A
 * pure read of the selection as the requests before it left it. Replies with the
 * LaTeX, or `null` for any other selection.
 */
export interface SelectedEquationRequest {
    type: "selectedEquation";
}

/**
 * Read the id of the deck's slide at `index` (0-based, in slide order) — what
 * a shape inserted onto it names its slide by. A pure read. Replies with the
 * id, or `null` past the last slide or with no presentation open.
 */
export interface SlideIdRequest {
    type: "slideId";
    index: number;
}

/**
 * Read the background of the deck's slide at `index` (0-based) — its own, else
 * its layout's or master's — which the Format panel shows. A pure read.
 * Replies with a {@link ShownFill}, or `null` past the last slide, with no
 * presentation open, or where nothing gives the slide a background.
 */
export interface SlideBackgroundRequest {
    type: "slideBackground";
    index: number;
}

/**
 * Read the transition a slide show arrives at the deck's slide at `index`
 * (0-based) by — its own, else its layout's or master's — which the Animation
 * tab's controls show. A pure read. Replies with a `Transition`, its duration
 * always said, or `null` past the last slide, with no presentation open, or
 * where nothing gives the slide a transition.
 */
export interface SlideTransitionRequest {
    type: "slideTransition";
    index: number;
}

/**
 * Read whether the deck's slide show starts again after its last slide, which
 * Set Up Presentation asks. A pure read. Replies with a `SlideShowLoop`, or
 * `null` with no presentation open.
 */
export interface SlideShowLoopRequest {
    type: "slideShowLoop";
}

/** What is selected of the deck's slide `slide`: some of its shapes, or some of the
 *  animations it plays, by id. */
export interface SlideSelection {
    slide: string;
    shapes: string[];
    animations: AnimationId[];
}

/**
 * Read the animations of a slide, and what of the shapes `selected` can be
 * animated — what the Animation tab and the Animation Panel show. The slide is
 * that of what is selected, while it is one of those in view (`visible`,
 * 0-based), else the one at `index`. A pure read. Replies with a
 * {@link ShownAnimations}, or `null` past the last slide or with no
 * presentation open.
 */
export interface SlideAnimationsRequest {
    type: "slideAnimations";
    index: number;
    visible: number[];
    selected: SlideSelection | null;
}

/** A slide's animations, as the Animation tab and the Animation Panel show them. */
export interface ShownAnimations {
    /** The slide, and its place in the deck, 0-based. */
    slide: string;
    index: number;
    list: Animation[];
    /** Whether they are edited one by one, or only deleted all together. */
    editable: boolean;
    /** The animations selected, which the controls act on alone. Empty with
     *  shapes selected, whose animations they then all act on. */
    picked: AnimationId[];
    /** The shapes selected on it, or those the animations selected play on, a
     *  shape in a group standing for its outermost one, as its animations do. */
    selected: string[];
    /** The presets none of `selected` can play, each as `class.key`: those of a
     *  text, a fill or a line it doesn't have. */
    unplayable: string[];
    /** The presets that recolor a shape's fill or its line, each as `class.key`,
     *  which a paragraph of its text can't play. */
    recoloring: string[];
    /** The corners of the box of each shape animated or selected, round from its
     *  own top left, in the page's points, by the shape's id: none for one that
     *  isn't laid out, as a hidden one isn't. */
    outlines: Record<string, Point[]>;
    /** What the color each brings shows as, `#rrggbb`, by the animation's id: none
     *  for one that brings none. */
    colors: Record<AnimationId, string>;
    /** What the color each dims its shape to shows as, likewise. */
    dims: Record<AnimationId, string>;
    /** The shapes whose click can play some: those standing on the slide itself,
     *  from the back. */
    clickable: string[];
    /** What each of those says, and each other shape an animation is of, by id. */
    shapes: Record<string, ShapeLabel>;
    /** What the paragraphs of a shape's text say, each in its place, by the
     *  shape's id, where some of them play an animation of their own. */
    paragraphs: Record<string, ParagraphLabel[]>;
}

/**
 * Run `commands` on the animations of the slide `slide`, in turn, all in one undo
 * step. With a `path`, the animations they leave playing what they said go along
 * it, in the same step. A committing edit, so it replies with what each did and the document's
 * layout, schedules a repaint, and re-posts the selection. One the engine refuses
 * ends it, those before it standing.
 */
export interface EditAnimationsRequest {
    type: "editAnimations";
    slide: string;
    commands: AnimationCommand[];
    path: Path | null;
}

/** {@link EditAnimationsRequest}'s answer. */
export interface EditedAnimations {
    outcomes: UDocOutcome[];
    layout: DocumentLayout;
}

/** What tells a shape from the others of its slide: the start of its text, or of
 *  the first text in a group, on a line; its name; and its kind. The first two can
 *  be empty. */
export interface ShapeLabel {
    text: string;
    name: string;
    kind: ShapeNodeKind;
}

/** Which kind of node of a shape tree a shape is. */
export type ShapeNodeKind = "shape" | "group" | "picture" | "connector" | "graphicFrame";

/** The start of a paragraph, on a line, and the middle of where its first line
 *  starts, in the page's points: null for one that isn't laid out. */
export interface ParagraphLabel {
    text: string;
    at: Point | null;
}

/**
 * Resolve the colors of `fill` as the page at `index` (0-based) paints them:
 * the Format panel's read of a fill the main thread holds, a table's cells'.
 * A pure read, replying with a {@link ShownFill}.
 */
export interface ShownFillRequest {
    type: "shownFill";
    fill: PaintFill;
    index: number;
}

/**
 * Read what each of the shapes selected is drawn with, its colors as the page at
 * `index` (0-based) paints them, where the selection's properties say only that
 * they differ. A pure read, replying with a {@link SelectedShape} each, in the
 * selection's order.
 */
export interface SelectedShapesRequest {
    type: "selectedShapes";
    index: number;
}

/** One of the shapes selected, with what it is drawn with, its style's included:
 *  each part absent where it has none to change, as a group has no fill. */
export interface SelectedShape {
    id: ShapeNodeId;
    fill?: ShownFill;
    line?: ShownLine;
    effects?: Shown<PaintEffectList, "shadow" | "glow">;
    threeD?: Shown<ThreeD, "depth" | "contour">;
}

/** What one of the shapes selected is given: a part left out stays as it is. */
export interface ShapeEdit {
    id: ShapeNodeId;
    fill?: PaintFill;
    line?: PaintLine;
    effects?: PaintEffectList;
    threeD?: ThreeD;
}

/**
 * Give each of the shapes selected its own of `edits`, passing over one no
 * longer selected. A committing edit, one undo step, replying with the
 * document's layout.
 */
export interface EditShapesRequest {
    type: "editShapes";
    edits: ShapeEdit[];
}

/** Undo the edits from here on as one step, or, not `open`, end that step.
 *  Fire-and-forget. */
export interface UndoGroupRequest {
    type: "undoGroup";
    open: boolean;
}

/**
 * Read the fill of the cell at `address` (A1) on the sheet of plane `plane`,
 * as it draws, its colors resolved: what the Format panel shows. A pure read,
 * replying with a `ResolvedGridFill`, or `null` with no workbook open or the
 * grid not laid out.
 */
export interface CellFillRequest {
    type: "cellFill";
    plane: number;
    address: string;
}

/** A fill as the Format panel shows it: a slide's background, say. */
export interface ShownFill {
    fill: PaintFill;
    /** The `#rrggbb` each color of `fill` paints as where it is: a solid fill's
     *  one, a gradient's stops' in order, a pattern's foreground then background,
     *  a theme's color resolved — `null` where it can't be. */
    colors: (string | null)[];
}

/** A shape's line, with the `#rrggbb` its fill's colors paint as, as {@link ShownFill}'s. */
export interface ShownLine {
    line: PaintLine | null;
    colors: (string | null)[];
}

/** What a shape has, its effects or its 3-D, with the `#rrggbb` the colors `Of` it
 *  paint as, by name: `null` for one it hasn't. */
export interface Shown<T, Of extends string> {
    value: T;
    hexes: Record<Of, string | null>;
}

/** A shape's 3-D: the scene it is seen in, and its own depth and surface. */
export interface ThreeD {
    scene3d: PaintScene3d;
    shape3d: PaintShape3d;
}

/**
 * Paste a {@link import("@docmentis/udoc-wasm").UDocFragment} the host
 * read back off the system clipboard — the fragment's objects are re-inserted with
 * fresh ids onto the selection's page (else the current page) and become the
 * selection. A committing edit (one undo step), so it replies with the document's
 * layout like udoc-ui's `ExecuteRequest`, schedules a repaint, and re-posts the
 * selection in a `SelectionReport`.
 */
export interface PasteRequest {
    type: "paste";
    fragment: UDocFragment;
}

/**
 * Stage the image file `bytes` for the next edit to show: an `execute` or
 * `executeOnSelection` that names the id it replies with brings the image in,
 * in its undo step. `contentType` is the file's MIME type (`image/png`, …); an
 * empty one is read from the bytes' own signature. The image is an opaque part
 * (docs/design/core-editor-opaque-part.md): its bytes never enter the CRDT.
 * Nothing changes yet. Replies with the image's id and its own size in points,
 * a deck's or a PDF's.
 */
export interface StageImageRequest {
    type: "stageImage";
    bytes: ArrayBuffer;
    contentType: string;
}

/**
 * Read the box the PDF's page at `index` (0-based) shows — its crop box, else
 * its media box — in the page's own points, which its objects are placed in. A
 * pure read, replying with the box, or `null` past the last page or with no PDF
 * open.
 */
export interface PageBoxRequest {
    type: "pageBox";
    index: number;
}

/**
 * Type `text` over the text each of `locations` names — search matches'
 * locations, in document order — the last first, so the ones before it stay
 * where the search found them: each selected and typed over as the keyboard
 * types over a selection, in its first character's format, an empty `text`
 * deleting it. One undo step for them all. A location the document no longer
 * holds, or whose text the engine won't edit, is passed over. A committing
 * edit, so it replies with how many it typed over and the document's layout,
 * schedules a repaint, and re-posts the selection — a caret after the first
 * replacement.
 */
export interface ReplaceMatchesRequest {
    type: "replaceMatches";
    locations: SearchMatchLocation[];
    text: string;
}

/** {@link ReplaceMatchesRequest}'s answer. */
export interface ReplacedMatches {
    /** How many of the locations were typed over. */
    replaced: number;
    layout: DocumentLayout;
}

/**
 * Where geometry handle `index` of the selection's `handles` would land if it
 * were dragged to `(x, y)` — a point in that handle's **own local space**
 * (document points, the space the streamed handle's `point` is in), not CSS px.
 *
 * A handle doesn't follow the pointer: it travels the track its geometry
 * describes (a corner radius along one edge, a callout's tail on an arc) and
 * stops at the ends of its range. Only the engine can say where it lands, so the
 * host asks rather than drawing the grip under the raw cursor. A pure read —
 * nothing is written until the drag commits — called **latest-wins** on pointer
 * move, one in flight. Replies with the whole `SelectionHandle`, so the
 * caller substitutes it for the streamed one and draws it through the same
 * projection; `null` when the selection offers no such handle.
 */
export interface SelectionHandlePreviewRequest {
    type: "selectionHandlePreview";
    /** Whether the handle is the shape's text warp's, as its streamed
     *  `textWarp` says, rather than its outline's. */
    textWarp: boolean;
    index: number;
    x: number;
    y: number;
}

/**
 * Where the drawing selected in a word document would land if it were dragged
 * from `from` to `to` — points on page `page` (0-based), in page points — as the
 * `moveDrawing` selection edit would move it. A pure read, called
 * **latest-wins** on pointer move, one in flight. Replies with a `SelectionBox`
 * on its page: the caret it lands at for a drawing in the line, the anchor it
 * takes for a floating one; `null` where the selection picks no drawing whole in
 * a section's body, or nothing there takes it.
 */
export interface MoveDrawingPreviewRequest {
    type: "moveDrawingPreview";
    page: number;
    from: { x: number; y: number };
    to: { x: number; y: number };
}

/**
 * Where the anchor of the floating drawing selected in a word document would
 * stand if it were dropped at `to` — a point on page `page` (0-based), in page
 * points — as the `moveDrawingAnchor` selection edit would put it: beside the
 * paragraph nearest the point. A pure read, called **latest-wins** on pointer
 * move, one in flight. Replies with the anchor's `SelectionBox` on its page;
 * `null` where the selection is not one floating drawing picked whole in a
 * section's body, its anchor is locked, or the point lands on no paragraph.
 */
export interface MoveDrawingAnchorPreviewRequest {
    type: "moveDrawingAnchorPreview";
    page: number;
    to: { x: number; y: number };
}

/**
 * What `node` would paint on page `page` (0-based), read without placing it — the
 * read behind a shape being dragged out, called **latest-wins** on pointer move,
 * one in flight. Replies with the whole `ShapePreview`; `null` for a doc type
 * whose pages take no shape nodes, or a page that isn't there.
 */
export interface ShapePreviewRequest {
    type: "shapePreview";
    page: number;
    node: ShapeNode;
}

/** A request edit mode's worker answers beyond the engine's own. */
export type EditRequest =
    | SetOverflowVisibleRequest
    | SetPlaceholderPromptsRequest
    | SetTrackRevisionsRequest
    | ThemePaletteRequest
    | FontFamilySummariesRequest
    | ParagraphStyleSummariesRequest
    | LoadedFontFamilyNamesRequest
    | FontFamiliesRequest
    | RenderFontPreviewRequest
    | ReadEquationRequest
    | SelectedEquationRequest
    | SlideIdRequest
    | SlideBackgroundRequest
    | SlideTransitionRequest
    | SlideShowLoopRequest
    | SlideAnimationsRequest
    | EditAnimationsRequest
    | ShownFillRequest
    | SelectedShapesRequest
    | EditShapesRequest
    | UndoGroupRequest
    | CellFillRequest
    | PasteRequest
    | StageImageRequest
    | PageBoxRequest
    | ReplaceMatchesRequest
    | SelectionHandlePreviewRequest
    | ShapePreviewRequest
    | MoveDrawingPreviewRequest
    | MoveDrawingAnchorPreviewRequest;
