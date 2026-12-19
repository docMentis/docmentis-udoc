import { on, subscribeSelector, createMenuController } from "../../framework/index.js";
import type { Store } from "../../framework/index.js";
import type { Feature, UDocType } from "@docmentis/udoc-wasm";
import {
    createButton,
    createDropdownButton,
    createMenuItem,
    createSplitButton,
    nameButton,
    nameShortcut,
} from "./controls.js";
import { buildMenuInto } from "./menuItems.js";
import type { HistoryOp } from "../../worker/protocol.js";
import type { Action } from "../actions.js";
import type { UIState, PanelTab, ThemeMode, ToolbarTab } from "../state.js";
import type { I18n, MessageKey } from "../i18n/index.js";
import { COMMAND_CATALOG, ROW_HEADINGS, commandContext } from "../commands.js";
import type { CommandDef, MenuAction, MenuItem } from "../commands.js";
import { tabMenuItems } from "../tab-menu.js";
import { LEFT_PANEL_TABS, isLeftPanelTab, panelOpenable } from "../state.js";
import { tabsFor, VIEWING_TAB_IDS } from "../profiles.js";
import { OFFICE_COMMENT_DOC_TYPES } from "../annotations.js";
import type { TabSource } from "../profiles.js";
import { setupRovingTabindex } from "../a11y.js";
import {
    ICON_SIDE_PANEL_OPEN,
    ICON_SIDE_PANEL_CLOSE,
    ICON_MENU,
    ICON_SEARCH,
    ICON_COMMENTS,
    ICON_FULLSCREEN,
    ICON_FULLSCREEN_EXIT,
    ICON_THEME_LIGHT,
    ICON_THEME_DARK,
    ICON_THEME_SYSTEM,
    ICON_DOWNLOAD,
    ICON_PRINT,
    ICON_CODE,
    ICON_UNDO,
    ICON_REDO,
} from "../icons.js";
import { createDeveloperOptionsModal } from "./DeveloperOptionsModal.js";
import { createPointerModeMenu } from "./PointerModeMenu.js";
import { createCollaborationMenu } from "./CollaborationMenu.js";

export interface ToolbarCallbacks {
    onDownload?: () => void;
    onPrint?: () => void;
    /** Apply a document-wide history op (undo / redo, from the history buttons). */
    onHistory?: (op: HistoryOp) => void;
    /** Pause co-editing — the people menu's Pause. */
    onPauseCollaboration?: () => void;
    /** Resume co-editing — the people menu's Resume. */
    onResumeCollaboration?: () => void;
    /** Run a row of a tab's menu (View, Present) that presses no command. */
    onMenuAction?: (action: MenuAction) => void;
}

interface ToolbarSlice {
    toolbarVisible: boolean;
    fullscreenButtonVisible: boolean;
    downloadButtonVisible: boolean;
    printButtonVisible: boolean;
    developerButtonVisible: boolean;
    isFullscreen: boolean;
    theme: ThemeMode;
    themeSwitchingDisabled: boolean;
    leftPanelVisible: boolean;
    /** Whether one of the side panel's tabs is open. */
    sidePanelOpen: boolean;
    disabledPanels: ReadonlySet<PanelTab>;
    /** Whether the Search and the Comments panels can open, which shows their
     *  buttons. */
    searchOpenable: boolean;
    commentsOpenable: boolean;
    activePanel: PanelTab | null;
    docType: UDocType | null;
    mode: string;
    features: readonly Feature[];
    /** The commands the host disabled: a tab's menu with none other shows not. */
    disabledCommands: ReadonlySet<string>;
    /** Whether a stand-in shows in the document's place, when no tab's menu shows. */
    standIn: boolean;
    ready: boolean;
    canUndo: boolean;
    canRedo: boolean;
}

