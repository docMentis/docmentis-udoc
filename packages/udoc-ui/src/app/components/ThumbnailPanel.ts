import type { SlideBindingLevel, SlideMasterSummary } from "@docmentis/udoc-wasm";
import { subscribeSelector } from "../../framework/index.js";
import type { Store } from "../../framework/index.js";
import { allowsEdit } from "../../geometry.js";
import type { SelectMode } from "../../geometry.js";
import type { SelectionEdit, SlideSectionRun } from "../../worker/protocol.js";
import { THUMBNAIL_DROPPED } from "../../worker/WorkerClient.js";
import type { WorkerClient } from "../../worker/WorkerClient.js";
import type { Action } from "../actions.js";
import { IMAGE_PAGE_MENU, PAGE_MENU, SECTION_MENU, SLIDE_MENU } from "../commands.js";
import type { MenuItem } from "../commands.js";
import { ICON_CHEVRON_DOWN, ICON_CHEVRON_RIGHT, ICON_SLIDE_PLAYS } from "../icons.js";
import { reorderTo } from "../page-order.js";
import { slideDropLevel } from "../slide-drop-level.js";
import {
    BAR_H,
    BRACKET_TICK,
    ROOM,
    bindingRings,
    bracketGap,
    coveringTick,
    emptiesAt,
    holdsSlides,
    roomAbove,
    roomBelow,
    roomForEmpties,
    sideRoom,
    stackBars,
} from "../strip-bindings.js";
import { rowsToMount, pageForKey, pageRows, thumbnailRows } from "../thumbnail-rows.js";
import { shownPageCountBefore, showsPage } from "../page-subset.js";
import type { ThumbnailRow } from "../thumbnail-rows.js";
import { VIEW_MODE, firstPageNumber, thumbnailPlane } from "../state.js";
import type { SlideBindingRun } from "../state.js";
import type { UIState } from "../state.js";
import { profileFor } from "../profiles.js";
import type { I18n } from "../i18n/index.js";
import { madeByKey } from "../menu-key.js";
import { MAC } from "./controls.js";
import { slideNumber } from "../../slide-number.js";
import { uniqueId } from "../unique-id.js";

/**
 * The left panel's Thumbnails tab: a scrollable strip of page (slide) previews
 * that navigates the document. The counterpart of the previous udoc-viewer's
 * read-only panel, but built for a document whose page list may **not** be
 * known up front — a flow document's page count grows as the engine composes —
 * and whose page sizes change under edits, so it can't pre-size one item per
 * page like the viewer.
 *
 * Instead it virtual-scrolls incrementally:
 *
 *  - The scroll extent is sized from the page count (`state.pageCount`): the
 *    document's total where the engine knows it up front (a PDF, a
 *    presentation), else the composed prefix, growing with it.
 *  - Each item's height starts from a typical-aspect estimate and is corrected
 *    once its real page size arrives (lazily, from `pageDisplaySize`), so a
 *    uniform-size document settles to an exact extent after the first measure.
 *  - Only the items in (or near) the viewport, and the current page's, are in
 *    the DOM and only those request renders; the rest are spacer-backed
 *    offsets. The others recycle; their bitmaps stay in the
 *    {@link WorkerClient} LRU cache.
 *
 * Bidirectional current-page sync rides on existing seams: the worker streams
 * the current page into `state.pageIndex` (so the strip never re-derives it), and a
 * click or an arrow key dispatches `NAVIGATE_TO_PAGE`, which the shell already
 * forwards to the engine.
 *
 * Outside view mode, for a doc type whose pages are picked whole (a PDF's
 * pages, a deck's slides — the profile's `pageSelection`), the strip is also
 * where pages are selected and edited. A press selects the page, Ctrl/Cmd
 * toggles it, Shift selects the run from the last press, and an arrow key picks
 * the page it goes to, with Shift the run to it; the engine holds the
 * selection, and its `pages` come back marked as the current page is. A
 * right-click opens the page menu on the selection, and a drag lifts the
 * selected pages out of the strip, stacked, to drop them in a gap.
 *
 * A deck's hidden slides, which its slide show skips, are faded in every mode,
 * their number struck through; and a slide a slide show plays anything on — a
 * transition, an animation — carries a Preview mark, which plays it in place.
 * Both are read, like the sizes, as their items mount. A deck numbers its
 * slides as PowerPoint does, in a column left of each, the mark under the
 * number; every other document numbers its pages under them.
 *
 * A deck's sections head their slides in every mode, each header folding its
 * slides away or back — so the strip is a list of rows, a page's or a header's,
 * not of pages.
 *
 * In a deck's Slide Master view the strip shows the slide masters' plane
 * instead, as PowerPoint's does: each slide master numbered, its slide layouts
 * smaller under it, indented and joined to it, each named by its layout. It
 * only navigates there: no page is picked, and no section heads them. Picking, a press on a header selects the section, with the
 * toggle key and Shift as on a page; a right-click opens the section menu, a
 * double-click edits its name in place, and a drag lifts the selected sections
 * out, stacked, to drop them with their slides between two others.
 */

/** The edits the strip makes and the menu it opens, run by the shell. */
export interface ThumbnailPanelCallbacks {
    /** Commit a page edit on the selection — a drop's reorder. */
    onSelectionEdit: (edit: SelectionEdit) => Promise<void>;
    /** Rename the deck's section `id` to `name` — its header's name edited. */
    onRenameSection: (id: string, name: string) => Promise<void>;
    /** Open the context menu of `rows` at viewport `(x, y)`, by a key or not. */
    onContextMenu: (x: number, y: number, rows: readonly MenuItem<string>[], byKey: boolean) => void;
    /** The label of the run `id` of `state.slideBindingRuns` pressed, its box
     *  `anchor` in the viewport. */
    onSlideBindingRun?: (id: string, anchor: DOMRect) => void;
}

/** Items above/below the viewport kept mounted, so a small scroll reveals a
 *  pre-rendered thumbnail instead of a blank one. */
const OVERSCAN = 3;
/** Constant inset from each strip edge to the card (matches `left`/`right` in
 *  styles.ts), so the edge gap never changes with panel width. */
const SIDE_PAD = 12;
/** Top padding above the first item. */
const TOP_PAD = 12;
/** Label area under each thumbnail (the page-number text plus its top gap) —
 *  but a deck's, whose number stands beside its slide. */
const LABEL_H = 18;
/** The column left of a deck's slide its number and Preview mark stand in, at
 *  its top, as PowerPoint numbers its slides (matches the numbered-left card's
 *  extra `padding-left` in styles.ts). */
const NUMBER_GUTTER = 16;
/** Padding inside the card, around the page and below the label — the gap
 *  between the card edge and the page (matches the `padding` in styles.ts). */
const CARD_PAD = 12;
/** Gap between rows — cards, and a section's header and its first slide: part
 *  of the slot height, but outside the card box so the hover/active fill never
 *  touches the neighbouring card. */
const GAP = 12;
/** The SVG namespace the slide binding brackets are drawn in. */
const SVG_NS = "http://www.w3.org/2000/svg";
/** Height of a section's header (matches the `height` in styles.ts). */
const SECTION_H = 24;
/** Where the drop line starts, from the strip's left edge (matches the
 *  `left` in styles.ts), and how far it indents for each slide binding place
 *  a drop of slides lands inside — the pointer's distance from that edge
 *  picking the depth in the same steps, CSS px. */
const DROP_INSET = 12;
const DROP_INDENT = 16;
/** How far a slide layout's card is indented under its slide master's, in the
 *  Slide Master view (matches the layout card's `left` in styles.ts). */
const LAYOUT_INDENT = 24;
/** Fallback aspect (width / height) before any page is measured — US Letter
 *  portrait, a reasonable guess that self-corrects on the first real measure. */
const DEFAULT_ASPECT = 612 / 792;
/** How far (px) a press travels before it becomes a drag. */
const DRAG_THRESHOLD = 4;
/** The band (px) at the strip's top and bottom where a drag scrolls it. */
const AUTOSCROLL_EDGE = 32;
/** The fastest a drag scrolls the strip, in px per frame, at its very edge. */
const AUTOSCROLL_SPEED = 16;
/** The most cards a drag's lifted stack shows, however many pages it carries. */
const GHOST_CARDS = 3;
/** How far (px) down and right each card of the stack sits from the one above. */
const GHOST_STEP = 6;
/** How far (degrees) each card of the stack turns from the one above, fanning
 *  the pages out behind the top one. */
const GHOST_FAN = 4;

/** One mounted thumbnail's DOM + the render state that gates redundant work. */
interface ThumbItem {
    container: HTMLDivElement;
    canvas: HTMLCanvasElement;
    /** The number under the page: its own, or its slide master's. */
    label: HTMLDivElement;
    /** The Preview mark under the number, shown on a slide that plays
     *  anything. */
    play: HTMLButtonElement;
    /** Cache key (`page:scale`) last drawn, so an unchanged re-show is a no-op. */
    drawnKey: string | null;
}

/** One mounted section header's DOM. */
interface SectionHeader {
    container: HTMLDivElement;
    /** Folds the section's slides away, or back. */
    toggle: HTMLButtonElement;
    name: HTMLSpanElement;
    /** How many slides it holds, shown while they're folded away. */
    count: HTMLSpanElement;
    /** The field editing its name, while it is. */
    input: HTMLInputElement | null;
}

interface ThumbnailSlice {
    /** The plane the strip shows ({@link thumbnailPlane}). */
    plane: number;
    pageCount: number;
    /** Whether `pageCount` is the document's total (`state.pageCountKnown`). */
    pageCountKnown: boolean;
    /** The pages the document shows (`state.pageSubset`), null for every
     *  page; the slide masters' view shows every page. */
    pageSubset: readonly number[] | null;
    /** The number the first page has ({@link firstPageNumber}). */
    firstPageNumber: number;
    /** The current page's index (`state.pageIndex`). */
    currentPage: number;
    /** Bumped on each new document open — forces a full rebuild. */
    generation: number;
    /** Whether a press picks pages — outside view mode, in a doc type whose
     *  pages are picked whole. */
    picking: boolean;
    /** The selected pages (`state.selectedPages`). */
    selectedPages: readonly number[];
    /** The deck's sections (`state.slideSections`). */
    sections: readonly SlideSectionRun[];
    /** The sections folded away (`state.collapsedSlideSections`). */
    collapsed: ReadonlySet<string>;
    /** The selected sections (`state.selectedSlideSections`). */
    selectedSections: readonly string[];
    /** The section whose name is being edited (`state.renamingSlideSection`). */
    renaming: string | null;
    /** The deck's slide masters, in its Slide Master view (`state.slideMasters`);
     *  none in any other. */
    slideMasters: readonly SlideMasterSummary[];
    /** The runs of slides bracketed beside them (`state.slideBindingRuns`);
     *  none off the slides' plane. */
    bindingRuns: readonly SlideBindingRun[];
}

