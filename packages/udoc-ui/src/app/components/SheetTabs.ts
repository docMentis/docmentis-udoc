import { createMenuController, subscribeSelector } from "../../framework/index.js";
import type { SheetState, UDocType } from "@docmentis/udoc-wasm";
import type { MenuController, Store } from "../../framework/index.js";
import type { Action } from "../actions.js";
import type { UIState } from "../state.js";
import { VIEW_MODE, currentSheetOf, planeOfSheet } from "../state.js";
import { profileFor } from "../profiles.js";
import { setupRovingTabindex } from "../a11y.js";
import { sheetTabColors } from "../color.js";
import { madeByKey } from "../menu-key.js";
import { ICON_CHEVRON_LEFT, ICON_CHEVRON_RIGHT, ICON_MENU, ICON_SHEET_ADD } from "../icons.js";
import { alignMenuToBounds, createButton, createMenuItem } from "./controls.js";
import { setInvalid } from "./FormError.js";
import type { I18n } from "../i18n/index.js";
import { uniqueId } from "../unique-id.js";

/** What the sheet tabs ask of the shell — a workbook's sheet edits, outside
 *  view mode. */
export interface SheetTabsHooks {
    /** Insert a worksheet after the current sheet, and show it — the ⊕. */
    insert: () => void;
    /** Open the sheet tab menu at viewport `(x, y)` on sheet `sheet`, by a key or not. */
    contextMenu: (sheet: number, x: number, y: number, byKey: boolean) => void;
    /** Name sheet `sheet` `name`; resolves with why the engine refused
     *  it, or `null` once it is renamed. */
    rename: (sheet: number, name: string) => Promise<string | null>;
    /** Move sheet `sheet` to stand before sheet `before`, or
     *  last with `null`. */
    move: (sheet: number, before: number | null) => void;
    /** Give the document the keyboard, once a sheet is picked. */
    toDocument: () => void;
}

/** How far (px) a press on a tab travels before it drags the tab. */
const DRAG_SLOP = 4;

/**
 * The bottom sheet-tab bar — one tab per sheet of a workbook, switching the
 * viewer's current plane to the one that sheet shows on; a hidden or very
 * hidden sheet has none, as in Excel. Shown only for doc types whose profile
 * sets `sheetTabs` (spreadsheets); every other doc type leaves it empty.
 *
 * A tab click dispatches `SET_CURRENT_PLANE`, which optimistically flips the
 * active tab; the shell watches `currentPlane` and tells the worker to switch
 * (reconciling the new sheet's pages). This mirrors the ribbon's tab strip —
 * a `tablist` with roving keyboard focus — but docked at the bottom, so the CSS
 * flips it (rounded *bottom* corners) and colors it to the viewport backdrop so
 * the active sheet blends into the page area above it. Tabs that overrun the
 * room the status bar leaves it scroll, as Excel's do (see `fit`).
 *
 * Outside view mode the tabs edit the workbook's sheets: ⊕, beside the sheet
 * list as in Excel for the web, inserts a worksheet after the current one; a
 * right-click opens the sheet tab menu on the sheet it is on; a double-click
 * edits the sheet's name in its tab, Enter or leaving it renaming the sheet and
 * Escape dropping the edit — a name the engine refuses says why above the tab,
 * and the edit goes on; and a tab dragged along the strip moves its sheet to
 * where the marker stands.
 */
interface SheetTabsSlice {
    docType: UDocType | null;
    /** The sheet shown. */
    current: number;
    planeNames: readonly string[];
    planeVisibility: readonly SheetState[];
    /** Whether the mode edits the sheets. */
    editable: boolean;
    /** The sheet whose name its tab is editing. */
    renaming: number | null;
}

function selectSlice(s: UIState): SheetTabsSlice {
    return {
        docType: s.docType,
        current: currentSheetOf(s),
        planeNames: s.planeNames,
        planeVisibility: s.planeVisibility,
        editable: s.mode !== VIEW_MODE,
        renaming: s.renamingSheet,
    };
}

function sliceEqual(a: SheetTabsSlice, b: SheetTabsSlice): boolean {
    return (
        a.docType === b.docType &&
        a.current === b.current &&
        a.planeNames === b.planeNames &&
        a.planeVisibility === b.planeVisibility &&
        a.editable === b.editable &&
        a.renaming === b.renaming
    );
}