function sliceEqual(a: ToolbarSlice, b: ToolbarSlice): boolean {
    return (
        a.toolbarVisible === b.toolbarVisible &&
        a.fullscreenButtonVisible === b.fullscreenButtonVisible &&
        a.downloadButtonVisible === b.downloadButtonVisible &&
        a.printButtonVisible === b.printButtonVisible &&
        a.developerButtonVisible === b.developerButtonVisible &&
        a.isFullscreen === b.isFullscreen &&
        a.theme === b.theme &&
        a.themeSwitchingDisabled === b.themeSwitchingDisabled &&
        a.leftPanelVisible === b.leftPanelVisible &&
        a.sidePanelOpen === b.sidePanelOpen &&
        a.disabledPanels === b.disabledPanels &&
        a.searchOpenable === b.searchOpenable &&
        a.commentsOpenable === b.commentsOpenable &&
        a.activePanel === b.activePanel &&
        a.docType === b.docType &&
        a.mode === b.mode &&
        a.features === b.features &&
        a.disabledCommands === b.disabledCommands &&
        a.standIn === b.standIn &&
        a.ready === b.ready &&
        a.canUndo === b.canUndo &&
        a.canRedo === b.canRedo
    );
}

function selectSlice(state: UIState): ToolbarSlice {
    return {
        toolbarVisible: state.toolbarVisible,
        fullscreenButtonVisible: state.fullscreenButtonVisible,
        // An extension document's viewer has neither, yet.
        downloadButtonVisible: state.downloadButtonVisible && state.status !== "extension",
        printButtonVisible: state.printButtonVisible && state.status !== "extension",
        developerButtonVisible: state.developerButtonVisible,
        isFullscreen: state.isFullscreen,
        theme: state.theme,
        themeSwitchingDisabled: state.themeSwitchingDisabled,
        leftPanelVisible: state.leftPanelVisible,
        sidePanelOpen: state.activePanel !== null && isLeftPanelTab(state.activePanel),
        disabledPanels: state.disabledPanels,
        searchOpenable: panelOpenable(state, "search"),
        commentsOpenable: panelOpenable(state, "comments"),
        activePanel: state.activePanel,
        docType: state.docType,
        mode: state.mode,
        features: state.features,
        disabledCommands: state.disabledCommands,
        standIn: state.standIn,
        ready: state.status === "ready",
        // Typing into a cell isn't on the history, which waits for its save;
        // nor is anything while a stand-in shows in the document's place.
        canUndo: state.canUndo && state.activeCell?.entry == null && !state.standIn,
        canRedo: state.canRedo && state.activeCell?.entry == null && !state.standIn,
    };
}

/** Show `button`, which opens a panel, where the panel can open, and pressed
 *  while it is open. */
function showPanelButton(button: HTMLButtonElement, openable: boolean, open: boolean): void {
    button.style.display = openable ? "" : "none";
    button.classList.toggle("udoc-btn--selected", open);
    button.setAttribute("aria-pressed", String(open));
}

/**
 * The top command bar. Two zones with the ribbon's tab strip centered in the
 * space between them:
 * - **left** — `[side panel] [view-controls slot] [View] [divider] [pointer
 *   selector] [undo/redo]`. The view-controls slot (zoom + page nav) leads the
 *   navigation group, then View, a dropdown for each of the mode's `"start"`
 *   {@link ToolbarTab.menu} tabs, its commands its rows — the window's
 *   settings — the group fenced from the pointer selector (select / pan /
 *   zoom) by a divider. The slot holds the shared {@link createViewControls} instance only
 *   when `viewControlsPlacement` is `top-toolbar` (the shell parents it there);
 *   both the slot and its divider collapse otherwise. Undo/redo (document
 *   history, a different axis) trails the group, and is also the only
 *   mode-dependent element here — it shows only where the session may edit:
 *   where the mode has a tab of edits, or the session may write an Office
 *   document's comments — so the trailing edge keeps that width change away
 *   from the navigation controls.
 * - **center** — `tabStripSlot`, taking the space the zones leave, where the
 *   shell parents the ribbon's tab strip (the ribbon owns the tabs; they
 *   bottom-anchor here and merge into the ribbon's tool surface below, and the
 *   ribbon fits them to the slot's width). Empty where the mode has no tabs (the
 *   ribbon hides it).
 * - **right** — the people button while the document is in a collaboration
 *   (who is present, sharing the pointer, pausing co-editing), then a split
 *   button for each of the mode's `"end"` {@link ToolbarTab.menu} tabs
 *   (Present), its main part running its menu's first row, then Search and
 *   Comments, each opening its panel and pressed while it is open, then
 *   `modeSlot`, where an extension parents its mode switch, then a single
 *   app-menu dropdown collapsing print / download / theme / fullscreen.
 */