/** No sections, and no slide masters: what the strip shows of each outside
 *  the view that has them. */
const NO_SECTIONS: readonly SlideSectionRun[] = [];
const NO_SLIDE_MASTERS: readonly SlideMasterSummary[] = [];
const NO_BINDING_RUNS: readonly SlideBindingRun[] = [];

const EMPTY_SLICE: ThumbnailSlice = {
    plane: 0,
    pageCount: 0,
    pageCountKnown: false,
    pageSubset: null,
    firstPageNumber: 1,
    currentPage: 0,
    generation: -1,
    picking: false,
    selectedPages: [],
    sections: [],
    collapsed: new Set(),
    selectedSections: [],
    renaming: null,
    slideMasters: NO_SLIDE_MASTERS,
    bindingRuns: NO_BINDING_RUNS,
};

function selectSlice(state: UIState): ThumbnailSlice {
    const plane = thumbnailPlane(state);
    // Off the first plane, the strip shows a deck's slide masters.
    const masters = plane !== 0;
    return {
        plane,
        pageCount: state.pageCount,
        pageCountKnown: state.pageCountKnown,
        pageSubset: masters ? null : state.pageSubset,
        firstPageNumber: firstPageNumber(state),
        currentPage: state.pageIndex,
        generation: state.docGeneration,
        picking: !masters && state.mode !== VIEW_MODE && profileFor(state.docType).pageSelection,
        selectedPages: state.selectedPages,
        sections: masters ? NO_SECTIONS : state.slideSections,
        collapsed: state.collapsedSlideSections,
        selectedSections: state.selectedSlideSections,
        renaming: state.renamingSlideSection,
        slideMasters: masters ? state.slideMasters : NO_SLIDE_MASTERS,
        bindingRuns: masters ? NO_BINDING_RUNS : state.slideBindingRuns,
    };
}

/** What a page of the slide masters' plane is: a slide master, by its number
 *  in the deck (1-based), or one of its slide layouts, by its name. */
type MasterPage = { kind: "slideMaster"; number: number } | { kind: "slideLayout"; name: string | null; last: boolean };

/** What each page of the slide masters' plane is, by page, as `slideMasters`
 *  lays them out — none for a page past them. */
export function masterPages(slideMasters: readonly SlideMasterSummary[]): Map<number, MasterPage> {
    const pages = new Map<number, MasterPage>();
    slideMasters.forEach((slideMaster, index) => {
        pages.set(slideMaster.page, { kind: "slideMaster", number: index + 1 });
        slideMaster.slideLayouts.forEach((slideLayout, layout) => {
            pages.set(slideMaster.page + 1 + layout, {
                kind: "slideLayout",
                name: slideLayout.name,
                last: layout === slideMaster.slideLayouts.length - 1,
            });
        });
    });
    return pages;
}

/** What `page`, of the slide masters' plane, is called. */
export function masterPageName(i18n: I18n, page: MasterPage): string {
    if (page.kind === "slideMaster") return i18n.t("thumbnails.slideMaster", { number: page.number });
    return page.name ? i18n.t("thumbnails.slideLayout", { name: page.name }) : i18n.t("thumbnails.untitledSlideLayout");
}

/** No modifier keys: a press that selects one page or section alone. */
const NO_KEYS = { ctrlKey: false, metaKey: false, shiftKey: false };

/** What a press is on: a page's thumbnail, or a section's header — the
 *  section by its index. */
type PressTarget = { kind: "page"; page: number } | { kind: "section"; section: number };

/** A press on a thumbnail or a section's header, while it may still become a
 *  drag. */
interface Press {
    pointerId: number;
    target: PressTarget;
    startX: number;
    startY: number;
    /** No Shift or toggle key: only a plain press drags. */
    plain: boolean;
    /** A plain press on a page (a section) already selected: on release without
     *  a drag it narrows the selection to it; a drag moves the whole selection. */
    narrowOnRelease: boolean;
    /** Past the threshold: moving the selected pages, or sections. */
    dragging: boolean;
    /** The index the first of them would take, dropped where the line shows
     *  ({@link reorderTo}), or `null` where a drop moves nothing. */
    to: number | null;
    /** The section a drop of a deck's slides puts them in, by index — `null`
     *  where they join the section of the slide they land behind. */
    toSection: number | null;
    /** The slide binding place level a drop of a deck's slides lands them at,
     *  as the drop line shows it — `null` where none is open there, which
     *  leaves the landing to the edit. */
    bindingLevel: SlideBindingLevel | null;
    /** The pointer's last viewport point, for the stack to follow and the
     *  autoscroll's re-aim. */
    clientX: number;
    clientY: number;
    /** The stack of the selected pages, or sections, a drag lifts out of the
     *  strip. */
    ghost: Ghost | null;
}

/** The selected pages, or sections, lifted out of the strip by a drag: their
 *  stacked thumbnails, or headers, following the pointer over the whole
 *  shell. */
interface Ghost {
    el: HTMLElement;
    /** The shell root it is parented on and placed against. */
    root: HTMLElement;
    /** Where the pointer holds the top card, from its top-left corner (px). */
    grabX: number;
    grabY: number;
}

