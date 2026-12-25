import { subscribeSelector } from "../../framework/index.js";
import type { Store } from "../../framework/index.js";
import type { Action } from "../actions.js";
import type { ExtensionPanelTab, UIState, RightPanelTab } from "../state.js";
import { EXTENSION_PANEL_TABS, RIGHT_PANEL_TABS, isExtensionPanelTab, isLeftPanelTab } from "../state.js";
import type { ExtensionPanel, ExtensionPanelView } from "../../extension.js";
import { ICON_CLEAR } from "../icons.js";
import { createCommentsPanel } from "./CommentsPanel.js";
import { createDataPanel } from "./DataPanel.js";
import { createDetailsPanel } from "./DetailsPanel.js";
import type { DetailsPanelComponent } from "./DetailsPanel.js";
import type { DataPanelCallbacks, DataPanelComponent } from "./DataPanel.js";
import type { CommentsPanelCallbacks, CommentsPanelComponent, NewCommentsAnswered } from "./CommentsPanel.js";
import { createRevisionsPanel } from "./RevisionsPanel.js";
import type { RevisionsPanelCallbacks, RevisionsPanelComponent } from "./RevisionsPanel.js";
import { createSearchPanel } from "./SearchPanel.js";
import type { SearchPanelCallbacks, SearchPanelComponent } from "./SearchPanel.js";
import { createButton } from "./controls.js";
import type { I18n, Message, MessageKey } from "../i18n/index.js";

const TAB_LABEL: Record<RightPanelTab, MessageKey> = {
    search: "rightPanel.search",
    comments: "rightPanel.comments",
    revisions: "rightPanel.revisions",
    data: "rightPanel.data",
    details: "rightPanel.details",
};

interface RightPanelSlice {
    open: boolean;
    activeTab: RightPanelTab | ExtensionPanelTab | null;
    width: number | null;
    panelVisible: boolean;
    allDisabled: boolean;
    noTransition: boolean;
}

/**
 * The right side panel (search / comments / revisions / data / details). A port of the
 * previous udoc-viewer's panel, under a header naming the tab shown, with the
 * panel's close button. Search finds text in the document
 * ({@link createSearchPanel}); Comments lists the document's comment threads
 * ({@link createCommentsPanel}); Revisions a word document's tracked changes
 * ({@link createRevisionsPanel}); Data the tags a deck's text holds
 * ({@link createDataPanel}); Details a schedule's selected row
 * ({@link createDetailsPanel}). The extension's own tabs show what
 * `extensionPanel` gives for them in the state they open in.
 */