/** The label a tab shows for sheet `index`: the sheet's name, or a `Sheet N`
 *  fallback when the workbook left it unnamed. */
export function planeLabel(names: readonly string[], index: number, i18n: I18n): string {
    const name = names[index];
    return name && name.length > 0 ? name : i18n.t("sheet.unnamed", { sheet: index + 1 });
}

export function createSheetTabs(i18n: I18n, hooks: SheetTabsHooks) {
    const el = document.createElement("div");
    el.className = "udoc-sheet-tabs";
    el.setAttribute("role", "tablist");
    el.setAttribute("aria-label", i18n.t("sheet.tabs"));

    // The sheets' tabs, in order — a very hidden sheet left out, so a
    // tab's index here need not be its sheet's (`data-sheet` holds that).
    const tabs: HTMLButtonElement[] = [];

    // Excel's sheet navigation, before the strip and shown with it: the arrows
    // scrolling the strip a tab at a time, then the list of every sheet — which
    // a right-click on either arrow opens too, as in Excel.
    const nav = document.createElement("div");
    nav.className = "udoc-sheet-tabs__nav";
    const prev = createButton({ icon: ICON_CHEVRON_LEFT, label: i18n.t("sheet.scrollLeft") });
    const next = createButton({ icon: ICON_CHEVRON_RIGHT, label: i18n.t("sheet.scrollRight") });
    const all = document.createElement("div");
    all.className = "udoc-dropdown";
    const allBtn = createButton({ icon: ICON_MENU, label: i18n.t("sheet.all") });
    allBtn.setAttribute("aria-haspopup", "menu");
    const allMenu = document.createElement("div");
    allMenu.className = "udoc-menu udoc-sheet-tabs__menu";
    allMenu.setAttribute("role", "menu");
    allMenu.setAttribute("aria-label", i18n.t("sheet.all"));
    const allList = document.createElement("div");
    allList.className = "udoc-sheet-tabs__menu-list";
    allMenu.append(allList);
    all.append(allBtn, allMenu);
    const add = createButton({ icon: ICON_SHEET_ADD, label: i18n.t("sheet.new") });
    add.addEventListener("click", () => hooks.insert());
    nav.append(prev, next, all, add);

    // The marker a dragged tab drops at, and why a name was refused.
    const drop = document.createElement("div");
    drop.className = "udoc-sheet-tabs__drop";
    drop.hidden = true;
    const refusal = document.createElement("div");
    refusal.className = "udoc-sheet-tabs__refusal";
    // The engine's own message, not translated.
    refusal.lang = "en";
    refusal.setAttribute("role", "alert");
    refusal.id = uniqueId("sheet-name-refusal");
    refusal.hidden = true;

    let unsubRender: (() => void) | null = null;
    let unsubColors: (() => void) | null = null;
    /** The status bar's colour, a `#rrggbb` hex, or null where it isn't known. */
    let background: string | null = null;
    let recolor: (() => void) | null = null;
    let roving: ReturnType<typeof setupRovingTabindex> | null = null;
    let menu: MenuController | null = null;
    let resizeObserver: ResizeObserver | null = null;
    // Signature of the currently-built tab set (doc type + count + names +
    // visibility), so a pure current-plane change only restyles instead of
    // rebuilding.
    let builtKey = "";
    // The first tab the strip shows. It scrolls a whole tab at a time, as
    // Excel's does: the tabs before this one hide, those past its end clip.
    let first = 0;

    /** Fit the tabs to the room the status bar leaves them — their slot's
     *  width. The strip scrolls from `first` — moved, when `reveal` names a tab,
     *  just far enough to show that tab whole — and back toward the start while
     *  its last tab still shows whole, so no room goes empty at its end; when
     *  every tab fits, that is the start, and neither arrow has anywhere to go.
     *  The tabs hide rather than leave the strip, so one keeps the keyboard
     *  focus across a change of sheet. */
    const fit = (reveal: number | null): void => {
        const slot = el.parentElement;
        if (slot === null) return;
        const end = slot.getBoundingClientRect().right;
        const whole = (tab: HTMLElement | undefined): boolean =>
            tab !== undefined && tab.getBoundingClientRect().right <= end;
        const scroll = (to: number): void => {
            first = to;
            tabs.forEach((tab, i) => (tab.style.display = i < to ? "none" : ""));
        };
        const last = tabs[tabs.length - 1];
        const keep = reveal !== null && tabs[reveal] !== undefined ? reveal : null;
        scroll(Math.max(0, Math.min(first, keep ?? first, tabs.length - 1)));
        if (keep !== null) while (first < keep && !whole(tabs[keep])) scroll(first + 1);
        while (first > 0 && whole(last)) {
            scroll(first - 1);
            if (!whole(last)) {
                scroll(first + 1);
                break;
            }
        }
        prev.disabled = first === 0;
        next.disabled = last === undefined || whole(last);
        roving?.refresh();
    };
    /** The current sheet's tab, by index. */
    const current = (): number => tabs.findIndex((tab) => tab.classList.contains("udoc-sheet-tab--selected"));

    prev.addEventListener("click", () => {
        first -= 1;
        fit(null);
    });
    next.addEventListener("click", () => {
        first += 1;
        fit(null);
    });

    /** The tab of sheet `sheet`, if it shows one. */
    const tabOf = (sheet: number): HTMLButtonElement | undefined =>
        tabs.find((tab) => Number(tab.dataset.sheet) === sheet);

    function mount(container: HTMLElement, store: Store<UIState, Action>): void {
        container.append(nav, el, refusal);
        el.append(drop);
        roving = setupRovingTabindex(el, ".udoc-sheet-tab");
        const editable = (): boolean => store.getState().mode !== VIEW_MODE;

        // The field editing a sheet's name, in place of its tab, while it is
        // renamed.
        let field: { sheet: number; input: HTMLInputElement; tab: HTMLButtonElement } | null = null;

        /** Put the name field away, its tab back in its place. */
        const closeField = (): void => {
            if (!field) return;
            const { input, tab } = field;
            field = null;
            refusal.hidden = true;
            const refocus = document.activeElement === input;
            input.replaceWith(tab);
            if (refocus) tab.focus({ preventScroll: true });
        };

        /** Show the field editing the name of sheet `sheet` in place of
         *  its tab — focused, the name selected — or put it away. */
        const editName = (sheet: number | null): void => {
            if (field && field.sheet !== sheet) closeField();
            if (sheet === null || field) return;
            const tab = tabOf(sheet);
            if (!tab) {
                store.dispatch({ type: "SET_RENAMING_SHEET", sheet: null });
                return;
            }
            const input = document.createElement("input");
            input.className = "udoc-sheet-tab__input";
            input.value = store.getState().planeNames[sheet] ?? "";
            input.size = Math.max(4, input.value.length + 1);
            input.spellcheck = false;
            input.setAttribute("aria-label", i18n.t("sheet.nameInput"));
            let saving = false;
            const finish = async (rename: boolean): Promise<void> => {
                if (saving || field?.input !== input) return;
                const name = input.value;
                if (!rename || name === (store.getState().planeNames[sheet] ?? "")) {
                    store.dispatch({ type: "SET_RENAMING_SHEET", sheet: null });
                    return;
                }
                saving = true;
                const refused = await hooks.rename(sheet, name);
                saving = false;
                if (refused === null || document.activeElement !== input) {
                    store.dispatch({ type: "SET_RENAMING_SHEET", sheet: null });
                    return;
                }
                // Refused: say why above the field, and go on editing.
                refusal.textContent = refused;
                refusal.hidden = false;
                setInvalid(input, refusal);
                const room = container.getBoundingClientRect();
                refusal.style.left = `${input.getBoundingClientRect().left - room.left}px`;
                input.select();
            };
            input.addEventListener("keydown", (e) => {
                // The field's keys are its own, not the strip's or the shell's.
                e.stopPropagation();
                if (e.isComposing) return;
                if (e.key === "Enter") {
                    e.preventDefault();
                    void finish(true);
                } else if (e.key === "Escape") {
                    e.preventDefault();
                    store.dispatch({ type: "SET_RENAMING_SHEET", sheet: null });
                }
            });
            input.addEventListener("input", () => {
                refusal.hidden = true;
                setInvalid(input, null);
                input.size = Math.max(4, input.value.length + 1);
            });
            // Leaving it renames the sheet, or drops a name refused.
            input.addEventListener("blur", () => {
                if (refusal.hidden) void finish(true);
                else store.dispatch({ type: "SET_RENAMING_SHEET", sheet: null });
            });
            tab.replaceWith(input);
            field = { sheet, input, tab };
            input.focus({ preventScroll: true });
            input.select();
        };

        const showSheetOf = (tab: HTMLButtonElement): void => {
            store.dispatch({
                type: "SET_CURRENT_PLANE",
                plane: planeOfSheet(store.getState(), Number(tab.dataset.sheet)),
            });
            hooks.toDocument();
        };

        menu = createMenuController(allBtn, allMenu, {
            onOpen: () => {
                allList.innerHTML = "";
                for (const tab of tabs) {
                    const item = createMenuItem({ text: tab.textContent ?? "", role: "menuitemradio" });
                    const on = tab.classList.contains("udoc-sheet-tab--selected");
                    item.classList.toggle("udoc-menu__item--selected", on);
                    item.setAttribute("aria-checked", String(on));
                    item.addEventListener("click", () => {
                        menu?.close();
                        showSheetOf(tab);
                    });
                    allList.appendChild(item);
                }
                alignMenuToBounds(allBtn, allMenu);
                allList.querySelector(".udoc-menu__item--selected")?.scrollIntoView({ block: "nearest" });
            },
        });
        for (const arrow of [prev, next]) {
            arrow.addEventListener("contextmenu", (e) => {
                e.preventDefault();
                menu?.open();
                if (madeByKey(e)) menu?.enter();
            });
        }

        const build = (slice: SheetTabsSlice): void => {
            closeField();
            el.replaceChildren(drop);
            tabs.length = 0;
            first = 0;
            for (let i = 0; i < slice.planeNames.length; i++) {
                if (slice.planeVisibility[i] !== "visible") continue;
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "udoc-sheet-tab";
                btn.setAttribute("role", "tab");
                btn.dataset.sheet = String(i);
                btn.textContent = planeLabel(slice.planeNames, i, i18n);
                el.appendChild(btn);
                tabs.push(btn);
            }
        };

        const applyActive = (current: number): void => {
            for (const btn of tabs) {
                const active = Number(btn.dataset.sheet) === current;
                btn.classList.toggle("udoc-sheet-tab--selected", active);
                btn.setAttribute("aria-selected", String(active));
            }
        };

        // Each tab in its sheet's colour, as the colours land — no rebuild.
        const applyColors = (colors: readonly (string | null | undefined)[]): void => {
            for (const btn of tabs) {
                const color = colors[Number(btn.dataset.sheet)] ?? null;
                btn.classList.toggle("udoc-sheet-tab--colored", color !== null);
                if (color === null) continue;
                const { open, closed } = sheetTabColors(color, background);
                btn.style.setProperty("--sheet-tab-color", open.fill);
                btn.style.setProperty("--sheet-tab-label", open.label);
                btn.style.setProperty("--sheet-tab-tint", closed.fill);
                btn.style.setProperty("--sheet-tab-tint-label", closed.label);
            }
        };
        recolor = () => applyColors(store.getState().planeColors);

        const applyState = (slice: SheetTabsSlice): void => {
            const show = profileFor(slice.docType).sheetTabs && slice.planeNames.length > 0;
            el.style.display = show ? "" : "none";
            nav.style.display = show ? "" : "none";
            add.style.display = slice.editable ? "" : "none";
            if (!show) {
                menu?.close();
                closeField();
                builtKey = "";
                return;
            }
            const key = `${slice.docType}:${slice.planeNames.length}:${slice.planeNames.join("\u0000")}:${slice.planeVisibility.join()}`;
            if (key !== builtKey) {
                builtKey = key;
                build(slice);
                applyColors(store.getState().planeColors);
            }
            applyActive(slice.current);
            // The current sheet's tab scrolls into view.
            fit(tabs.findIndex((tab) => Number(tab.dataset.sheet) === slice.current));
            editName(slice.editable ? slice.renaming : null);
        };

        // A press on a tab that travels drags it: the sheet moves to where the
        // marker stands when it lets go, and the click it ends in switches
        // nothing.
        let press: { sheet: number; x: number; pointer: number; dragging: boolean } | null = null;
        let dragged = false;
        /** Where a tab dropped at viewport `x` lands: before the first shown
         *  tab whose middle is past `x`, else after the last; and the marker's
         *  place in the strip. */
        const dropAt = (x: number): { before: number | null; left: number } => {
            const shown = tabs.filter((tab) => tab.isConnected && tab.style.display !== "none");
            const strip = el.getBoundingClientRect();
            for (const tab of shown) {
                const box = tab.getBoundingClientRect();
                if (x < box.left + box.width / 2)
                    return { before: Number(tab.dataset.sheet), left: box.left - strip.left };
            }
            const last = shown[shown.length - 1]?.getBoundingClientRect();
            return { before: null, left: (last?.right ?? strip.left) - strip.left };
        };
        el.addEventListener("pointerdown", (e) => {
            const tab = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".udoc-sheet-tab");
            dragged = false;
            if (!tab || e.button !== 0 || !editable()) return;
            press = { sheet: Number(tab.dataset.sheet), x: e.clientX, pointer: e.pointerId, dragging: false };
        });
        el.addEventListener("pointermove", (e) => {
            if (!press || e.pointerId !== press.pointer) return;
            if (!press.dragging) {
                if (Math.abs(e.clientX - press.x) < DRAG_SLOP) return;
                press.dragging = true;
                el.setPointerCapture(e.pointerId);
                el.classList.add("udoc-sheet-tabs--dragging");
            }
            drop.style.left = `${dropAt(e.clientX).left}px`;
            drop.hidden = false;
        });
        const endPress = (e: PointerEvent, moved: boolean): void => {
            if (!press || e.pointerId !== press.pointer) return;
            const { sheet, dragging } = press;
            press = null;
            drop.hidden = true;
            el.classList.remove("udoc-sheet-tabs--dragging");
            if (!dragging) return;
            dragged = true;
            if (moved) hooks.move(sheet, dropAt(e.clientX).before);
        };
        el.addEventListener("pointerup", (e) => endPress(e, true));
        el.addEventListener("pointercancel", (e) => endPress(e, false));

        // A tab click shows its sheet. Delegated so it survives rebuilds.
        el.addEventListener("click", (e) => {
            if (dragged) {
                dragged = false;
                return;
            }
            const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".udoc-sheet-tab");
            if (!btn) return;
            showSheetOf(btn);
        });
        el.addEventListener("dblclick", (e) => {
            const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".udoc-sheet-tab");
            if (!btn || !editable()) return;
            store.dispatch({ type: "SET_RENAMING_SHEET", sheet: Number(btn.dataset.sheet) });
        });
        el.addEventListener("contextmenu", (e) => {
            const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".udoc-sheet-tab");
            if (!btn || !editable()) return;
            e.preventDefault();
            hooks.contextMenu(Number(btn.dataset.sheet), e.clientX, e.clientY, madeByKey(e));
        });
        // A tab the keyboard reaches past the strip's end scrolls into view.
        el.addEventListener("focusin", (e) => {
            const tab = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".udoc-sheet-tab");
            if (tab) fit(tabs.indexOf(tab));
        });

        applyState(selectSlice(store.getState()));
        unsubRender = subscribeSelector(store, selectSlice, applyState, { equality: sliceEqual });
        // The colours land one sheet at a time, after the tabs are built: each
        // only recolours, leaving the strip where it is scrolled.
        unsubColors = subscribeSelector(store, (s) => s.planeColors, applyColors);
        // The tabs' room is their slot's width, never the tabs': refit on its
        // resize, keeping the current sheet's tab in view.
        resizeObserver = new ResizeObserver(() => fit(current()));
        resizeObserver.observe(container);
    }

    /** Take the status bar's colour, again as the theme changes. */
    function setBackground(hex: string | null): void {
        background = hex;
        recolor?.();
    }

    function destroy(): void {
        if (unsubRender) unsubRender();
        if (unsubColors) unsubColors();
        recolor = null;
        if (roving) roving.destroy();
        resizeObserver?.disconnect();
        menu?.destroy();
        nav.remove();
        el.remove();
        refusal.remove();
    }

    return { el, mount, setBackground, destroy };
}
