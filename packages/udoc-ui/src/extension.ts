// What a package built on udoc-ui adds to the shell, handed to `createAs`. A
// package that hands none gets the shell as it is.
import type { Feature, RevisionGroup, SearchMatch, ShapePreview, TextHyperlink, UDocType } from "@docmentis/udoc-wasm";
import type { Store } from "./framework/index.js";
import type { Action } from "./app/actions.js";
import type { ClipboardCopy } from "./app/clipboard.js";
import type { CommandDef, MenuAction, MenuItem, PaintChannel } from "./app/commands.js";
import type { AnnouncementKey, Messages } from "./app/i18n/index.js";
import type { OverlayOptions, OverlaySource } from "./app/components/OverlayManager.js";
import type { GuideBand } from "./app/components/GuideBands.js";
import type { ExtensionPanelTab, ShapeKind, ToolbarTab, UIState } from "./app/state.js";
import type { ShapePoint } from "./app/shapes.js";
import type { KeepOutRect, SelectionChrome } from "./app/components/SelectionLayer.js";
import type { CanvasGesture, CanvasGestureHost } from "./app/components/Canvas.js";
import type { ContentPadding, DocumentLayout, PageGap, PageView } from "./geometry.js";
import type { WorkerClient } from "./worker/WorkerClient.js";

/** The space around and between the pages: the content padding, screen-fixed (CSS px), and the gaps, page-fixed (document points). */
export interface PageSpacing {
    padding: ContentPadding;
    gap: PageGap;
}

/**
 * A mode of an extension's own beside view mode: one its `tabs` are shown in,
 * where the canvas edits the document.
 */
export interface ExtensionMode {
    /** Its id, `UIState.mode` while the shell is in it. */
    readonly id: string;
    /** The feature a session needs to be in it. */
    readonly feature: Feature;
    /** The doc types a document must be of for the shell to be in it, or every
     *  one where absent. With none open, the shell may be in it. */
    readonly docTypes?: readonly UDocType[];
    /** The mode it gives way to where the shell may not be in it — another of
     *  the extension's, which may give way in turn — or view mode where absent. */
    readonly otherwise?: string;
}

/**
 * A tab of an extension's own in the right side panel, which the shell shows,
 * sizes and closes as it does its own.
 */
export interface ExtensionPanel {
    /** Its tab, `UIState.activePanel` while it is open. */
    readonly id: ExtensionPanelTab;
    /** The panel's title while it shows: a key of the extension's messages. */
    readonly label: string;
    /** Build what it shows, each time it opens: once the extension is mounted. */
    create(): ExtensionPanelView;
}

/** What an {@link ExtensionPanel} shows, while it is open. */
export interface ExtensionPanelView {
    readonly el: HTMLElement;
    /** The buttons beside the panel's title, if it has any. */
    readonly actions?: HTMLElement;
    /** Show `state`: once built, and as it changes. */
    sync(state: UIState): void;
    destroy(): void;
}

/** Whether the slide show of a deck starts again after its last slide, as Set
 *  Up Presentation asks it. */
export interface SlideShowLoop {
    readonly loops: boolean;
    /** Whether it can't be changed: a show at a kiosk always loops. */
    readonly fixed: boolean;
}

/**
 * An extension of the shell: the shell mounts it once its own chrome is built,
 * and asks it wherever the extension may decide in the shell's place.
 */
