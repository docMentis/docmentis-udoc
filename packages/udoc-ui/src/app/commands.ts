import type { HistoryOp, SelectionEdit } from "../worker/protocol.js";
import type {
    Automation,
    Feature,
    ProjectBaselineChoice,
    ProjectBaselineSource,
    ProjectColumnChoice,
    ProjectCostFormat,
    ProjectView,
    RevisionDisplay,
    RevisionDisplayMode,
    StampIcon,
    TaskDurationUnit,
    TimescaleUnit,
    UDocType,
} from "@docmentis/udoc-wasm";
import { allowsEdit, selectionEditKind } from "../geometry.js";
import type { SelectionCapabilities } from "../geometry.js";
import {
    commentable,
    copyAllowed,
    DEFAULT_DATE_FORMAT,
    marksShownIn,
    PAGELESS_PLANE,
    hasTable,
    hasTimescale,
    planeOfProjectView,
    projectLayoutOf,
    projectViewOf,
    panelOpenable,
    revisionDisplayOf,
    currentSheetOf,
    planeOfSheetView,
    sheetViewOf,
} from "./state.js";
import type {
    AnnotationTool,
    CommandId,
    LayoutMode,
    UIState,
    MarkupTool,
    PlaceTool,
    PresentationView,
    ProjectLayout,
    ScrollMode,
} from "./state.js";
import type { Store } from "../framework/index.js";
import type { Action } from "./actions.js";
import type { Shortcut } from "./components/controls.js";
import type { MenuHost } from "./components/menuItems.js";
import { COLUMN_TITLES } from "./components/GuideBands.js";
import { TIMESCALE_ZOOMS } from "./components/GanttPane.js";
import { PAPERS } from "./components/PrintModal.js";
import { annotationFormat, OFFICE_COMMENT_DOC_TYPES } from "./annotations.js";
import { automates } from "./data-bindings.js";
import { profileFor } from "./profiles.js";
import type { AnnotationFormat } from "./annotations.js";
import type { Message, MessageKey } from "./i18n/index.js";
import type { PrintPaper, PrintSetup } from "./print.js";
import { STANDARD_COLORS } from "./components/PaintPanel.js";
import {
    ICON_COPY,
    ICON_DELETE,
    ICON_PAGE_ADD,
    ICON_PAGE_DUPLICATE,
    ICON_ROTATE_LEFT,
    ICON_ROTATE_RIGHT,
    ICON_SECTION_ADD,
    ICON_SECTION_DOWN,
    ICON_SECTION_REMOVE,
    ICON_SECTION_RENAME,
    ICON_SECTION_UP,
    ICON_SECTIONS_COLLAPSE,
    ICON_SECTIONS_EXPAND,
    ICON_SHEET_ADD,
    ICON_SHEET_HIDE,
    ICON_SHEET_RENAME,
    ICON_SHEET_TAB_COLOR,
    ICON_SHEET_UNHIDE,
    ICON_SLIDE_ADD,
    ICON_SLIDE_HIDE,
    ICON_UNDO,
    ICON_REDO,
    ICON_SUBTOOL_TEXTBOX,
    ICON_SUBTOOL_RECTANGLE,
    ICON_SUBTOOL_ELLIPSE,
    ICON_SUBTOOL_LINE,
    ICON_SUBTOOL_ARROW,
    ICON_SUBTOOL_POLYGON,
    ICON_SUBTOOL_POLYLINE,
    ICON_SUBTOOL_CLOUD,
    ICON_NOTES,
    ICON_PREVIEW_SLIDE,
    ICON_STOP_SLIDE_PREVIEW,
    ICON_SLIDE_SHOW_FROM_BEGINNING,
    ICON_SLIDE_SHOW_FROM_CURRENT,
    ICON_PRESENTER_VIEW,
    ICON_SET_UP_SLIDE_SHOW,
    ICON_NOTES_PAGE_VIEW,
    ICON_SLIDE_MASTER_VIEW,
    ICON_NORMAL_VIEW,
    ICON_PAGES_VIEW,
    ICON_PAGELESS_VIEW,
    ICON_REVISION_DISPLAY,
    ICON_TABLE_COLUMNS,
    ICON_TABLE_FORMAT,
    ICON_PEOPLE,
    ICON_PROJECT_CALENDAR,
    ICON_PROJECT_NETWORK_DIAGRAM,
    ICON_PROJECT_RESOURCE_HISTOGRAM,
    ICON_PROJECT_RESOURCE_USAGE,
    ICON_PROJECT_TASKS,
    ICON_PROJECT_TASK_USAGE,
    ICON_TASK_DETAILS,
    ICON_PAPER_SIZE,
    ICON_TIMESCALE,
    ICON_MARKUP_OPTIONS,
    ICON_REVISIONS,
    ICON_PREVIOUS_REVISION_GROUP,
    ICON_NEXT_REVISION_GROUP,
    ICON_SHEET_NORMAL_VIEW,
    ICON_SUBTOOL_HIGHLIGHT,
    ICON_FILL,
    ICON_STROKE,
    ICON_SUBTOOL_FREEHAND,
    ICON_SUBTOOL_UNDERLINE,
    ICON_SUBTOOL_STRIKETHROUGH,
    ICON_SUBTOOL_SQUIGGLY,
    ICON_SUBTOOL_NOTE,
    ICON_SUBTOOL_STAMP,
    ICON_SHAPES,
    ICON_OPACITY,
    ICON_VIEW_SPREAD,
    ICON_VIEW_CONTINUOUS,
    ICON_VIEW_SINGLE_PAGE,
    ICON_VIEW_DOUBLE_PAGE,
    ICON_VIEW_COVER,
    ICON_VIEW_ROTATE_LEFT,
    ICON_VIEW_ROTATE_RIGHT,
    ICON_VIEW_GAPLESS,
    ICON_VIEW_PAGE_LAYOUT,
    ICON_VIEW_ROTATE,
    ICON_VIEW_SCROLLING,
    ICON_VIEW_VIEWS,
    ICON_LAYERS,
    ICON_FORMATTING_MARKS,
    ICON_HIDE_COMMENTS,
    ICON_NEW_COMMENT,
    ICON_FORMULA_BAR,
} from "./icons.js";

/**
 * The flat read-model every {@link CommandDef.enabledWhen} / {@link MenuItem.enabledWhen}
 * predicate reads — derived once per render from {@link UIState} by
 * {@link commandContext}. It carries only what *enablement* depends on: whether
 * a document is ready, undo/redo availability, and the engine's selection-command
 * capability verdict ({@link SelectionCapabilities}).
 *
 * This is the engine's half only. UI *policy* — mode scoping, host-disabled
 * commands ({@link UIState.disabledCommands}) — is applied by the toolbar
 * separately; final enablement is `enabledWhen(ctx) && uiPolicy`.
 */
export interface CommandContext {
    ready: boolean;
    /** The open document's pages — a PDF's Delete Page greys on its last. */
    pageCount: number;
    canUndo: boolean;
    canRedo: boolean;
    /** Whether the selection copies and the mode lets it ({@link copyAllowed}). */
    canCopy: boolean;
    selection: SelectionCapabilities;
    /** The features the session is entitled to — what New Comment on a slide
     *  with nothing selected is live by ({@link commentable}). */
    features: readonly Feature[];
    /** Whether every selected slide is hidden ({@link UIState.selectedSlidesHidden})
     *  — what Hide Slide reads checked by. */
    slidesHidden: boolean;
    /** Whether a slide show plays anything on the slide shown
     *  ({@link UIState.currentSlidePlays}) — what Preview is live by. */
    currentSlidePlays: boolean;
    /** Whether a slide preview plays ({@link UIState.slidePreviewing}) — what
     *  Preview, as Stop, is live by. */
    slidePreviewing: boolean;
    /** The open deck's sections as the section menu reads them: how many there
     *  are, the selected ones' indices in section order (ascending), and how
     *  many the thumbnails fold away. */
    slideSections: { count: number; selected: readonly number[]; collapsed: number };
    /** The open workbook's sheets as the sheet tab menu reads them: how many
     *  show a tab, how many are hidden (not very hidden), and the current
     *  sheet's tab colour — `#rrggbb`, `null` for none. */
    sheets: { visible: number; hidden: number; color: string | null };
    /** The extension's own state ({@link UIState.extension}) — what its
     *  commands' and menu rows' predicates read beyond the shell's. */
    extension: unknown;
    /** Whether a stand-in shows in the document's place
     *  ({@link UIState.standIn}): every command but one made for it
     *  ({@link CommandDef.whileStandIn}) is disabled. */
    standIn: boolean;
    /** The open document's type — the gate for a control that belongs to some
     *  doc types whatever is selected. */
    docType: UDocType | null;
    /** How the pages scroll — a deck's notes panel shows only while its slides
     *  show one at a time. */
    scrollMode: ScrollMode;
    /** How a deck shows — its notes panel shows only in its Normal view. */
    presentationView: PresentationView;
    /** How the pages group into spreads — the View tab's Page Layout marks it. */
    layoutMode: LayoutMode;
    /** Whether a word document shows pageless, with no pages to scroll, pair
     *  up, turn or space — the View tab's page controls grey. */
    pageless: boolean;
    /** What a word document's tracked changes show — the Review tab's menus mark
     *  it. `null` with none open. */
    revisionDisplay: RevisionDisplay | null;
    /** Whether the open document is a workbook showing a worksheet, which its
     *  View tab's Normal and Page Layout show — a chartsheet has neither. */
    sheetViews: boolean;
    /** Whether a cell is being typed into — Excel's Edit mode, which greys a
     *  workbook's views until what's typed is entered or dropped. */
    cellEntry: boolean;
    /** Whether the open PDF's layers can be shown: it has some, and its Layers
     *  panel can be opened — the View tab's Layers shows for them. */
    layersPanel: boolean;
    /** Whether the open word document's Revisions panel can be opened — the
     *  Review tab's Revisions shows for it. */
    revisionsPanel: boolean;
    /** Whether a project of the open schedule offers its Gantt a baseline to
     *  pick — the View tab's Baseline is live for one. */
    projectBaselines: boolean;
    /** Whether the open schedule's table has columns to show or hide — the
     *  View tab's Columns is live for it. */
    projectColumns: boolean;
    /** Whether the open schedule's Gantt has drawn its timescale — the View
     *  tab's Timescale is live for it. */
    ganttTimescale: boolean;
    /** The view of the open schedule, or null for any other doc type — the
     *  View tab's Baseline and Timescale show for its tasks', whose Gantt they
     *  set. */
    projectView: ProjectView | null;
    /** How the open schedule is laid out, or null for any other doc type —
     *  the View tab's Paper Size shows in Page Layout. */
    projectLayout: ProjectLayout | null;
    /** Whether the open schedule's Details panel can be opened — the View
     *  tab's Details shows for it. */
    detailsPanel: boolean;
    /** Whether the open deck's or word document's Data panel can be opened —
     *  edit mode's Automation tab's Data shows for it. */
    dataPanel: boolean;
    /** The open deck's or word document's automation part — a template's or
     *  an instance's — or null for a plain one and any other document: what
     *  the Automation tab's Make Template reads. */
    automation: Automation | null;
    /** What the Annotate tab's Format controls act on and show — the armed
     *  annotation tool's style, else the selected annotations' — or null when
     *  there is neither. A control is live when its entry is present. */
    annotation: AnnotationFormat | null;
}

