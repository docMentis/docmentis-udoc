import { cssPxPerPt } from "../geometry.js";
import type { Action } from "./actions.js";
import type { UIState, PanelTab, ToolbarTab } from "./state.js";
import {
    DEFAULT_DATE_FORMAT,
    EXTENSION_PANEL_TABS,
    LEFT_PANEL_TABS,
    NO_FIT,
    PAGELESS_PLANE,
    RIGHT_PANEL_TABS,
    initialState,
    isExtensionPanelTab,
    panelOpenable,
    planeOfView,
    planeOfWordprocessingView,
    projectViewOf,
    renderZoom,
    currentSheetOf,
    sheetOfPlane,
    viewDpi,
    viewOfPlane,
} from "./state.js";
import { profileDisabledPanels, profileFor, tabsFor } from "./profiles.js";
import { selectionOpensTab } from "./selection-tab.js";
import { nearestShownPage } from "./page-subset.js";
import type { ModeFor, PanelSource, TabSource } from "./profiles.js";
import { visibleSpan } from "./components/Scrollbar.js";
import { defaultScrollModeForDocType } from "../worker/protocol.js";

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

/** Largest valid scroll offset so the visible window stays within content. The
 *  guide bands render outside the canvas (in the DOM), so the visible window is
 *  the viewport less only a strip the engine keeps clear for a shown scrollbar
 *  (`visibleSpan`). */
function maxScroll(content: number, visible: number, perPt: number): number {
    // Visible document-space extent is the visible span (CSS px) / CSS px per point.
    return Math.max(0, content - visible / perPt);
}

function clampScroll(state: UIState, x: number, y: number): { scrollX: number; scrollY: number } {
    // The visible extent depends on the zoom actually rendered (the fit's
    // derived zoom while fitting), not the stale explicit `zoom`.
    const perPt = renderZoom(state) * cssPxPerPt(viewDpi(state));
    return {
        scrollX: clampAxis(x, state.scrollX, maxScroll(state.scrollSize.width, visibleSpan(state, "x"), perPt)),
        scrollY: clampAxis(y, state.scrollY, maxScroll(state.scrollSize.height, visibleSpan(state, "y"), perPt)),
    };
}

/**
 * Scroll `value` on an axis that scrolls through `[0, max]`, from `current`.
 * Content that fits on the axis (`max` 0) doesn't scroll: the engine places it
 * — centred, at a negative scroll — so the axis keeps the scroll it has, the
 * engine's, rather than a 0 the engine would only move back. Each such 0 cost
 * a round trip: a `setViewport`, a frame, and the engine's scroll adopted and
 * sent back — on every relayout, and every vertical wheel step.
 *
 * An axis at the engine's centring that a change leaves where it is — a
 * relayout, a resize, a scroll along the other axis — keeps it too, though
 * the content may no longer fit: where the view goes then is the engine's to
 * say (it re-clamps its own view, a fit re-deriving the zoom first), and its
 * frame brings it. Clamped to 0 here, it would go to the engine as a move
 * nobody made: sent before a go-to's frame has come back, it is shifted by the
 * go-to as any scroll read before it is, and lands beside the page it showed.
 */
function clampAxis(value: number, current: number, max: number): number {
    return max === 0 || (current < 0 && value === current) ? current : clamp(value, 0, max);
}

/**
 * Record a zoom change anchored at (anchorX, anchorY) — CSS px from the
 * viewport's top-left, defaulting to the viewport centre — as a `zoomRequest`
 * the Canvas forwards to the engine's `zoomAtPoint`. The reducer does **not**
 * compute the scroll: with screen-fixed page spacing the post-zoom scroll
 * depends on layout only the engine knows, so the engine owns it and the result
 * rides back through `SYNC_VIEW`. `zoom` here is the optimistic display value
 * (kept accurate by that adoption); an explicit zoom drops any fit.
 */
function applyZoom(state: UIState, nextZoomRaw: number, anchorX?: number, anchorY?: number): UIState {
    const nextZoom = clamp(nextZoomRaw, state.minZoom, state.maxZoom);
    if (nextZoom === state.zoom && state.fit.mode === "none") return state;
    return {
        ...state,
        zoom: nextZoom,
        fit: NO_FIT,
        effectiveZoom: null,
        zoomRequest: {
            zoom: nextZoom,
            x: anchorX ?? state.viewportWidth / 2,
            y: anchorY ?? state.viewportHeight / 2,
            seq: state.zoomRequest.seq + 1,
        },
    };
}

/** The tab a strip of `tabs` opens on: the first that asks to, else none, folded. */
function openingTab(tabs: readonly ToolbarTab<string>[]): string | null {
    return tabs.find((tab) => tab.opensOnEntry)?.id ?? null;
}

/** The panel tabs of the extension that `offered` leaves out. */
export function extensionDisabledPanels(offered: readonly PanelTab[]): PanelTab[] {
    return EXTENSION_PANEL_TABS.filter((tab) => !offered.includes(tab));
}

/** The shell's reducer, whose modes show the tab strips `tabsOf` gives, and
 *  offer the extension's panels `panelsOf` gives, a session in the mode
 *  `modeFor` says. */