export interface UIExtension {
    /** The extension's own modes beside view mode. */
    readonly modes: readonly ExtensionMode[];
    /** The mode the shell opens in: view, or one of the extension's. */
    readonly initialMode: string;
    /** CSS of the extension's own chrome, laid after the shell's. */
    readonly styles: string;
    /**
     * The message packs the shell speaks, by language tag as `Intl` writes it:
     * udoc-ui's, each with the extension's own strings laid over it — the
     * labels of its tabs and commands among them.
     */
    readonly messages: Readonly<Record<string, Messages>>;
    /** The extension's own state at start: `UIState.extension`. */
    readonly initialState: unknown;
    /**
     * The tab strip a document of `docType` shows in the extension's mode
     * `mode` — in order, folded until a selection opens its tab or one is
     * picked, or on the tab that opens on entry — naming the shell's commands
     * or the extension's {@link commands}.
     */
    tabs(docType: UDocType | null, mode: string): readonly ToolbarTab<string>[];
    /**
     * The tabs the extension adds to the right panel for a document of
     * `docType` in its mode `mode` — opened by a command of its own, with
     * `TOGGLE_PANEL`. None with no document open.
     */
    rightPanels(docType: UDocType | null, mode: string): readonly ExtensionPanel[];
    /** The commands its tabs name beyond the shell's catalog, by id. */
    readonly commands: Readonly<Record<string, CommandDef<string>>>;
    /** A key pressed in the shell: the extension acts on its own keys, and
     *  prevents their default, which leaves them its alone. */
    keydown(e: KeyboardEvent): void;
    /** Run a menu row's intent of the extension's own — the `extension`
     *  `MenuAction` its menus carry. */
    menuAction(action: unknown): void;
    /**
     * The rows a right-click on the canvas offers in `state` — the extension's
     * own acts on the selection — or null for the shell's (Copy). `inTable`
     * says the click landed in a table's cell. The shell opens the menu; the
     * canvas has settled the selection it acts on by then.
     */
    contextMenuItems(state: UIState, inTable: boolean): readonly MenuItem<string>[] | null;
    /**
     * The buttons each card of the Revisions panel offers on its change in
     * `state` — edit mode's Accept and Reject — or none. Asked only in the
     * extension's modes, as the panel draws its cards.
     */
    revisionActions(state: UIState): readonly RevisionAction[];
    /**
     * Whether the Search panel offers Replace and Replace All in `state`: for
     * a document whose matches the extension can type over. Asked only in the
     * extension's modes.
     */
    replacesSearchMatches(state: UIState): boolean;
    /**
     * Type `text` over each of `matches` — over its first character's format,
     * an empty `text` deleting it — as one undo step: the Search panel's
     * Replace, with the current match, and Replace All, with every one.
     * Resolves with how many it typed over; a match the document no longer
     * holds is passed over.
     */
    replaceSearchMatches(matches: readonly SearchMatch[], text: string): Promise<number>;
    /**
     * Whether the open deck's slide show loops, for Set Up Presentation to ask
     * about it in `state` — or null where the extension can't change it, which
     * leaves it out.
     */
    slideShowLoop(state: UIState): Promise<SlideShowLoop | null>;
    /** Make the open deck's slide show loop, or end: what Set Up Presentation
     *  was answered, as one undo step. */
    setSlideShowLoop(loops: boolean): Promise<void>;
    /**
     * A press on the label of the thumbnails' run `id`, one of
     * `UIState.slideBindingRuns`, its label's box `anchor` in the viewport —
     * edit mode opens the popover of the slide binding place it names. Absent
     * for an extension that marks no runs.
     */
    pressSlideBindingRun?(id: string, anchor: DOMRect): void;
    /**
     * The band the extension draws around the content pane in `state` — edit
     * mode's ruler — or null for none. Read from state alone, so the band is
     * reserved before a frame paints; the same object for the same band, as the
     * canvas re-reserves only when it changes.
     */
    guideBand(state: UIState): GuideBand | null;
    /**
     * The shape the extension's place `tool` drags out — what a click drops, and
     * the outline the canvas sketches while it does unless {@link placePreview}
     * draws it — or null for a tool the canvas places by no drag.
     */
    placedShape(tool: string): ShapeKind | null;
    /**
     * What dragging the extension's place `tool` across the page-local document
     * points `p0 → p1` on page `page` (0-based) would draw, which the canvas shows
     * half transparent while the drag lasts; or null, at once, for a tool it
     * doesn't draw, which the canvas sketches as {@link placedShape}. Called
     * latest-wins as the pointer moves, one in flight, and writes nothing. It may
     * resolve to null, for nothing to show at that point.
     */
    placePreview(tool: string, page: number, p0: ShapePoint, p1: ShapePoint): Promise<ShapePreview | null> | null;
    /**
     * Place the extension's `tool` on page `page` (0-based), spanning the
     * page-local document points `p0 → p1` — its drag's two ends, or for a bare
     * click the default-sized shape the canvas drops there. Resolves once the
     * engine has what it placed.
     */
    place(tool: string, page: number, p0: ShapePoint, p1: ShapePoint): Promise<void>;
    /** Edit chrome the extension adds on the selection, beside the shell's
     *  resize handles — edit mode's rotation and geometry grips. */
    readonly selectionChrome: SelectionChrome;
    /**
     * A select-pointer press at canvas-local `(x, y)` (CSS px), offered to the
     * extension ahead of the canvas's own routing — on its selection chrome —
     * and the gesture it starts, or null to leave the press to the canvas.
     */
    pressCanvas(x: number, y: number, ev: PointerEvent, canvas: CanvasGestureHost): CanvasGesture | null;
    /**
     * A plain select-pointer press at canvas-local `(x, y)` (CSS px) on the
     * selection's body, off any text in it — past its resize handles and the
     * extension's own chrome — offered ahead of the canvas's move or text
     * gesture, and the gesture it starts, or null to leave the press to the
     * canvas: edit mode's drag of a word document's drawing.
     */
    pressSelection(x: number, y: number, ev: PointerEvent, canvas: CanvasGestureHost): CanvasGesture | null;
    /** A double-click on text has selected the word under it, or the equation:
     *  edit mode opens an equation in its dialog. */
    doubleClickText(): void;
    /** The resting cursor over the extension's chrome at `(x, y)`, or null for
     *  the canvas's own. */
    canvasCursor(x: number, y: number): string | null;
    /**
     * The spacing the pages show with in `state` — the extension's own, for
     * page chrome that needs room around the pages — or null for the shell's.
     * Returns the same objects for the same spacing, as the shell applies
     * spacing again only when one of them changes.
     */
    spacing(state: UIState): PageSpacing | null;
    /** Mount the extension into the shell `host` lends it; returns its teardown. */
    mount(host: UIShellHost): () => void;
}