/** Project the UI state onto the {@link CommandContext} the predicates read. */
export function commandContext(state: UIState): CommandContext {
    return {
        ready: state.status === "ready",
        pageCount: state.pageCount,
        // Typing into a cell isn't on the history, which waits for its save.
        canUndo: state.canUndo && state.activeCell?.entry == null,
        canRedo: state.canRedo && state.activeCell?.entry == null,
        canCopy: state.selectionCaps.copyable && copyAllowed(state),
        selection: state.selectionCaps,
        features: state.features,
        slidesHidden: state.selectedSlidesHidden,
        currentSlidePlays: state.currentSlidePlays,
        slidePreviewing: state.slidePreviewing,
        slideSections: {
            count: state.slideSections.length,
            selected: state.slideSections.flatMap((section, index) =>
                state.selectedSlideSections.includes(section.id) ? [index] : [],
            ),
            collapsed: state.slideSections.filter((section) => state.collapsedSlideSections.has(section.id)).length,
        },
        sheets: {
            visible: state.planeVisibility.filter((state) => state === "visible").length,
            hidden: state.planeVisibility.filter((state) => state === "hidden").length,
            color: state.planeColors[currentSheetOf(state)] ?? null,
        },
        extension: state.extension,
        standIn: state.standIn,
        docType: state.docType,
        scrollMode: state.scrollMode,
        presentationView: state.presentationView,
        layoutMode: state.layoutMode,
        pageless: state.docType === "wordprocessing" && state.currentPlane === PAGELESS_PLANE,
        revisionDisplay: revisionDisplayOf(state),
        sheetViews: sheetViewOf(state) !== null,
        cellEntry: state.activeCell?.entry != null,
        layersPanel: state.hasLayers && panelOpenable(state, "layers"),
        revisionsPanel: state.docType === "wordprocessing" && panelOpenable(state, "revisions"),
        projectBaselines: state.projectBaselines.length > 0,
        projectColumns: state.projectColumns.length > 0,
        ganttTimescale: state.ganttTimescale !== null,
        projectView: projectViewOf(state),
        projectLayout: projectLayoutOf(state),
        detailsPanel: state.docType === "project" && panelOpenable(state, "details"),
        dataPanel: automates(state.docType) && panelOpenable(state, "data"),
        automation: state.automation,
        annotation: annotationFormat(state),
    };
}

/**
 * A command / menu-item enablement predicate. Co-located with the command it
 * governs (see {@link COMMAND_CATALOG} / {@link SHAPE_ARRANGE_MENU}) so adding a
 * command means adding its rule, not editing a component's `if` ladder; pure
 * over the {@link CommandContext} so it is trivially unit-testable.
 */
export type EnabledWhen = (ctx: CommandContext) => boolean;

/** Enabled whenever a document is open — the default for commands that act on
 *  the document at large rather than on the selection. */
const whenReady: EnabledWhen = (c) => c.ready;

/** Enabled while the document shows pages — not a word document's pageless
 *  view — for the View tab's controls of how they scroll and are arranged. */
const whenPaged: EnabledWhen = (c) => c.ready && !c.pageless;

/** Enabled while a workbook shows a worksheet and no cell is typed into, for
 *  its View tab's Normal and Page Layout. */
const whenSheetViews: EnabledWhen = (c) => c.ready && c.sheetViews && !c.cellEntry;

/**
 * What activating a menu item does — the intent the shell turns into an edit
 * (or a UI toggle). Each variant carries its full payload, so the shell handler
 * is a switch on `kind` with no side lookup tables. `copy` puts the selection
 * on the system clipboard. `selectionEdit` commits an edit on the selection.
 * `toggleSlidesHidden` is Hide Slide: it hides the selected slides, or shows
 * them again when every one is hidden. A deck's sections: `addSlideSection`
 * starts an untitled one at the selected slides and edits its name,
 * `renameSlideSection` edits the selected one's, `moveSlideSections` moves the
 * selected ones `by` a place, `collapseSlideSections` folds every one's
 * slides away in the thumbnails, or unfolds them, and `removeAllSlideSections`
 * deletes them all, keeping the slides. A workbook's sheet tab menu acts on
 * the current sheet: `insertSheet` inserts a worksheet before it,
 * `deleteSheet` deletes it, `renameSheet` edits its name in its tab,
 * `setSheetTabColor` colours its tab `#rrggbb` or takes its colour away,
 * `hideSheet` hides it, and `unhideSheet` shows hidden sheet `sheet`.
 * `setLayoutMode` groups the pages into spreads as `mode` does.
 * `setRevisionDisplayMode` shows a word document's tracked changes in `mode`, and
 * `toggleRevisionFilter` turns one kind of them on or off.
 * `startSlideShow` plays the presentation from its first slide, or
 * `fromCurrent`, from the slide or page shown.
 * `command` presses command `id`, a toggle or an action, from the menu of a
 * tab the toolbar shows as one (`tabMenuItems`); the toolbar presses it.
 * `extension` carries an extension's own intent, which the shell hands back
 * to it (`UIExtension.menuAction`).
 */
export type MenuAction =
    | { kind: "copy" }
    | { kind: "selectionEdit"; edit: SelectionEdit }
    | { kind: "toggleSlidesHidden" }
    | { kind: "addSlideSection" }
    | { kind: "renameSlideSection" }
    | { kind: "moveSlideSections"; by: -1 | 1 }
    | { kind: "collapseSlideSections"; collapsed: boolean }
    | { kind: "removeAllSlideSections" }
    | { kind: "insertSheet" }
    | { kind: "deleteSheet" }
    | { kind: "renameSheet" }
    | { kind: "setSheetTabColor"; color: string | null }
    | { kind: "hideSheet" }
    | { kind: "unhideSheet"; sheet: number }
    | { kind: "setLayoutMode"; mode: LayoutMode }
    | { kind: "setRevisionDisplayMode"; mode: RevisionDisplayMode }
    | { kind: "setProjectView"; view: ProjectView }
    | { kind: "setProjectBaseline"; project: string; shown: ProjectBaselineSource | null }
    | { kind: "setProjectColumnShown"; field: string; shown: boolean }
    | { kind: "setProjectDateFormat"; pattern: string }
    | { kind: "setProjectDurationUnit"; unit: TaskDurationUnit | null }
    | { kind: "setProjectCostFormat"; costs: ProjectCostFormat }
    | { kind: "setPrintSetup"; setup: PrintSetup }
    | { kind: "setGanttTimescale"; unit: TimescaleUnit }
    | { kind: "toggleRevisionFilter"; filter: RevisionFilter }
    | { kind: "startSlideShow"; fromCurrent: boolean }
    | { kind: "command"; id: string }
    | { kind: "extension"; action: unknown };

/** The number a {@link MenuItem.field} row holds. */
export interface MenuField {
    /** What it is, null where there is no one number to show. Asked again once
     *  another field of the menu is set, which can change it. */
    value(c: CommandContext): number | null;
    /** The least and the most it can be: one typed past them is brought in. */
    min: number;
    max: number;
    /** What its up and down buttons, and the arrow keys, step it by: 1 where absent. */
    step?: number;
    /** The sign written after it, as `%`. Absent for a number of times. */
    unit?: string;
    /** The intent of setting it to `value`. */
    set(value: number): MenuAction;
}

/** One entry in a command's dropdown menu (see the `menu` {@link CommandRun}).
 *  An item is an *action* row (`action` set), a *submenu* row (`submenu` set —
 *  a fly-out of nested items, e.g. Arrange's Order / Align / Rotate), a *panel*
 *  row (`panel` set — a fly-out of something other than items, a color's
 *  swatches), a row of *segments* (`segments` set) or a *field* row (`field`
 *  set); exactly one of the five is present. */
export interface MenuItem<K extends string = MessageKey> {
    /** The intent dispatched when the item is activated. Absent on a submenu row. */
    action?: MenuAction;
    /** Nested items shown as a fly-out panel beside this row. Absent on an action
     *  row. A submenu row dispatches nothing itself — it opens its children. */
    submenu?: readonly MenuItem<K>[];
    /** Fill `el`, the fly-out beside this row, as it opens, in a submenu's place.
     *  A pick in it runs through `host`, as a row's does. */
    panel?: (el: HTMLElement, host: MenuHost) => void;
    /** Items side by side on this row, under its label: a setting's choices,
     *  framed as one segment button, each marked by its `activeWhen` (the View
     *  menu's Pages and Pageless), or actions as buttons (its Rotate View Left
     *  and Right). Each shows its glyph, its label its tooltip, or its label
     *  where it has none. A press keeps the menu open, rebuilt to show it. */
    segments?: readonly MenuItem<K>[];
    /** A number typed on this row, after its label: one none of the rows around
     *  it has (Effect Options' Custom). Enter sets it and dismisses the menu, and
     *  leaving the field sets it too; Escape lets what was typed go. */
    field?: MenuField;
    /** Its label: a message of the shell's — udoc-ui's, or an extension's. */
    label: Message<K>;
    /** Set only where the glyph tells this row apart from its neighbours — an
     *  alignment, a z-order move. Absent on a row its label already says, a
     *  value in a list (a spacing, a scale, an opacity), where one glyph on every
     *  row would say nothing; and where Material Symbols has no icon for it. The
     *  row then shows its label alone, in line with the rows around it. */
    icon?: string;
    /** Whether this item is enabled for the current selection (see
     *  {@link EnabledWhen}); a disabled item is greyed and inert. A submenu row
     *  is enabled when any of its children is. */
    enabledWhen: EnabledWhen;
    /** Whether the row shows at all, for one with no use where it can't run —
     *  the canvas menu's Delete over a selection that deletes nothing. Absent,
     *  it always shows, greyed by {@link enabledWhen}. A divider above a row
     *  left out goes on the next row shown. */
    shownWhen?: EnabledWhen;
    /** Draw a divider above this item — starts a new visual group. */
    separatorBefore?: boolean;
    /** For a toggle item (e.g. "Align to page"), whether it currently reads as
     *  checked. Absent on plain action items. */
    checked?: (ctx: CommandContext) => boolean;
    /**
     * For one row of a **mutually exclusive set** (the alignments, the line
     * spacings), whether it is the value the selection currently holds — the row
     * is then tinted and reports `menuitemradio` / `aria-checked`.
     *
     * Distinct from {@link checked}, which draws an on/off *switch*: a switch on
     * each of four alignments would read as four independent toggles, and none of
     * them is independently on or off — exactly one is the current value, or none
     * is (a selection whose paragraphs disagree marks nothing).
     *
     * On a submenu row, of a set split over several fly-outs, whether the
     * current value is one of its: the row is then tinted, as the value itself
     * is in the fly-out.
     */
    activeWhen?: (ctx: CommandContext) => boolean;
    /** A toggle that keeps its panel open when activated, rebuilding it so its
     *  check — and what the toggle gates — reads the new state at once (Align ▸
     *  Align to Page). Any other row dismisses the menu. */
    keepsOpen?: boolean;
}