export function createReducer(
    tabsOf: TabSource,
    modeFor: ModeFor,
    panelsOf: PanelSource,
): (state: UIState, action: Action) => UIState {
    return (state, action) => shutComments(state, reduce(state, action, tabsOf, modeFor, panelsOf));
}

/** `next`, its Office thread closed where it shuts the comments panel — closed
 *  or another opened in its place — as the thread is open in the panel. */
function shutComments(prev: UIState, next: UIState): UIState {
    if (prev.activePanel !== "comments" || next.activePanel === "comments" || next.openOfficeComment === null) {
        return next;
    }
    return { ...next, openOfficeComment: null };
}

function reduce(state: UIState, action: Action, tabsOf: TabSource, modeFor: ModeFor, panelsOf: PanelSource): UIState {
    switch (action.type) {
        case "__INIT__":
            return state;

        case "OPEN_START":
            return {
                ...state,
                // The next document's layers are read once it opens.
                hasLayers: false,
                comments: new Map(),
                allCommentsRead: false,
                officeComments: null,
                openOfficeComment: null,
                revisionGroups: null,
                selectionRevisionIds: [],
                dataBindings: null,
                dataDraft: null,
                automation: null,
                searchMatches: [],
                searchActiveIndex: -1,
                searchRunning: false,
                searchReplaced: null,
                status: "loading",
                error: null,
                loadProgress: null,
                refusal: null,
                docType: null,
                sourceFormat: null,
                extensionDocument: null,
                // The sections are read back once the open is sent, the slide
                // masters when they show; the folds and a rename were the last
                // document's.
                slideSections: [],
                slideBindingRuns: [],
                slideMasters: [],
                collapsedSlideSections: new Set(),
                renamingSlideSection: null,
                renamingSheet: null,
                slidePreviewing: false,
                slideShowPlaying: false,
            };

        case "OPEN_SUCCESS": {
            // A mode the new session may not be in, for its entitlement or its
            // doc type, gives way to another: at last to view, which every
            // session may use.
            const mode = modeFor(state.mode, action.features, action.docType ?? null);
            // The left-panel tabs the new doc type omits (e.g. a spreadsheet
            // drops the Thumbnails navigator — no page stack to thumbnail).
            // Seeded per doc type: the profile is the source, recomputed on each
            // open so a prior document's omissions never linger; the host's
            // hidden panels stay hidden whatever opens.
            const disabledPanels: ReadonlySet<PanelTab> = new Set<PanelTab>([
                ...profileDisabledPanels(action.docType ?? null),
                ...extensionDisabledPanels(panelsOf(action.docType ?? null, mode)),
                ...state.hostDisabledPanels,
            ]);
            // Reset the view camera for the new document — scroll, page, and
            // zoom all return to defaults so nothing leaks from the previously
            // open document. `openSource` follows up with SET_FIT to adopt the
            // fit the document opens with. The scroll mode is the one the
            // worker opened it in: the host's, else the doc type's.
            return {
                ...state,
                status: "ready",
                loadProgress: null,
                error: null,
                docType: action.docType ?? null,
                sourceFormat: action.sourceFormat ?? null,
                features: action.features,
                mode,
                pointerMode: mode === state.mode ? state.pointerMode : { kind: "select" },
                pageCount: action.pageCount ?? action.firstUncomposedPage,
                pageCountKnown: action.pageCount !== null,
                pageSubset: action.pageSubset ?? null,
                firstSlideNumber: action.firstSlideNumber ?? 1,
                firstUncomposedPage: action.firstUncomposedPage,
                scrollSize: action.scrollSize,
                disabledPanels,
                // Drop a now-disabled panel if it was the one open (e.g. the
                // Thumbnails tab when switching into a spreadsheet).
                activePanel:
                    state.activePanel !== null && disabledPanels.has(state.activePanel) ? null : state.activePanel,
                // Awaiting the first fitted frame — the scrollbar holds off until
                // then (zoom is still the open default here; see UIState).
                viewSettled: false,
                scrollbars: { x: false, y: false },
                docGeneration: state.docGeneration + 1,
                openedRevisionDisplay: null,
                // The new doc type's strip opens on the tab it asks to, else folded
                // (its tab set may differ from the previous document's); a
                // selection opens its tab.
                activeTab: openingTab(tabsFor(tabsOf(action.docType ?? null, mode), action.features)),
                // A fresh document has no history yet; the worker's open reply
                // pushes the same via a history report, but reset here too so the
                // buttons can't flash enabled between open and that report.
                canUndo: false,
                canRedo: false,
                scrollX: 0,
                scrollY: 0,
                zoom: state.defaultZoom,
                fit: initialState.fit,
                scrollMode: state.defaultScrollMode ?? defaultScrollModeForDocType(action.docType),
                effectiveZoom: initialState.effectiveZoom,
                // The first page shown, where the view opens.
                pageIndex: action.pageSubset?.[0] ?? 0,
                // No planes until the new document's roster lands (SET_PLANES),
                // so the previous workbook's sheets never show for this one.
                planeCount: 0,
                currentPlane: 0,
                sheetPlanes: [],
                planeNames: [],
                projectBaselines: [],
                projectColumns: [],
                focusRowCells: [],
                ganttTimescale: null,
                projectDateFormat: DEFAULT_DATE_FORMAT,
                projectDurationUnit: null,
                projectCostFormat: "asSaved",
                planeColors: [],
                planeChartsheets: [],
                planeVisibility: [],
                planeKinds: [],
                activeCell: null,
            };
        }

        case "OPEN_EXTENSION_SUCCESS":
            // An extension document has nothing for a panel to show, so none
            // does; the next engine document's open sets its own again. The
            // engine holds no document, so the page state is a closed one's,
            // and `docGeneration` stays: what reads the engine's document
            // when it moves on would find none.
            return {
                ...state,
                status: "extension",
                loadProgress: null,
                error: null,
                extensionDocument: { docType: action.docType, sourceFormat: action.sourceFormat },
                features: action.features,
                pageCount: 0,
                pageCountKnown: false,
                pageSubset: null,
                firstSlideNumber: 1,
                firstUncomposedPage: 0,
                scrollSize: { width: 0, height: 0 },
                disabledPanels: new Set<PanelTab>([...LEFT_PANEL_TABS, ...RIGHT_PANEL_TABS, ...EXTENSION_PANEL_TABS]),
                activePanel: null,
                activeTab: null,
                canUndo: false,
                canRedo: false,
                scrollX: 0,
                scrollY: 0,
                pageIndex: 0,
            };

        case "OPEN_FAILURE":
            return {
                ...state,
                status: "error",
                error: action.error,
                loadProgress: null,
                refusal: action.refusal ?? null,
                pageCount: 0,
                pageCountKnown: false,
                pageSubset: null,
                firstSlideNumber: 1,
                firstUncomposedPage: 0,
                docType: null,
                sourceFormat: null,
                extensionDocument: null,
            };

        case "SET_LOAD_PROGRESS":
            return { ...state, loadProgress: action.progress };

        case "CLOSE_DOC":
            return {
                ...state,
                openedRevisionDisplay: null,
                comments: new Map(),
                allCommentsRead: false,
                officeComments: null,
                openOfficeComment: null,
                revisionGroups: null,
                selectionRevisionIds: [],
                dataBindings: null,
                dataDraft: null,
                automation: null,
                searchMatches: [],
                searchActiveIndex: -1,
                searchRunning: false,
                searchReplaced: null,
                status: "empty",
                error: null,
                loadProgress: null,
                refusal: null,
                docType: null,
                sourceFormat: null,
                extensionDocument: null,
                slideSections: [],
                slideBindingRuns: [],
                slideMasters: [],
                collapsedSlideSections: new Set(),
                renamingSlideSection: null,
                renamingSheet: null,
                pageCount: 0,
                pageCountKnown: false,
                pageSubset: null,
                firstSlideNumber: 1,
                firstUncomposedPage: 0,
                planeCount: 0,
                currentPlane: 0,
                sheetPlanes: [],
                planeNames: [],
                projectBaselines: [],
                projectColumns: [],
                focusRowCells: [],
                ganttTimescale: null,
                projectDateFormat: DEFAULT_DATE_FORMAT,
                projectDurationUnit: null,
                projectCostFormat: "asSaved",
                planeColors: [],
                planeChartsheets: [],
                planeVisibility: [],
                planeKinds: [],
                activeCell: null,
                scrollSize: { width: 0, height: 0 },
                canUndo: false,
                canRedo: false,
                scrollX: 0,
                scrollY: 0,
                pageIndex: 0,
                slidePreviewing: false,
                slideShowPlaying: false,
            };

        case "DOC_RELAYOUT": {
            // Same document, new layout: refresh page count + content size and
            // re-clamp scroll against the new extent. Viewport and document
            // generation are untouched — this is not a new document.
            // While an edit's pages are laid out again the document counts what
            // it did, rather than drop to the pages in view and climb back.
            const relaid = {
                ...state,
                pageCount: action.pageCount ?? Math.max(state.pageCount, action.firstUncomposedPage),
                pageCountKnown: action.pageCount !== null,
                firstUncomposedPage: action.firstUncomposedPage,
                scrollSize: action.scrollSize,
            };
            return { ...relaid, ...clampScroll(relaid, relaid.scrollX, relaid.scrollY) };
        }

        case "SET_PROJECT_BASELINES":
            return { ...state, projectBaselines: action.baselines };

        case "SET_PROJECT_COLUMNS":
            return { ...state, projectColumns: action.columns };
        case "SET_FOCUS_ROW_CELLS":
            return { ...state, focusRowCells: action.cells };

        case "SET_PROJECT_DATE_FORMAT":
            return { ...state, projectDateFormat: action.pattern };
        case "SET_PROJECT_DURATION_UNIT":
            return { ...state, projectDurationUnit: action.unit };
        case "SET_PROJECT_COST_FORMAT":
            return { ...state, projectCostFormat: action.costs };
        case "SET_PRINT_SETUP":
            return { ...state, printSetup: action.setup };

        case "SET_GANTT_TIMESCALE":
            return { ...state, ganttTimescale: action.unit };

        case "SET_PROJECT_COLUMN_SHOWN":
            return {
                ...state,
                projectColumns: state.projectColumns.map((column) =>
                    column.field === action.field ? { ...column, shown: action.shown } : column,
                ),
            };

        case "SET_PROJECT_BASELINE":
            return {
                ...state,
                projectBaselines: state.projectBaselines.map((choice) =>
                    choice.project === action.project ? { ...choice, shown: action.shown } : choice,
                ),
            };

        case "SET_PLANES": {
            // A deck opens in the view it was last shown in, a word document in
            // the view chosen.
            const shown =
                state.docType === "wordprocessing"
                    ? planeOfWordprocessingView({ ...state, planeCount: action.count }, state.wordprocessingView)
                    : planeOfView(action.kinds, state.presentationView);
            return {
                ...state,
                planeCount: action.count,
                currentPlane: shown < 0 ? action.current : shown,
                sheetPlanes: action.sheetPlanes,
                planeNames: action.names,
                planeColors: action.colors,
                planeChartsheets: action.chartsheets,
                planeVisibility: action.visibility,
                planeKinds: action.kinds,
            };
        }

        case "PLANE_LOADED": {
            // A sheet that lands before the roster does is in the roster's own.
            const { sheet, plane } = action;
            if (
                sheet >= state.sheetPlanes.length ||
                (state.planeColors[sheet] === action.color &&
                    state.planeChartsheets[sheet] === action.chartsheet &&
                    state.sheetPlanes[sheet] === plane)
            ) {
                return state;
            }
            const planeColors = [...state.planeColors];
            planeColors[sheet] = action.color;
            const planeChartsheets = [...state.planeChartsheets];
            planeChartsheets[sheet] = action.chartsheet;
            const sheetPlanes = [...state.sheetPlanes];
            sheetPlanes[sheet] = plane;
            // Shown before it loaded, the sheet shows now as its file left it.
            const currentPlane = currentSheetOf(state) === sheet ? plane : state.currentPlane;
            return { ...state, currentPlane, planeColors, planeChartsheets, sheetPlanes };
        }

        case "SET_CURRENT_PLANE": {
            if (action.plane === state.currentPlane) return state;
            // A move to a deck's other view — to a match on its slides — is a
            // move to that view, and stops a slide preview playing.
            const view = viewOfPlane(state.planeKinds, action.plane) ?? state.presentationView;
            // A sheet shows next as it was shown last.
            const sheet = sheetOfPlane(state, action.plane);
            return {
                ...state,
                currentPlane: action.plane,
                sheetPlanes: state.sheetPlanes.map((plane, at) => (at === sheet ? action.plane : plane)),
                // Each view of a schedule has columns of its own, read once it
                // has painted.
                projectColumns:
                    projectViewOf(state) === projectViewOf({ ...state, currentPlane: action.plane })
                        ? state.projectColumns
                        : [],
                presentationView: view,
                // A move to a word document's other view is the view chosen.
                wordprocessingView:
                    state.docType === "wordprocessing"
                        ? action.plane === PAGELESS_PLANE
                            ? "pageless"
                            : "pages"
                        : state.wordprocessingView,
                slidePreviewing: false,
            };
        }

        case "PREVIEW_SLIDE": {
            // Played where the slide shows in Normal view, a slide at a time:
            // the view switches there first.
            const plane = planeOfView(state.planeKinds, "normal");
            return {
                ...state,
                presentationView: "normal",
                currentPlane: plane < 0 ? state.currentPlane : plane,
                scrollMode: "spread",
                slidePreviewSeq: state.slidePreviewSeq + 1,
                slidePreviewPlay: "slide",
                slidePreviewing: true,
            };
        }

        case "PREVIEW_TRANSITION":
            return {
                ...state,
                slidePreviewSeq: state.slidePreviewSeq + 1,
                slidePreviewPlay: "transition",
                slidePreviewing: true,
            };

        case "PREVIEW_ANIMATIONS":
            return {
                ...state,
                slidePreviewSeq: state.slidePreviewSeq + 1,
                slidePreviewPlay: { animations: [...action.animations] },
                slidePreviewing: true,
            };

        case "STOP_SLIDE_PREVIEW":
            return state.slidePreviewing ? { ...state, slidePreviewing: false } : state;

        case "START_SLIDE_SHOW":
            // A deck's or a PDF's, once it is open; it takes the place of a
            // preview playing.
            if (state.status !== "ready" || !profileFor(state.docType).presentable) return state;
            return {
                ...state,
                slideShowRequest: {
                    slide: action.slide,
                    fill: action.fill ?? state.slideShowFill,
                    presenterView: action.presenterView ?? state.usePresenterView,
                    noExit: action.noExit ?? false,
                    seq: state.slideShowRequest.seq + 1,
                },
                slideShowPlaying: true,
                slidePreviewing: false,
            };

        case "END_SLIDE_SHOW":
            return state.slideShowPlaying ? { ...state, slideShowPlaying: false } : state;

        case "SET_SCREENS_SET_UP":
            return action.setUp === state.screensSetUp ? state : { ...state, screensSetUp: action.setUp };

        case "OPEN_SLIDE_SHOW_SETUP":
            return { ...state, slideShowSetupSeq: state.slideShowSetupSeq + 1 };

        case "SET_SLIDE_SHOW_SETUP":
            return {
                ...state,
                usePresenterView: action.presenterView,
                slideShowFill: action.fill,
                audienceScreen: action.audienceScreen,
            };

        case "SET_PRESENTATION_VIEW": {
            // A deck shows it on its plane; one still opening, once its roster
            // is in (SET_PLANES). Another view stops a slide preview playing.
            const plane = planeOfView(state.planeKinds, action.view);
            const currentPlane = plane < 0 ? state.currentPlane : plane;
            if (action.view === state.presentationView && currentPlane === state.currentPlane) return state;
            return { ...state, presentationView: action.view, currentPlane, slidePreviewing: false };
        }

        case "SET_WORDPROCESSING_VIEW": {
            // A word document shows it on its plane; one still opening, once
            // its roster is in (SET_PLANES).
            const plane = planeOfWordprocessingView(state, action.view);
            const currentPlane = plane < 0 ? state.currentPlane : plane;
            if (action.view === state.wordprocessingView && currentPlane === state.currentPlane) return state;
            return { ...state, wordprocessingView: action.view, currentPlane };
        }

        case "HISTORY_CHANGED":
            if (action.canUndo === state.canUndo && action.canRedo === state.canRedo) return state;
            return { ...state, canUndo: action.canUndo, canRedo: action.canRedo };

        case "SET_COLLABORATION":
            if (action.collaboration === state.collaboration) return state;
            return { ...state, collaboration: action.collaboration };

        case "SET_PEERS":
            return { ...state, peers: action.peers };

        case "SET_USER_NAME":
            if (action.name === state.userName) return state;
            return { ...state, userName: action.name };

        case "SET_POINTER_SHARING":
            if (action.enabled === state.pointerSharing) return state;
            return { ...state, pointerSharing: action.enabled };

        case "SET_TEXT_SELECTION_ENABLED":
            if (action.enabled === state.textSelectionEnabled) return state;
            return { ...state, textSelectionEnabled: action.enabled };

        case "SET_PEER_POINTERS_VISIBLE":
            if (action.visible === state.peerPointersVisible) return state;
            return { ...state, peerPointersVisible: action.visible };

        case "SET_SELECTION_CAPABILITIES": {
            const tabs = tabsFor(tabsOf(state.docType, state.mode), state.features);
            const tab = selectionOpensTab(tabs, state.selectionCaps, action.capabilities, state.activeTab);
            return { ...state, selectionCaps: action.capabilities, activeTab: tab ?? state.activeTab };
        }
        case "SET_ACTIVE_CELL": {
            const [now, was] = [action.cell, state.activeCell];
            const same =
                now === was ||
                (now !== null &&
                    was !== null &&
                    now.reference === was.reference &&
                    now.input === was.input &&
                    now.entry === was.entry);
            return same ? state : { ...state, activeCell: action.cell };
        }
        case "SET_SELECTED_PAGES":
            return { ...state, selectedPages: action.pages };
        case "SET_SELECTED_SLIDES_HIDDEN":
            return { ...state, selectedSlidesHidden: action.hidden };
        case "SET_CURRENT_SLIDE_PLAYS":
            return { ...state, currentSlidePlays: action.plays };
        case "SET_SLIDE_BINDING_RUNS":
            return { ...state, slideBindingRuns: action.runs };
        case "SET_SLIDE_SECTIONS":
            return { ...state, slideSections: action.sections };
        case "SET_SLIDE_MASTERS":
            return { ...state, slideMasters: action.slideMasters };
        case "SET_SELECTED_SLIDE_SECTIONS":
            return { ...state, selectedSlideSections: action.ids };
        case "SET_SLIDE_SECTIONS_COLLAPSED": {
            const collapsed = new Set(state.collapsedSlideSections);
            for (const id of action.ids) {
                if (action.collapsed) collapsed.add(id);
                else collapsed.delete(id);
            }
            return { ...state, collapsedSlideSections: collapsed };
        }
        case "SET_RENAMING_SLIDE_SECTION":
            return { ...state, renamingSlideSection: action.id };
        case "SET_RENAMING_SHEET":
            return { ...state, renamingSheet: action.sheet };

        case "SYNC_VIEW":
            // The engine's authoritative values, adopted verbatim — no
            // clamping. With px page spacing the extent depends on zoom and the
            // engine may have re-anchored scroll across a re-arrangement; its
            // scroll can also be negative (centering content that fits). In a
            // fit mode the engine also derived the zoom — adopt it as the
            // effective zoom the UI shows; `custom` keeps its explicit zoom.
            return {
                ...state,
                scrollSize: action.scrollSize,
                scrollUsedSize: action.scrollUsedSize,
                scrollbars: action.scrollbars,
                // The engine has painted a real frame: its zoom/scroll are now
                // authoritative, so scroll geometry (the scrollbar) is valid.
                viewSettled: true,
                scrollX: action.scrollX,
                scrollY: action.scrollY,
                // Under a fit the engine derives the zoom → surface it as
                // effectiveZoom. With no fit the engine is authoritative too (a
                // marquee or zoomAtPoint set the zoom), so adopt its zoom as the
                // explicit value. This never bumps zoomRequest, so adopting it
                // can't re-trigger a zoomAtPoint.
                zoom: state.fit.mode === "none" ? action.zoom : state.zoom,
                effectiveZoom: state.fit.mode === "none" ? null : action.zoom,
            };

        case "SCROLL_BY":
            return { ...state, ...clampScroll(state, state.scrollX + action.dx, state.scrollY + action.dy) };

        case "SCROLL_TO":
            return { ...state, ...clampScroll(state, action.x, action.y) };

        case "SET_ZOOM":
            return applyZoom(state, action.zoom, action.anchorX, action.anchorY);

        case "ZOOM_IN": {
            // Snap to the next discrete step above the zoom on screen now (the
            // derived fit zoom if fitting, else the explicit one), clamped to the
            // last step. A no-op when already at or past the top step.
            const current = state.effectiveZoom ?? state.zoom;
            const steps = state.zoomSteps;
            const next = steps.find((s) => s > current + 1e-9) ?? steps[steps.length - 1] ?? current;
            if (next <= current + 1e-9) return state;
            return applyZoom(state, next);
        }

        case "ZOOM_OUT": {
            // Snap to the next discrete step below the zoom on screen now, clamped
            // to the first step. A no-op when already at or below the bottom step.
            const current = state.effectiveZoom ?? state.zoom;
            const steps = state.zoomSteps;
            const prev = [...steps].reverse().find((s) => s < current - 1e-9) ?? steps[0] ?? current;
            if (prev >= current - 1e-9) return state;
            return applyZoom(state, prev);
        }

        case "SET_DPI":
            return { ...state, dpi: action.dpi };

        case "SET_MIN_ZOOM":
        case "SET_MAX_ZOOM": {
            // An explicit zoom the new bound excludes is clamped into it; a
            // fit's derived zoom is not bounded by either.
            const bounded =
                action.type === "SET_MIN_ZOOM"
                    ? { ...state, minZoom: action.zoom }
                    : { ...state, maxZoom: action.zoom };
            return bounded.fit.mode === "none" ? applyZoom(bounded, bounded.zoom) : bounded;
        }

        case "SET_FIT": {
            // The core derives the fit zoom (the worker owns page sizes); we
            // record the fit and push it to the worker (see Canvas).
            // `effectiveZoom` is refreshed from the next painted frame's scale
            // (SYNC_VIEW); clear it when dropping the fit so the explicit zoom
            // shows.
            // Bump `refitSeq` — even when the fit is unchanged — so re-picking
            // the active fit re-sends `setFit` and re-centers the current page
            // (the Canvas listens on `refitSeq`). The open path opts out
            // (`reframe: false`): the worker already fitted at open, so a
            // re-send would only re-center on a stale `current_page` and push a
            // fresh document off the top.
            const reframe = action.reframe ?? true;
            return {
                ...state,
                fit: action.fit,
                effectiveZoom: action.fit.mode === "none" ? null : state.effectiveZoom,
                refitSeq: reframe ? state.refitSeq + 1 : state.refitSeq,
            };
        }

        case "SET_DEFAULT_FIT":
            return { ...state, defaultFit: action.fit };

        case "RESIZE_VIEWPORT": {
            const resized = { ...state, viewportWidth: action.width, viewportHeight: action.height };
            // Re-clamp scroll against the new viewport extent.
            return { ...resized, ...clampScroll(resized, resized.scrollX, resized.scrollY) };
        }

        case "SET_PAGE_INDEX":
            if (action.pageIndex === state.pageIndex) return state;
            // Another slide shown stops a slide preview playing.
            return { ...state, pageIndex: action.pageIndex, slidePreviewing: false };

        case "SET_SHOWN_PAGES":
            if (action.start === state.shownPages.start && action.end === state.shownPages.end) return state;
            return { ...state, shownPages: { start: action.start, end: action.end } };

        case "NAVIGATE_TO_PAGE": {
            // A page past those composed of an open flow document whose total
            // isn't known yet is gone to as asked: the worker composes up to
            // it, or to the document's end and its last page. A worksheet's
            // grid keeps the clamp: a page its grid hasn't composed would
            // compose every row.
            const unbounded = state.status === "ready" && !state.pageCountKnown && state.docType !== "spreadsheet";
            const last = unbounded ? Infinity : Math.max(0, state.pageCount - 1);
            // A page the host left out goes to the page shown nearest it.
            const pageIndex = nearestShownPage(state.pageSubset, clamp(Math.round(action.pageIndex), 0, last));
            // Update the displayed page optimistically and raise a navRequest
            // the shell forwards to the worker (which owns per-page offsets and
            // does the actual scroll). The seq bumps even when the page is
            // unchanged so re-selecting the current page — re-centering after a
            // fit change — still re-scrolls. Another page stops a slide preview
            // playing.
            return {
                ...state,
                pageIndex,
                navRequest: { pageIndex, seq: state.navRequest.seq + 1 },
                slidePreviewing: state.slidePreviewing && pageIndex === state.pageIndex,
            };
        }

        case "SET_PAGE_SUBSET":
            return { ...state, pageSubset: action.pages };

        case "SET_SCROLL_MODE":
            // Another scroll mode stops a slide preview playing.
            return {
                ...state,
                scrollMode: action.mode,
                slidePreviewing: state.slidePreviewing && action.mode === state.scrollMode,
            };

        case "SET_DEFAULT_SCROLL_MODE":
            return { ...state, defaultScrollMode: action.mode };

        case "SET_LAYOUT_MODE":
            return { ...state, layoutMode: action.mode };

        case "SET_PAGE_ROTATION":
            return { ...state, pageRotation: action.rotation };

        case "SET_PAGE_GAP":
            return { ...state, pageGap: action.gap };

        case "SET_SHOW_PAGE_GAP":
            if (action.showPageGap === state.showPageGap) return state;
            return { ...state, showPageGap: action.showPageGap };

        case "SET_EXTENSION_STATE":
            return { ...state, extension: action.extension };

        case "SET_VIEW_CONTROLS_PLACEMENT":
            if (action.placement === state.viewControlsPlacement) return state;
            return { ...state, viewControlsPlacement: action.placement };

        case "SET_RIBBON_TAB_STYLE":
            if (action.style === state.ribbonTabStyle) return state;
            return { ...state, ribbonTabStyle: action.style };

        case "TOGGLE_PANEL":
            if (state.activePanel === action.panel) return { ...state, activePanel: null };
            // Opened as OPEN_PANEL opens one.
            if (!panelOpenable(state, action.panel)) return state;
            return { ...state, activePanel: action.panel };

        case "OPEN_PANEL":
            // A hidden panel — by the host, the doc type, or its whole side —
            // can't be opened.
            if (!panelOpenable(state, action.panel)) return state;
            if (state.activePanel === action.panel) return state;
            return { ...state, activePanel: action.panel };

        case "CLOSE_PANEL":
            if (state.activePanel === null) return state;
            return { ...state, activePanel: null };

        case "SET_LEFT_PANEL_WIDTH":
            return { ...state, leftPanelWidth: action.width };

        case "SET_RIGHT_PANEL_WIDTH":
            return { ...state, rightPanelWidth: action.width };

        case "SET_NOTES_OPEN":
            // Opened, it comes back at its default height.
            if (action.open) return { ...state, notesOpen: true, notesHeight: null };
            if (!state.notesOpen) return state;
            return { ...state, notesOpen: false };

        case "SET_NOTES_HEIGHT":
            // A height the splitter left above the pane's edge: open at it.
            return { ...state, notesOpen: true, notesHeight: action.height };

        case "SET_FORMULA_BAR_VISIBLE":
            return action.visible === state.formulaBarVisible ? state : { ...state, formulaBarVisible: action.visible };

        case "SET_SHOW_FORMATTING_MARKS":
            return action.visible === state.showFormattingMarks
                ? state
                : { ...state, showFormattingMarks: action.visible };

        case "SET_SHOW_COMMENTS":
            return action.visible === state.showComments ? state : { ...state, showComments: action.visible };

        case "NEW_COMMENT":
            // The new thread's field takes the panel's focus from the one open.
            return { ...state, newCommentGen: state.newCommentGen + 1, openOfficeComment: null };

        case "SET_REVISION_DISPLAY":
            return { ...state, revisionDisplay: action.display };

        case "SET_OPENED_REVISION_DISPLAY":
            return { ...state, openedRevisionDisplay: action.display };

        case "SET_HAS_LAYERS":
            return action.hasLayers === state.hasLayers ? state : { ...state, hasLayers: action.hasLayers };

        case "ENABLE_PANEL_TRANSITIONS":
            if (!state.panelTransitionsDisabled) return state;
            return { ...state, panelTransitionsDisabled: false };

        case "SET_THEME":
            return { ...state, theme: action.theme };

        case "SET_FULLSCREEN":
            if (action.isFullscreen === state.isFullscreen) return state;
            return { ...state, isFullscreen: action.isFullscreen };

        case "SET_MODE": {
            if (action.mode === state.mode || modeFor(action.mode, state.features, state.docType) !== action.mode) {
                return state;
            }
            // Each mode offers its own panels beside the shell's, and one open
            // that the new mode has none of closes.
            const disabledPanels: ReadonlySet<PanelTab> = new Set<PanelTab>([
                ...[...state.disabledPanels].filter((tab) => !isExtensionPanelTab(tab)),
                ...extensionDisabledPanels(panelsOf(state.docType, action.mode)),
            ]);
            // Each mode lands in select, its strip on the tab it asks to, else folded.
            return {
                ...state,
                mode: action.mode,
                disabledPanels,
                activePanel:
                    state.activePanel !== null && disabledPanels.has(state.activePanel) ? null : state.activePanel,
                activeTab: openingTab(tabsFor(tabsOf(state.docType, action.mode), state.features)),
                pointerMode: { kind: "select" },
            };
        }

        case "SET_TAB":
            if (action.tab === state.activeTab) return state;
            return { ...state, activeTab: action.tab };

        case "SET_POINTER_MODE":
            return { ...state, pointerMode: action.pointer };

        case "ARM_PLACE":
            return { ...state, pointerMode: { kind: "place", tool: action.tool, sticky: action.sticky } };

        case "PLACEMENT_COMMITTED": {
            // One-shot insert: snap back to select after each placement unless
            // the tool is sticky (annotate's repeated-drawing workflow).
            const pm = state.pointerMode;
            if (pm.kind === "place" && !pm.sticky) return { ...state, pointerMode: { kind: "select" } };
            return state;
        }

        case "TOGGLE_STICKY": {
            const pm = state.pointerMode;
            if (pm.kind !== "place") return state;
            return { ...state, pointerMode: { ...pm, sticky: !pm.sticky } };
        }

        case "SET_ANNOTATION_STYLE":
            return { ...state, annotationStyles: { ...state.annotationStyles, [action.tool]: action.style } };

        case "SET_STAMP":
            return { ...state, stamp: action.stamp };

        case "SET_SELECTED_ANNOTATIONS": {
            // A selection holding no annotation reports null each time; keep the
            // state as it is, so subscribers don't hear of a change there isn't.
            if (action.selected === null && state.selectedAnnotations === null) return state;
            // A comment popup opened or closed stays so while its annotation is
            // the one selected — through the echo of an edit — and no longer.
            const [lone, ...rest] = action.selected?.annotations ?? [];
            const kept = rest.length === 0 && lone?.id === state.commentPopup?.id;
            return { ...state, selectedAnnotations: action.selected, commentPopup: kept ? state.commentPopup : null };
        }

        case "SET_COMMENTS":
            return { ...state, comments: action.comments, allCommentsRead: action.everyPage };

        case "SET_OFFICE_COMMENTS":
            return { ...state, officeComments: action.comments };

        case "SET_REVISION_GROUPS":
            return { ...state, revisionGroups: action.groups };

        case "SET_DATA_BINDINGS":
            return { ...state, dataBindings: action.bindings };

        case "SET_DATA_HOVER":
            return { ...state, dataHover: action.bindingPlaces };

        case "SET_DATA_DRAFT":
            return { ...state, dataDraft: action.data };

        case "SET_STAND_IN":
            return { ...state, standIn: action.standIn };

        case "SET_AUTOMATION":
            return { ...state, automation: action.automation };

        case "SET_SELECTION_REVISION_IDS":
            return { ...state, selectionRevisionIds: action.ids };

        case "MOVE_TO_REVISION_GROUP":
            if (state.status !== "ready" || state.docType !== "wordprocessing") return state;
            return {
                ...state,
                revisionGroupMove: { forward: action.forward, seq: state.revisionGroupMove.seq + 1 },
            };

        case "OPEN_OFFICE_COMMENT":
            return { ...state, openOfficeComment: action.id };

        case "SET_SEARCH":
            return {
                ...state,
                searchQuery: action.query,
                searchCaseSensitive: action.caseSensitive,
                searchFuzzy: action.fuzzy,
                searchRegex: action.regex,
                searchInvalidPattern: false,
                searchScope: action.scope,
                searchMatches: [],
                searchActiveIndex: -1,
                searchRunning: action.query !== "",
                searchReplaced: null,
            };

        case "SEARCH_BATCH": {
            const matches = action.first ? action.matches : [...state.searchMatches, ...action.matches];
            // A new search's first match becomes current and the view goes to
            // it; a search run again after an edit keeps the current one.
            if (state.searchActiveIndex < 0 && matches.length > 0) {
                return {
                    ...state,
                    searchMatches: matches,
                    searchActiveIndex: 0,
                    searchNavGen: state.searchNavGen + 1,
                    searchNavAlignment: null,
                };
            }
            return {
                ...state,
                searchMatches: matches,
                searchActiveIndex: Math.min(state.searchActiveIndex, matches.length - 1),
            };
        }

        case "SEARCH_DONE":
            return { ...state, searchRunning: false, searchInvalidPattern: action.invalidPattern === true };

        case "SET_SEARCH_ACTIVE_INDEX":
            if (action.index < 0 || action.index >= state.searchMatches.length) return state;
            return {
                ...state,
                searchActiveIndex: action.index,
                searchNavGen: state.searchNavGen + 1,
                searchNavAlignment: action.scrollAlignment ?? null,
            };

        case "SEARCH_NEXT":
        case "SEARCH_PREV": {
            const count = state.searchMatches.length;
            if (count === 0) return state;
            const step = action.type === "SEARCH_NEXT" ? 1 : -1;
            return {
                ...state,
                searchActiveIndex: (state.searchActiveIndex + step + count) % count,
                searchNavGen: state.searchNavGen + 1,
                searchNavAlignment: action.scrollAlignment ?? null,
            };
        }

        case "SET_SEARCH_SCROLL_ALIGNMENT":
            return { ...state, searchScrollAlignment: action.alignment };

        case "SET_NAVIGATION_SCROLL_ALIGNMENT":
            return { ...state, navigationScrollAlignment: action.alignment };

        case "CLEAR_SEARCH":
            return {
                ...state,
                searchQuery: "",
                searchMatches: [],
                searchActiveIndex: -1,
                searchRunning: false,
                searchInvalidPattern: false,
                searchReplaced: null,
            };

        case "SET_SEARCH_REPLACEMENT":
            return { ...state, searchReplacement: action.text };

        case "SEARCH_REPLACED":
            return { ...state, searchReplaced: action.count };

        case "SET_COMMENT_POPUP":
            return { ...state, commentPopup: { id: action.id, open: action.open } };

        case "SET_DEVELOPER_OPTION":
            return {
                ...state,
                developerOptions: { ...state.developerOptions, [action.key]: action.value },
            };

        default:
            return state;
    }
}