/** A button a Revisions panel card offers on its change: its icon, its label —
 *  a key of the extension's messages — and what pressing it does. */
export interface RevisionAction {
    readonly icon: string;
    readonly label: string;
    run(group: RevisionGroup): void;
}

/** A document shown in place of the shell's own, which the toolbar's Download
 *  and Print act on while it's shown. */
export interface DocumentStandIn {
    /** Download the document shown. */
    download(): Promise<void>;
    /** Print the document shown. */
    print(): Promise<void>;
}

/** What the shell lends the extension it mounts. */
export interface UIShellHost {
    /** The shell's root element, which a dialog of the extension's mounts in. */
    readonly root: HTMLElement;
    /** The toolbar's place for a mode switch: its right cluster, before the app menu. */
    readonly modeSlot: HTMLElement;
    readonly store: Store<UIState, Action>;
    readonly client: WorkerClient;
    /**
     * Run a committing edit as the shell runs its own: give the document the
     * keyboard, adopt the worker's new layout, resume composing ahead, and fire
     * the local-edit cue. Then announce `announcement` to a screen reader, for an
     * edit whose button doesn't say what came of it. A no-op unless a document is
     * ready.
     */
    commit(run: () => Promise<DocumentLayout>, announcement?: AnnouncementKey): Promise<void>;
    /** Have a screen reader read `message`, a few words, already in the UI's
     *  language, on a change away from what has the focus. */
    announce(message: string): void;
    /**
     * Refuse input while `work` runs, under the busy hold's `message` — for
     * work a user's gesture waits on, as a font download a pick needs. Resolves
     * false when the user cancels the hold, true once the work is done.
     */
    hold(message: string, work: Promise<unknown>): Promise<boolean>;
    /** Whether the selection holds annotations — which an edit of the
     *  selection then acts on, rather than the page objects. */
    annotationsSelected(): boolean;
    /** Delete what is selected, as the Delete key does: a range of text as
     *  text, in a workbook's cell being typed into too, else the pages,
     *  objects, annotations or shapes picked. */
    deleteSelection(): Promise<void>;
    /** Run a menu row's intent as the shell's own menus do — for a menu an
     *  extension's control builds, as a split button's. */
    runMenuAction(action: MenuAction): void;
    /** Open the shell's context menu with `rows` at a point of the window, in
     *  CSS px — for a list of the extension's own whose rows have one. */
    openContextMenu(x: number, y: number, rows: readonly MenuItem<string>[]): void;
    /** Open the shell's context menu with `rows` from `button`, one of the
     *  extension's panel, where a dropdown's menu hangs from its own. Pressed
     *  again, the button closes it. One opened `byKey` takes the keyboard. */
    openMenuFrom(button: HTMLElement, rows: readonly MenuItem<string>[], byKey?: boolean): void;
    /** Type `text` at the text caret, as the keyboard does — in a workbook,
     *  into the cell being typed into, or beginning an entry in the selected
     *  one. */
    insertSelectionText(text: string): Promise<void>;
    /** Follow a text run's `link` as a click on it does — a URL through the
     *  host's `onLinkClick`, else a new browser tab; a bookmark or a slide in
     *  the document — from the page in view. */
    followTextLink(link: TextHyperlink): void;
    /** Hand the toolbar's Download and Print to `standIn`, a document shown in
     *  place of the shell's own, as a template's preview is; `null` hands them
     *  back. */
    setStandIn(standIn: DocumentStandIn | null): void;
    /** The name of the open document's file, as it was opened; none for bytes
     *  opened without one. */
    filename(): string | undefined;
    /** The package URL the open document was opened from with `openRemote` —
     *  `…/documents/{id}/package`, a branch's or a checkpoint's — which what
     *  is asked of the server keeping it is resolved against; none for a
     *  document opened from its bytes. */
    remotePackage(): string | undefined;
    /**
     * The canvas's hidden text input, focused for all of edit mode and, in
     * view mode, while the selection is copyable — where the native `copy` /
     * `cut` / `paste` events fire.
     */
    readonly clipboardSink: HTMLElement;
    /** Focus {@link clipboardSink}, so an `execCommand("copy")` lands there. */
    focusClipboardSink(): void;
    /** Give the document the keyboard, where it has use for it, once the menu that led to
     *  this has closed. */
    toDocument(): void;
    /** The copy half of the clipboard, which writes every native `copy` on the
     *  sink — what a cut writes before it deletes. */
    readonly clipboard: ClipboardCopy;
    /** The colors picked lately per paint channel, most recent first, which the
     *  ribbon's color panels share — for a dialog of the extension's to offer. */
    readonly recentPaint: Readonly<Record<PaintChannel, readonly string[]>>;
    /** Record a picked color as the most recent of `channel`'s. */
    pushRecent(channel: PaintChannel, hex: string): void;
    /** Register or replace the page overlay `id`, as the host's `setOverlay` does. */
    setOverlay(id: string, source: OverlaySource, options?: OverlayOptions): void;
    /** Remove the page overlay `id`; false when there is none. */
    removeOverlay(id: string): boolean;
    /** The page the pointer is over, or null — for page chrome shown on hover. */
    hoveredPage(): number | null;
    /**
     * Page `index` as the last frame showed it, and the frame's CSS px per
     * point, or null when it isn't on screen — for what measures a page outside
     * an overlay.
     */
    pageView(index: number): { view: PageView; scale: number } | null;
    /**
     * The viewport rect a selection's handles cover, or null with nothing
     * selected — for page chrome that keeps clear of them.
     */
    selectionKeepOut(): KeepOutRect | null;
}