/** The canvas context menu's Copy row — live whenever the selection copies,
 *  in view mode as in edit, but greyed in view mode when the host turns copy
 *  off. An extension's own context menu carries it too. */
export const COPY_MENU_ITEM: MenuItem = {
    action: { kind: "copy" },
    label: "contextMenu.copy",
    icon: ICON_COPY,
    enabledWhen: (c) => c.canCopy,
};

/**
 * The canvas context menu's rows — what a right-click offers in view mode, and
 * wherever an extension offers none of its own
 * (`UIExtension.contextMenuItems`). These are *acts on the selection*, not
 * properties of it: they mean the same thing for a shape, a slide, or a range
 * of text, so they belong beside the selection rather than on a toolbar tab.
 */
export const CONTEXT_MENU: readonly MenuItem[] = [COPY_MENU_ITEM];

/** A thumbnail menu row running the page edit `edit`, live while the
 *  selection allows it. */
function pageRow(label: MessageKey, icon: string, edit: SelectionEdit): MenuItem {
    return {
        action: { kind: "selectionEdit", edit },
        label,
        icon,
        enabledWhen: (c) => allowsEdit(c.selection, selectionEditKind(edit)),
    };
}

/** A thumbnail menu row running the slide edit `edit`, live while the
 *  selection allows it. */
function slideRow(label: MessageKey, icon: string, edit: SelectionEdit): MenuItem {
    return {
        action: { kind: "selectionEdit", edit },
        label,
        icon,
        enabledWhen: (c) => allowsEdit(c.selection, selectionEditKind(edit)),
    };
}

/**
 * A PDF's thumbnail menu — what a right-click on its page thumbnails offers
 * outside view mode, on the pages selected. An insert and a duplicate land
 * after the last of them. Delete is greyed with every page selected: a PDF
 * keeps one.
 */
export const PAGE_MENU: readonly MenuItem[] = [
    pageRow("thumbnails.newPage", ICON_PAGE_ADD, { family: "page", kind: "createPage", before: false }),
    pageRow("thumbnails.duplicatePage", ICON_PAGE_DUPLICATE, { family: "page", kind: "duplicatePages" }),
    {
        ...pageRow("thumbnails.rotateRight", ICON_ROTATE_RIGHT, {
            family: "page",
            kind: "rotatePages",
            clockwise: true,
        }),
        separatorBefore: true,
    },
    pageRow("thumbnails.rotateLeft", ICON_ROTATE_LEFT, { family: "page", kind: "rotatePages", clockwise: false }),
    {
        ...pageRow("thumbnails.deletePage", ICON_DELETE, { family: "page", kind: "deletePages" }),
        separatorBefore: true,
    },
];

/** An image's thumbnail menu — {@link PAGE_MENU} less New Page, as a blank
 *  image page means nothing. Duplicate is greyed but in a TIFF, the one
 *  format that holds more than one page. */
export const IMAGE_PAGE_MENU: readonly MenuItem[] = PAGE_MENU.slice(1);

/** A deck's thumbnail menu — {@link PAGE_MENU}'s twin for its slides, with
 *  Add Section, and Hide Slide, checked while every selected slide is hidden. */
export const SLIDE_MENU: readonly MenuItem[] = [
    slideRow("thumbnails.newSlide", ICON_SLIDE_ADD, { family: "slide", kind: "createSlide", layout: null }),
    slideRow("thumbnails.duplicateSlide", ICON_PAGE_DUPLICATE, { family: "slide", kind: "duplicateSlides" }),
    {
        action: { kind: "addSlideSection" },
        label: "thumbnails.addSection",
        icon: ICON_SECTION_ADD,
        enabledWhen: (c) => allowsEdit(c.selection, "slide.createSlideSection"),
    },
    {
        action: { kind: "toggleSlidesHidden" },
        label: "thumbnails.hideSlide",
        icon: ICON_SLIDE_HIDE,
        enabledWhen: (c) => allowsEdit(c.selection, "slide.setSlideHidden"),
        checked: (c) => c.slidesHidden,
        separatorBefore: true,
    },
    {
        ...slideRow("thumbnails.deleteSlide", ICON_DELETE, { family: "slide", kind: "deleteSlides" }),
        separatorBefore: true,
    },
];

/**
 * A deck's section menu — what a right-click on a section's header in the
 * thumbnails offers outside view mode, on the sections selected. A move takes
 * them, with their slides, a place up or down; Remove Section keeps the slides,
 * in the section before, so it is greyed on the first section while others
 * remain; Remove Section & Slides deletes them too; Remove All Sections keeps
 * every slide.
 */
export const SECTION_MENU: readonly MenuItem[] = [
    {
        action: { kind: "renameSlideSection" },
        label: "thumbnails.renameSection",
        icon: ICON_SECTION_RENAME,
        enabledWhen: (c) => allowsEdit(c.selection, "slideSection.renameSlideSection"),
    },
    {
        action: { kind: "moveSlideSections", by: -1 },
        label: "thumbnails.moveSectionUp",
        icon: ICON_SECTION_UP,
        enabledWhen: (c) =>
            allowsEdit(c.selection, "slideSection.reorderSlideSections") && c.slideSections.selected[0]! > 0,
        separatorBefore: true,
    },
    {
        action: { kind: "moveSlideSections", by: 1 },
        label: "thumbnails.moveSectionDown",
        icon: ICON_SECTION_DOWN,
        enabledWhen: ({ selection, slideSections: { count, selected } }) =>
            allowsEdit(selection, "slideSection.reorderSlideSections") && selected[0]! < count - selected.length,
    },
    {
        action: { kind: "collapseSlideSections", collapsed: true },
        label: "thumbnails.collapseAll",
        icon: ICON_SECTIONS_COLLAPSE,
        enabledWhen: (c) => c.slideSections.collapsed < c.slideSections.count,
        separatorBefore: true,
    },
    {
        action: { kind: "collapseSlideSections", collapsed: false },
        label: "thumbnails.expandAll",
        icon: ICON_SECTIONS_EXPAND,
        enabledWhen: (c) => c.slideSections.collapsed > 0,
    },
    {
        action: { kind: "selectionEdit", edit: { family: "slideSection", kind: "deleteSlideSections" } },
        label: "thumbnails.removeSection",
        icon: ICON_SECTION_REMOVE,
        enabledWhen: (c) => allowsEdit(c.selection, "slideSection.deleteSlideSections"),
        separatorBefore: true,
    },
    {
        action: { kind: "selectionEdit", edit: { family: "slideSection", kind: "deleteSlideSectionsWithSlides" } },
        label: "thumbnails.removeSectionAndSlides",
        icon: ICON_DELETE,
        enabledWhen: (c) => allowsEdit(c.selection, "slideSection.deleteSlideSectionsWithSlides"),
    },
    {
        action: { kind: "removeAllSlideSections" },
        label: "thumbnails.removeAllSections",
        enabledWhen: (c) => c.slideSections.count > 0,
    },
];

/** A colour swatch a menu row shows as its icon: `hex`, filled, in a hairline
 *  frame so a light one shows on the menu. */
function swatchIcon(hex: string): string {
    return (
        `<svg viewBox="0 0 20 20"><rect x="3" y="3" width="14" height="14" rx="2" fill="${hex}" ` +
        `stroke="currentColor" stroke-opacity="0.3"/></svg>`
    );
}

/**
 * A workbook's sheet tab menu — what a right-click on a sheet's tab offers
 * outside view mode, on that sheet, which the click makes current: Insert puts
 * a worksheet before it, as Excel's does; Delete and Hide are greyed while it
 * is the one sheet showing a tab, as Excel refuses them; Tab Color offers
 * Excel's standard colours; Unhide lists the hidden sheets of `state`, greyed
 * with none.
 */
export function sheetTabMenu(state: UIState): readonly MenuItem[] {
    const hidden = state.planeVisibility.flatMap((visibility, sheet) =>
        visibility === "hidden" ? [{ sheet, name: state.planeNames[sheet] ?? "" }] : [],
    );
    const color = (hex: string | null, label: MessageKey): MenuItem => ({
        action: { kind: "setSheetTabColor", color: hex },
        label,
        ...(hex !== null && { icon: swatchIcon(hex) }),
        enabledWhen: whenReady,
        activeWhen: (c) => c.sheets.color === hex,
    });
    return [
        { action: { kind: "insertSheet" }, label: "sheet.insert", icon: ICON_SHEET_ADD, enabledWhen: whenReady },
        {
            action: { kind: "deleteSheet" },
            label: "sheet.delete",
            icon: ICON_DELETE,
            enabledWhen: (c) => c.ready && c.sheets.visible > 1,
        },
        { action: { kind: "renameSheet" }, label: "sheet.rename", icon: ICON_SHEET_RENAME, enabledWhen: whenReady },
        {
            submenu: [color(null, "sheet.noColor"), ...STANDARD_COLORS.map((swatch) => color(swatch.hex, swatch.name))],
            label: "sheet.tabColor",
            icon: ICON_SHEET_TAB_COLOR,
            enabledWhen: whenReady,
            separatorBefore: true,
        },
        {
            action: { kind: "hideSheet" },
            label: "sheet.hide",
            icon: ICON_SHEET_HIDE,
            enabledWhen: (c) => c.ready && c.sheets.visible > 1,
            separatorBefore: true,
        },
        {
            submenu: hidden.map(({ sheet, name }) => ({
                action: { kind: "unhideSheet", sheet },
                label: ["sheet.hiddenName", { name }],
                enabledWhen: whenReady,
            })),
            label: "sheet.unhide",
            icon: ICON_SHEET_UNHIDE,
            enabledWhen: (c) => c.ready && c.sheets.hidden > 0,
        },
    ];
}

