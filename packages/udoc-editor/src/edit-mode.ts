// Edit mode: the editor's extension of udoc-ui's shell.
import { profileFor, selectionPaint, selectionTextFormat, subscribeSelector } from "@docmentis/udoc-ui/internal";
import type { Automation, SearchMatch } from "@docmentis/udoc-wasm";
import type { SelectionEdit, UIExtension, UIState, Wrapper } from "@docmentis/udoc-ui/internal";
import type { UDocEditorOptions } from "./editor.js";
import { arrangeCommands } from "./arrange.js";
import { automationCommands, bindingKind, bindingPlacesOfKind } from "./automation.js";
import type { BindingPlaceEditing } from "./automation.js";
import { mountGenerate } from "./automation-generate.js";
import {
    alternativeId,
    isAlternative,
    listChoice,
    listRowChoice,
    mountBindingPlaces,
} from "./automation-binding-places.js";
import type { CurrentBindingPlace, BindingPlaces } from "./automation-binding-places.js";
import { createBindingPlacePopover } from "./components/BindingPlacePopover.js";
import type { BindingPlacePopover, ListedChoice } from "./components/BindingPlacePopover.js";
import type { AutomationGenerate } from "./automation-generate.js";
import { mountSlideBindings } from "./automation-slide-bindings.js";
import type { SlideBindings } from "./automation-slide-bindings.js";
import { listSlideChoice, slideBindingPartSlides } from "./slide-binding-runs.js";
import { createAutomationPreview } from "./automation-preview.js";
import { cellCommands } from "./cell-format.js";
import { formatCommands } from "./commands.js";
import { CONTEXT_MENU, GRID_CONTEXT_MENU, TABLE_CONTEXT_MENU } from "./context-menu.js";
import { cropCommands } from "./crop.js";
import { createGrips } from "./grips.js";
import { createModeSwitch } from "./components/ModeSwitch.js";
import { EditClient } from "./edit-client.js";
import type { EditHost } from "./edit-client.js";
import { equationCommand, mountEquations } from "./equation.js";
import type { Equations } from "./equation.js";
import { linkCommand, mountLinks } from "./link.js";
import type { Links } from "./link.js";
import { createI18n, MESSAGE_PACKS } from "./i18n/index.js";
import { imageCommands, mountImageSize } from "./image.js";
import type { ImageSize } from "./image.js";
import {
    breakKeydown,
    headerFooterCommands,
    headerFooterKeydown,
    headerFooterState,
    insertCommands,
    noteCommands,
    insertImage,
    mountHeaderFooterView,
    pickImage,
    place,
    placedShape,
    placePreview,
} from "./insert.js";
import { insertTableCommand } from "./insert-table.js";
import { runEditMenuAction } from "./menu-action.js";
import type { EditMenuAction } from "./menu-action.js";
import { mountPageResize, pageCommands } from "./page-commands.js";
import type { PageResize } from "./page-commands.js";
import { mountPageControls, PAGE_CONTROLS_SPACING, pageControlsShown } from "./page-controls.js";
import { selectionLine } from "./paint.js";
import { ALL_MODES, editsDocument, extensionModes } from "./mode.js";
import type { EditorMode } from "./mode.js";
import { editState, INITIAL_EDIT_STATE, updateEditState } from "./state.js";
import { replaceMatches, replacesIn } from "./replace.js";
import { reviewCommands, revisionActions } from "./review.js";
import { createRuler, RULER_COMMAND, rulerShown, setShowRuler } from "./ruler.js";
import { selectionRuler } from "./ruler-edits.js";
import {
    changeLayoutCommand,
    deleteSlideCommand,
    mountSlideLayouts,
    newSlideCommand,
    slideBackgroundCommand,
    targetSlides,
} from "./slide-commands.js";
import type { SlideLayouts } from "./slide-commands.js";
import { setSlideShowLoop, slideShowLoop } from "./slide-show.js";
import { editorStyles } from "./styles.js";
import { tableCommands } from "./table.js";
import { mountTableProperties } from "./table-properties.js";
import type { TableProperties } from "./table-properties.js";
import { mountCellAlignment } from "./cell-alignment.js";
import type { CellAlignment } from "./cell-alignment.js";
import { mountPageSetup, pageSetupCommand } from "./page-setup.js";
import type { PageSetup } from "./page-setup.js";
import { mountNoteOptions, noteOptionsCommand } from "./note-options.js";
import { noteCaret } from "./note-options-edits.js";
import type { NoteOptions } from "./note-options.js";
import { mountParagraph } from "./paragraph.js";
import type { Paragraph } from "./paragraph.js";
import { editTabs } from "./tabs.js";
import { createEditTools } from "./tools.js";
import type { EditTools } from "./tools.js";
import { formatPanel, formatPanelCommand } from "./format.js";
import { animationCommands, animationPanel, setMotionPath } from "./animation.js";
import { mountAnimationMarks } from "./animation-marks.js";
import { mountMotionPaths } from "./motion-paths.js";
import { mountSlideAnimations } from "./slide-animations.js";
import type { SlideAnimations } from "./slide-animations.js";
import { transitionCommands } from "./transition.js";