export function createToolbar(
    i18n: I18n,
    tabsOf: TabSource,
    extensionCommands: Readonly<Record<string, CommandDef<string>>>,
) {
    /** The definition of command `id`: the shell's catalog's, else the extension's. */
    const commandOf = (id: string): CommandDef<string> | undefined =>
        (COMMAND_CATALOG as Readonly<Record<string, CommandDef>>)[id] ?? extensionCommands[id];
    const el = document.createElement("div");
    el.className = "udoc-toolbar";
    el.setAttribute("role", "toolbar");
    el.setAttribute("aria-label", i18n.t("toolbar.label"));

    // --- Left section --------------------------------------------------
    const leftSection = document.createElement("div");
    leftSection.className = "udoc-toolbar__left";
    // Shows or hides the side panel — its arrow and its name, set per render,
    // say which.
    const sidePanelBtn = createButton({
        icon: ICON_SIDE_PANEL_OPEN,
        label: i18n.t("toolbar.showSidePanel"),
        className: "udoc-toolbar__btn--side-panel",
    });

    const pointerModeMenu = createPointerModeMenu(i18n);
    const devModal = createDeveloperOptionsModal();

    // Undo / redo — trails the navigation group (view controls + pointer) at the
    // left zone's edge; shown only where the mode has tabs (see applyState).
    const historySection = document.createElement("div");
    historySection.className = "udoc-toolbar__history";
    const undoBtn = createButton({
        icon: ICON_UNDO,
        label: i18n.t("command.undo"),
        shortcut: nameShortcut({ key: "Z" }, i18n),
        className: "udoc-toolbar__btn--undo",
    });
    const redoBtn = createButton({
        icon: ICON_REDO,
        label: i18n.t("command.redo"),
        shortcut: nameShortcut({ key: "Y", mac: { key: "Z", shift: true } }, i18n),
        className: "udoc-toolbar__btn--redo",
    });
    undoBtn.dataset.command = "undo";
    redoBtn.dataset.command = "redo";
    historySection.append(undoBtn, redoBtn);

    // Host for the shared view controls when docked in the top toolbar. The
    // shell parents `viewControls.el` here (and tags it `--top` so its dropdowns
    // open downward); empty for the floating / status-bar placements.
    const viewControlsSlot = document.createElement("div");
    viewControlsSlot.className = "udoc-toolbar__view-controls";

    // Fences the docked view controls, and View after them, off from the
    // pointer selector. Collapses in CSS when the slot is empty (view controls
    // not docked here), so it only appears alongside them; see the
    // `:empty ~ .udoc-divider` rule.
    const viewControlsDivider = document.createElement("div");
    viewControlsDivider.className = "udoc-divider";

    leftSection.append(sidePanelBtn, viewControlsSlot, viewControlsDivider, pointerModeMenu.el, historySection);

    // Host for the ribbon's tab strip: it takes the space between the navigation
    // controls and the right section and centers the strip in it. The shell
    // parents `ribbon.tabStrip` here.
    const tabStripSlot = document.createElement("div");
    tabStripSlot.className = "udoc-toolbar__tabs-slot";

    // --- Right section (people + panels + mode slot + app menu) --------
    const rightSection = document.createElement("div");
    rightSection.className = "udoc-toolbar__right";
    const collaborationMenu = createCollaborationMenu(i18n);
    // The right panel's Search and Comments, each pressed while its panel is
    // open; shown where the panel can open (see applyState).
    const searchBtn = createButton({
        icon: ICON_SEARCH,
        label: i18n.t("toolbar.search"),
        shortcut: nameShortcut({ key: "F" }, i18n),
        className: "udoc-toolbar__btn--search",
    });
    const commentsBtn = createButton({
        icon: ICON_COMMENTS,
        label: i18n.t("toolbar.comments"),
        className: "udoc-toolbar__btn--comments",
    });
    const modeSlot = document.createElement("div");
    modeSlot.className = "udoc-toolbar__mode-slot";

    const appMenuContainer = document.createElement("div");
    appMenuContainer.className = "udoc-app-menu udoc-dropdown";
    const appMenuBtn = createButton({
        icon: ICON_MENU,
        label: i18n.t("toolbar.menu"),
        className: "udoc-toolbar__btn--menu",
    });
    appMenuBtn.setAttribute("aria-haspopup", "true");
    const appMenuDropdown = document.createElement("div");
    // Right-aligned so it hangs from the toolbar's trailing edge.
    appMenuDropdown.className = "udoc-menu udoc-menu--end";
    appMenuDropdown.setAttribute("role", "menu");
    appMenuContainer.append(appMenuBtn, appMenuDropdown);
    rightSection.append(collaborationMenu.el, searchBtn, commentsBtn, modeSlot, appMenuContainer);
    const appMenu = createMenuController(appMenuBtn, appMenuDropdown, {
        isInside: (t) => appMenuContainer.contains(t),
    });

    el.append(leftSection, tabStripSlot, rightSection);

    const unsubEvents: Array<() => void> = [];
    let unsubRender: (() => void) | null = null;
    let rovingTabindex: ReturnType<typeof setupRovingTabindex> | null = null;
    const slotObserver = new MutationObserver(() => rovingTabindex?.refresh());
    let callbacks: ToolbarCallbacks = {};

    function mount(container: HTMLElement, store: Store<UIState, Action>): void {
        container.appendChild(el);
        pointerModeMenu.mount(store);
        collaborationMenu.mount(store, {
            pause: () => callbacks.onPauseCollaboration?.(),
            resume: () => callbacks.onResumeCollaboration?.(),
            shown: () => rovingTabindex?.refresh(),
        });

        // The developer-options dialog overlays the whole UI, so parent it
        // on the root (position: relative) rather than the toolbar slot.
        const root = el.closest(".udoc-ui-root");
        (root ?? container).appendChild(devModal.el);
        devModal.mount(store);

        rovingTabindex = setupRovingTabindex(el, ".udoc-btn, input");
        // The mode slot holds an extension's control, mounted after the
        // toolbar and rebuilt on its own schedule: refresh the roving set
        // whenever the slot's content changes, so its buttons join it.
        slotObserver.observe(modeSlot, { childList: true, subtree: true });

        // --- Side panel button: open its first available tab, or close it ---
        const onSidePanelClick = () => {
            const state = store.getState();
            if (state.activePanel !== null && isLeftPanelTab(state.activePanel)) {
                store.dispatch({ type: "CLOSE_PANEL" });
                return;
            }
            const firstTab = LEFT_PANEL_TABS.find((t) => !state.disabledPanels.has(t));
            if (firstTab) store.dispatch({ type: "TOGGLE_PANEL", panel: firstTab });
        };
        unsubEvents.push(on(sidePanelBtn, "click", onSidePanelClick));

        // --- Undo / redo history buttons ---
        unsubEvents.push(on(undoBtn, "click", () => callbacks.onHistory?.("undo")));
        unsubEvents.push(on(redoBtn, "click", () => callbacks.onHistory?.("redo")));

        // --- Search and Comments: show or hide their panels ---
        unsubEvents.push(on(searchBtn, "click", () => store.dispatch({ type: "TOGGLE_PANEL", panel: "search" })));
        unsubEvents.push(on(commentsBtn, "click", () => store.dispatch({ type: "TOGGLE_PANEL", panel: "comments" })));

        // --- App menu (collapsed global actions) ---
        const onThemeClick = () => {
            const t = store.getState().theme;
            const next: ThemeMode = t === "light" ? "dark" : t === "dark" ? "system" : "light";
            store.dispatch({ type: "SET_THEME", theme: next });
        };
        const onFullscreenClick = () => {
            const root = el.closest(".udoc-ui-root") as HTMLElement | null;
            if (!root) return;
            if (!document.fullscreenElement) root.requestFullscreen().catch(() => {});
            else document.exitFullscreen().catch(() => {});
        };
        const onPrintClick = () => callbacks.onPrint?.();
        const onDownloadClick = () => callbacks.onDownload?.();

        const onFullscreenChange = () => {
            const root = el.closest(".udoc-ui-root");
            store.dispatch({ type: "SET_FULLSCREEN", isFullscreen: document.fullscreenElement === root });
        };
        document.addEventListener("fullscreenchange", onFullscreenChange);
        unsubEvents.push(() => document.removeEventListener("fullscreenchange", onFullscreenChange));

        const buildAppMenu = (slice: ToolbarSlice) => {
            appMenuDropdown.innerHTML = "";
            const themeIcon =
                slice.theme === "light"
                    ? ICON_THEME_DARK
                    : slice.theme === "dark"
                      ? ICON_THEME_SYSTEM
                      : ICON_THEME_LIGHT;
            const themeLabel = i18n.t(
                slice.theme === "light"
                    ? "toolbar.darkMode"
                    : slice.theme === "dark"
                      ? "toolbar.systemTheme"
                      : "toolbar.lightMode",
            );
            const fsLabel = i18n.t(slice.isFullscreen ? "toolbar.exitFullscreen" : "toolbar.fullscreen");

            type Item = { icon: string; label: string; action: () => void };
            const items: Item[] = [];
            if (slice.printButtonVisible)
                items.push({ icon: ICON_PRINT, label: i18n.t("toolbar.print"), action: onPrintClick });
            if (slice.downloadButtonVisible)
                items.push({ icon: ICON_DOWNLOAD, label: i18n.t("toolbar.download"), action: onDownloadClick });
            if (!slice.themeSwitchingDisabled) items.push({ icon: themeIcon, label: themeLabel, action: onThemeClick });
            if (slice.fullscreenButtonVisible)
                items.push({
                    icon: slice.isFullscreen ? ICON_FULLSCREEN_EXIT : ICON_FULLSCREEN,
                    label: fsLabel,
                    action: onFullscreenClick,
                });
            // The developer entry, when the host shows it — opens the diagnostics dialog.
            if (slice.developerButtonVisible)
                items.push({ icon: ICON_CODE, label: i18n.t("toolbar.developer"), action: () => devModal.open() });
            for (const item of items) {
                const menuItem = createMenuItem({ icon: item.icon, text: item.label, role: "menuitem" });
                menuItem.addEventListener("click", (e) => {
                    e.stopPropagation();
                    appMenu.close();
                    item.action();
                });
                appMenuDropdown.appendChild(menuItem);
            }
            appMenuContainer.style.display = items.length > 0 ? "" : "none";
        };

        // --- The mode's tabs shown as menus: View beside the side panel's
        // button, Present before Search ---
        /** Run a menu row: the command it presses here, any other intent the shell's. */
        const runRow = (action: MenuAction): void => {
            const run = action.kind === "command" ? commandOf(action.id)?.run : undefined;
            if (run?.kind === "toggle" || run?.kind === "action") run.press(store);
            else callbacks.onMenuAction?.(action);
        };
        /** `tab`'s rows, read from the state now. */
        const rowsOf = (tab: ToolbarTab<string>): MenuItem<string>[] =>
            tabMenuItems(tab, commandOf, ROW_HEADINGS, () => store.getState());
        /** Fill `panel` with `tab`'s rows as it opens. */
        const fill = (panel: HTMLElement, tab: ToolbarTab<string>, close: () => void): void =>
            buildMenuInto(panel, rowsOf(tab), {
                i18n,
                context: () => commandContext(store.getState()),
                action: runRow,
                close,
            });
        /** The first row of `tab`'s menu shown now, which a split button's main part runs. */
        const firstRow = (tab: ToolbarTab<string>): MenuItem<string> | undefined => {
            const ctx = commandContext(store.getState());
            return rowsOf(tab).find((row) => row.shownWhen?.(ctx) ?? true);
        };
        let tabMenus: { el: HTMLElement; destroy(): void; sync?(): void }[] = [];
        let tabMenusKey = "";
        const buildTabMenus = (tabs: readonly ToolbarTab<string>[]): void => {
            for (const menu of tabMenus) {
                menu.destroy();
                menu.el.remove();
            }
            tabMenus = tabs.map((tab) => {
                const label = i18n.t(tab.label as MessageKey);
                if (tab.menu === "end") {
                    const split = createSplitButton({
                        mainLabel: label,
                        mainIcon: tab.icon,
                        caretLabel: i18n.t("toolbar.options", { label }),
                        menuLabel: label,
                        onOpen: () => fill(split.menu, tab, () => split.controller.close()),
                    });
                    split.main.addEventListener("click", () => {
                        const action = firstRow(tab)?.action;
                        if (action) runRow(action);
                    });
                    split.el.dataset.tab = tab.id;
                    rightSection.insertBefore(split.el, searchBtn);
                    // Live as its first row is.
                    const sync = (): void => {
                        const first = firstRow(tab);
                        split.main.disabled = !first?.action || !first.enabledWhen(commandContext(store.getState()));
                    };
                    return { el: split.el, destroy: split.destroy, sync };
                }
                const dropdown = createDropdownButton(
                    { icon: tab.icon, label },
                    { menuLabel: label, onOpen: () => fill(dropdown.menu, tab, () => dropdown.controller.close()) },
                );
                dropdown.el.dataset.tab = tab.id;
                leftSection.insertBefore(dropdown.el, viewControlsDivider);
                return dropdown;
            });
        };
        unsubEvents.push(() => buildTabMenus([]));

        // --- Render ---
        const applyState = (slice: ToolbarSlice) => {
            el.style.display = slice.toolbarVisible ? "" : "none";

            const allLeftDisabled = LEFT_PANEL_TABS.every((t) => slice.disabledPanels.has(t));
            sidePanelBtn.style.display = !slice.leftPanelVisible || allLeftDisabled ? "none" : "";
            sidePanelBtn.innerHTML = slice.sidePanelOpen ? ICON_SIDE_PANEL_CLOSE : ICON_SIDE_PANEL_OPEN;
            nameButton(sidePanelBtn, i18n.t(slice.sidePanelOpen ? "toolbar.hideSidePanel" : "toolbar.showSidePanel"));

            // Undo/redo: visible where the session may edit — where the mode
            // has a tab of edits, any but the View, Present and Review tabs,
            // whose settings aren't on the history (in view mode a PDF's
            // Annotate tab alone), and wherever it may write a Word, Excel or
            // PowerPoint document's comments, in any mode. Greyed when the
            // respective history stack is empty (or no doc is ready yet).
            const showHistory =
                tabsFor(tabsOf(slice.docType, slice.mode), slice.features).some(
                    (tab) => !VIEWING_TAB_IDS.has(tab.id),
                ) ||
                (slice.features.includes("annotation") && OFFICE_COMMENT_DOC_TYPES.has(slice.docType ?? ""));
            historySection.style.display = showHistory ? "" : "none";
            if (showHistory) {
                undoBtn.disabled = !slice.ready || !slice.canUndo;
                redoBtn.disabled = !slice.ready || !slice.canRedo;
            }

            // A tab's menu, unless every command of it is disabled or a
            // stand-in shows in the document's place.
            const menuTabs = slice.standIn
                ? []
                : tabsFor(tabsOf(slice.docType, slice.mode), slice.features).filter(
                      (tab) => tab.menu !== undefined && tab.commands.some((id) => !slice.disabledCommands.has(id)),
                  );
            const menusKey = `${slice.docType}:${slice.mode}:${menuTabs.map((tab) => tab.id).join()}`;
            if (menusKey !== tabMenusKey) {
                tabMenusKey = menusKey;
                buildTabMenus(menuTabs);
            }
            for (const menu of tabMenus) menu.sync?.();

            showPanelButton(searchBtn, slice.searchOpenable, slice.activePanel === "search");
            showPanelButton(commentsBtn, slice.commentsOpenable, slice.activePanel === "comments");

            buildAppMenu(slice);
            rovingTabindex?.refresh();
        };

        applyState(selectSlice(store.getState()));
        unsubRender = subscribeSelector(store, selectSlice, applyState, { equality: sliceEqual });
    }

    function setCallbacks(next: ToolbarCallbacks): void {
        callbacks = { ...callbacks, ...next };
    }

    function destroy(): void {
        if (unsubRender) unsubRender();
        slotObserver.disconnect();
        if (rovingTabindex) rovingTabindex.destroy();
        for (const off of unsubEvents) off();
        appMenu.destroy();
        pointerModeMenu.destroy();
        collaborationMenu.destroy();
        devModal.destroy();
        el.remove();
    }

    return { el, viewControlsSlot, tabStripSlot, modeSlot, mount, setCallbacks, destroy };
}
