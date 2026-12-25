// Edit mode's own state, kept in the shell's store as `UIState.extension`, so it
// changes and is read as the rest of the state is.
import type {
    AnimationId,
    FontFamilySummary,
    PaintLine,
    ParagraphStyleSummary,
    TextNoteId,
    TextNoteKind,
    Transition,
    UDocSelection,
    UDocSelectionProperties,
} from "@docmentis/udoc-wasm";
import { EMPTY_SELECTION_PAINT, EMPTY_SELECTION_TEXT_FORMAT } from "@docmentis/udoc-ui/internal";
import type {
    Action,
    CommandContext,
    SelectionPaint,
    SelectionTextFormat,
    Store,
    ThemePalette,
    UIState,
} from "@docmentis/udoc-ui/internal";
import type { CropAspect } from "./crop-box.js";
import { ALL_MODES } from "./mode.js";
import type { EditorMode } from "./mode.js";
import { EMPTY_SELECTION_RULER } from "./ruler-edits.js";
import type { SelectionRuler } from "./ruler-edits.js";
import type { ShownAnimations } from "./worker/protocol.js";

export interface EditState {
    /**
     * Whether the page ruler is shown (paged doc types — PDF / DOCX / PPTX). A
     * user preference the host and the View tab's Ruler toggle; the ruler is additionally suppressed in
     * `view` mode (a reading pose needs no measurement chrome). A spreadsheet's
     * row/column headers are essential and never gated by this.
     */
    showRuler: boolean;

    /**
     * The current slide's resolved theme color palette (the picker's "Theme
     * Colors"), or null with no document open or for doc types without a theme
     * (only presentations carry one). Pulled on open and on slide change; the
     * color dropdowns map it to swatches for the picker.
     */
    themePalette: ThemePalette | null;

    /**
     * Every available font family, sorted by name — the Text tab's font picker
     * list. Each carries its name and its `sourceType`, which is what a picker
     * showing specimens needs: the browser can draw a `Local` / `Url` /
     * `Google` family in its own face, and the rest have no bytes outside wasm.
     * Not the faces — nothing here reads them, and at ~1800 families they are
     * three quarters of what would cross.
     *
     * Stable across the session (only opening a document changes it), so it's
     * pulled **once** on open and cached. Empty with no document open or for a
     * doc type with no text font registry (PDF/image).
     */
    fontFamilies: readonly FontFamilySummary[];

    /**
     * The subset of {@link fontFamilies} that is loaded — parsed and in hand —
     * which the picker lists first, above a divider.
     *
     * Re-pulled whenever the picker opens rather than cached with the full list:
     * fonts materialize lazily, so this grows through the session as the
     * document composes and as fonts are picked, while the full list stays put.
     */
    loadedFontFamilyNames: readonly string[];

    /**
     * The open word document's paragraph styles, in its style gallery's order
     * — the style picker's list, its menu the `inGallery` ones. Fixed for the
     * document, so pulled once on open. Empty with no document open, for any
     * other doc type, and for a document with no styles.
     */
    paragraphStyles: readonly ParagraphStyleSummary[];

    /**
     * The current selection's resolved character format (font / bold / italic)
     * — the Text tab mirrors it. Pushed from the worker's selection reports,
     * projected from the engine's selection properties; never derived here.
     * `EMPTY_SELECTION_TEXT_FORMAT` with no document open, a non-text
     * selection, or none.
     */
    selectionText: SelectionTextFormat;

    /**
     * The current selection's resolved color per channel (fill / stroke / text)
     * — the Fill / Line / Text Color dropdowns swatch it. Pushed from the
     * worker's selection reports, projected from the engine's selection
     * properties; never derived here. `EMPTY_SELECTION_PAINT` with no document
     * open, a channel the doc type doesn't surface, or none.
     */
    selectionPaint: SelectionPaint;

    /**
     * What a drop on the ruler's tab stops and margins moves from — the
     * selection's resolved tab stops, and its shape's text insets. Pushed from
     * the worker's selection reports, projected from the engine's selection
     * properties.
     */
    selectionRuler: SelectionRuler;

    /**
     * The line of the selected shapes, where they agree on one — what a Line
     * pick keeps the arrowheads, caps and joins of, as it sets the color,
     * weight and dash. Null where they don't, or nothing is selected.
     */
    selectionLine: PaintLine | null;

    /**
     * The engine's properties of the selection — what the Fill and Line panels'
     * Opacity reads and carries back, keeping everything but the opacity. Null
     * with nothing reported.
     */
    selectionProperties: UDocSelectionProperties | null;

    /** The header or footer a word document's caret is in — what shows Close
     *  Header and Footer, Remove Header or Remove Footer, and Link to Previous
     *  — and whether its section shows the one of the section above, naming
     *  none of its own: Link to Previous on. Null with the caret elsewhere. */
    headerFooter: { band: "header" | "footer"; linked: boolean } | null;