/** Which paint channel a Fill / Line split button edits. Decides the swatch
 *  glyph and the "No Fill" / "No Line" wording of its (later) picker panel. */
/** A paint target a color control fills: a shape's `fill` / `stroke`, or a text
 *  span's `text` color / `highlight` (the Text tab's font color and highlight).
 *  The color-picker machinery is channel-generic; `applyPaint` routes each to its
 *  own callback. */
export type PaintChannel = "fill" | "stroke" | "text" | "highlight";

/** The cover's book glyph mirrored — the cover alone on the left, the book
 *  read right to left. */
const ICON_VIEW_COVER_LEFT = ICON_VIEW_COVER.replace("<svg ", '<svg style="transform: scaleX(-1)" ');

/** How the View tab's Page Layout pairs the pages up, each with its glyph. */
const PAGE_LAYOUTS: readonly (readonly [LayoutMode, MessageKey, string])[] = [
    ["singlePage", "pageLayout.onePage", ICON_VIEW_SINGLE_PAGE],
    ["doublePage", "pageLayout.twoPages", ICON_VIEW_DOUBLE_PAGE],
    ["doublePageOddRight", "pageLayout.coverRight", ICON_VIEW_COVER],
    ["doublePageOddLeft", "pageLayout.coverLeft", ICON_VIEW_COVER_LEFT],
];

/** A heading over one row of a tab's menu (`tabMenuItems`): its name, and a
 *  glyph for the setting it sets, none of its choices', so it repeats none. */
export interface RowHeading {
    label: MessageKey;
    icon: string;
}

/** The groups of commands a tab's menu sets side by side on one row, by group,
 *  under a heading: the choices of a setting, and the view's two turns. */
export const ROW_HEADINGS: Readonly<Record<string, RowHeading>> = {
    views: { label: "commandGroup.views", icon: ICON_VIEW_VIEWS },
    scroll: { label: "commandGroup.scroll", icon: ICON_VIEW_SCROLLING },
    layout: { label: "command.pageLayout", icon: ICON_VIEW_PAGE_LAYOUT },
    rotate: { label: "commandGroup.rotate", icon: ICON_VIEW_ROTATE },
};

/** The Page Layout dropdown: one exclusive set, the current layout marked. */
const PAGE_LAYOUT_MENU: readonly MenuItem[] = PAGE_LAYOUTS.map(([mode, label, icon]) => ({
    action: { kind: "setLayoutMode", mode },
    label,
    icon,
    enabledWhen: whenPaged,
    activeWhen: (c) => c.layoutMode === mode,
}));

/** Whether the open document's pages are slides — a deck's. */
const whenSlides: EnabledWhen = (c) => profileFor(c.docType).pageNoun === "Slide";

/** The Present tab's Present dropdown: the show from the first slide it shows,
 *  or from the slide shown, which the Slide Master view has none of — a
 *  PDF's From Current Page. */
const SLIDE_SHOW_MENU: readonly MenuItem[] = [
    {
        action: { kind: "startSlideShow", fromCurrent: false },
        label: "command.slideShowFromBeginning",
        icon: ICON_SLIDE_SHOW_FROM_BEGINNING,
        enabledWhen: whenReady,
    },
    {
        action: { kind: "startSlideShow", fromCurrent: true },
        label: "command.slideShowFromCurrent",
        icon: ICON_SLIDE_SHOW_FROM_CURRENT,
        enabledWhen: (c) => c.ready && c.presentationView !== "slideMaster",
        shownWhen: whenSlides,
    },
    {
        action: { kind: "startSlideShow", fromCurrent: true },
        label: "command.slideShowFromCurrentPage",
        icon: ICON_SLIDE_SHOW_FROM_CURRENT,
        enabledWhen: whenReady,
        shownWhen: (c) => !whenSlides(c),
    },
];

/** A schedule's views, each with its name and its glyph: those of its tasks,
 *  then those of its resources. */
const PROJECT_VIEWS: readonly (readonly [ProjectView, MessageKey, string])[] = [
    ["task", "command.projectTaskView", ICON_PROJECT_TASKS],
    ["taskUsage", "command.projectTaskUsageView", ICON_PROJECT_TASK_USAGE],
    ["networkDiagram", "command.projectNetworkDiagramView", ICON_PROJECT_NETWORK_DIAGRAM],
    ["calendar", "command.projectCalendarView", ICON_PROJECT_CALENDAR],
    ["resource", "command.projectResourceView", ICON_PEOPLE],
    ["resourceUsage", "command.projectResourceUsageView", ICON_PROJECT_RESOURCE_USAGE],
    ["resourceHistogram", "command.projectResourceHistogramView", ICON_PROJECT_RESOURCE_HISTOGRAM],
];

/** The View tab's dropdown of a schedule's views: one exclusive set, the
 *  current one marked. */
const PROJECT_VIEW_MENU: readonly MenuItem[] = PROJECT_VIEWS.map(([view, label, icon]) => ({
    action: { kind: "setProjectView", view },
    label,
    icon,
    enabledWhen: whenReady,
    activeWhen: (c) => c.projectView === view,
    separatorBefore: view === "resource",
}));

/** The View tab's Baseline for `choices`: for each project, None, its planned
 *  dates where it has them, and each of its baselines, the one shown marked —
 *  under the project's name where there are several. */
function baselineMenu(choices: readonly ProjectBaselineChoice[]): readonly MenuItem[] {
    const same = (a: ProjectBaselineSource | null, b: ProjectBaselineSource | null): boolean =>
        a === b || (typeof a === "object" && typeof b === "object" && a?.baseline === b?.baseline);
    const rows = (choice: ProjectBaselineChoice): MenuItem[] => {
        const row = (shown: ProjectBaselineSource | null, label: Message): MenuItem => ({
            action: { kind: "setProjectBaseline", project: choice.project, shown },
            label,
            enabledWhen: whenReady,
            activeWhen: () => same(choice.shown, shown),
        });
        return [
            row(null, "projectBaseline.none"),
            ...(choice.planned ? [row("planned", "projectBaseline.planned")] : []),
            ...choice.baselines.map((entry) =>
                row({ baseline: entry.id }, ["projectBaseline.named", { name: entry.name }]),
            ),
        ];
    };
    if (choices.length === 1) return rows(choices[0]!);
    return choices.map((choice) => ({
        submenu: rows(choice),
        label: ["projectBaseline.named", { name: choice.name }],
        enabledWhen: whenReady,
    }));
}

/** The View tab's Timescale's names for each unit a schedule's timescale
 *  counts in below. */
const TIMESCALE_LABELS: Readonly<Record<TimescaleUnit, MessageKey>> = {
    hour: "schedule.timescaleHours",
    day: "schedule.timescaleDays",
    week: "schedule.timescaleWeeks",
    month: "schedule.timescaleMonths",
    quarter: "schedule.timescaleQuarters",
    year: "schedule.timescaleYears",
};

/** The View tab's Timescale: each unit a schedule's timescale can count in
 *  below, finest first, the one it counts in marked, and a pick zooming to
 *  it — Ctrl+wheel over its pane zooms between them. Work is known by the day,
 *  so every view but the tasks' offers no hours. Page Layout lists first the
 *  timescale fitted to a page's width, as its pages open. */
function timescaleMenu(state: UIState): readonly MenuItem[] {
    const paged = projectLayoutOf(state) === "pageLayout";
    const fitted = paged && state.printSetup.timescale === "fitted";
    const byDay = projectViewOf(state) !== "task";
    const offered = (Object.keys(TIMESCALE_ZOOMS) as TimescaleUnit[]).filter((unit) => !byDay || unit !== "hour");
    const units = offered.map(
        (unit, index): MenuItem => ({
            action: { kind: "setGanttTimescale", unit },
            label: TIMESCALE_LABELS[unit],
            enabledWhen: whenReady,
            activeWhen: () => !fitted && state.ganttTimescale === unit,
            separatorBefore: paged && index === 0,
        }),
    );
    if (!paged) return units;
    const fit: MenuItem = {
        action: { kind: "setPrintSetup", setup: { timescale: "fitted" } },
        label: "print.timescaleFitted",
        enabledWhen: whenReady,
        activeWhen: () => fitted,
    };
    return [fit, ...units];
}

/** The patterns the View tab's Format offers for dates, each with the date
 *  Tuesday 28 January 2025, 08:00 as the engine writes it by the pattern —
 *  its label. The first is the engine's {@link DEFAULT_DATE_FORMAT}. */
const DATE_FORMATS: readonly (readonly [string, string])[] = [
    [DEFAULT_DATE_FORMAT, "28-Jan-25"],
    ["yyyy-MM-dd", "2025-01-28"],
    ["MM/dd/yy", "01/28/25"],
    ["dd/MM/yy", "28/01/25"],
    ["MMM d, yyyy", "Jan 28, 2025"],
    ["d MMMM yyyy", "28 January 2025"],
    ["ddd dd-MMM-yy", "Tue 28-Jan-25"],
    ["dd-MMM-yy HH:mm", "28-Jan-25 08:00"],
];

/** The units the View tab's Format offers for durations, after As Saved:
 *  MS Project's, but for years, in which it shows no duration. */
const DURATION_UNITS: readonly (readonly [TaskDurationUnit, MessageKey])[] = [
    ["minutes", "schedule.durationsMinutes"],
    ["hours", "schedule.durationsHours"],
    ["days", "schedule.durationsDays"],
    ["weeks", "schedule.durationsWeeks"],
    ["months", "schedule.durationsMonths"],
];

/** The ways the View tab's Format offers to write amounts of money, in the
 *  file's currency: as saved, to its digits, then whole and compact. */
const COST_FORMATS: readonly (readonly [ProjectCostFormat, MessageKey])[] = [
    ["asSaved", "schedule.formatAsSaved"],
    ["whole", "schedule.costsWhole"],
    ["compact", "schedule.costsCompact"],
];

/** The View tab's Format: a submenu of the patterns of {@link DATE_FORMATS},
 *  each labelled by its example; one of the units of {@link DURATION_UNITS}
 *  after As Saved, which shows each duration in the unit it was entered in;
 *  and one of the {@link COST_FORMATS}. What the table writes by is marked
 *  in each. */