export function createThumbnailPanel(i18n: I18n, callbacks: ThumbnailPanelCallbacks) {
    const el = document.createElement("div");
    el.className = "udoc-thumbnail-panel";
    el.setAttribute("role", "listbox");
    el.setAttribute("aria-label", i18n.t("thumbnails.pages"));
    el.tabIndex = 0;

    // A full-extent spacer the absolutely-positioned items float over, so the
    // scrollbar reflects the whole composed strip while only the window is in
    // the DOM.
    const sizer = document.createElement("div");
    sizer.className = "udoc-thumbnail-sizer";
    el.appendChild(sizer);

    // The line a drag shows in the gap the selection would drop into.
    const dropMarker = document.createElement("div");
    dropMarker.className = "udoc-thumbnail-drop";
    dropMarker.setAttribute("aria-hidden", "true");
    dropMarker.hidden = true;
    sizer.appendChild(dropMarker);
    // The deck's slide binding places, bracketed around the cards they hold
    // and named on bars over them (drawBindingLayer).
    const bindingLayer = document.createElement("div");
    bindingLayer.className = "udoc-thumbnail-bindings";
    sizer.appendChild(bindingLayer);

    let store: Store<UIState, Action> | null = null;
    let client: WorkerClient | null = null;
    let mounted = false;

    /** What the id of each row starts with. */
    const rowIdPrefix = uniqueId("thumb");
    let slice: ThumbnailSlice = EMPTY_SLICE;
    /** The selected pages, as a set. */
    let selected: ReadonlySet<number> = new Set();
    /** Where a run picked with Shift starts: the page last picked without it. */
    let anchorPage: number | null = null;
    /** Where a Shift press on a header starts its run of sections: the section
     *  last pressed or toggled. */
    let anchorSection: number | null = null;
    /** The press in progress, if any. */
    let press: Press | null = null;
    /** The drag's autoscroll frame, while one is scheduled. */
    let autoscrollRaf: number | null = null;
    /** Mounted items by 0-based page index. */
    const items = new Map<number, ThumbItem>();
    /** Mounted section headers by section id. */
    const headers = new Map<string, SectionHeader>();
    /** The strip's rows, in order: the pages, and the sections' headers. */
    let rows: ThumbnailRow[] = [];
    /** The row each page shows in, or the header's of the section folding it
     *  away ({@link pageRows}). */
    let rowOf: number[] = [];
    /** The row of each section's header, by section index. */
    let sectionRows: number[] = [];
    /** What each page is, in the Slide Master view; empty in any other. */
    let roles = new Map<number, MasterPage>();
    /** Page sizes (document points) by page index — drives aspect + scale. */
    const sizes = new Map<number, { w: number; h: number }>();
    /** The pages whose size in {@link sizes} has been read since the document
     *  last changed. An edit can resize a page (a rotate) or put another one at
     *  its index (a move, an insert), so each change re-reads them as they show. */
    const measured = new Set<number>();
    /** Bumped on each document change, so a size or show read sent before it
     *  is dropped. */
    let changeGeneration = 0;
    /** In-flight `pageDisplaySize` size probes, so we don't fire duplicates. */
    const sizing = new Set<number>();
    /** A deck's slides read hidden from its slide show, by page index. */
    const hidden = new Set<number>();
    /** A deck's slides read to play a transition or an animation, by page
     *  index. */
    const playing = new Set<number>();
    /** The slides whose show — and whether they play — has been read since the
     *  deck last changed: a hide changes it, and a move or an insert puts
     *  another slide at the index. */
    const showRead = new Set<number>();
    /** Slides whose show is being read, so a read isn't sent twice. */
    const showReading = new Set<number>();
    /** Most recent measured aspect — the estimate for not-yet-measured pages. */
    let typicalAspect = DEFAULT_ASPECT;

    /** Prefix-sum of row slot heights: `offsets[i]` is the top of row `i`,
     *  `offsets[rows.length]` the total extent. Rebuilt when the geometry shifts. */
    let offsets: number[] = [TOP_PAD];
    /** How many rings of runs stand inside each slide binding run, by id
     *  ({@link bindingRings}), as last laid out. */
    let rings: ReadonlyMap<string, number> = new Map();
    /** How far the cards stand from the strip's sides: past the outermost
     *  binding brackets, where there are any. */
    let sidePad = SIDE_PAD;
    /** The strip's inner width the rows were last laid out at. */
    let stripWidth = 0;
    /** The width the pages fill, in CSS px: the strip's, less the card's
     *  insets — beside the scrollbar, while the strip overflows. */
    let thumbWidth = 0;
    /** The strip's inner width in CSS px with no scrollbar, and with one —
     *  the same where scrollbars overlay the content, as macOS's do. Each is
     *  read with the scrollbar forced off or on, so neither depends on
     *  whether one shows. */
    let widthWithoutScrollbar = 0;
    let widthWithScrollbar = 0;
    /** The strip's inner height in CSS px. */
    let stripHeight = 0;
    /** Whether a key folded the current page's section away, or back, so that
     *  the page's row, another one then, comes into view. */
    let foldedByKey = false;

    /** Whether one page is called a slide in the open document — in a deck. */
    const slides = (): boolean => profileFor(store?.getState().docType ?? null).pageNoun === "Slide";

    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));

    // --- geometry --------------------------------------------------------

    function aspect(page: number): number {
        const s = sizes.get(page);
        return s ? s.w / s.h : typicalAspect;
    }

    /** Whether page `page` is a slide layout, indented under its slide master
     *  with no label. */
    function isLayout(page: number): boolean {
        return roles.get(page)?.kind === "slideLayout";
    }

    /** The width page `page` is drawn at: the strip's, a deck's slide its
     *  number's column narrower, and a slide layout its indent narrower again. */
    function pageWidth(page: number): number {
        const inset = (isLayout(page) ? LAYOUT_INDENT : 0) + (slides() ? NUMBER_GUTTER : 0);
        return Math.max(0, thumbWidth - inset);
    }

    /** Card height of one item: the padded box the tint/outline hugs — the
     *  scaled thumbnail plus its vertical padding and the label under it (a
     *  deck's stands beside it, and a slide layout has none), but *not* the
     *  inter-card gap. */
    function cardHeight(page: number): number {
        const inner = (isLayout(page) || slides() ? 0 : LABEL_H) + 2 * CARD_PAD;
        if (thumbWidth <= 0) return inner;
        return Math.round(pageWidth(page) / aspect(page)) + inner;
    }

    /** The height of row `index`'s card or header, without the gap below it. */
    function contentHeight(row: ThumbnailRow): number {
        return row.kind === "page" ? cardHeight(row.page) : SECTION_H;
    }

    /** Slot height of row `index`: its card or header, and the gap below it. */
    function rowHeight(index: number): number {
        return offsets[index + 1]! - offsets[index]!;
    }

    /** The gap below row `index`: GAP, or more where the slide binding places
     *  need it — below a card, for the brackets it ends and the empty runs
     *  standing after it; above the next card, for the brackets and bars of
     *  the runs it begins. */
    function gapBelow(index: number): number {
        const row = rows[index]!;
        const next = rows[index + 1];
        let room = 0;
        if (row.kind === "page") {
            room += roomBelow(slice.bindingRuns, rings, row.page) + roomForEmpties(slice.bindingRuns, row.page + 1);
        }
        if (next?.kind === "page") room += roomAbove(slice.bindingRuns, rings, next.page);
        return Math.max(GAP, room);
    }

    /** Rebuild the rows from the page count, the sections and their folds, and
     *  what each page is from the slide masters. */
    function rebuildRows(): void {
        roles = masterPages(slice.slideMasters);
        const shows = (page: number): boolean => showsPage(slice.pageSubset, page);
        rows = thumbnailRows(slice.pageCount, slice.sections, slice.collapsed, shows);
        rowOf = pageRows(slice.pageCount, rows, slice.sections, shows);
        sectionRows = slice.sections.map(() => -1);
        rows.forEach((row, index) => {
            if (row.kind === "section") sectionRows[row.section] = index;
        });
    }

    /** Rebuild the offset prefix-sums from the current rows and sizes, the
     *  pages filling the strip's whole width while they come out shorter than
     *  it, else the width beside its scrollbar — which is then kept on, even
     *  where the narrower pages would fit, as a browser keeps one on content
     *  it narrowed. Were the width to follow the scrollbar, a strip about the
     *  panel's height would bring it, narrow its pages to fit, lose it, widen
     *  them back, and so on every frame. */
    function rebuildOffsets(): void {
        layOutRows(widthWithoutScrollbar);
        // `clientHeight` is rounded: a whole px shorter, the strip surely fits.
        const scrollbar = widthWithScrollbar < widthWithoutScrollbar && offsets[rows.length]! + TOP_PAD >= stripHeight;
        if (scrollbar) layOutRows(widthWithScrollbar);
        el.classList.toggle("udoc-thumbnail-panel--scrollbar", scrollbar);
        sizer.style.height = `${offsets[rows.length]! + TOP_PAD}px`;
        drawBindingLayer();
    }

    /** Size the pages to fill `width`, the strip's inner width, and sum the
     *  rows' offsets at it. */
    function layOutRows(width: number): void {
        // The cards stand clear of the strip's sides by SIDE_PAD, or by more
        // where slide binding brackets stand beside them.
        stripWidth = width;
        rings = bindingRings(slice.bindingRuns);
        sidePad = Math.max(SIDE_PAD, sideRoom(rings));
        // The page fills the card: the width less the card's side inset and
        // its own horizontal padding (CARD_PAD), so it grows with the panel
        // while both gaps stay constant.
        thumbWidth = Math.max(0, width - 2 * sidePad - 2 * CARD_PAD);
        offsets = new Array(rows.length + 1);
        const first = rows[0];
        offsets[0] =
            TOP_PAD +
            roomForEmpties(slice.bindingRuns, 0) +
            (first?.kind === "page" ? roomAbove(slice.bindingRuns, rings, first.page) : 0);
        for (let i = 0; i < rows.length; i++) offsets[i + 1] = offsets[i]! + contentHeight(rows[i]!) + gapBelow(i);
    }

    /** First row whose bottom is past `y` (binary search over `offsets`). */
    function rowAt(y: number): number {
        let lo = 0;
        let hi = rows.length;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (offsets[mid + 1]! <= y) lo = mid + 1;
            else hi = mid;
        }
        return lo;
    }

    /** The page a row stands for: its own, or its section's first. */
    function pageOfRow(row: ThumbnailRow): number {
        return row.kind === "page" ? row.page : slice.sections[row.section]!.start;
    }

    /** Whether page `page` has a row of its own — not folded away. */
    function shown(page: number): boolean {
        return rows[rowOf[page] ?? -1]?.kind === "page";
    }

    /** The section whose slides hold page `page`, by index, or `null`. */
    function sectionOf(page: number): number | null {
        const index = slice.sections.findIndex(
            (section) => page >= section.start && page < section.start + section.count,
        );
        return index < 0 ? null : index;
    }

    /** The id of the element standing for page `page`: its thumbnail, or the
     *  header of the section folding it away. */
    function descendantId(page: number): string {
        const row = rows[rowOf[page] ?? -1];
        return row?.kind === "section" ? `${rowIdPrefix}-section-${row.section}` : `${rowIdPrefix}-${page}`;
    }

    // --- windowing -------------------------------------------------------

    /** Mount/position the rows in the viewport (+ overscan), recycle the rest,
     *  and bias the render queue toward the page at the strip's centre. The
     *  current page's row, where the keys are, stays mounted wherever the strip
     *  scrolls, as a screen reader is pointed at it. */
    function renderWindow(): void {
        if (!mounted || thumbWidth <= 0) return;
        const top = el.scrollTop;
        const viewH = el.clientHeight || 1;
        const start = Math.max(0, rowAt(top) - OVERSCAN);
        const end = Math.min(rows.length, rowAt(top + viewH) + 1 + OVERSCAN);
        const mounting = rowsToMount(start, end, rowOf[slice.currentPage] ?? -1);
        const pages = new Set<number>();
        const sections = new Set<string>();
        for (const index of mounting) {
            const row = rows[index]!;
            if (row.kind === "page") pages.add(row.page);
            else sections.add(slice.sections[row.section]!.id);
        }

        // Recycle what scrolled out of the window, or was folded away.
        for (const [page, item] of items) {
            if (!pages.has(page)) {
                client?.cancelThumbnail(page);
                item.container.remove();
                items.delete(page);
            }
        }
        for (const [id, header] of headers) {
            if (!sections.has(id)) {
                header.container.remove();
                headers.delete(id);
            }
        }
        // Mount/position the rows, in the DOM in their order too, as a screen
        // reader goes through them. Moving one would take the focus from the
        // field editing its name, so that waits.
        let before: Element = bindingLayer;
        for (const index of mounting) {
            const row = rows[index]!;
            const container = rowElement(row);
            if (before.nextElementSibling !== container && !container.contains(document.activeElement)) {
                before.after(container);
            }
            before = container;
            if (row.kind === "section") {
                placeHeader(row.section, index);
            } else {
                const item = items.get(row.page)!;
                positionItem(item, row.page);
                void renderItem(row.page, item);
            }
        }
        pointAtCurrentPage();
        void readShow();

        // The render queue fills nearest the strip's centre first.
        const center = rows[Math.min(rowAt(top + viewH / 2), rows.length - 1)];
        if (center) client?.boostThumbnails(Math.min(pageOfRow(center), Math.max(0, slice.pageCount - 1)));
    }

    /** Point a screen reader at the current page's row, where the keys are, once
     *  it is mounted. Set only as it changes, or some read it again. */
    function pointAtCurrentPage(): void {
        const id = (rowOf[slice.currentPage] ?? -1) < 0 ? null : descendantId(slice.currentPage);
        if (id === el.getAttribute("aria-activedescendant")) return;
        if (id === null) el.removeAttribute("aria-activedescendant");
        else el.setAttribute("aria-activedescendant", id);
    }

    /** The element of `row`, made where there is none yet. */
    function rowElement(row: ThumbnailRow): HTMLDivElement {
        if (row.kind === "section") {
            const { id } = slice.sections[row.section]!;
            const header = headers.get(id) ?? createHeader();
            headers.set(id, header);
            return header.container;
        }
        const item = items.get(row.page) ?? createItem(row.page);
        items.set(row.page, item);
        return item.container;
    }

    function positionItem(item: ThumbItem, page: number): void {
        // The card fills its content box; the trailing GAP is left empty so the
        // fill/outline reads as a separated card, not a continuous column.
        const width = pageWidth(page);
        item.container.style.top = `${offsets[rowOf[page]!]!}px`;
        item.container.style.left = `${sidePad}px`;
        item.container.style.right = `${sidePad}px`;
        item.container.style.height = `${cardHeight(page)}px`;
        item.canvas.style.width = `${width}px`;
        item.canvas.style.height = `${Math.round(width / aspect(page))}px`;
        markItem(item, page);
    }

    /** Draw the deck's slide binding places over the strip, as the canvas
     *  draws one around its slide ({@link bindingRings}): a [ and ] around the
     *  cards each run holds, its brackets stronger where it holds the current
     *  slide, a press on them selecting its slides; its binding bar on its
     *  opening bracket's top-left corner, covering its top tick
     *  ({@link coveringTick}), stacked over the bars of the runs
     *  inside it beginning at the same card, its brackets reaching up to it, a
     *  press on it opening the run; and each empty run a
     *  dashed mark across the gap where its slides would be, its bar outlined
     *  on it. A run with a slide folded away is left out. */
    function drawBindingLayer(): void {
        bindingLayer.replaceChildren();
        const runs = slice.bindingRuns;
        if (runs.length === 0) return;
        const svg = document.createElementNS(SVG_NS, "svg");
        bindingLayer.appendChild(svg);
        const left = sidePad;
        const right = stripWidth - sidePad;
        const cardTop = (page: number) => offsets[rowOf[page]!]!;
        const polyline = (points: [number, number][], className: string, press?: () => void) => {
            const line = document.createElementNS(SVG_NS, "polyline");
            line.setAttribute("points", points.map(([x, y]) => `${x},${y}`).join(" "));
            line.setAttribute("class", className);
            if (press) {
                line.addEventListener("pointerdown", (ev) => ev.stopPropagation());
                line.addEventListener("click", (ev) => {
                    ev.stopPropagation();
                    press();
                });
            }
            svg.appendChild(line);
        };
        // A run's bar, in its brackets' colour — the stronger one where it
        // holds the current slide — or an empty run's, outlined.
        const bar = (
            run: SlideBindingRun,
            x: number,
            bottom: number,
            title: string,
            look: "empty" | "current" | null,
        ) => {
            const label = document.createElement("button");
            label.type = "button";
            label.tabIndex = -1;
            label.className = look
                ? `udoc-thumbnail-binding-label udoc-thumbnail-binding-label--${look}`
                : "udoc-thumbnail-binding-label";
            label.dataset.run = run.id;
            label.textContent = run.label;
            label.title = title;
            if (look === "empty") label.setAttribute("aria-label", title);
            label.style.left = `${x}px`;
            label.style.top = `${bottom - BAR_H}px`;
            label.style.maxWidth = `${Math.max(0, stripWidth - x - ROOM)}px`;
            label.addEventListener("pointerdown", (ev) => ev.stopPropagation());
            label.addEventListener("click", (ev) => {
                ev.stopPropagation();
                callbacks.onSlideBindingRun?.(run.id, label.getBoundingClientRect());
            });
            bindingLayer.appendChild(label);
        };
        // Each run that shows, by the card it begins, with its brackets' sides
        // and ends where nothing stacks.
        type Held = { run: SlideBindingRun; ring: number; x0: number; x1: number; y0: number; y1: number };
        const beginning = new Map<number, Held[]>();
        for (const run of runs) {
            if (!holdsSlides(run) || !shown(run.start) || !shown(run.end - 1)) continue;
            const ring = rings.get(run.id) ?? 0;
            const gap = bracketGap(ring);
            const held: Held = {
                run,
                ring,
                x0: left - gap,
                x1: right + gap,
                y0: cardTop(run.start) - gap,
                y1: cardTop(run.end - 1) + cardHeight(run.end - 1) + gap,
            };
            const at = beginning.get(run.start) ?? [];
            at.push(held);
            beginning.set(run.start, at);
        }
        for (const held of beginning.values()) {
            // Innermost first, each bar stacked over the one inside it, and
            // its brackets reaching up to it: their top ticks touch its bar.
            held.sort((a, b) => a.ring - b.ring || Number(b.run.part) - Number(a.run.part));
            const bottoms = stackBars(held.map((one) => one.y0));
            held.forEach(({ run, x0, x1, y1 }, index) => {
                const y0 = bottoms[index]!;
                const current = run.start <= slice.currentPage && slice.currentPage < run.end;
                const className = current
                    ? "udoc-thumbnail-binding-bracket udoc-thumbnail-binding-bracket--current"
                    : "udoc-thumbnail-binding-bracket";
                const opening: [number, number][] = [
                    [x0 + BRACKET_TICK, y0],
                    [x0, y0],
                    [x0, y1],
                    [x0 + BRACKET_TICK, y1],
                ];
                const closing: [number, number][] = [
                    [x1 - BRACKET_TICK, y0],
                    [x1, y0],
                    [x1, y1],
                    [x1 - BRACKET_TICK, y1],
                ];
                const select = () => client?.selectPages(run.start, run.end - 1, "replace");
                for (const points of [opening, closing]) {
                    polyline(points, className);
                    polyline(points, "udoc-thumbnail-binding-hit", select);
                }
                const corner = coveringTick({ x: x0, y: y0 }, current);
                bar(run, corner.x, corner.y, run.label, current ? "current" : null);
            });
        }
        // Each empty run, in the gap where its slides would be: after the
        // card before it and the brackets that card ends, else at the top.
        const gaps = new Set(runs.filter((run) => !holdsSlides(run) && !run.part).map((run) => run.start));
        for (const gap of gaps) {
            const before = gap - 1;
            if (before >= 0 && !shown(before)) continue;
            let y =
                before >= 0
                    ? cardTop(before) + cardHeight(before) + roomBelow(runs, rings, before)
                    : offsets[0]! -
                      roomForEmpties(runs, 0) -
                      (rows[0]?.kind === "page" ? roomAbove(runs, rings, 0) : 0);
            for (const run of emptiesAt(runs, gap)) {
                const title = i18n.t("thumbnails.emptyBinding", { label: run.label });
                const mark = document.createElement("span");
                mark.className = "udoc-thumbnail-binding--empty";
                mark.style.left = `${left}px`;
                mark.style.right = `${sidePad}px`;
                mark.style.top = `${y + ROOM + BAR_H}px`;
                mark.title = title;
                bindingLayer.appendChild(mark);
                bar(run, left, y + ROOM + BAR_H, title, "empty");
                y += BAR_H + 2 * ROOM;
            }
        }
    }

    /** What `page` is called — its number in a deck's slides or a document's
     *  pages, the slide master or slide layout it is in a Slide Master view. */
    function itemName(page: number, isHidden: boolean): string {
        const role = roles.get(page);
        if (role) return masterPageName(i18n, role);
        return i18n.t(isHidden ? "thumbnails.hiddenSlide" : slides() ? "thumbnails.slide" : "thumbnails.page", {
            page: slideNumber(page, slice.firstPageNumber),
        });
    }

    /** Mark `item` selected — one look for the current page and, picking, each
     *  page the engine's selection holds. For assistive tech the two stay
     *  apart: `aria-current` names the current page, `aria-selected` the
     *  selection (the current page, when not picking). A hidden slide is
     *  marked, and named, hidden. */
    function markItem(item: ThumbItem, page: number): void {
        const current = page === slice.currentPage;
        const isSelected = slice.picking ? selected.has(page) : current;
        const isHidden = hidden.has(page);
        item.container.classList.toggle("udoc-thumbnail-item--number-left", slides());
        item.container.classList.toggle("udoc-thumbnail-item--selected", current || isSelected);
        item.container.classList.toggle("udoc-dragging", isSelected && press?.dragging === true);
        item.container.classList.toggle("udoc-thumbnail-item--hidden", isHidden);
        // A slide layout hangs off its slide master, the last closing the run.
        const role = roles.get(page);
        item.container.classList.toggle("udoc-thumbnail-item--layout", role?.kind === "slideLayout");
        item.container.classList.toggle("udoc-thumbnail-item--last-layout", role?.kind === "slideLayout" && role.last);
        item.label.textContent = String(
            role?.kind === "slideMaster" ? role.number : slideNumber(page, slice.firstPageNumber),
        );
        item.label.hidden = role?.kind === "slideLayout";
        item.play.hidden = role !== undefined || !playing.has(page);
        const name = itemName(page, isHidden);
        item.container.setAttribute("aria-label", name);
        // In the Slide Master view, what each is shows on hover, as PowerPoint's
        // does: the pages there carry no slide number to go by.
        if (role) item.container.title = name;
        else item.container.removeAttribute("title");
        item.container.setAttribute("aria-selected", String(isSelected));
        // Its place among the pages the document shows, of which only some are
        // mounted. Their number is -1, for unknown, while pages are composed.
        const { pageSubset, pageCount, pageCountKnown } = slice;
        item.container.setAttribute("aria-posinset", String(shownPageCountBefore(pageSubset, page) + 1));
        item.container.setAttribute("aria-setsize", String(pageCountKnown ? (pageSubset?.length ?? pageCount) : -1));
        if (current) item.container.setAttribute("aria-current", "page");
        else item.container.removeAttribute("aria-current");
    }

    function createItem(page: number): ThumbItem {
        const container = document.createElement("div");
        container.className = "udoc-thumbnail-item";
        container.id = `${rowIdPrefix}-${page}`;
        container.setAttribute("role", "option");
        container.dataset.page = String(page);

        const canvas = document.createElement("canvas");
        canvas.className = "udoc-thumbnail-item__canvas";
        canvas.setAttribute("aria-hidden", "true");
        container.appendChild(canvas);

        const label = document.createElement("div");
        label.className = "udoc-thumbnail-item__label";
        container.appendChild(label);

        // Picking, a press is the strip's own (see `onPointerDown`).
        container.addEventListener("click", () => {
            if (!slice.picking) navigateTo(page);
        });

        // The slide shown, then previewed in place, as the Present tab's
        // Preview plays it.
        const play = document.createElement("button");
        play.type = "button";
        play.className = "udoc-thumbnail-item__play";
        play.tabIndex = -1;
        play.hidden = true;
        play.innerHTML = ICON_SLIDE_PLAYS;
        const preview = i18n.t("command.previewSlide");
        play.title = preview;
        play.setAttribute("aria-label", preview);
        play.addEventListener("pointerdown", (ev) => ev.stopPropagation());
        play.addEventListener("click", (ev) => {
            ev.stopPropagation();
            navigateTo(page);
            store?.dispatch({ type: "PREVIEW_SLIDE" });
        });
        container.appendChild(play);
        return { container, canvas, label, play, drawnKey: null };
    }

    // --- section headers -------------------------------------------------

    function createHeader(): SectionHeader {
        const container = document.createElement("div");
        container.className = "udoc-thumbnail-section";
        container.setAttribute("role", "option");

        // The strip is the one tab stop: its arrow keys fold the current
        // page's section (see `onKeyDown`).
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "udoc-thumbnail-section__toggle";
        toggle.tabIndex = -1;

        const name = document.createElement("span");
        name.className = "udoc-thumbnail-section__name";
        const count = document.createElement("span");
        count.className = "udoc-thumbnail-section__count";
        container.append(toggle, name, count);
        return { container, toggle, name, count, input: null };
    }

    /** Place the mounted header of section `index` at row `row`: its name, or
     *  the field editing it, whether its slides are folded away, and whether
     *  it is selected. */
    function placeHeader(index: number, row: number): void {
        const section = slice.sections[index]!;
        const header = headers.get(section.id)!;
        const { container, toggle, name, count } = header;
        container.style.top = `${offsets[row]!}px`;
        container.style.height = `${SECTION_H}px`;
        container.id = `${rowIdPrefix}-section-${index}`;
        container.dataset.section = String(index);
        container.setAttribute("aria-label", i18n.t("thumbnails.section", { name: section.name }));
        const folded = slice.collapsed.has(section.id);
        if (container.getAttribute("aria-expanded") !== String(!folded)) {
            container.setAttribute("aria-expanded", String(!folded));
            toggle.innerHTML = folded ? ICON_CHEVRON_RIGHT : ICON_CHEVRON_DOWN;
            toggle.setAttribute(
                "aria-label",
                i18n.t(folded ? "thumbnails.expandSection" : "thumbnails.collapseSection"),
            );
        }
        name.textContent = section.name;
        // Folded away, its slides are counted on the header.
        count.textContent = folded ? `(${section.count})` : "";
        markHeader(header, section.id);
        editName(header, section);
    }

    /** Mark `header` selected while the selection holds its section, and
     *  faded while a drag moves it. Folded away with the current page in it, it
     *  has the ring the keys need there, as no page shows as the current one. */
    function markHeader(header: SectionHeader, id: string): void {
        const isSelected = slice.selectedSections.includes(id);
        const row = rows[rowOf[slice.currentPage] ?? -1];
        const keysHere = row?.kind === "section" && slice.sections[row.section]?.id === id;
        header.container.classList.toggle("udoc-thumbnail-section--focus-ring", keysHere);
        header.container.classList.toggle("udoc-thumbnail-section--selected", isSelected);
        header.container.classList.toggle("udoc-dragging", isSelected && press?.dragging === true);
        header.container.setAttribute("aria-selected", String(isSelected));
    }

    /** Show the field editing `section`'s name in its header while it is being
     *  renamed — focused, the name selected — and put it away after. Enter or
     *  leaving the field renames the section, Escape leaves it as it was. */
    function editName(header: SectionHeader, section: SlideSectionRun): void {
        if (slice.renaming !== section.id) {
            if (header.input) {
                header.input.remove();
                header.input = null;
                header.name.hidden = false;
            }
            return;
        }
        if (header.input) return;
        const input = document.createElement("input");
        input.className = "udoc-thumbnail-section__input";
        input.value = section.name;
        input.setAttribute("aria-label", i18n.t("thumbnails.sectionName"));
        let done = false;
        const finish = (rename: boolean): void => {
            if (done) return;
            done = true;
            const name = input.value.trim();
            const refocus = document.activeElement === input;
            store?.dispatch({ type: "SET_RENAMING_SLIDE_SECTION", id: null });
            if (refocus) el.focus({ preventScroll: true });
            if (rename && name !== "" && name !== section.name) void callbacks.onRenameSection(section.id, name);
        };
        input.addEventListener("keydown", (e) => {
            // The field's keys are its own, not the strip's or the shell's.
            e.stopPropagation();
            if (e.isComposing) return;
            if (e.key === "Enter") {
                e.preventDefault();
                finish(true);
            } else if (e.key === "Escape") {
                e.preventDefault();
                finish(false);
            }
        });
        input.addEventListener("blur", () => finish(true));
        header.name.hidden = true;
        header.name.after(input);
        header.input = input;
        input.focus({ preventScroll: true });
        input.select();
    }

    /** Fold section `index`'s slides away under its header, or unfold them. */
    function fold(index: number, collapsed: boolean): void {
        const section = slice.sections[index];
        if (section) store?.dispatch({ type: "SET_SLIDE_SECTIONS_COLLAPSED", ids: [section.id], collapsed });
    }

    /** Scroll the header of section `id` into view, if it has one. */
    function scrollSectionIntoView(id: string): void {
        const index = slice.sections.findIndex((section) => section.id === id);
        scrollRowIntoView(rows.findIndex((row) => row.kind === "section" && row.section === index));
    }

    // --- sizing + rendering ----------------------------------------------

    /** Probe one page's size as displayed (document points, turned by its
     *  rotation, as its render comes out) so its aspect and render scale are
     *  exact; corrects the extent when it differs from the estimate. Uses the
     *  doc-type-agnostic `pageDisplaySize`, so slides size like PDF pages. */
    async function ensureSize(page: number): Promise<void> {
        if (measured.has(page) || sizing.has(page) || !client) return;
        sizing.add(page);
        const generation = changeGeneration;
        let stale = false;
        try {
            const { width: w, height: h } = await client.pageDisplaySize(slice.plane, page);
            if (!mounted || w <= 0 || h <= 0) return;
            // Read before the document last changed: re-read it.
            if (generation !== changeGeneration) {
                stale = true;
                return;
            }
            measured.add(page);
            const known = sizes.get(page);
            if (known && known.w === w && known.h === h) return;
            sizes.set(page, { w, h });
            typicalAspect = w / h;
            // The corrected height shifts every item below it; re-flow.
            layOutKeepingCurrentPage(rebuildOffsets);
            renderWindow();
        } finally {
            sizing.delete(page);
            if (stale && mounted) renderWindow();
        }
    }

    /** Read whether a slide show shows each mounted slide not read since the
     *  deck last changed, and whether it plays anything on it, and mark the
     *  hidden ones and the ones that play. */
    async function readShow(): Promise<void> {
        // The slide masters' pages are no slides a slide show could skip.
        if (!client || !slides() || slice.plane !== 0 || store?.getState().status !== "ready") return;
        const pages = [...items.keys()].filter((page) => !showRead.has(page) && !showReading.has(page));
        if (pages.length === 0) return;
        for (const page of pages) showReading.add(page);
        const generation = changeGeneration;
        let stale = false;
        try {
            const [show, plays] = await Promise.all([
                client.presentation.slidesShow(pages),
                client.presentation.slidesPlay(pages),
            ]);
            if (!mounted) return;
            // Read before the deck last changed: re-read them.
            if (generation !== changeGeneration) {
                stale = true;
                return;
            }
            pages.forEach((page, i) => {
                showRead.add(page);
                if (show[i]) hidden.delete(page);
                else hidden.add(page);
                if (plays[i]) playing.add(page);
                else playing.delete(page);
                const item = items.get(page);
                if (item) markItem(item, page);
            });
        } catch {
            // Worker gone or document closed — the next open reads afresh.
        } finally {
            for (const page of pages) showReading.delete(page);
            if (stale && mounted) renderWindow();
        }
    }

    /** Render (or redraw from cache) one item's bitmap at the current scale. */
    async function renderItem(page: number, item: ThumbItem): Promise<void> {
        // Skip when no document is open (e.g. a cache-invalidation refresh that
        // raced a close): the worker would reject a render with no session.
        if (!client || store?.getState().status !== "ready") return;
        await ensureSize(page);
        const size = sizes.get(page);
        if (!size || !mounted || !items.has(page)) return;

        const plane = slice.plane;
        const scale = (pageWidth(page) * dpr) / size.w;
        const key = `${plane}:${page}:${scale.toFixed(3)}`;
        if (item.drawnKey === key) return;

        try {
            const bitmap = await client.requestThumbnail(plane, page, scale);
            // The item may have recycled or rescaled while awaiting.
            if (!mounted || items.get(page) !== item) return;
            const canvas = item.canvas;
            if (canvas.width !== bitmap.width) canvas.width = bitmap.width;
            if (canvas.height !== bitmap.height) canvas.height = bitmap.height;
            const ctx = canvas.getContext("2d");
            if (ctx) {
                // Clear first: when the size is unchanged the canvas keeps its
                // last render, so a (possibly transparent) bitmap would composite
                // on top of the stale pixels instead of replacing them.
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(bitmap, 0, 0);
            }
            item.drawnKey = key;
        } catch (err) {
            // A superseded / cancelled / invalidated render is expected churn.
            if (!(err instanceof Error && err.message === THUMBNAIL_DROPPED)) {
                console.error(`thumbnail render failed for page ${page + 1}:`, err);
            }
        }
    }

    // --- navigation + current-page sync ----------------------------------

    function navigateTo(page: number): void {
        store?.dispatch({ type: "NAVIGATE_TO_PAGE", pageIndex: page });
    }

    /** Scroll page `page`'s slot into view — its section's header, when it's
     *  folded away. Cheap when it's already visible. */
    function scrollActiveIntoView(page: number): void {
        if (page < 0 || page >= slice.pageCount) return;
        scrollRowIntoView(rowOf[page] ?? -1);
    }

    function scrollRowIntoView(row: number): void {
        if (row < 0 || row >= rows.length || rowInView(row)) return;
        const top = offsets[row]!;
        const bottom = offsets[row + 1]!;
        if (bottom - top > stripHeight) el.scrollTop = top;
        else if (top < el.scrollTop) el.scrollTop = top - TOP_PAD;
        else el.scrollTop = bottom - stripHeight;
    }

    /** Whether all of row `row` is in view, or it fills the strip, give or take
     *  the px a browser may round `scrollTop` by. */
    function rowInView(row: number): boolean {
        if (row < 0 || row >= rows.length) return false;
        const above = offsets[row]! - el.scrollTop;
        const below = offsets[row + 1]! - el.scrollTop - stripHeight;
        return (above >= -1 && below <= 1) || (above <= 1 && below >= -1);
    }

    /** Lay the rows out anew with `layOut`, the current page in view after it
     *  where it was before, or where the strip had no width to show it at, as
     *  while the panel slides open. */
    function layOutKeepingCurrentPage(layOut: () => void): void {
        const keep = thumbWidth <= 0 || rowInView(rowOf[slice.currentPage] ?? -1);
        layOut();
        if (keep) scrollActiveIntoView(slice.currentPage);
    }

    function updateHighlight(): void {
        for (const [page, item] of items) markItem(item, page);
        for (const [id, header] of headers) markHeader(header, id);
    }

    function onKeyDown(e: KeyboardEvent): void {
        if (e.key === "Escape" && press) {
            // Cancel the drag — and keep the shell's Escape from closing the panel.
            e.preventDefault();
            e.stopPropagation();
            endPress();
            return;
        }
        // While the mouse holds a page no arrow picks another, or moves in the
        // document: the drop moves what is selected.
        if (press) {
            e.preventDefault();
            return;
        }
        const from = slice.currentPage;
        switch (e.key) {
            case "ArrowDown":
            case "ArrowUp":
            case "Home":
            case "End": {
                // As a press on the page does, the key picks it and shows it,
                // as in PowerPoint. With no page to go to it picks this one.
                const to = pageForKey(e.key, rows, from) ?? from;
                if (slice.picking) {
                    // A run starts here, where nothing was picked before.
                    if (e.shiftKey) anchorPage ??= from;
                    // Ctrl/Cmd doesn't toggle it, as what Delete takes away then
                    // wouldn't be what shows.
                    pick(to, { ...NO_KEYS, shiftKey: e.shiftKey });
                }
                if (to !== from) navigateTo(to);
                scrollActiveIntoView(to);
                break;
            }
            case "ArrowLeft":
            case "ArrowRight": {
                // Fold the current page's section away, or back.
                const section = sectionOf(from);
                if (section === null) return;
                const collapsed = e.key === "ArrowLeft";
                foldedByKey = slice.collapsed.has(slice.sections[section]!.id) !== collapsed;
                fold(section, collapsed);
                break;
            }
            case "Enter":
            case " ":
                if (slice.picking) pick(from, e);
                navigateTo(from);
                scrollActiveIntoView(from);
                break;
            default:
                return;
        }
        e.preventDefault();
    }

    // --- picking + editing -----------------------------------------------

    /** Whether `e` holds the key that toggles a page in or out — Cmd on a Mac,
     *  Ctrl elsewhere. */
    function toggles(e: { ctrlKey: boolean; metaKey: boolean }): boolean {
        return MAC ? e.metaKey : e.ctrlKey;
    }

    /** Pick `page` as a press with `e`'s keys does: Shift selects the run from
     *  the anchor, the toggle key adds or removes the page, a plain press
     *  selects it alone. The engine answers with the selection to tint. */
    function pick(page: number, e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }): void {
        if (e.shiftKey) {
            anchorPage ??= page;
            client?.selectPages(anchorPage, page, "replace");
            return;
        }
        const mode: SelectMode = toggles(e) ? "toggle" : "replace";
        client?.selectPages(page, page, mode);
        anchorPage = page;
    }

    /** Pick section `index` as a press on its header with `e`'s keys does:
     *  Shift selects the run of sections from the anchor, the toggle key adds
     *  or removes it, a plain press selects it alone. The engine answers with
     *  the selection, its slides as the pages to tint. */
    function pickSection(index: number, e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }): void {
        const ids = slice.sections.map((section) => section.id);
        let next: string[];
        if (e.shiftKey) {
            anchorSection ??= index;
            next = ids.slice(Math.min(anchorSection, index), Math.max(anchorSection, index) + 1);
        } else {
            if (toggles(e)) {
                const picked = new Set(slice.selectedSections);
                if (!picked.delete(ids[index]!)) picked.add(ids[index]!);
                next = ids.filter((id) => picked.has(id));
            } else next = [ids[index]!];
            anchorSection = index;
        }
        client?.setSelection({ presentation: next.length > 0 ? { slideSections: { ids: next } } : "none" });
    }

    /** The page of the thumbnail `e` happened on, or `null` off every one. */
    function pageOfEvent(e: Event): number | null {
        const item = e.target instanceof Element ? e.target.closest<HTMLElement>(".udoc-thumbnail-item") : null;
        return item && sizer.contains(item) ? Number(item.dataset.page) : null;
    }

    /** The section of the header `e` happened on, by index, or `null` off
     *  every one. */
    function sectionOfEvent(e: Event): number | null {
        const header = e.target instanceof Element ? e.target.closest<HTMLElement>(".udoc-thumbnail-section") : null;
        return header && sizer.contains(header) ? Number(header.dataset.section) : null;
    }

    /** Whether `e` happened on a header's fold toggle. */
    function onToggle(e: Event): boolean {
        return e.target instanceof Element && e.target.closest(".udoc-thumbnail-section__toggle") !== null;
    }

    /** Whether `e` happened in the field editing a section's name, which keeps
     *  its own pointer and menu. */
    function inNameField(e: Event): boolean {
        return e.target instanceof Element && e.target.closest(".udoc-thumbnail-section__input") !== null;
    }

    /** The selected sections' indices, in section order. */
    function selectedSectionIndices(): number[] {
        return slice.sections.flatMap((section, index) => (slice.selectedSections.includes(section.id) ? [index] : []));
    }

    /** Whether a drag from `target` may move the selection: `target` is in it —
     *  the press's own pick lands a round trip later — and the engine allows
     *  the move, which it never does for a session not entitled to edit. */
    function liftable(target: PressTarget): boolean {
        const caps = store?.getState().selectionCaps;
        if (caps === undefined) return false;
        if (target.kind === "page") {
            return (
                selected.has(target.page) && allowsEdit(caps, slides() ? "slide.reorderSlides" : "page.reorderPages")
            );
        }
        const section = slice.sections[target.section];
        return (
            section !== undefined &&
            slice.selectedSections.includes(section.id) &&
            allowsEdit(caps, "slideSection.reorderSlideSections")
        );
    }

    function onPointerDown(e: PointerEvent): void {
        if (press || e.button !== 0 || inNameField(e)) return;
        const section = sectionOfEvent(e);
        if (section !== null) {
            onHeaderDown(e, section);
            return;
        }
        // A Mac's Ctrl+click is its right-click: the menu takes it.
        if (!slice.picking || (MAC && e.ctrlKey)) return;
        const page = pageOfEvent(e);
        if (page === null) return;
        // The press is the strip's: no text selection or image drag of the
        // browser's, and the strip focused for its keys.
        e.preventDefault();
        el.focus({ preventScroll: true });
        const plain = !e.shiftKey && !toggles(e);
        // A plain press on a selected page may start a drag of the whole
        // selection, so it narrows to the page only on release — but a
        // section's slides go nowhere: the press picks the page.
        const narrowOnRelease = plain && selected.has(page) && slice.selectedSections.length === 0;
        if (narrowOnRelease) anchorPage = page;
        else pick(page, e);
        press = {
            pointerId: e.pointerId,
            target: { kind: "page", page },
            startX: e.clientX,
            startY: e.clientY,
            plain,
            narrowOnRelease,
            dragging: false,
            to: null,
            toSection: null,
            bindingLevel: null,
            clientX: e.clientX,
            clientY: e.clientY,
            ghost: null,
        };
        el.setPointerCapture(e.pointerId);
    }

    /** A press on section `index`'s header: on its toggle it folds the slides
     *  away or back, in every mode; elsewhere it goes to the section's first
     *  slide and, picking, selects the section — as a press on a page does, so
     *  it may become a drag of the selected sections. */
    function onHeaderDown(e: PointerEvent, index: number): void {
        const section = slice.sections[index];
        if (!section) return;
        // The strip keeps the focus, for its keys.
        e.preventDefault();
        el.focus({ preventScroll: true });
        if (onToggle(e)) {
            fold(index, !slice.collapsed.has(section.id));
            return;
        }
        // A Mac's Ctrl+click is its right-click: the menu takes it.
        if (MAC && e.ctrlKey) return;
        if (!slice.picking) {
            if (section.count > 0) navigateTo(section.start);
            return;
        }
        const plain = !e.shiftKey && !toggles(e);
        // A plain press on a selected section may start a drag of them all, so
        // it narrows to the section only on release.
        const narrowOnRelease = plain && slice.selectedSections.includes(section.id);
        if (narrowOnRelease) anchorSection = index;
        else pickSection(index, e);
        press = {
            pointerId: e.pointerId,
            target: { kind: "section", section: index },
            startX: e.clientX,
            startY: e.clientY,
            plain,
            narrowOnRelease,
            dragging: false,
            to: null,
            toSection: null,
            bindingLevel: null,
            clientX: e.clientX,
            clientY: e.clientY,
            ghost: null,
        };
        el.setPointerCapture(e.pointerId);
    }

    /** A double-click on a section's header, picking, edits its name. */
    function onDoubleClick(e: MouseEvent): void {
        if (!slice.picking || inNameField(e) || onToggle(e)) return;
        const index = sectionOfEvent(e);
        const section = index === null ? undefined : slice.sections[index];
        if (section) store?.dispatch({ type: "SET_RENAMING_SLIDE_SECTION", id: section.id });
    }

    function onPointerMove(e: PointerEvent): void {
        if (!press || e.pointerId !== press.pointerId) return;
        press.clientX = e.clientX;
        press.clientY = e.clientY;
        if (!press.dragging) {
            const moved = Math.hypot(e.clientX - press.startX, e.clientY - press.startY);
            if (!press.plain || moved < DRAG_THRESHOLD) return;
            if (!liftable(press.target)) return;
            press.dragging = true;
            press.ghost = liftGhost(press);
            el.classList.add("udoc-thumbnail-panel--dragging");
            updateHighlight();
        }
        moveGhost(press);
        aimDrop();
        autoscroll();
    }

    /** Lift the selection out of the strip: a stack of the selected pages'
     *  thumbnails, or the selected sections' headers — the pressed one on top,
     *  those nearest it behind, up to {@link GHOST_CARDS} in all, and how many
     *  there are when more than one — parented on the shell root, so it can
     *  follow the pointer anywhere over it. `null` when the pressed thumbnail
     *  or header isn't in the strip. */
    function liftGhost(p: Press): Ghost | null {
        const root = el.closest<HTMLElement>(".udoc-ui-root");
        const target = p.target;
        let top: HTMLElement | undefined;
        let keys: number[];
        let card: (key: number, width: number, height: number) => HTMLElement;
        if (target.kind === "page") {
            top = items.get(target.page)?.canvas;
            keys = nearestFirst(target.page, [...selected]);
            card = ghostCard;
        } else {
            top = headers.get(slice.sections[target.section]?.id ?? "")?.container;
            keys = nearestFirst(target.section, selectedSectionIndices());
            card = sectionCard;
        }
        if (!root || !top) return null;
        const { left, top: y, width, height } = top.getBoundingClientRect();

        const ghost = document.createElement("div");
        ghost.className = "udoc-thumbnail-ghost";
        ghost.setAttribute("aria-hidden", "true");
        const stack = document.createElement("div");
        stack.className = "udoc-thumbnail-ghost__stack";
        ghost.appendChild(stack);
        // Back to front, so the pressed one lands on top.
        for (let depth = Math.min(keys.length, GHOST_CARDS) - 1; depth >= 0; depth--) {
            const next = card(keys[depth]!, width, height);
            next.style.transform = `translate(${depth * GHOST_STEP}px, ${depth * GHOST_STEP}px) rotate(${depth * GHOST_FAN}deg)`;
            stack.appendChild(next);
        }
        if (keys.length > 1) {
            const count = document.createElement("span");
            count.className = "udoc-thumbnail-ghost__count";
            count.textContent = String(keys.length);
            stack.appendChild(count);
        }
        root.appendChild(ghost);
        // Held where the press caught the card, clamped onto it.
        const grabX = Math.min(Math.max(p.startX - left, 0), width);
        const grabY = Math.min(Math.max(p.startY - y, 0), height);
        return { el: ghost, root, grabX, grabY };
    }

    /** `first`, then the rest of `keys` nearest it first — the order a lifted
     *  stack shows them in, from the top. */
    function nearestFirst(first: number, keys: readonly number[]): number[] {
        return [
            first,
            ...keys.filter((key) => key !== first).sort((a, b) => Math.abs(a - first) - Math.abs(b - first)),
        ];
    }

    /** One card of a lifted stack of pages: `page`'s thumbnail as the strip
     *  drew it, or a blank sheet when it isn't in the strip. */
    function ghostCard(page: number, width: number, height: number): HTMLElement {
        const card = document.createElement("canvas");
        card.className = "udoc-thumbnail-ghost__card";
        card.style.width = `${width}px`;
        card.style.height = `${height}px`;
        const source = items.get(page)?.canvas;
        if (source && source.width > 0 && source.height > 0) {
            card.width = source.width;
            card.height = source.height;
            card.getContext("2d")?.drawImage(source, 0, 0);
        }
        return card;
    }

    /** One card of a lifted stack of sections: section `index`'s header — its
     *  name, and how many slides it carries along. */
    function sectionCard(index: number, width: number, height: number): HTMLElement {
        const section = slice.sections[index]!;
        const card = document.createElement("div");
        card.className = "udoc-thumbnail-ghost__card udoc-thumbnail-ghost__section";
        card.style.width = `${width}px`;
        card.style.height = `${height}px`;
        const name = document.createElement("span");
        name.className = "udoc-thumbnail-section__name";
        name.textContent = section.name;
        const count = document.createElement("span");
        count.className = "udoc-thumbnail-section__count";
        count.textContent = `(${section.count})`;
        card.append(name, count);
        return card;
    }

    /** Keep the lifted stack under the pointer, held where it was caught. */
    function moveGhost(p: Press): void {
        const ghost = p.ghost;
        if (!ghost) return;
        const root = ghost.root.getBoundingClientRect();
        const x = p.clientX - root.left - ghost.grabX;
        const y = p.clientY - root.top - ghost.grabY;
        ghost.el.style.transform = `translate(${x}px, ${y}px)`;
    }

    function onPointerUp(e: PointerEvent): void {
        if (!press || e.pointerId !== press.pointerId) return;
        const { target, dragging, to, toSection, bindingLevel, narrowOnRelease } = press;
        endPress();
        if (dragging) {
            if (to !== null) drop(target, to, toSection, bindingLevel);
            return;
        }
        if (target.kind === "page") {
            if (narrowOnRelease) client?.selectPages(target.page, target.page, "replace");
            navigateTo(target.page);
            return;
        }
        if (narrowOnRelease) pickSection(target.section, NO_KEYS);
        const section = slice.sections[target.section];
        if (section && section.count > 0) navigateTo(section.start);
    }

    /** End the press, a drag with it: put the lifted stack and the drop line
     *  away, stop scrolling, and take the drag's look off the selection. */
    function endPress(): void {
        if (!press) return;
        if (el.hasPointerCapture(press.pointerId)) el.releasePointerCapture(press.pointerId);
        const dragging = press.dragging;
        press.ghost?.el.remove();
        press = null;
        el.classList.remove("udoc-thumbnail-panel--dragging");
        dropMarker.hidden = true;
        if (autoscrollRaf !== null) cancelAnimationFrame(autoscrollRaf);
        autoscrollRaf = null;
        if (dragging) updateHighlight();
    }

    /** Aim the drop at the gap nearest the pointer — between pages for a drag
     *  of pages ({@link pageGap}), between sections for one of sections
     *  ({@link sectionGap}) — and draw the line there, hidden where a drop
     *  would leave them where they are. A drag of a deck's slides among its
     *  slide binding places also lands them at a level: the pointer's distance
     *  from the strip's left edge picks how many binding places deep, its side
     *  of the line which of those ending above or beginning below
     *  ({@link slideDropLevel}), and the line indents by the level's depth. */
    function aimDrop(): void {
        if (!press) return;
        const bounds = el.getBoundingClientRect();
        const y = press.clientY - bounds.top + el.scrollTop;
        let top: number;
        let level = null as ReturnType<typeof slideDropLevel>;
        if (press.target.kind === "section") {
            const gap = sectionGap(y);
            press.to = reorderTo(selectedSectionIndices(), gap);
            press.toSection = null;
            top = sectionDropY(gap);
        } else {
            const { gap, section } = pageDrop(y);
            const regroups = section !== null && slice.selectedPages.some((page) => sectionOf(page) !== section);
            press.to = reorderTo(slice.selectedPages, gap, regroups);
            press.toSection = section;
            top = dropY(gap, section);
            const depth = Math.floor((press.clientX - bounds.left - DROP_INSET) / DROP_INDENT);
            level = slides() ? slideDropLevel(slice.bindingRuns, gap, Math.max(depth, 0), y < top) : null;
        }
        press.bindingLevel = level?.level ?? null;
        dropMarker.hidden = press.to === null;
        if (press.to !== null) {
            dropMarker.style.top = `${top}px`;
            dropMarker.style.left = level ? `${DROP_INSET + level.depth * DROP_INDENT}px` : "";
            dropMarker.classList.toggle("udoc-thumbnail-drop--binding", level !== null && level.level !== "top");
        }
    }

    /** Where a drop of pages at `y` lands: the gap above the page whose upper
     *  half it is over, in that page's section. By a section's header, above
     *  it, the end of the section before; below it, the section's start — its
     *  end, folded away. `section` is `null` in a document without sections. */
    function pageDrop(y: number): { gap: number; section: number | null } {
        const index = rowAt(y);
        const row = rows[index];
        if (row?.kind === "page") {
            const gap = y < offsets[index]! + cardHeight(row.page) / 2 ? row.page : row.page + 1;
            return { gap, section: sectionOf(row.page) };
        }
        const last = slice.sections.length - 1;
        if (!row) return { gap: slice.pageCount, section: last < 0 ? null : last };
        const section = slice.sections[row.section]!;
        if (y < offsets[index]! + SECTION_H / 2) {
            return { gap: section.start, section: Math.max(row.section - 1, 0) };
        }
        const end = slice.collapsed.has(section.id) ? section.start + section.count : section.start;
        return { gap: end, section: row.section };
    }

    /** The gap between sections nearest `y`: before the section whose rows —
     *  its header and its slides — `y` is in the upper half of, after it in the
     *  lower half. */
    function sectionGap(y: number): number {
        const count = slice.sections.length;
        for (let index = 0; index < count; index++) {
            const top = offsets[sectionRows[index]!]!;
            const bottom = index + 1 < count ? offsets[sectionRows[index + 1]!]! : offsets[rows.length]!;
            if (y < bottom) return y < (top + bottom) / 2 ? index : index + 1;
        }
        return count;
    }

    /** Where the line for a drop of sections at `gap` goes: midway down the gap
     *  above the header of section `gap`, or below the last row at the end. */
    function sectionDropY(gap: number): number {
        const row = gap < slice.sections.length ? sectionRows[gap]! : rows.length;
        return offsets[row]! - GAP / 2;
    }

    /** Where the line for a drop at `gap` into `section` goes: right under the
     *  section's header for a drop at its start; else midway down the gap below
     *  page `gap - 1`, which the pages land behind — or below its section's
     *  header, folded away — and above the first page for a drop at the start. */
    function dropY(gap: number, section: number | null): number {
        if (section !== null && gap === slice.sections[section]!.start) {
            return offsets[sectionRows[section]! + 1]! - GAP / 2;
        }
        const index = rowOf[Math.max(gap - 1, 0)] ?? 0;
        const row = rows[index];
        if (!row) return offsets[0]! - GAP / 2;
        if (gap === 0 && row.kind === "page") return offsets[index]! - GAP / 2;
        // Midway down the gap below the row, however much room it makes.
        return (offsets[index]! + contentHeight(row) + offsets[index + 1]!) / 2;
    }

    /** The px a drag scrolls the strip by this frame: towards the edge whose
     *  band the pointer is in, faster the nearer the edge; `0` outside both. */
    function autoscrollStep(clientY: number): number {
        const { top, bottom } = el.getBoundingClientRect();
        const depth = (into: number) => Math.ceil(AUTOSCROLL_SPEED * Math.min(1, into / AUTOSCROLL_EDGE));
        if (clientY < top + AUTOSCROLL_EDGE) return -depth(top + AUTOSCROLL_EDGE - clientY);
        if (clientY > bottom - AUTOSCROLL_EDGE) return depth(clientY - (bottom - AUTOSCROLL_EDGE));
        return 0;
    }

    /** Scroll the strip while a drag holds the pointer in an edge band, a
     *  frame at a time, re-aiming the drop as the pages pass under it. */
    function autoscroll(): void {
        if (autoscrollRaf !== null || !press?.dragging || autoscrollStep(press.clientY) === 0) return;
        autoscrollRaf = requestAnimationFrame(() => {
            autoscrollRaf = null;
            if (!press?.dragging) return;
            el.scrollTop += autoscrollStep(press.clientY);
            aimDrop();
            autoscroll();
        });
    }

    /** Move the selected pages, or sections with their slides, as one run in
     *  their order, the first of them to `to` — a deck's slides into section
     *  `toSection`, and at slide binding place level `bindingLevel`, where the
     *  drop names them. */
    function drop(
        target: PressTarget,
        to: number,
        toSection: number | null,
        bindingLevel: SlideBindingLevel | null,
    ): void {
        const edit: SelectionEdit =
            target.kind === "section"
                ? { family: "slideSection", kind: "reorderSlideSections", to }
                : slides()
                  ? {
                        family: "slide",
                        kind: "reorderSlides",
                        to,
                        ...(toSection === null ? {} : { slideSection: toSection }),
                        ...(bindingLevel === null ? {} : { bindingLevel }),
                    }
                  : { family: "page", kind: "reorderPages", to };
        void callbacks.onSelectionEdit(edit);
    }

    /** The page menu on the selection, with the view at the page it opened on.
     *  A right-click on a page outside the selection selects that page first;
     *  the menu key opens it at the current page. On a section's header, the
     *  section menu, the section selected first in the same way. */
    function onContextMenu(e: MouseEvent): void {
        if (!slice.picking || inNameField(e)) return;
        const section = sectionOfEvent(e);
        if (section !== null) {
            e.preventDefault();
            if (!slice.selectedSections.includes(slice.sections[section]!.id)) pickSection(section, NO_KEYS);
            callbacks.onContextMenu(e.clientX, e.clientY, SECTION_MENU, madeByKey(e));
            return;
        }
        const target = pageOfEvent(e);
        // A mouse's right-click off every page leaves the browser its menu.
        if (target === null && e.button === 2) return;
        const page = target ?? slice.currentPage;
        if (page >= slice.pageCount) return;
        e.preventDefault();
        // A page in a selected section is picked: the menu is the slides'.
        if (!selected.has(page) || slice.selectedSections.length > 0) pick(page, NO_KEYS);
        let { clientX: x, clientY: y } = e;
        if (target === null) {
            scrollActiveIntoView(page);
            const rect = el.getBoundingClientRect();
            const row = rowOf[page]!;
            x = rect.left + rect.width / 2;
            y = rect.top + offsets[row]! - el.scrollTop + rowHeight(row) / 2;
        }
        navigateTo(page);
        const docType = store?.getState().docType ?? null;
        const rows = slides() ? SLIDE_MENU : docType === "image" ? IMAGE_PAGE_MENU : PAGE_MENU;
        callbacks.onContextMenu(x, y, rows, madeByKey(e));
    }

    // --- state application -----------------------------------------------

    function applySlice(next: ThumbnailSlice): void {
        // Another plane shows other pages: the strip starts over, as for
        // another document.
        const planeChanged = next.plane !== slice.plane;
        const docChanged = next.generation !== slice.generation || planeChanged;
        const grew = next.pageCount !== slice.pageCount;
        const regrouped =
            next.sections !== slice.sections ||
            next.collapsed !== slice.collapsed ||
            next.pageSubset !== slice.pageSubset ||
            next.slideMasters !== slice.slideMasters;
        const renamed = next.renaming !== slice.renaming;
        const rebracketed = next.bindingRuns !== slice.bindingRuns;
        const pageMoved = next.currentPage !== slice.currentPage;
        const marksChanged =
            next.picking !== slice.picking ||
            next.pageCountKnown !== slice.pageCountKnown ||
            next.selectedPages !== slice.selectedPages ||
            next.selectedSections !== slice.selectedSections;
        slice = next;
        selected = new Set(next.selectedPages);
        // A drag aims at the rows as they stood: one the strip changes under,
        // or that stops picking, is called off.
        if (docChanged || grew || regrouped || !next.picking) endPress();
        el.setAttribute("aria-multiselectable", String(next.picking));

        if (docChanged) {
            el.setAttribute(
                "aria-label",
                i18n.t(
                    next.plane !== 0 ? "thumbnails.slideMasters" : slides() ? "thumbnails.slides" : "thumbnails.pages",
                ),
            );
            // New document: drop everything and rebuild from a clean slate —
            // the renders queued for the plane left behind too.
            if (planeChanged) for (const page of items.keys()) client?.cancelThumbnail(page);
            changeGeneration++;
            for (const item of items.values()) item.container.remove();
            items.clear();
            for (const header of headers.values()) header.container.remove();
            headers.clear();
            sizes.clear();
            measured.clear();
            sizing.clear();
            hidden.clear();
            playing.clear();
            showRead.clear();
            showReading.clear();
            typicalAspect = DEFAULT_ASPECT;
            anchorPage = null;
            anchorSection = null;
            rebuildRows();
            rebuildOffsets();
            scrollActiveIntoView(next.currentPage);
            renderWindow();
            return;
        }
        if (grew || regrouped) {
            // A page gone to before it was composed has its row only now.
            const awaited = rowOf[next.currentPage] === undefined;
            rebuildRows();
            rebuildOffsets();
            if (awaited || (regrouped && foldedByKey)) scrollActiveIntoView(next.currentPage);
            if (regrouped) foldedByKey = false;
        }
        // A section being renamed comes into view — once it's in the deck's
        // sections, which a new one joins a read after it's added.
        if ((renamed || regrouped) && next.renaming !== null) scrollSectionIntoView(next.renaming);
        if (grew || regrouped || renamed) renderWindow();
        if (pageMoved) {
            scrollActiveIntoView(next.currentPage);
            renderWindow();
        } else if (marksChanged) updateHighlight();
        // The runs make room between the cards and at their sides: laid out
        // again; the current slide's brackets stand out.
        if (rebracketed) {
            rebuildOffsets();
            renderWindow();
        } else if (pageMoved) {
            drawBindingLayer();
        }
    }

    // --- lifecycle -------------------------------------------------------

    const onScroll = (): void => renderWindow();
    let unsub: (() => void) | null = null;
    let unsubInvalidate: (() => void) | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let refreshRaf: number | null = null;

    /** The document changed and the bitmap cache was dropped: forget what each
     *  item drew (a stale `drawnKey` would suppress the redraw) and which page
     *  sizes and slide shows are current, and re-request the visible window
     *  against the new pixels. Coalesced to the next frame —
     *  a burst of edits refreshes once, and a refresh raced by a `close` runs
     *  after the resulting `CLOSE_DOC` has cleared the strip (no render of a
     *  shut document). */
    function onInvalidated(): void {
        for (const item of items.values()) item.drawnKey = null;
        measured.clear();
        showRead.clear();
        changeGeneration++;
        if (refreshRaf !== null) return;
        refreshRaf = requestAnimationFrame(() => {
            refreshRaf = null;
            renderWindow();
        });
    }

    /** Read the strip's size — its height, and its width with the scrollbar
     *  forced off and on — and re-fit the pages to it when it changed. */
    function measure(): void {
        const overflowY = el.style.overflowY;
        el.style.overflowY = "hidden";
        const without = el.clientWidth;
        el.style.overflowY = "scroll";
        const withScrollbar = el.clientWidth;
        el.style.overflowY = overflowY;
        const height = el.clientHeight;
        if (without === widthWithoutScrollbar && withScrollbar === widthWithScrollbar && height === stripHeight) {
            return;
        }

        // A width change rescales every item's height (the page fills the width),
        // so the same scrollTop would point at different content and the strip
        // would drift up/down as the panel resizes. Anchor to the row at the top
        // of the viewport — capture its fractional scroll offset before the
        // reflow, then restore it after — so that row stays put.
        const top = el.scrollTop;
        const anchor = rowAt(top);
        const anchorRow = rows[anchor];
        const beforeSlot = anchorRow ? rowHeight(anchor) : 0;
        const frac = beforeSlot > 0 ? (top - offsets[anchor]!) / beforeSlot : 0;
        const before = thumbWidth;

        widthWithoutScrollbar = without;
        widthWithScrollbar = withScrollbar;
        layOutKeepingCurrentPage(() => {
            stripHeight = height;
            rebuildOffsets();
            if (thumbWidth !== before) el.scrollTop = offsets[anchor]! + frac * (anchorRow ? rowHeight(anchor) : 0);
        });
        renderWindow();
    }

    function mount(container: HTMLElement, s: Store<UIState, Action>, c: WorkerClient): void {
        container.appendChild(el);
        mounted = true;
        store = s;
        client = c;

        el.addEventListener("scroll", onScroll, { passive: true });
        el.addEventListener("keydown", onKeyDown);
        el.addEventListener("pointerdown", onPointerDown);
        el.addEventListener("pointermove", onPointerMove);
        el.addEventListener("pointerup", onPointerUp);
        el.addEventListener("pointercancel", endPress);
        el.addEventListener("contextmenu", onContextMenu);
        el.addEventListener("dblclick", onDoubleClick);
        unsubInvalidate = c.onThumbnailsInvalidated(onInvalidated);
        // A width change re-flows item sizes, and a height change may decide
        // whether the pages sit beside the scrollbar: `measure` covers both
        // (and re-renders). A height change also widens the visible window,
        // which the explicit `renderWindow` covers when `measure` has nothing
        // to re-fit. The scrollbar coming or going changes the strip's width
        // too, but not what `measure` reads, so it re-fits nothing.
        resizeObserver = new ResizeObserver(() => {
            measure();
            renderWindow();
        });
        resizeObserver.observe(el);

        measure();
        slice = EMPTY_SLICE;
        applySlice(selectSlice(s.getState()));
        unsub = subscribeSelector(s, selectSlice, applySlice, {
            equality: (a, b) =>
                a.plane === b.plane &&
                a.pageCount === b.pageCount &&
                a.pageCountKnown === b.pageCountKnown &&
                a.pageSubset === b.pageSubset &&
                a.firstPageNumber === b.firstPageNumber &&
                a.currentPage === b.currentPage &&
                a.generation === b.generation &&
                a.picking === b.picking &&
                a.selectedPages === b.selectedPages &&
                a.sections === b.sections &&
                a.collapsed === b.collapsed &&
                a.selectedSections === b.selectedSections &&
                a.renaming === b.renaming &&
                a.slideMasters === b.slideMasters &&
                a.bindingRuns === b.bindingRuns,
        });
    }

    function destroy(): void {
        mounted = false;
        endPress();
        if (refreshRaf !== null) cancelAnimationFrame(refreshRaf);
        if (unsub) unsub();
        if (unsubInvalidate) unsubInvalidate();
        resizeObserver?.disconnect();
        el.removeEventListener("scroll", onScroll);
        el.removeEventListener("keydown", onKeyDown);
        el.removeEventListener("pointerdown", onPointerDown);
        el.removeEventListener("pointermove", onPointerMove);
        el.removeEventListener("pointerup", onPointerUp);
        el.removeEventListener("pointercancel", endPress);
        el.removeEventListener("contextmenu", onContextMenu);
        el.removeEventListener("dblclick", onDoubleClick);
        for (const page of items.keys()) client?.cancelThumbnail(page);
        items.clear();
        headers.clear();
        store = null;
        client = null;
        el.remove();
    }

    return { el, mount, destroy };
}

export type ThumbnailPanelComponent = ReturnType<typeof createThumbnailPanel>;