    /** The footnote or endnote a word document's caret is in — what a
     *  right-click's Convert to Endnote or Convert to Footnote converts. Null
     *  with the caret elsewhere. */
    note: { kind: TextNoteKind; note: TextNoteId } | null;

    /**
     * The selection a word document's caret last held in its body, which
     * closing a header or a footer sets back, as Word returns to where the
     * caret was. Null before one, and with no document open.
     */
    bodySelection: UDocSelection | null;

    /**
     * Whether the current page of an image takes what the Image tab
     * draws: false for an animated or a vector page, and for any other doc
     * type. Re-read as the current page and the document change.
     */
    pageTakesMarkup: boolean;

    /**
     * The transition a slide show arrives by at the slide the Animation tab
     * acts on — the first of those picked in the thumbnails, else the current
     * one — its own, or its layout's or master's. Null with none, and for any
     * other doc type. Re-read as the slide and the document change.
     */
    slideTransition: Transition | null;

    /**
     * The animations of the slide the Animation tab and the Animation Pane act
     * on, and what of the shapes selected there can be animated. Null while
     * neither is open, over a deck's other views, and for any other doc type.
     * Re-read as the slide, the selection and the document change.
     */
    slideAnimations: ShownAnimations | null;

    /**
     * The animations picked, in the Animation Pane or by their marks on the
     * slide: what the Animation tab acts on, ahead of all those of the shapes
     * selected. Empty with none, and once other shapes are selected. One
     * deleted since is no longer in {@link slideAnimations}.
     */
    pickedAnimations: readonly AnimationId[];

    /**
     * Crop mode on an image's page — the page cropped, the aspect its box
     * keeps, and whether the page shows a crop already, which Reset takes
     * away — or null outside it. The box itself is the crop overlay's.
     */
    cropping: { page: number; aspect: CropAspect; cropped: boolean } | null;

    /** The modes the host lets the user switch between (drives the mode
     *  switcher, which offers those the session is entitled to —
     *  `modeEntitled`). */
    allowedModes: readonly EditorMode[];

    /** Whether the mode switcher is shown (host override; default
     *  `allowedModes.length > 1`). */
    showModeSwitch: boolean;

    /** Whether the Align dropdown aligns to the page/slide instead of the
     *  selection's own bounds (the "Align to page" toggle). Sticky across menu
     *  opens so the chosen reference persists. */
    alignToPage: boolean;

    /** Whether a template's preview is shown — filled with its sample data, in
     *  place of it — or on its way. */
    automationPreview: boolean;

    /** Whether a deck's binding places are drawn over its slides — their
     *  brackets and binding bars, its binding markup — as Binding Markup was
     *  last pressed; null for its role's say: a template's are, an
     *  instance's aren't. */
    showBindingMarkup: boolean | null;
}

/** Edit mode's state at start. */
export const INITIAL_EDIT_STATE: EditState = {
    showRuler: true,
    themePalette: null,
    fontFamilies: [],
    loadedFontFamilyNames: [],
    paragraphStyles: [],
    selectionText: EMPTY_SELECTION_TEXT_FORMAT,
    selectionPaint: EMPTY_SELECTION_PAINT,
    selectionRuler: EMPTY_SELECTION_RULER,
    selectionLine: null,
    selectionProperties: null,
    headerFooter: null,
    note: null,
    bodySelection: null,
    pageTakesMarkup: false,
    slideTransition: null,
    slideAnimations: null,
    pickedAnimations: [],
    cropping: null,
    allowedModes: ALL_MODES,
    showModeSwitch: true,
    alignToPage: false,
    automationPreview: false,
    showBindingMarkup: null,
};

/** Edit mode's state in `state`. */
export function editState(state: UIState): EditState {
    return state.extension as EditState;
}

/** Edit mode's state in a command's context — what its predicates read. */
export function editStateOf(context: CommandContext): EditState {
    return context.extension as EditState;
}

/** Change edit mode's state in `store` by `change`. */
export function updateEditState(store: Store<UIState, Action>, change: Partial<EditState>): void {
    store.dispatch({ type: "SET_EXTENSION_STATE", extension: { ...editState(store.getState()), ...change } });
}

/** Whether the open deck's binding markup shows — its binding places'
 *  brackets and binding bars — as Binding Markup was last pressed, or, till it
 *  is, as the deck's role has it: a template's does, an instance's doesn't. A
 *  plain deck has none. */
export function bindingMarkupShown(state: UIState): boolean {
    const role = state.automation?.role;
    if (role === undefined) return false;
    return editState(state).showBindingMarkup ?? "template" in role;
}