function formatMenu(dates: string, durations: TaskDurationUnit | null, costs: ProjectCostFormat): readonly MenuItem[] {
    const datesMenu = DATE_FORMATS.map(
        ([pattern, example]): MenuItem => ({
            action: { kind: "setProjectDateFormat", pattern },
            label: ["schedule.dateFormatExample", { example }],
            enabledWhen: whenReady,
            activeWhen: () => dates === pattern,
        }),
    );
    const units: readonly (readonly [TaskDurationUnit | null, MessageKey])[] = [
        [null, "schedule.formatAsSaved"],
        ...DURATION_UNITS,
    ];
    const durationsMenu = units.map(
        ([unit, label], index): MenuItem => ({
            action: { kind: "setProjectDurationUnit", unit },
            label,
            enabledWhen: whenReady,
            activeWhen: () => durations === unit,
            separatorBefore: index === 1,
        }),
    );
    const costsMenu = COST_FORMATS.map(
        ([format, label], index): MenuItem => ({
            action: { kind: "setProjectCostFormat", costs: format },
            label,
            enabledWhen: whenReady,
            activeWhen: () => costs === format,
            separatorBefore: index === 1,
        }),
    );
    return [
        { label: "schedule.formatDates", submenu: datesMenu, enabledWhen: whenReady },
        { label: "schedule.formatDurations", submenu: durationsMenu, enabledWhen: whenReady },
        { label: "schedule.formatCosts", submenu: costsMenu, enabledWhen: whenReady },
    ];
}

/** The View tab's Paper Size: the papers a schedule prints on, `paper`
 *  marked. */
function paperMenu(paper: PrintPaper): readonly MenuItem[] {
    return PAPERS.map(({ value, label }) => ({
        action: { kind: "setPrintSetup", setup: { paper: value } },
        label,
        enabledWhen: whenReady,
        activeWhen: () => paper === value,
    }));
}

/** The View tab's Columns' submenus, each with the fields of the table's own
 *  columns it holds, in order. */
const COLUMN_GROUPS: readonly (readonly [MessageKey, readonly string[]])[] = [
    ["schedule.columnsProgress", ["percentComplete", "status", "actualStart", "actualFinish"]],
    ["schedule.columnsLinks", ["predecessors", "successors"]],
    ["schedule.columnsWorkCost", ["work", "actualWork", "remainingWork", "cost", "actualCost", "remainingCost"]],
    ["schedule.columnsFloat", ["totalFloat", "freeFloat", "critical"]],
    ["schedule.columnsBaseline", ["baselineStart", "baselineFinish", "baselineDuration"]],
    ["schedule.columnsConstraints", ["constraint", "deadline"]],
];

/** The View tab's Columns for `columns`: each column a schedule's table can
 *  show, the shown ones marked, and a pick showing or hiding it. The table's
 *  own columns come first, those {@link COLUMN_GROUPS} holds in its
 *  submenus, then the file's custom fields, which the document titles, in a
 *  submenu of their own. Name, which holds the rows' toggles, always shows,
 *  so it isn't listed. */
function columnsMenu(columns: readonly ProjectColumnChoice[]): readonly MenuItem[] {
    const item = (column: ProjectColumnChoice): MenuItem => ({
        action: { kind: "setProjectColumnShown", field: column.field, shown: !column.shown },
        label:
            column.title != null
                ? ["schedule.columnNamed", { name: column.title }]
                : (COLUMN_TITLES[column.field] ?? "schedule.columnName"),
        enabledWhen: whenReady,
        activeWhen: () => column.shown,
    });
    const own = columns.filter((column) => column.title == null && column.field !== "name");
    const grouped = new Set(COLUMN_GROUPS.flatMap(([, fields]) => fields));
    const submenu = (label: MessageKey, items: readonly MenuItem[], separatorBefore: boolean): MenuItem[] =>
        items.length === 0 ? [] : [{ label, submenu: items, enabledWhen: whenReady, separatorBefore }];
    return [
        ...own.filter((column) => !grouped.has(column.field)).map(item),
        ...COLUMN_GROUPS.flatMap(([label, fields], index) =>
            submenu(label, own.filter((column) => fields.includes(column.field)).map(item), index === 0),
        ),
        ...submenu("schedule.columnsCustom", columns.filter((column) => column.title != null).map(item), true),
    ];
}

/** The kinds of change the Review tab's Markup Options turns on or off. */
export type RevisionFilter = "insertionsAndDeletions" | "formatting";

/** Enabled once the open word document's display is known. */
const whenRevisionDisplay: EnabledWhen = (c) => c.ready && c.revisionDisplay !== null;

/** The versions of a tracked document the Review tab offers. */
const REVISION_DISPLAY_MODES: readonly (readonly [RevisionDisplayMode, MessageKey])[] = [
    ["allMarkup", "revisionDisplay.allMarkup"],
    ["simpleMarkup", "revisionDisplay.simpleMarkup"],
    ["noMarkup", "revisionDisplay.noMarkup"],
    ["original", "revisionDisplay.original"],
];

/** The Review tab's versions: one exclusive set, the current one marked. */
const REVISION_DISPLAY_MENU: readonly MenuItem[] = REVISION_DISPLAY_MODES.map(([mode, label]) => ({
    action: { kind: "setRevisionDisplayMode", mode },
    label,
    enabledWhen: whenRevisionDisplay,
    activeWhen: (c) => c.revisionDisplay?.mode === mode,
}));

/** The Review tab's Markup Options: a switch per kind of change, which leave
 *  the panel open as Word's Show Markup does, since one press is rarely all
 *  that's wanted. */
const MARKUP_OPTIONS_MENU: readonly MenuItem[] = (
    [
        ["insertionsAndDeletions", "markupOptions.insertionsAndDeletions"],
        ["formatting", "markupOptions.formatting"],
    ] as const
).map(([filter, label]) => ({
    action: { kind: "toggleRevisionFilter", filter },
    label,
    enabledWhen: whenRevisionDisplay,
    checked: (c) => c.revisionDisplay?.[filter] ?? false,
    keepsOpen: true,
}));

/** The turn every page is shown at, a quarter turn `by` further clockwise. */
function turnedView(store: Store<UIState, Action>, by: 90 | 270): void {
    const rotation = ((store.getState().pageRotation + by) % 360) as 0 | 90 | 180 | 270;
    store.dispatch({ type: "SET_PAGE_ROTATION", rotation });
}

/** A row of an `armPicker`'s picker: the tool it arms, and for a stamp row the
 *  stamp that tool then drops. */
export interface PickerOption<K extends string = MessageKey> {
    tool: PlaceTool;
    icon?: string;
    label: K;
    stamp?: StampIcon;
}

/** A run of an `armGallery`'s or a `gallery`'s panel under its heading `label`. */
export interface PickerSection<K extends string = MessageKey> {
    label: K;
    options: readonly PickerOption<K>[];
}

/** Shapes offered by the Annotate tab's shape picker (`annotateShape`) — each
 *  an annotation tool. */
const ANNOTATION_SHAPE_OPTIONS: readonly PickerOption[] = (
    [
        ["rectangle", ICON_SUBTOOL_RECTANGLE, "shape.rectangle"],
        ["ellipse", ICON_SUBTOOL_ELLIPSE, "shape.ellipse"],
        ["line", ICON_SUBTOOL_LINE, "shape.line"],
        ["arrow", ICON_SUBTOOL_ARROW, "shape.arrow"],
        ["polygon", ICON_SUBTOOL_POLYGON, "shape.polygon"],
        ["polyline", ICON_SUBTOOL_POLYLINE, "shape.polyline"],
        ["cloud", ICON_SUBTOOL_CLOUD, "shape.cloud"],
    ] as const satisfies ReadonlyArray<readonly [AnnotationTool, string, MessageKey]>
).map(([tool, icon, label]) => ({ tool: { kind: "annotation", tool }, icon, label }));

/** The standard stamps (Table 181) the Annotate tab's Stamp picker
 *  (`annotateStamp`) offers, in the spec's order. */
const STAMP_OPTIONS: readonly PickerOption[] = (
    [
        ["approved", "stamp.approved"],
        ["experimental", "stamp.experimental"],
        ["notApproved", "stamp.notApproved"],
        ["asIs", "stamp.asIs"],
        ["expired", "stamp.expired"],
        ["notForPublicRelease", "stamp.notForPublicRelease"],
        ["confidential", "stamp.confidential"],
        ["final", "stamp.final"],
        ["sold", "stamp.sold"],
        ["departmental", "stamp.departmental"],
        ["forComment", "stamp.forComment"],
        ["topSecret", "stamp.topSecret"],
        ["draft", "stamp.draft"],
        ["forPublicRelease", "stamp.forPublicRelease"],
    ] as const satisfies ReadonlyArray<readonly [StampIcon, MessageKey]>
).map(([stamp, label]) => ({ tool: { kind: "annotation", tool: "stamp" }, label, stamp }));

/**
 * What activating a command does. The toolbar interprets these:
 * - `history` → undo / redo, routed to the worker via the shell's history callback.
 * - `arm` → dispatches `ARM_PLACE`, entering the transient placement pointer
 *   mode; the canvas commits and returns to `select` (Office "insert" model) —
 *   unless `sticky`, which keeps the tool armed placement after placement.
 *   Pressing an armed tool's button again disarms it.
 * - `action` → a plain button whose click `press`es — for a command of an
 *   extension's that its own code runs (New Slide, Insert ▸ Image). `cluster`
 *   bunches it as a `control`'s does: the Shape tab's Group and Ungroup. And
 *   `current`, when set, is the face its button shows for the state, as a
 *   `menu`'s: the Present tab's Preview shows Stop while a preview plays.
 * - `armPicker` → opens a sub-picker of `options` before arming: the Annotate
 *   tab's shapes or its standard stamps, an extension's own.
 * - `armGallery` → `armPicker` for a picker too long for a list: a panel of
 *   `sections`, each a heading over a grid of its options' icons, named by
 *   their tooltips — the shapes on a slide or an image.
 * - `gallery` → that panel for a choice made at once: a cell `press`es with its
 *   tool, arming nothing — the Shape tab's Change Shape.
 * - `menu` → opens a dropdown of {@link MenuItem}s (Order / Align / Rotate);
 *   selecting an item dispatches its {@link MenuAction} through the ribbon's
 *   `onMenuAction` callback. `cluster` bunches it as a `control`'s does, and
 *   `current`, when set, is the choice its button shows for the state — the
 *   View tab's Page Layout shows the current layout's glyph, and its name.
 * - `control` → a control an extension builds for its command and keeps in
 *   step with the state itself ({@link RibbonControl}) — the Text tab's font
 *   picker, its toggles, its color and list buttons. `cluster` bunches it with
 *   its neighbours of the same {@link ClusterKind} into one segmented group.
 * - `toggle` → a button that reads as pressed while `pressed` says so, and
 *   `press`es on a click — for a setting of an extension's (Show Formatting
 *   Marks), which mirrors its state, not the selection. `cluster` bunches it
 *   as a `control`'s does: a deck's Normal and Notes Page, one of which is
 *   always pressed, into a segment button.
 * - `markup` → an Annotate-tab text markup, through the ribbon's `onMarkup`:
 *   with text selected it marks it at once; else it arms its tool to mark the
 *   text the next drag selects, returning to `select` once it has. Pressing it
 *   armed puts it down.
 * - `annotationPaint` → the Annotate tab's Color / Fill dropdown: the swatch
 *   mirrors {@link CommandContext.annotation}, the panel picks the colour — and
 *   for Color the line's weight and dashes — and fires `onAnnotationStyle`.
 * - `annotationOpacity` → the Annotate tab's Opacity dropdown: the panel marks
 *   {@link CommandContext.annotation}'s opacity, sets any other and fires
 *   `onAnnotationStyle`.
 */