/** Edit mode: the shell's extension, and the calls `UDocEditor` makes of it once mounted. */
export interface EditMode extends UIExtension {
    /** Show or hide the page ruler; see `UDocEditor.setShowRuler`. */
    setShowRuler(visible: boolean): void;
    /** The mode the editor is in; see `UDocEditor.mode`. */
    currentMode(): EditorMode;
    /** Switch to `mode`; see `UDocEditor.setMode`. */
    setMode(mode: EditorMode): void;
    /** Insert an image file as a picture; see `UDocEditor.insertImage`. */
    insertImage(bytes: Uint8Array, contentType: string): Promise<void>;
    /** Type text over search matches; see `UDocEditor.replaceMatches`. */
    replaceMatches(matches: readonly SearchMatch[], text: string): Promise<number>;
    /** The open document's automation part, read from the engine as it stands
     *  now — not the store's copy, which the shell reads again only once an
     *  open or an edit is done; see `UDocEditor.generateToBytes`. */
    automation(): Promise<Automation | null>;
}

/**
 * Keep the document-derived parts of edit mode's state in step with the open
 * document: the theme palette, font families and paragraph styles pulled on
 * open, the palette
 * again per slide, whether an image's current page takes markup as the
 * current page changes, all cleared while nothing is open, and the
 * selection's resolved format mirrored from each selection report. Returns the
 * teardown.
 */
function mountDocumentState(host: EditHost): () => void {
    const { store, client, edit } = host;

    // Pull the current slide's resolved theme palette from the engine (the color
    // picker's "Theme Colors"; the color dropdowns map it to swatches). Null for
    // doc types without a theme, which keeps the picker's stand-in.
    const refreshThemePalette = async (): Promise<void> => {
        updateEditState(store, { themePalette: await edit.themePalette() });
    };

    // Pull the open document's available font families (the engine's font
    // registry) — the Text tab's font picker lists them. Empty for a doc type
    // with no text font registry (PDF/image). Per-document, so pulled once on
    // open (unlike the theme palette, which re-pulls per slide), and the whole
    // list is stable across the session, so it's cached from there.
    const refreshFontFamilies = async (): Promise<void> => {
        updateEditState(store, { fontFamilies: await edit.fontFamilySummaries() });
        updateEditState(store, { loadedFontFamilyNames: await edit.loadedFontFamilyNames() });
    };

    // Pull the open word document's paragraph styles — the style picker's list.
    // Empty for any other doc type. Fixed for the document (nothing edits its
    // styles), so pulled once on open.
    const refreshParagraphStyles = async (): Promise<void> => {
        updateEditState(store, { paragraphStyles: await edit.paragraphStyleSummaries() });
    };

    // Whether the current page of an image takes what the Image tab
    // draws — read from the engine, which loads the page to say. Latest-wins:
    // a read overtaken by the next drops its answer.
    let markupReads = 0;
    const refreshPageTakesMarkup = async (): Promise<void> => {
        const read = ++markupReads;
        const { docType, pageIndex } = store.getState();
        let takes = false;
        if (docType === "image") {
            const info = await client.image.pageInfoByIndex(pageIndex);
            takes = info !== null && (await client.image.takesMarkup(info.id));
        }
        if (read === markupReads) updateEditState(store, { pageTakesMarkup: takes });
    };

    // The transition of the slide the Animation tab acts on. Latest-wins, as
    // above.
    let transitionReads = 0;
    const refreshSlideTransition = async (): Promise<void> => {
        const read = ++transitionReads;
        const state = store.getState();
        const slides = state.status === "ready" && state.docType === "presentation" ? targetSlides(state) : [];
        const transition = slides.length > 0 ? await edit.slideTransition(slides[0]!) : null;
        if (read !== transitionReads) return;
        // Most edits leave it as it was, and have nothing to draw again.
        const shown = editState(store.getState()).slideTransition;
        if (JSON.stringify(transition) !== JSON.stringify(shown)) {
            updateEditState(store, { slideTransition: transition });
        }
    };

    const unsubs = [
        // A document opening or closing drops the last one's palette, fonts
        // and styles.
        subscribeSelector(
            store,
            (s) => s.status,
            (status) => {
                if (status === "loading" || status === "empty") {
                    updateEditState(store, {
                        themePalette: null,
                        fontFamilies: [],
                        loadedFontFamilyNames: [],
                        paragraphStyles: [],
                        pageTakesMarkup: false,
                        headerFooter: null,
                        bodySelection: null,
                        slideTransition: null,
                    });
                }
            },
        ),
        // Each opened document: its palette, its font list and its styles —
        // async, off the open's critical path.
        subscribeSelector(
            store,
            (s) => s.docGeneration,
            () => {
                void refreshThemePalette();
                void refreshFontFamilies();
                void refreshParagraphStyles();
                void refreshPageTakesMarkup();
            },
        ),
        // An image's page, another as the current one changes, or as pages
        // come and go under it. What a page takes is its frames', which no
        // edit changes, so an edit of the page itself asks nothing again.
        subscribeSelector(
            store,
            (s) => s.pageIndex,
            () => void refreshPageTakesMarkup(),
        ),
        subscribeSelector(
            store,
            (s) => s.pageCount,
            () => void refreshPageTakesMarkup(),
        ),
        // Re-pull the theme palette when the viewed slide changes: a
        // multi-master deck (or a slide with a `clrMapOvr`) re-themes per slide,
        // so the picker's "Theme Colors" must track the current slide.
        // Presentations only — a word document carries one theme, pulled once
        // at open; it never re-themes per page.
        subscribeSelector(
            store,
            (s) => s.pageIndex,
            () => {
                if (store.getState().docType === "presentation") void refreshThemePalette();
            },
        ),
        // The transition of another slide, as one is shown or picked in the
        // thumbnails, or a document opens; and of the same one, as an edit may
        // change it, or its place in the deck.
        subscribeSelector(
            store,
            (s) => (s.status === "ready" ? `${s.docGeneration}:${targetSlides(s)[0]}` : null),
            () => void refreshSlideTransition(),
        ),
        client.onDocumentChanged(() => void refreshSlideTransition()),
        // Mirror the selection's resolved character format onto the Text tab,
        // and its color per channel onto the Fill / Line / Text Color dropdowns
        // — projected from the engine's selection properties, every report.
        client.onSelection((state) =>
            updateEditState(store, {
                selectionText: selectionTextFormat(state.properties),
                selectionPaint: selectionPaint(state.properties),
                selectionRuler: selectionRuler(state.properties),
                selectionLine: selectionLine(state.properties),
                selectionProperties: state.properties,
                ...headerFooterState(state.selection, state.properties),
                note: noteCaret(state.selection),
            }),
        ),
    ];
    return () => {
        for (const unsub of unsubs) unsub();
    };
}