export function createRightPanel(
    i18n: I18n,
    comments: CommentsPanelCallbacks,
    search: SearchPanelCallbacks,
    revisions: RevisionsPanelCallbacks,
    data: DataPanelCallbacks,
    extensionPanel: (tab: ExtensionPanelTab, state: UIState) => ExtensionPanel | undefined,
) {
    const el = document.createElement("div");
    el.className = "udoc-right-panel";

    const resizeHandle = document.createElement("div");
    resizeHandle.className = "udoc-right-panel__resize-handle";
    resizeHandle.setAttribute("role", "separator");
    resizeHandle.setAttribute("aria-orientation", "vertical");
    resizeHandle.setAttribute("aria-label", i18n.t("rightPanel.resizeHandle"));
    resizeHandle.setAttribute("tabindex", "0");
    resizeHandle.setAttribute("aria-valuenow", "320");
    resizeHandle.setAttribute("aria-valuemin", "200");
    resizeHandle.setAttribute("aria-valuemax", "500");

    const header = document.createElement("div");
    header.className = "udoc-right-panel__header";
    const title = document.createElement("span");
    title.className = "udoc-right-panel__title";
    // What acts on the tab shown, which its panel gives: the Data tab's.
    const tabActions = document.createElement("div");
    tabActions.className = "udoc-right-panel__actions";
    const closeBtn = createButton({ icon: ICON_CLEAR, label: i18n.t("rightPanel.close") });
    header.append(title, tabActions, closeBtn);

    const content = document.createElement("div");
    content.className = "udoc-right-panel__content";
    content.setAttribute("role", "region");

    el.append(resizeHandle, header, content);

    let unsubRender: (() => void) | null = null;
    const unsubEvents: Array<() => void> = [];
    let storeRef: Store<UIState, Action> | null = null;
    /** The tab whose content is shown, swapped only when another opens — so a
     *  resize keeps what is being typed in the Comments tab. */
    let shownTab: RightPanelTab | ExtensionPanelTab | null = null;
    /** The Comments tab's live panel, mounted only while that tab is active. */
    let commentsPanel: CommentsPanelComponent | null = null;
    /** The last New Comment the Comments tab answered, kept across the panels
     *  it builds. */
    const newCommentsAnswered: NewCommentsAnswered = { gen: 0 };
    /** The Search tab's live panel, mounted only while that tab is active. */
    let searchPanel: SearchPanelComponent | null = null;
    /** The Revisions tab's live panel, mounted only while that tab is active. */
    let revisionsPanel: RevisionsPanelComponent | null = null;
    /** The Data tab's live panel, mounted only while that tab is active. */
    let dataPanel: DataPanelComponent | null = null;
    /** The Details tab's live panel, mounted only while that tab is active. */
    let detailsPanel: DetailsPanelComponent | null = null;
    /** What an extension's tab shows, only while that tab is active, and the
     *  end of its following the state. */
    let extensionView: { view: ExtensionPanelView; unfollow: () => void } | null = null;

    /** Show the extension's `panel`, following `store`. */
    function showExtensionPanel(panel: ExtensionPanel, store: Store<UIState, Action>): void {
        const view = panel.create();
        content.appendChild(view.el);
        if (view.actions) tabActions.append(view.actions);
        view.sync(store.getState());
        const unfollow = subscribeSelector(
            store,
            (state) => state,
            (state) => view.sync(state),
        );
        extensionView = { view, unfollow };
    }

    /** Take down what the extension's tab shows, if one is open. */
    function dropExtensionPanel(): void {
        extensionView?.unfollow();
        extensionView?.view.destroy();
        extensionView = null;
    }

    function applyState(slice: RightPanelSlice): void {
        el.style.display = !slice.panelVisible || slice.allDisabled ? "none" : "";
        el.style.transition = slice.noTransition ? "none" : "";
        el.classList.toggle("udoc-right-panel--closed", !slice.open);
        el.style.width = slice.open && slice.width !== null ? `${slice.width}px` : "";

        if (slice.activeTab === shownTab) return;
        shownTab = slice.activeTab;
        commentsPanel?.destroy();
        commentsPanel = null;
        searchPanel?.destroy();
        searchPanel = null;
        revisionsPanel?.destroy();
        revisionsPanel = null;
        dataPanel?.destroy();
        dataPanel = null;
        detailsPanel?.destroy();
        detailsPanel = null;
        dropExtensionPanel();
        content.innerHTML = "";
        tabActions.replaceChildren();
        if (slice.activeTab) {
            content.setAttribute("data-tab", slice.activeTab);
            const own = isExtensionPanelTab(slice.activeTab)
                ? storeRef && extensionPanel(slice.activeTab, storeRef.getState())
                : null;
            const label = isExtensionPanelTab(slice.activeTab)
                ? // An extension's message, which the shell's words speak too.
                  own
                    ? i18n.t(own.label as Message)
                    : ""
                : i18n.t(TAB_LABEL[slice.activeTab]);
            content.setAttribute("aria-label", label);
            title.textContent = label;
            if (own && storeRef) {
                showExtensionPanel(own, storeRef);
            } else if (slice.activeTab === "comments" && storeRef) {
                commentsPanel = createCommentsPanel(i18n, comments, newCommentsAnswered);
                commentsPanel.mount(content, storeRef);
            } else if (slice.activeTab === "search" && storeRef) {
                searchPanel = createSearchPanel(i18n, search);
                searchPanel.mount(content, storeRef);
            } else if (slice.activeTab === "revisions" && storeRef) {
                revisionsPanel = createRevisionsPanel(i18n, revisions);
                revisionsPanel.mount(content, storeRef);
            } else if (slice.activeTab === "data" && storeRef) {
                dataPanel = createDataPanel(i18n, data);
                dataPanel.mount(content, storeRef);
                tabActions.append(dataPanel.actions);
            } else if (slice.activeTab === "details" && storeRef) {
                detailsPanel = createDetailsPanel(i18n);
                detailsPanel.mount(content, storeRef);
            }
        } else {
            content.removeAttribute("data-tab");
            content.removeAttribute("aria-label");
        }
    }

    function setupResize(): void {
        let startX = 0;
        let startWidth = 0;
        const onPointerMove = (e: PointerEvent) => {
            // Dragging left widens the right panel.
            const newWidth = Math.max(200, Math.min(500, startWidth + (startX - e.clientX)));
            el.style.width = `${newWidth}px`;
        };
        const onPointerUp = () => {
            document.removeEventListener("pointermove", onPointerMove);
            document.removeEventListener("pointerup", onPointerUp);
            el.classList.remove("udoc-right-panel--resizing");
            document.body.style.cursor = "";
            document.body.style.userSelect = "";
            storeRef?.dispatch({ type: "SET_RIGHT_PANEL_WIDTH", width: el.offsetWidth });
        };
        const onPointerDown = (e: PointerEvent) => {
            e.preventDefault();
            startX = e.clientX;
            startWidth = el.offsetWidth;
            el.classList.add("udoc-right-panel--resizing");
            document.body.style.cursor = "col-resize";
            document.body.style.userSelect = "none";
            document.addEventListener("pointermove", onPointerMove);
            document.addEventListener("pointerup", onPointerUp);
        };
        resizeHandle.addEventListener("pointerdown", onPointerDown);
        unsubEvents.push(() => resizeHandle.removeEventListener("pointerdown", onPointerDown));

        const RESIZE_STEP = 20;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            e.preventDefault();
            const delta = e.key === "ArrowLeft" ? RESIZE_STEP : -RESIZE_STEP;
            const newWidth = Math.max(200, Math.min(500, el.offsetWidth + delta));
            el.style.width = `${newWidth}px`;
            resizeHandle.setAttribute("aria-valuenow", String(newWidth));
            storeRef?.dispatch({ type: "SET_RIGHT_PANEL_WIDTH", width: newWidth });
        };
        resizeHandle.addEventListener("keydown", onKeyDown);
        unsubEvents.push(() => resizeHandle.removeEventListener("keydown", onKeyDown));
    }

    function mount(container: HTMLElement, store: Store<UIState, Action>): void {
        container.appendChild(el);
        storeRef = store;
        const onClose = () => store.dispatch({ type: "CLOSE_PANEL" });
        closeBtn.addEventListener("click", onClose);
        unsubEvents.push(() => closeBtn.removeEventListener("click", onClose));
        setupResize();

        applyState(selectRightPanel(store.getState()));
        unsubRender = subscribeSelector(store, selectRightPanel, applyState, {
            equality: (a, b) =>
                a.open === b.open &&
                a.activeTab === b.activeTab &&
                a.width === b.width &&
                a.panelVisible === b.panelVisible &&
                a.allDisabled === b.allDisabled &&
                a.noTransition === b.noTransition,
        });
    }

    function destroy(): void {
        commentsPanel?.destroy();
        commentsPanel = null;
        searchPanel?.destroy();
        searchPanel = null;
        revisionsPanel?.destroy();
        revisionsPanel = null;
        dataPanel?.destroy();
        dataPanel = null;
        detailsPanel?.destroy();
        detailsPanel = null;
        dropExtensionPanel();
        if (unsubRender) unsubRender();
        for (const off of unsubEvents) off();
        storeRef = null;
        el.remove();
    }

    /** The current search match's result in the Search tab, where the search
     *  tether lands, and the results list it scrolls in, as client rects — or
     *  null when the tab isn't showing one. */
    function searchActiveResult(): { rect: DOMRect; y: number; clip: DOMRect } | null {
        return searchPanel?.activeResult() ?? null;
    }

    /** The selected comment thread's card in the Comments tab, where the
     *  comment tether lands, and the tab's content it scrolls in, as client
     *  rects — or null when the tab isn't showing one. */
    function commentsSelectedCard(): { rect: DOMRect; y: number; clip: DOMRect } | null {
        const card = commentsPanel?.selectedCard();
        return card ? { ...card, clip: content.getBoundingClientRect() } : null;
    }

    /** The marked change's card in the Revisions tab, where the revision
     *  tether lands, and the tab's content it scrolls in, as client rects — or
     *  null when the tab isn't showing one. */
    function revisionsSelectedCard(): { rect: DOMRect; y: number; clip: DOMRect } | null {
        const card = revisionsPanel?.selectedCard();
        return card ? { ...card, clip: content.getBoundingClientRect() } : null;
    }

    return { el, mount, searchActiveResult, commentsSelectedCard, revisionsSelectedCard, destroy };
}

function selectRightPanel(state: UIState): RightPanelSlice {
    const panel = state.activePanel;
    const isRightTab = panel !== null && !isLeftPanelTab(panel);
    const allDisabled = [...RIGHT_PANEL_TABS, ...EXTENSION_PANEL_TABS].every((tab) => state.disabledPanels.has(tab));
    return {
        open: isRightTab,
        activeTab: isRightTab ? panel : null,
        width: state.rightPanelWidth,
        panelVisible: state.rightPanelVisible,
        allDisabled,
        noTransition: state.panelTransitionsDisabled,
    };
}