export type CommandRun<K extends string = MessageKey> =
    | { kind: "history"; op: HistoryOp }
    | {
          kind: "action";
          cluster?: ClusterKind;
          press(store: Store<UIState, Action>): void;
          current?(state: UIState): { icon: string; label: K };
      }
    | { kind: "arm"; tool: PlaceTool; sticky?: boolean }
    | { kind: "armPicker"; options: readonly PickerOption<K>[] }
    | { kind: "armGallery"; sections: readonly PickerSection<K>[] }
    | { kind: "gallery"; sections: readonly PickerSection<K>[]; press(tool: PlaceTool): void }
    | {
          kind: "menu";
          /** Its items, or what builds them from the state as the menu
           *  opens, for a menu whose rows are the document's own — a
           *  schedule's baselines. */
          menu: readonly MenuItem<K>[] | ((state: UIState) => readonly MenuItem<K>[]);
          cluster?: ClusterKind;
          current?(state: UIState): { icon: string; label: K };
      }
    | { kind: "control"; cluster?: ClusterKind; create(env: RibbonControlEnv): RibbonControl }
    | {
          kind: "toggle";
          cluster?: ClusterKind;
          pressed(state: UIState): boolean;
          press(store: Store<UIState, Action>): void;
      }
    | { kind: "markup"; tool: MarkupTool }
    | { kind: "annotationPaint"; channel: "color" | "fill" }
    | { kind: "annotationOpacity" };

/** Which segmented group a ribbon command bunches into: consecutive commands of
 *  one kind butt together with no gap between them — the character toggles, the
 *  color dropdowns, the paragraph controls, the arrangement controls, a table's
 *  inserts and merges.
 *  Consecutive `"segment"` toggles are the choices of one setting, one pressed
 *  at a time: they form a segment button (see `createSegmentButton`), which the
 *  ribbon never splits. */
export type ClusterKind = "toggle" | "paint" | "paragraph" | "arrange" | "table" | "segment";

/** A ribbon control an extension builds for one of its commands (a `control` {@link CommandRun}). */
export interface RibbonControl {
    /** The control's element, every focusable part of it carrying the command's
     *  id in `data-command`, which the ribbon's enablement pass greys. */
    readonly el: HTMLElement;
    /** Mirror `state` — run on each render, after the enablement pass. */
    sync?(state: UIState): void;
    /** Close an open menu of its — the ribbon closes them when it hides. */
    close?(): void;
    /** Tear down — the ribbon destroys its controls when it rebuilds. */
    destroy?(): void;
}

/** What the ribbon lends a {@link RibbonControl} it creates. */
export interface RibbonControlEnv {
    readonly store: Store<UIState, Action>;
    /** The command's label, in the shell's language. */
    readonly label: string;
    /** The colors picked lately per paint channel, most recent first — shared by
     *  every color panel on the ribbon, so the Annotate tab's Color / Fill offer
     *  what the Object tab's Line / Fill picked. */
    readonly recentPaint: Readonly<Record<PaintChannel, readonly string[]>>;
    /** Record a picked color as the most recent of `channel`'s. */
    pushRecent(channel: PaintChannel, hex: string): void;
}

export interface CommandDef<K extends string = MessageKey> {
    /** Its id: a {@link CommandId} of the shell's catalog, or an extension's own. */
    id: string;
    /** Its label: a key of the shell's messages — udoc-ui's, or an extension's. */
    label: K;
    icon: string;
    /** Visual grouping key — consecutive commands sharing a group sit together. */
    group: string;
    run: CommandRun<K>;
    /**
     * Show the {@link label} beside the glyph. Off by default: a tool band is
     * read by shape, and a labeled control costs several times an icon's
     * width. The View tab sets it on its controls, whose glyphs — a scroll, a
     * layout, a pane shown — say what they do only once you know.
     */
    labeled?: boolean;
    /** Whether it shows in its tab at all, for a command that has no use
     *  without something the document may lack — the View tab's Layers, for a
     *  PDF's layers. Absent, it always shows, greyed by {@link enabledWhen}. */
    shownWhen?: EnabledWhen;
    /** The key that runs it — the shell's own handler, which the tooltip names. */
    shortcut?: Shortcut;
    /** Whether it acts while a stand-in shows in the document's place — the
     *  stand-in's own control, a template's Preview, which turns it off. Every
     *  other command is disabled while one shows. */
    whileStandIn?: boolean;
    /** When this command is enabled, given the current {@link CommandContext}
     *  (see {@link EnabledWhen}). The toolbar ANDs this with its own UI policy
     *  (host-disabled commands, mode). Most commands just need a document
     *  ({@link whenReady}); selection-gated ones read {@link CommandContext.selection}. */
    enabledWhen: EnabledWhen;
}

/** Lay the schedule's view shown out as `layout`. */
function showProjectLayout(store: Store<UIState, Action>, layout: ProjectLayout): void {
    const view = projectViewOf(store.getState()) ?? "task";
    store.dispatch({ type: "SET_CURRENT_PLANE", plane: planeOfProjectView(view, layout) });
}

/**
 * The full command catalog. `MODE_TABS` (in state.ts) selects which of these
 * each mode's tabs surface; `disabledCommands` (host override) hides individual
 * entries.
 *
 * Most `arm`/`armPicker` commands are foundation: they enter placement pointer
 * mode, but the canvas does not yet realize the placement. `history` commands
 * (undo / redo) are fully wired.
 */