/** Whether the engine draws edit mode's authoring view in `s`: in edit mode
 *  and in review mode. */
function editing(s: UIState): boolean {
    return editsDocument(s.mode);
}

/**
 * Keep the engine drawing what only editing shows: objects that run off the
 * page, and the prompts in empty placeholders. Both are sticky in the worker
 * and start off, so pushed at once too. Returns the teardown.
 */
function mountEditingView(host: EditHost): () => void {
    const { store, edit } = host;
    const show = (on: boolean): void => {
        // Objects that run off the page show only while editing; the engine
        // applies it only in single-page view (where a stray object has no
        // neighbours to spill over), so the other modes — and continuous —
        // read as a clean page.
        edit.setOverflowVisible(on);
        // Empty-placeholder prompts (dashed frame + "Click to add …") are an
        // editing affordance, so a document opened for reading shows none.
        // Only presentations draw prompts, so this is a no-op for other doc
        // types.
        edit.setPlaceholderPrompts(on);
    };
    show(editing(store.getState()));
    return subscribeSelector(store, editing, show);
}

/**
 * Keep the open word document's edits recorded as tracked changes while in
 * review mode, and not otherwise. Each document opens with recording off, so
 * it is sent for each one open, and again as the mode changes. Returns the
 * teardown.
 */
function mountTrackRevisions(host: EditHost): () => void {
    const { store, edit } = host;
    // The open word document and the mode, or null with none open.
    const open = (s: UIState): string | null =>
        s.status === "ready" && s.docType === "wordprocessing" ? `${s.docGeneration}:${s.mode}` : null;
    const send = (key: string | null): void => {
        if (key !== null) edit.setTrackRevisions(store.getState().mode === "review");
    };
    send(open(store.getState()));
    return subscribeSelector(store, open, send);
}