export const COMMAND_CATALOG: Record<CommandId, CommandDef> = {
    undo: {
        id: "undo",
        label: "command.undo",
        icon: ICON_UNDO,
        group: "history",
        run: { kind: "history", op: "undo" },
        enabledWhen: (c) => c.canUndo,
    },
    redo: {
        id: "redo",
        label: "command.redo",
        icon: ICON_REDO,
        group: "history",
        run: { kind: "history", op: "redo" },
        enabledWhen: (c) => c.canRedo,
    },

    // Annotate tab — the text markups, each marking what a drag selects (or the
    // text already selected), then returning to select.
    annotateHighlight: {
        id: "annotateHighlight",
        label: "command.annotateHighlight",
        icon: ICON_SUBTOOL_HIGHLIGHT,
        group: "markup",
        run: { kind: "markup", tool: "highlight" },
        enabledWhen: whenReady,
    },
    annotateUnderline: {
        id: "annotateUnderline",
        label: "command.annotateUnderline",
        icon: ICON_SUBTOOL_UNDERLINE,
        group: "markup",
        run: { kind: "markup", tool: "underline" },
        enabledWhen: whenReady,
    },
    annotateStrikeOut: {
        id: "annotateStrikeOut",
        label: "command.annotateStrikeOut",
        icon: ICON_SUBTOOL_STRIKETHROUGH,
        group: "markup",
        run: { kind: "markup", tool: "strikeOut" },
        enabledWhen: whenReady,
    },
    annotateSquiggly: {
        id: "annotateSquiggly",
        label: "command.annotateSquiggly",
        icon: ICON_SUBTOOL_SQUIGGLY,
        group: "markup",
        run: { kind: "markup", tool: "squiggly" },
        enabledWhen: whenReady,
    },

    // A sticky note, dropped with a click, and a text box, dragged out or
    // dropped with one: the text of each is typed in the popup it opens beside
    // it. A stamp, picked from the standard ones, is dropped with a click.
    annotateNote: {
        id: "annotateNote",
        label: "command.annotateNote",
        icon: ICON_SUBTOOL_NOTE,
        group: "comment",
        run: { kind: "arm", tool: { kind: "annotation", tool: "note" } },
        enabledWhen: whenReady,
    },
    annotateTextBox: {
        id: "annotateTextBox",
        label: "command.annotateTextBox",
        icon: ICON_SUBTOOL_TEXTBOX,
        group: "comment",
        run: { kind: "arm", tool: { kind: "annotation", tool: "textBox" } },
        enabledWhen: whenReady,
    },
    annotateStamp: {
        id: "annotateStamp",
        label: "command.annotateStamp",
        icon: ICON_SUBTOOL_STAMP,
        group: "comment",
        run: { kind: "armPicker", options: STAMP_OPTIONS },
        enabledWhen: whenReady,
    },

    // The tools that draw a PDF annotation. The Pen stays armed
    // stroke after stroke (a signature, a scribble), so it arms sticky; a shape
    // is placed once, like an Insert-tab shape.
    annotatePen: {
        id: "annotatePen",
        label: "command.annotatePen",
        icon: ICON_SUBTOOL_FREEHAND,
        group: "draw",
        run: { kind: "arm", tool: { kind: "annotation", tool: "pen" }, sticky: true },
        enabledWhen: whenReady,
    },
    annotateShape: {
        id: "annotateShape",
        label: "command.annotateShape",
        icon: ICON_SHAPES,
        group: "draw",
        run: { kind: "armPicker", options: ANNOTATION_SHAPE_OPTIONS },
        enabledWhen: whenReady,
    },

    // The Annotate tab's Format group — the style of the armed annotation tool,
    // else of the selected annotations. Each control is live when what it acts
    // on takes the entry it edits (see `annotationFormat`).
    annotationColor: {
        id: "annotationColor",
        label: "command.annotationColor",
        icon: ICON_STROKE,
        group: "format",
        run: { kind: "annotationPaint", channel: "color" },
        enabledWhen: (c) => c.annotation?.color !== undefined,
    },
    annotationFill: {
        id: "annotationFill",
        label: "command.annotationFill",
        icon: ICON_FILL,
        group: "format",
        run: { kind: "annotationPaint", channel: "fill" },
        enabledWhen: (c) => c.annotation?.fill !== undefined,
    },
    annotationOpacity: {
        id: "annotationOpacity",
        label: "command.annotationOpacity",
        icon: ICON_OPACITY,
        group: "format",
        // With Color and Fill: it styles the same annotation.
        run: { kind: "annotationOpacity" },
        enabledWhen: (c) => c.annotation?.opacity !== undefined,
    },

    // Present tab — a deck's slide show, the deck played full screen a slide
    // at a time as PowerPoint's Slide Show plays it, or a PDF's pages played
    // alike: one dropdown, from the first slide it shows or from the slide
    // shown (SLIDE_SHOW_MENU).
    slideShow: {
        id: "slideShow",
        label: "command.slideShow",
        icon: ICON_SLIDE_SHOW_FROM_BEGINNING,
        group: "slideShowStart",
        labeled: true,
        run: { kind: "menu", menu: SLIDE_SHOW_MENU },
        enabledWhen: whenReady,
    },
    // The show from its first slide with PowerPoint's presenter view, in a
    // window of its own, whatever Set Up Presentation says of it.
    presenterView: {
        id: "presenterView",
        label: "command.presenterView",
        icon: ICON_PRESENTER_VIEW,
        group: "slideShowStart",
        labeled: true,
        run: {
            kind: "action",
            press: (store) => store.dispatch({ type: "START_SLIDE_SHOW", slide: null, presenterView: true }),
        },
        enabledWhen: whenReady,
    },
    // How From Beginning and From Current Slide play the show, in a dialog:
    // with the presenter view or not, full screen or in window mode, and the
    // screen it fills. Its icon alone, named by its tooltip.
    setUpSlideShow: {
        id: "setUpSlideShow",
        label: "command.setUpSlideShow",
        icon: ICON_SET_UP_SLIDE_SHOW,
        group: "setUp",
        run: { kind: "action", press: (store) => store.dispatch({ type: "OPEN_SLIDE_SHOW_SETUP" }) },
        enabledWhen: whenReady,
    },

    // Present tab — a deck's slide shown, previewed where it shows as
    // PowerPoint's Preview plays it: its transition from the slide before,
    // then its animations one after another — in Normal view, a slide at a
    // time, which it switches to first. Stop while one plays. Greyed on a
    // slide that plays nothing, and in the Slide Master view, which shows no
    // slide.
    previewSlide: {
        id: "previewSlide",
        label: "command.previewSlide",
        icon: ICON_PREVIEW_SLIDE,
        group: "preview",
        run: {
            kind: "action",
            press: (store) =>
                store.dispatch({ type: store.getState().slidePreviewing ? "STOP_SLIDE_PREVIEW" : "PREVIEW_SLIDE" }),
            current: (state) =>
                state.slidePreviewing
                    ? { icon: ICON_STOP_SLIDE_PREVIEW, label: "command.stopSlidePreview" }
                    : { icon: ICON_PREVIEW_SLIDE, label: "command.previewSlide" },
        },
        enabledWhen: (c) =>
            c.slidePreviewing || (c.ready && c.presentationView !== "slideMaster" && c.currentSlidePlays),
    },

    // View tab — a deck's views, one segment button: its slides, the pages
    // its notes print on, or its slide masters and their slide layouts, the
    // one shown pressed.
    normalView: {
        id: "normalView",
        label: "command.normalView",
        icon: ICON_NORMAL_VIEW,
        group: "views",
        labeled: true,
        run: {
            kind: "toggle",
            cluster: "segment",
            pressed: (state) => state.presentationView === "normal",
            press: (store) => store.dispatch({ type: "SET_PRESENTATION_VIEW", view: "normal" }),
        },
        enabledWhen: whenReady,
    },
    notesPageView: {
        id: "notesPageView",
        label: "command.notesPageView",
        icon: ICON_NOTES_PAGE_VIEW,
        group: "views",
        labeled: true,
        run: {
            kind: "toggle",
            cluster: "segment",
            pressed: (state) => state.presentationView === "notesPage",
            press: (store) => store.dispatch({ type: "SET_PRESENTATION_VIEW", view: "notesPage" }),
        },
        enabledWhen: whenReady,
    },
    slideMasterView: {
        id: "slideMasterView",
        label: "command.slideMasterView",
        icon: ICON_SLIDE_MASTER_VIEW,
        group: "views",
        labeled: true,
        run: {
            kind: "toggle",
            cluster: "segment",
            pressed: (state) => state.presentationView === "slideMaster",
            press: (store) => store.dispatch({ type: "SET_PRESENTATION_VIEW", view: "slideMaster" }),
        },
        enabledWhen: whenReady,
    },
    // Then its notes pane under its slides, opened or closed to its edge: a
    // view setting, live whatever is selected, while the slides show one at a
    // time in the Normal view — scrolled through, or as notes pages, they show
    // no pane.
    notes: {
        id: "notes",
        label: "command.notes",
        icon: ICON_NOTES,
        group: "show",
        labeled: true,
        run: {
            kind: "toggle",
            pressed: (state) => state.notesOpen,
            press: (store) => store.dispatch({ type: "SET_NOTES_OPEN", open: !store.getState().notesOpen }),
        },
        enabledWhen: (c) => c.ready && c.scrollMode === "spread" && c.presentationView === "normal",
    },

    // View tab — a word document's views, one segment button like the
    // deck's: its pages, or its body pageless, flowed to the pane's width.
    pagesView: {
        id: "pagesView",
        label: "command.pagesView",
        icon: ICON_PAGES_VIEW,
        group: "views",
        labeled: true,
        run: {
            kind: "toggle",
            cluster: "segment",
            pressed: (state) => state.currentPlane !== PAGELESS_PLANE,
            press: (store) => store.dispatch({ type: "SET_CURRENT_PLANE", plane: 0 }),
        },
        enabledWhen: whenReady,
    },
    pagelessView: {
        id: "pagelessView",
        label: "command.pagelessView",
        icon: ICON_PAGELESS_VIEW,
        group: "views",
        labeled: true,
        run: {
            kind: "toggle",
            cluster: "segment",
            pressed: (state) => state.currentPlane === PAGELESS_PLANE,
            press: (store) => store.dispatch({ type: "SET_CURRENT_PLANE", plane: PAGELESS_PLANE }),
        },
        enabledWhen: whenReady,
    },

    // Review tab — which version of a tracked document shows, its button
    // wearing the one current, and Markup Options, an icon: which of its
    // changes are shown as such.
    revisionDisplay: {
        id: "revisionDisplay",
        label: "command.revisionDisplay",
        icon: ICON_REVISION_DISPLAY,
        group: "revisions",
        labeled: true,
        run: {
            kind: "menu",
            menu: REVISION_DISPLAY_MENU,
            current: (state) => {
                const shown = revisionDisplayOf(state)?.mode;
                const [, label] = REVISION_DISPLAY_MODES.find(([mode]) => mode === shown) ?? REVISION_DISPLAY_MODES[0]!;
                return { icon: ICON_REVISION_DISPLAY, label };
            },
        },
        enabledWhen: whenRevisionDisplay,
    },
    markupOptions: {
        id: "markupOptions",
        label: "command.markupOptions",
        icon: ICON_MARKUP_OPTIONS,
        group: "revisions",
        run: { kind: "menu", menu: MARKUP_OPTIONS_MENU },
        enabledWhen: whenRevisionDisplay,
    },
    // And the right panel's Revisions tab, listing the changes, which it
    // shows or hides as the View tab's Layers does its tab.
    revisions: {
        id: "revisions",
        label: "rightPanel.revisions",
        icon: ICON_REVISIONS,
        group: "revisions",
        labeled: true,
        run: {
            kind: "toggle",
            pressed: (state) => state.activePanel === "revisions",
            press: (store) => store.dispatch({ type: "TOGGLE_PANEL", panel: "revisions" }),
        },
        shownWhen: (c) => c.revisionsPanel,
        enabledWhen: whenRevisionDisplay,
    },
    // Then Previous and Next, by their arrows alone: on to the tracked change
    // before the selection or after it.
    previousRevisionGroup: {
        id: "previousRevisionGroup",
        label: "command.previousRevisionGroup",
        icon: ICON_PREVIOUS_REVISION_GROUP,
        group: "changes",
        run: { kind: "action", press: (store) => store.dispatch({ type: "MOVE_TO_REVISION_GROUP", forward: false }) },
        enabledWhen: whenRevisionDisplay,
    },
    nextRevisionGroup: {
        id: "nextRevisionGroup",
        label: "command.nextRevisionGroup",
        icon: ICON_NEXT_REVISION_GROUP,
        group: "changes",
        run: { kind: "action", press: (store) => store.dispatch({ type: "MOVE_TO_REVISION_GROUP", forward: true }) },
        enabledWhen: whenRevisionDisplay,
    },

    // View tab — a workbook's views of its current sheet, one segment button
    // as Excel names them: its grid, or its Page Layout view's paper. A
    // chartsheet has neither.
    sheetNormalView: {
        id: "sheetNormalView",
        label: "command.normalView",
        icon: ICON_SHEET_NORMAL_VIEW,
        group: "views",
        labeled: true,
        run: {
            kind: "toggle",
            cluster: "segment",
            pressed: (state) => sheetViewOf(state) === "normal",
            press: (store) =>
                store.dispatch({ type: "SET_CURRENT_PLANE", plane: planeOfSheetView(store.getState(), "normal") }),
        },
        enabledWhen: whenSheetViews,
    },
    sheetPageLayoutView: {
        id: "sheetPageLayoutView",
        label: "command.pageLayoutView",
        icon: ICON_PAGES_VIEW,
        group: "views",
        labeled: true,
        run: {
            kind: "toggle",
            cluster: "segment",
            pressed: (state) => sheetViewOf(state) === "pageLayout",
            press: (store) =>
                store.dispatch({ type: "SET_CURRENT_PLANE", plane: planeOfSheetView(store.getState(), "pageLayout") }),
        },
        enabledWhen: whenSheetViews,
    },

    // View tab — a schedule's views, its button wearing the one current: too
    // many for a segment button. Each shows in the layout shown.
    projectView: {
        id: "projectView",
        label: "ribbon.view",
        icon: ICON_PROJECT_TASKS,
        group: "projectViews",
        labeled: true,
        run: {
            kind: "menu",
            menu: PROJECT_VIEW_MENU,
            current: (state) => {
                const shown = projectViewOf(state);
                const [, label, icon] = PROJECT_VIEWS.find(([view]) => view === shown) ?? PROJECT_VIEWS[0]!;
                return { icon, label };
            },
        },
        enabledWhen: whenReady,
    },

    // Then the view's layouts, as a workbook's views are: its table, beside
    // its Gantt or its work over time, or its diagram or calendar, or the sheets of
    // paper it prints on.
    projectNormalLayout: {
        id: "projectNormalLayout",
        label: "command.normalView",
        icon: ICON_SHEET_NORMAL_VIEW,
        group: "views",
        labeled: true,
        run: {
            kind: "toggle",
            cluster: "segment",
            pressed: (state) => projectLayoutOf(state) === "normal",
            press: (store) => showProjectLayout(store, "normal"),
        },
        enabledWhen: whenReady,
    },
    projectPageLayout: {
        id: "projectPageLayout",
        label: "command.pageLayoutView",
        icon: ICON_PAGES_VIEW,
        group: "views",
        labeled: true,
        run: {
            kind: "toggle",
            cluster: "segment",
            pressed: (state) => projectLayoutOf(state) === "pageLayout",
            press: (store) => showProjectLayout(store, "pageLayout"),
        },
        enabledWhen: whenReady,
    },

    // View tab — how the pages scroll, one segment button: a single page at a
    // time, or a deck's slide, or one after another.
    singleScroll: {
        id: "singleScroll",
        label: "command.singleScroll",
        icon: ICON_VIEW_SPREAD,
        group: "scroll",
        labeled: true,
        run: {
            kind: "toggle",
            cluster: "segment",
            pressed: (state) => state.scrollMode === "spread",
            press: (store) => store.dispatch({ type: "SET_SCROLL_MODE", mode: "spread" }),
        },
        enabledWhen: whenPaged,
    },
    continuousScroll: {
        id: "continuousScroll",
        label: "command.continuousScroll",
        icon: ICON_VIEW_CONTINUOUS,
        group: "scroll",
        labeled: true,
        run: {
            kind: "toggle",
            cluster: "segment",
            pressed: (state) => state.scrollMode === "continuous",
            press: (store) => store.dispatch({ type: "SET_SCROLL_MODE", mode: "continuous" }),
        },
        enabledWhen: whenPaged,
    },
    // Then how they pair up, a PDF's or a word document's: one dropdown, its
    // button wearing the current layout's glyph.
    pageLayout: {
        id: "pageLayout",
        label: "command.pageLayout",
        icon: ICON_VIEW_SINGLE_PAGE,
        group: "layout",
        run: {
            kind: "menu",
            menu: PAGE_LAYOUT_MENU,
            current: (state) => {
                const [, label, icon] = PAGE_LAYOUTS.find(([mode]) => mode === state.layoutMode) ?? PAGE_LAYOUTS[0]!;
                return { icon, label };
            },
        },
        enabledWhen: whenPaged,
    },
    // The turn they're shown at, a quarter at a time — the view's, never the
    // document's.
    rotateViewLeft: {
        id: "rotateViewLeft",
        label: "command.rotateViewLeft",
        icon: ICON_VIEW_ROTATE_LEFT,
        group: "rotate",
        run: { kind: "action", press: (store) => turnedView(store, 270) },
        enabledWhen: whenPaged,
    },
    rotateViewRight: {
        id: "rotateViewRight",
        label: "command.rotateViewRight",
        icon: ICON_VIEW_ROTATE_RIGHT,
        group: "rotate",
        run: { kind: "action", press: (store) => turnedView(store, 90) },
        enabledWhen: whenPaged,
    },
    // The pages butted together, with no gaps between them — off, the gaps
    // show.
    gapless: {
        id: "gapless",
        label: "command.gapless",
        icon: ICON_VIEW_GAPLESS,
        group: "gap",
        run: {
            kind: "toggle",
            pressed: (state) => !state.showPageGap,
            press: (store) => store.dispatch({ type: "SET_SHOW_PAGE_GAP", showPageGap: !store.getState().showPageGap }),
        },
        enabledWhen: whenPaged,
    },
    // What shows beside the document: a PDF's layers, in the side panel's
    // Layers tab — only for a PDF that has some.
    layers: {
        id: "layers",
        label: "leftPanel.layers",
        icon: ICON_LAYERS,
        group: "show",
        labeled: true,
        run: {
            kind: "toggle",
            pressed: (state) => state.activePanel === "layers",
            press: (store) => store.dispatch({ type: "TOGGLE_PANEL", panel: "layers" }),
        },
        shownWhen: (c) => c.layersPanel,
        enabledWhen: whenReady,
    },
    // And a schedule's selected row, in the right panel's Details tab, which
    // it shows or hides as Layers does its tab.
    taskDetails: {
        id: "taskDetails",
        label: "rightPanel.details",
        icon: ICON_TASK_DETAILS,
        group: "show",
        labeled: true,
        run: {
            kind: "toggle",
            pressed: (state) => state.activePanel === "details",
            press: (store) => store.dispatch({ type: "TOGGLE_PANEL", panel: "details" }),
        },
        shownWhen: (c) => c.detailsPanel,
        enabledWhen: whenReady,
    },
    // What a schedule's timescale counts in below, hours to years: a pick
    // zooms the Gantt, or the grid of work, to show it, on the pages of Page
    // Layout too, a view setting that isn't saved.
    ganttTimescale: {
        id: "ganttTimescale",
        label: "command.ganttTimescale",
        icon: ICON_TIMESCALE,
        group: "show",
        labeled: true,
        run: { kind: "menu", menu: timescaleMenu },
        shownWhen: (c) => c.projectView !== null && hasTimescale(c.projectView),
        enabledWhen: (c) => c.ready && (c.ganttTimescale || c.projectLayout === "pageLayout"),
    },
    // The paper a schedule prints on, while Page Layout shows it: the print
    // setup's, as the print dialog sets it too.
    projectPaper: {
        id: "projectPaper",
        label: "print.paperSize",
        icon: ICON_PAPER_SIZE,
        group: "show",
        labeled: true,
        run: { kind: "menu", menu: (state) => paperMenu(state.printSetup.paper) },
        shownWhen: (c) => c.projectLayout === "pageLayout",
        enabledWhen: whenReady,
    },
    // Which baseline a schedule's Gantt draws under its bars: none, its
    // tasks' planned dates (P6's) or one of its baselines, for each project
    // that offers one — a submenu each where the schedule has several.
    ganttBaseline: {
        id: "ganttBaseline",
        label: "command.ganttBaseline",
        icon: ICON_REVISION_DISPLAY,
        group: "show",
        labeled: true,
        run: { kind: "menu", menu: (state) => baselineMenu(state.projectBaselines) },
        shownWhen: (c) => c.projectView === "task",
        enabledWhen: (c) => c.ready && c.projectBaselines,
    },
    // Which columns a schedule's table shows: a check for each, which shows
    // or hides it, a view setting that isn't saved.
    tableColumns: {
        id: "tableColumns",
        label: "command.tableColumns",
        icon: ICON_TABLE_COLUMNS,
        group: "show",
        labeled: true,
        run: { kind: "menu", menu: (state) => columnsMenu(state.projectColumns) },
        shownWhen: (c) => c.projectView !== null && hasTable(c.projectView),
        enabledWhen: (c) => c.ready && c.projectColumns,
    },
    // How a schedule's views write their dates, durations and costs: a pick
    // of patterns, each shown by its example, of units and of ways to write
    // money, view settings that aren't saved.
    projectFormat: {
        id: "projectFormat",
        label: "command.projectFormat",
        icon: ICON_TABLE_FORMAT,
        group: "show",
        labeled: true,
        run: {
            kind: "menu",
            menu: (state) => formatMenu(state.projectDateFormat, state.projectDurationUnit, state.projectCostFormat),
        },
        enabledWhen: (c) => c.ready && (c.projectColumns || (c.projectView !== null && !hasTable(c.projectView))),
    },
    // A word document's or a deck's formatting marks, as Word's toggle and
    // its key show them.
    formattingMarks: {
        id: "formattingMarks",
        label: "command.formattingMarks",
        icon: ICON_FORMATTING_MARKS,
        group: "show",
        run: {
            kind: "toggle",
            pressed: (state) => state.showFormattingMarks,
            press: (store) =>
                store.dispatch({ type: "SET_SHOW_FORMATTING_MARKS", visible: !store.getState().showFormattingMarks }),
        },
        shortcut: { key: "8", shift: true },
        enabledWhen: (c) => c.ready && marksShownIn(c.docType),
    },
    // A Word, Excel or PowerPoint document's comments on its pages — each
    // thread's marker and its text's highlight — hidden while pressed.
    hideCommentMarkup: {
        id: "hideCommentMarkup",
        label: "command.hideCommentMarkup",
        icon: ICON_HIDE_COMMENTS,
        group: "show",
        run: {
            kind: "toggle",
            pressed: (state) => !state.showComments,
            press: (store) => store.dispatch({ type: "SET_SHOW_COMMENTS", visible: !store.getState().showComments }),
        },
        enabledWhen: (c) => c.ready && OFFICE_COMMENT_DOC_TYPES.has(c.docType ?? ""),
    },
    // New Comment, on a word document's Review tab in every mode, and in edit
    // mode on a deck's Slide tab and a workbook's Cell tab: the comments panel
    // opens on its field for a new thread, which Save opens on what is
    // selected — on a slide with nothing selected, the slide. Gone, as the
    // Annotate tab is, from a session that may not annotate.
    newComment: {
        id: "newComment",
        label: "comments.new",
        icon: ICON_NEW_COMMENT,
        group: "comment",
        run: {
            kind: "action",
            press: (store) => {
                store.dispatch({ type: "NEW_COMMENT" });
                store.dispatch({ type: "OPEN_PANEL", panel: "comments" });
            },
        },
        shownWhen: (c) => c.features.includes("annotation"),
        enabledWhen: (c) => c.ready && commentable(c.selection, c.docType, c.presentationView, c.features),
    },
    // A workbook's formula bar above its grid.
    formulaBar: {
        id: "formulaBar",
        label: "command.formulaBar",
        icon: ICON_FORMULA_BAR,
        group: "show",
        labeled: true,
        run: {
            kind: "toggle",
            pressed: (state) => state.formulaBarVisible,
            press: (store) =>
                store.dispatch({ type: "SET_FORMULA_BAR_VISIBLE", visible: !store.getState().formulaBarVisible }),
        },
        enabledWhen: (c) => c.ready && c.docType === "spreadsheet",
    },
};