/** Edit mode, as `options` configure it, for an editor run as `wrapper`. */
export function editMode(options: UDocEditorOptions, wrapper: Wrapper): EditMode {
    const i18n = createI18n(options.locale, options.translations);
    // The modes the host allows — every one unless it narrows them — and the
    // one the editor opens in: the host's, if allowed, else the first allowed.
    const allowedModes = options.allowedModes && options.allowedModes.length > 0 ? options.allowedModes : ALL_MODES;
    const requestedMode = options.initialMode ?? "edit";
    const initialMode = allowedModes.includes(requestedMode) ? requestedMode : allowedModes[0]!;
    const showPageControls = options.showPageControls ?? false;
    // What the shell lends, and what edit mode builds on it, from the mount on.
    let host: EditHost | null = null;
    let tools: EditTools | null = null;
    let slideLayouts: SlideLayouts | null = null;
    let imageSize: ImageSize | null = null;
    let tableProperties: TableProperties | null = null;
    let equations: Equations | null = null;
    let links: Links | null = null;
    let cellAlignment: CellAlignment | null = null;
    let paragraph: Paragraph | null = null;
    let pageSetup: PageSetup | null = null;
    let noteOptions: NoteOptions | null = null;
    let pageResize: PageResize | null = null;
    let automationGenerate: AutomationGenerate | null = null;
    let bindingPlaces: BindingPlaces | null = null;
    let slideBindings: SlideBindings | null = null;
    let slideAnimations: SlideAnimations | null = null;
    let bindingPlacePopover: BindingPlacePopover | null = null;
    // A row binding place's popover, or an option's or otherwise's of a choice
    // of rows, from its binding bar: bound otherwise as rows, and unbound but
    // for an option or an otherwise, which go with their choice. A choice's,
    // an option's and an otherwise's list the choice's parts as a choice of
    // slides' do: every part shows, so the one listed shown is the one the
    // selection is in, and picking another selects its rows; each is added
    // and taken out as an edit of the table, one undo step.
    const openRowBindingPlace = (bindingPlace: CurrentBindingPlace, item: DOMRect): void => {
        const mounted = host;
        if (!mounted || !bindingPlacePopover) return;
        const popover = bindingPlacePopover;
        const done = () => mounted.focusClipboardSink();
        const { id, binding } = bindingPlace.geometry;
        const alternative = isAlternative(binding);
        const lists = alternative || "choice" in binding;
        let choiceId: string | null = null;
        // The choice as it now is, shown as the selection is in it, or as
        // `here` says.
        const listed = async (
            here = bindingPlaces?.atCaret().map(({ geometry }) => geometry.id) ?? [],
        ): Promise<ListedChoice | null> => {
            if (!lists) return null;
            const found = await listRowChoice(mounted, id, here);
            choiceId = found?.choice ?? null;
            return found?.listed ?? null;
        };
        // An edit of the table, one undo step, and the choice listed again.
        const edit = async (made: SelectionEdit): Promise<ListedChoice | null> => {
            await mounted.commit(() => mounted.client.executeOnSelection(made));
            bindingPlaces?.refresh();
            return listed();
        };
        void listed().then((choice) =>
            popover.open({
                binding,
                anchor: item,
                whole: true,
                choice,
                // Every part shows: picking one selects its rows.
                onShow: async (shown) => {
                    const part = alternativeId("option" in shown ? shown.option : shown.otherwise);
                    const selection = await mounted.client.bindingPlaceSelection({ rows: { id: part } });
                    if (selection) mounted.client.setSelection(selection);
                    return listed([part]);
                },
                onAddOption: (option) =>
                    choiceId === null
                        ? Promise.resolve(null)
                        : edit({ family: "table", kind: "createRowBindingOption", choice: choiceId, binding: option }),
                onAddOtherwise: () =>
                    choiceId === null
                        ? Promise.resolve(null)
                        : edit({ family: "table", kind: "createRowBindingOtherwise", choice: choiceId }),
                onRemoveAlternative: async (removed) => {
                    const part = alternativeId("option" in removed ? removed.option : removed.otherwise);
                    const choice = await edit(
                        "option" in removed
                            ? { family: "table", kind: "deleteRowBindingOption", option: part }
                            : { family: "table", kind: "deleteRowBindingOtherwise", otherwise: part },
                    );
                    // The part the popover is for gone with it, it closes.
                    return part === id ? null : choice;
                },
                // A place bound by another binding of its kind, an option kept
                // for other values; an otherwise has nothing to bind.
                onApply: async (applied) => {
                    if ("otherwise" in applied) return done();
                    await mounted.commit(() =>
                        mounted.client.executeOnSelection({
                            family: "table",
                            kind: "rebindRows",
                            bindingPlace: id,
                            binding: applied,
                        }),
                    );
                    done();
                },
                onRemove: alternative
                    ? null
                    : () =>
                          mounted
                              .commit(() =>
                                  mounted.client.executeOnSelection({
                                      family: "table",
                                      kind: "unbindRows",
                                      bindingPlace: id,
                                  }),
                              )
                              .then(done),
            }),
        );
    };
    // A binding place's popover, from its binding bar: a template's binding
    // places alone are edited.
    const openBindingPlace = (bindingPlace: CurrentBindingPlace, item: DOMRect): void => {
        const mounted = host;
        if (!mounted || !bindingPlacePopover) return;
        const automation = mounted.store.getState().automation;
        if (automation === null || !("template" in automation.role)) return;
        if (bindingPlace.geometry.level === "rows") return openRowBindingPlace(bindingPlace, item);
        const popover = bindingPlacePopover;
        const done = () => mounted.focusClipboardSink();
        const id = bindingPlace.geometry.id;
        const binding = bindingPlace.geometry.binding;
        const alternative = isAlternative(binding);
        // The choice the binding place is, or the one the option or otherwise
        // is shown in, listed from the deck's report and the slide's geometry.
        const choiceId = alternative ? (bindingPlace.geometry.choice ?? null) : "choice" in binding ? id : null;
        const listed = () =>
            choiceId === null ? Promise.resolve(null) : listChoice(mounted, choiceId, bindingPlace.page);
        void listed().then((choice) =>
            popover.open({
                binding,
                anchor: item,
                choice,
                // The view's pick: the slide composes again, and the binding
                // places are read again where they now stand.
                onShow: async (shown) => {
                    await ("option" in shown
                        ? mounted.client.showBindingOption(shown.option)
                        : mounted.client.showBindingOtherwise(shown.otherwise));
                    bindingPlaces?.refresh();
                    return listed();
                },
                // A choice's options and its otherwise, added and taken out as
                // edits of its text, each one undo step.
                onAddOption: async (option) => {
                    if (choiceId === null) return null;
                    await mounted.commit(() =>
                        mounted.client.executeOnSelection({
                            family: "text",
                            kind: "createTextBindingOption",
                            choice: choiceId,
                            binding: option,
                        }),
                    );
                    bindingPlaces?.refresh();
                    return listed();
                },
                onAddOtherwise: async () => {
                    if (choiceId === null) return null;
                    await mounted.commit(() =>
                        mounted.client.executeOnSelection({
                            family: "text",
                            kind: "createTextBindingOtherwise",
                            choice: choiceId,
                        }),
                    );
                    bindingPlaces?.refresh();
                    return listed();
                },
                onRemoveAlternative: async (removed) => {
                    const alternative = "option" in removed ? removed.option : removed.otherwise;
                    // Only a choice in text lists its alternatives here.
                    if (!("text" in alternative)) return listed();
                    await mounted.commit(() =>
                        mounted.client.executeOnSelection(
                            "option" in removed
                                ? { family: "text", kind: "deleteTextBindingOption", option: alternative.text.id }
                                : {
                                      family: "text",
                                      kind: "deleteTextBindingOtherwise",
                                      otherwise: alternative.text.id,
                                  },
                        ),
                    );
                    bindingPlaces?.refresh();
                    return listed();
                },
                // A shape a binding makes a binding place is bound by another
                // condition, or unbound, as a shape; a binding place in text as
                // text; a choice's option kept for other values; an otherwise
                // has nothing to bind. Neither an option nor an otherwise is
                // unbound — each goes only with its choice, or by its row's bin.
                onApply: async (binding) => {
                    if ("otherwise" in binding) return done();
                    const edit =
                        "option" in binding
                            ? ({
                                  family: "text",
                                  kind: "rebindTextBindingOption",
                                  option: id,
                                  binding: binding.option,
                              } as const)
                            : bindingPlace.geometry.level === "shape"
                              ? "condition" in binding
                                  ? ({
                                        family: "shape",
                                        kind: "rebindShape",
                                        shape: id,
                                        binding: { condition: binding.condition },
                                    } as const)
                                  : null
                              : ({ family: "text", kind: "rebindText", bindingPlace: id, binding } as const);
                    if (edit) await mounted.commit(() => mounted.client.executeOnSelection(edit));
                    done();
                },
                onRemove: alternative
                    ? null
                    : () =>
                          mounted
                              .commit(() =>
                                  mounted.client.executeOnSelection(
                                      bindingPlace.geometry.level === "shape"
                                          ? { family: "shape", kind: "unbindShape", shape: id }
                                          : { family: "text", kind: "unbindText", bindingPlace: id },
                                  ),
                              )
                              .then(done),
            }),
        );
    };
    // A slide binding place's popover, or an option's or otherwise's of a
    // choice of slides, from its label in the thumbnails or its binding bar:
    // bound otherwise as slides, and unbound but for an option or an
    // otherwise, which go with their choice. A choice's, an option's and an
    // otherwise's list the choice's parts as a choice in text's do. Every part
    // shows, so the one picked is the one the current slide is in, and picking
    // another goes to its slides; each is added and taken out as an edit of
    // the slides, one undo step.
    const openSlideBindingPlace = (id: string, anchor: DOMRect): void => {
        const mounted = host;
        const target = slideBindings?.target(id);
        if (!mounted || !bindingPlacePopover || !target) return;
        const automation = mounted.store.getState().automation;
        if (automation === null || !("template" in automation.role)) return;
        const done = () => mounted.focusClipboardSink();
        const ranges = () => slideBindings?.ranges() ?? [];
        const choiceId =
            ranges().find(
                (range) =>
                    "choice" in range.binding &&
                    (range.id === id || range.options.some((option) => option.id === id) || range.otherwise?.id === id),
            )?.id ?? null;
        // Where the author is: the slide selected, else the one shown.
        const here = () => {
            const state = mounted.store.getState();
            return state.selectedPages[0] ?? state.pageIndex;
        };
        const listed = (page = here()): ListedChoice | null =>
            choiceId === null ? null : listSlideChoice(ranges(), choiceId, page);
        // An edit of the choice's parts, one undo step, and the parts read
        // again.
        const edit = async (made: SelectionEdit): Promise<ListedChoice | null> => {
            await mounted.commit(() => mounted.client.executeOnSelection(made));
            await slideBindings?.refresh();
            return listed();
        };
        bindingPlacePopover.open({
            binding: target.binding,
            anchor,
            whole: true,
            choice: listed(),
            // Every part shows: picking one goes to its slides, selected.
            onShow: async (shown) => {
                const slides = slideBindingPartSlides(
                    ranges(),
                    alternativeId("option" in shown ? shown.option : shown.otherwise),
                );
                if (!slides) return listed();
                mounted.client.goToPage(slides.start);
                mounted.client.selectPages(slides.start, slides.end - 1, "replace");
                return listed(slides.start);
            },
            onAddOption: (option) =>
                choiceId === null
                    ? Promise.resolve(null)
                    : edit({ family: "slide", kind: "createSlideBindingOption", choice: choiceId, binding: option }),
            onAddOtherwise: () =>
                choiceId === null
                    ? Promise.resolve(null)
                    : edit({ family: "slide", kind: "createSlideBindingOtherwise", choice: choiceId }),
            onRemoveAlternative: async (removed) => {
                const part = alternativeId("option" in removed ? removed.option : removed.otherwise);
                const choice = await edit(
                    "option" in removed
                        ? { family: "slide", kind: "deleteSlideBindingOption", option: part }
                        : { family: "slide", kind: "deleteSlideBindingOtherwise", otherwise: part },
                );
                // The part the popover is for gone with it, it closes.
                if (part === id) return null;
                // A view left on a slide the choice no longer holds goes to the
                // part listed as shown.
                const shown = choice?.shown;
                const slides = shown
                    ? slideBindingPartSlides(
                          ranges(),
                          alternativeId("option" in shown ? shown.option : shown.otherwise),
                      )
                    : null;
                const page = mounted.store.getState().pageIndex;
                if (slides && (page < slides.start || page >= slides.end)) mounted.client.goToPage(slides.start);
                return choice;
            },
            onApply: async (binding) => {
                if ("otherwise" in binding) return done();
                await mounted.commit(() =>
                    mounted.client.executeOnSelection({
                        family: "slide",
                        kind: "rebindSlides",
                        bindingPlace: id,
                        binding,
                    }),
                );
                done();
            },
            onRemove: target.part
                ? null
                : () =>
                      mounted
                          .commit(() =>
                              mounted.client.executeOnSelection({
                                  family: "slide",
                                  kind: "unbindSlides",
                                  bindingPlace: id,
                              }),
                          )
                          .then(done),
        });
    };
    // A binding place a binding just made: marked, and its popover opened, once
    // the overlay has read it.
    const bindingPlaceEditing: BindingPlaceEditing = {
        around: () => bindingPlaces?.atCaret() ?? [],
        slideBindingPlaces: () => new Set(slideBindings?.ranges().map((range) => range.id) ?? []),
        async editSlides(binding, before) {
            if (!slideBindings) return;
            await slideBindings.refresh();
            const made = slideBindings
                .ranges()
                .find((range) => !before.has(range.id) && bindingKind(range.binding) === bindingKind(binding));
            if (!made) return;
            await new Promise((resolve) => requestAnimationFrame(resolve));
            const label = slideBindings.label(made.id);
            if (label) openSlideBindingPlace(made.id, label.getBoundingClientRect());
        },
        async edit(binding) {
            const found = await bindingPlaces?.find((all) => bindingPlacesOfKind(all, binding).at(-1));
            if (!found || !bindingPlaces) return;
            bindingPlaces.show(found);
            await new Promise((resolve) => requestAnimationFrame(resolve));
            const item = bindingPlaces.barItem();
            if (item) openBindingPlace(found, item.getBoundingClientRect());
        },
    };
    const grips = createGrips(() => tools);
    const preview = createAutomationPreview(options, wrapper);
    const ruler = createRuler(() => host);
    const mountedTools = (): EditTools => {
        if (!tools) throw new Error("udoc: edit mode is not mounted");
        return tools;
    };
    return {
        styles: editorStyles,
        messages: MESSAGE_PACKS,
        modes: extensionModes(allowedModes),
        initialMode,
        initialState: {
            ...INITIAL_EDIT_STATE,
            showRuler: options.showRuler ?? INITIAL_EDIT_STATE.showRuler,
            allowedModes,
            showModeSwitch: options.showModeSwitch ?? allowedModes.length > 1,
        },
        tabs: editTabs,
        // The Animation Panel, a deck's, and the Format panel, where there are shapes
        // or cells to format.
        rightPanels: (docType, mode) => [
            ...(docType === "presentation" && editsDocument(mode)
                ? [animationPanel(mountedTools, () => slideAnimations)]
                : []),
            ...((docType === "spreadsheet" || profileFor(docType).drawingShapes) && editsDocument(mode)
                ? [formatPanel(mountedTools)]
                : []),
        ],
        commands: {
            ...formatCommands(mountedTools),
            formatPanel: formatPanelCommand(() => tools?.format.openable() ?? false),
            ...arrangeCommands(() => tools?.arrange ?? null),
            ...tableCommands(mountedTools, () => tableProperties?.open()),
            ...cellCommands(mountedTools),
            ...reviewCommands(mountedTools),
            ruler: RULER_COMMAND,
            createSlide: newSlideCommand(() => void slideLayouts?.newSlide()),
            deleteSlide: deleteSlideCommand(() => host),
            changeLayout: changeLayoutCommand(() => void slideLayouts?.changeLayout()),
            // The panel is on the slides picked in the thumbnails, or on the slide
            // with nothing selected on it.
            slideBackground: slideBackgroundCommand(
                () => {
                    const state = host?.store.getState();
                    const picked = state && (state.selectedPages.length > 0 || state.selectedSlideSections.length > 0);
                    if (!picked) host?.client.clearSelection();
                    tools?.format.open("fill");
                },
                () => tools?.format.openable() ?? false,
            ),
            ...transitionCommands(mountedTools),
            ...animationCommands(mountedTools),
            ...insertCommands(() => {
                if (host) pickImage(host);
            }),
            insertTable: insertTableCommand(mountedTools),
            insertEquation: equationCommand(() => equations?.open()),
            insertLink: linkCommand(() => links?.open()),
            pageSetup: pageSetupCommand(() => pageSetup?.open()),
            ...headerFooterCommands(() => host),
            ...noteCommands(() => host),
            noteOptions: noteOptionsCommand(() => noteOptions?.open()),
            ...pageCommands(
                () => host,
                () => pageResize?.open(),
            ),
            ...imageCommands(() => host, {
                crop: () => void tools?.crop.start(),
                resize: () => void imageSize?.open(),
            }),
            ...cropCommands(() => tools?.crop ?? null),
            ...automationCommands(
                () => host,
                () => (bindingPlaces ? bindingPlaceEditing : null),
                preview,
                () => void automationGenerate?.open(),
                () => void automationGenerate?.refresh(),
                i18n.locale,
            ),
        },
        spacing: (state) => (showPageControls && pageControlsShown(state) ? PAGE_CONTROLS_SPACING : null),
        keydown(e) {
            tools?.crop.keydown(e);
            links?.keydown(e);
            if (host) breakKeydown(host, e);
            if (host) headerFooterKeydown(host, e);
        },
        menuAction(action) {
            const edit = action as EditMenuAction;
            if (edit.kind === "tableProperties") tableProperties?.open();
            else if (edit.kind === "editEquation") equations?.open();
            else if (edit.kind === "editLink") links?.open();
            else if (edit.kind === "formatCellAlignment") cellAlignment?.open();
            else if (edit.kind === "formatParagraph") paragraph?.open();
            else if (tools) runEditMenuAction(tools, edit);
        },
        // Edit mode's acts on the selection, a table's rows added over one and a
        // workbook grid's rows and columns over it; view mode keeps the shell's.
        contextMenuItems: (state, inTable) => {
            if (!editing(state)) return null;
            if (inTable) return TABLE_CONTEXT_MENU;
            return state.docType === "spreadsheet" ? GRID_CONTEXT_MENU : CONTEXT_MENU;
        },
        revisionActions: (state) =>
            host && editing(state) && state.docType === "wordprocessing" ? revisionActions(host) : [],
        replacesSearchMatches: (state) => host !== null && editing(state) && replacesIn(state.docType),
        replaceSearchMatches: (matches, text) => (host ? replaceMatches(host, matches, text) : Promise.resolve(0)),
        slideShowLoop: (state) => (host && editing(state) ? slideShowLoop(host, state) : Promise.resolve(null)),
        setSlideShowLoop: (loops) => (host ? setSlideShowLoop(host, loops) : Promise.resolve()),
        pressSlideBindingRun: (id, anchor) => openSlideBindingPlace(id, anchor),
        guideBand: (state) => (rulerShown(state) ? ruler : null),
        placedShape,
        placePreview: (tool, page, p0, p1) =>
            host && tools ? placePreview(host, tools.paintMemory, tool, page, p0, p1) : null,
        selectionChrome: grips.chrome,
        pressCanvas(x, y, _ev, canvas) {
            equations?.pressed();
            return grips.press(x, y, canvas);
        },
        pressSelection: (x, y, _ev, canvas) => grips.drag(x, y, canvas),
        doubleClickText() {
            if (host && editing(host.store.getState())) void equations?.openSelected();
        },
        canvasCursor: (x, y) => grips.cursor(x, y),
        place: (tool, page, p0, p1) =>
            host && tools ? place(host, tools.paintMemory, tool, page, p0, p1) : Promise.resolve(),
        mount(lent) {
            // What the shell lends, with edit mode's own client over the worker.
            const mounted: EditHost = { ...lent, edit: new EditClient(lent.client) };
            host = mounted;
            tools = createEditTools(mounted, i18n);
            const modeSwitch = createModeSwitch(i18n, mounted.toDocument);
            modeSwitch.mount(mounted.modeSlot, mounted.store);
            const unmountDocumentState = mountDocumentState(mounted);
            const unmountEditingView = mountEditingView(mounted);
            const unmountTrackRevisions = mountTrackRevisions(mounted);
            const unmountHeaderFooterView = mountHeaderFooterView(mounted, i18n);
            const unmountRuler = ruler.mount(mounted);
            const unmountPageControls = showPageControls ? mountPageControls(mounted, i18n) : null;
            slideLayouts = mountSlideLayouts(mounted, i18n);
            imageSize = mountImageSize(mounted, i18n);
            tableProperties = mountTableProperties(mounted, i18n);
            equations = mountEquations(mounted, i18n);
            links = mountLinks(mounted, i18n);
            cellAlignment = mountCellAlignment(mounted, i18n);
            paragraph = mountParagraph(mounted, i18n);
            pageSetup = mountPageSetup(mounted, i18n);
            noteOptions = mountNoteOptions(mounted, i18n);
            pageResize = mountPageResize(mounted, i18n);
            automationGenerate = mountGenerate(mounted, i18n, options, wrapper);
            bindingPlacePopover = createBindingPlacePopover(i18n);
            bindingPlacePopover.mount(mounted.root);
            slideAnimations = mountSlideAnimations(mounted);
            // The paths first, for the marks to lie over them.
            const unmountMotionPaths = mountMotionPaths(mounted, i18n, slideAnimations, (ids, path) =>
                setMotionPath(mounted, ids, path),
            );
            const unmountAnimationMarks = mountAnimationMarks(mounted, i18n, slideAnimations);
            slideBindings = mountSlideBindings(mounted, i18n);
            bindingPlaces = mountBindingPlaces(mounted, i18n, openBindingPlace, {
                ranges: () => slideBindings?.ranges() ?? [],
                open: openSlideBindingPlace,
            });
            return () => {
                unmountAnimationMarks();
                unmountMotionPaths();
                slideAnimations?.destroy();
                slideAnimations = null;
                slideBindings?.destroy();
                slideBindings = null;
                bindingPlaces?.destroy();
                bindingPlaces = null;
                bindingPlacePopover?.destroy();
                bindingPlacePopover = null;
                automationGenerate?.destroy();
                automationGenerate = null;
                pageResize?.destroy();
                pageResize = null;
                equations?.destroy();
                equations = null;
                links?.destroy();
                links = null;
                tableProperties?.destroy();
                tableProperties = null;
                cellAlignment?.destroy();
                cellAlignment = null;
                paragraph?.destroy();
                paragraph = null;
                pageSetup?.destroy();
                pageSetup = null;
                noteOptions?.destroy();
                noteOptions = null;
                imageSize?.destroy();
                imageSize = null;
                slideLayouts?.destroy();
                slideLayouts = null;
                unmountPageControls?.();
                unmountRuler();
                unmountTrackRevisions();
                unmountHeaderFooterView();
                unmountEditingView();
                unmountDocumentState();
                tools?.clipboard.destroy();
                tools?.crop.destroy();
                tools?.pathDrawing.cancel();
                modeSwitch.destroy();
                tools = null;
                host = null;
            };
        },
        setShowRuler(visible) {
            if (host) setShowRuler(host.store, visible);
        },
        currentMode() {
            return (host?.store.getState().mode ?? initialMode) as EditorMode;
        },
        setMode(mode) {
            // Ignored outside the host's modes; the shell ignores one the
            // session isn't entitled to.
            if (host && editState(host.store.getState()).allowedModes.includes(mode)) {
                host.store.dispatch({ type: "SET_MODE", mode });
            }
        },
        insertImage(bytes, contentType) {
            return host ? insertImage(host, bytes, contentType) : Promise.resolve();
        },
        replaceMatches(matches, text) {
            return host ? replaceMatches(host, matches, text) : Promise.resolve(0);
        },
        automation() {
            return host ? host.client.automation() : Promise.resolve(null);
        },
    };
}
