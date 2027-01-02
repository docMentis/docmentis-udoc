// The right panel's Search tab — a port of the previous udoc-viewer's search panel.
//
// A query field with its match-case, fuzzy and regular-expression toggles, the
// count and the previous / next buttons, and the results list: each match's
// context under a header for the page (or sheet) it starts on. Enter runs a new
// query, or steps to the next match of the one already run (Shift+Enter, the
// previous); choosing a result makes it current, and the view goes to it. Tab stops
// at the list once, and there the arrow keys choose.
//
// Where an extension's mode can type over the matches — edit mode's, in a Word
// document or a deck — a Replace field under the query, with Replace, which
// types it over the current match and goes on to the next (Enter), and Replace
// All, over every match as one undo step (Ctrl+Enter).

import type { SearchMatch } from "@docmentis/udoc-wasm";
import type { Store } from "../../framework/index.js";
import { on, optionStep, subscribeSelector } from "../../framework/index.js";
import type { Action } from "../actions.js";
import { ICON_CHEVRON_DOWN, ICON_CHEVRON_UP, ICON_CLEAR } from "../icons.js";
import { createButton, nameShortcut } from "./controls.js";
import { setInvalid } from "./FormError.js";
import type { UIState } from "../state.js";
import { profileFor } from "../profiles.js";
import type { DocProfile } from "../profiles.js";
import type { I18n } from "../i18n/index.js";
import { slideNumber } from "../../slide-number.js";
import { uniqueId } from "../unique-id.js";

/** What makes another of a search's matches current. */
export type SearchMatchAction = Extract<Action, { type: "SEARCH_NEXT" | "SEARCH_PREV" | "SET_SEARCH_ACTIVE_INDEX" }>;

export interface SearchPanelCallbacks {
    /** Run `query` as a new search. */
    search: (query: string, options: { caseSensitive: boolean; fuzzy: boolean; regex: boolean }) => void;
    /** Drop the search. */
    clear: () => void;
    /** Make another match current, by `action`, and have which it is read out unless
     *  `announce` is false. */
    goToMatch: (action: SearchMatchAction, announce?: boolean) => void;
    /** Hide the line from the current match to its result, or show it again:
     *  the current result chosen again. */
    toggleTether: () => void;
    /** Whether Replace and Replace All are offered in `state`. */
    replaces: (state: UIState) => boolean;
    /** Type the Replace field's text over the current match, then make the
     *  next current. */
    replace: () => void;
    /** Type the Replace field's text over every match, as one undo step. */
    replaceAll: () => void;
}

interface SearchPanelSlice {
    query: string;
    caseSensitive: boolean;
    fuzzy: boolean;
    regex: boolean;
    invalidPattern: boolean;
    matches: readonly SearchMatch[];
    activeIndex: number;
    running: boolean;
    /** Whether the matches are grouped under headers: a schedule's, all in
     *  its one table, aren't. */
    grouped: boolean;
    /** Whether a match's group is its sheet — a workbook's — rather than its
     *  page. */
    bySheet: boolean;
    planeNames: readonly string[];
    /** What a page is called — "Slide" in a deck — for a match's group. */
    pageNoun: DocProfile["pageNoun"];
    firstSlideNumber: number;
    /** Whether the Replace field and its buttons show. */
    replaces: boolean;
    replacement: string;
    replaced: number | null;
}

function selectSlice(state: UIState, replaces: (state: UIState) => boolean): SearchPanelSlice {
    const profile = profileFor(state.docType);
    return {
        query: state.searchQuery,
        caseSensitive: state.searchCaseSensitive,
        fuzzy: state.searchFuzzy,
        regex: state.searchRegex,
        invalidPattern: state.searchInvalidPattern,
        matches: state.searchMatches,
        activeIndex: state.searchActiveIndex,
        running: state.searchRunning,
        grouped: state.docType !== "project",
        bySheet: profile.sheetTabs,
        planeNames: state.planeNames,
        pageNoun: profile.pageNoun,
        firstSlideNumber: state.firstSlideNumber,
        replaces: replaces(state),
        replacement: state.searchReplacement,
        replaced: state.searchReplaced,
    };
}

function sliceEqual(a: SearchPanelSlice, b: SearchPanelSlice): boolean {
    return (
        a.query === b.query &&
        a.caseSensitive === b.caseSensitive &&
        a.fuzzy === b.fuzzy &&
        a.regex === b.regex &&
        a.invalidPattern === b.invalidPattern &&
        a.matches === b.matches &&
        a.activeIndex === b.activeIndex &&
        a.running === b.running &&
        a.grouped === b.grouped &&
        a.bySheet === b.bySheet &&
        a.planeNames === b.planeNames &&
        a.pageNoun === b.pageNoun &&
        a.firstSlideNumber === b.firstSlideNumber &&
        a.replaces === b.replaces &&
        a.replacement === b.replacement &&
        a.replaced === b.replaced
    );
}

export function createSearchPanel(i18n: I18n, callbacks: SearchPanelCallbacks) {
    const el = document.createElement("div");
    el.className = "udoc-search-panel";

    const header = document.createElement("div");
    header.className = "udoc-search-panel__header";

    const inputWrapper = document.createElement("div");
    inputWrapper.className = "udoc-search-panel__input-wrapper";
    const input = document.createElement("input");
    input.className = "udoc-search-panel__input";
    input.type = "text";
    input.placeholder = i18n.t("search.placeholder");
    input.setAttribute("aria-label", i18n.t("search.label"));
    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "udoc-search-panel__clear";
    clearBtn.innerHTML = ICON_CLEAR;
    clearBtn.title = i18n.t("search.clear");
    clearBtn.setAttribute("aria-label", i18n.t("search.clear"));
    inputWrapper.append(input, clearBtn);

    const caseBtn = document.createElement("button");
    caseBtn.type = "button";
    caseBtn.className = "udoc-search-panel__toggle";
    caseBtn.textContent = "Aa";
    caseBtn.title = i18n.t("search.matchCase");
    caseBtn.setAttribute("aria-label", i18n.t("search.matchCase"));
    const fuzzyBtn = document.createElement("button");
    fuzzyBtn.type = "button";
    fuzzyBtn.className = "udoc-search-panel__toggle";
    fuzzyBtn.textContent = "~";
    fuzzyBtn.title = i18n.t("search.fuzzyMatch");
    fuzzyBtn.setAttribute("aria-label", i18n.t("search.fuzzyMatch"));
    const regexBtn = document.createElement("button");
    regexBtn.type = "button";
    regexBtn.className = "udoc-search-panel__toggle";
    regexBtn.textContent = ".*";
    regexBtn.title = i18n.t("search.regex");
    regexBtn.setAttribute("aria-label", i18n.t("search.regex"));
    header.append(inputWrapper, caseBtn, fuzzyBtn, regexBtn);

    const replaceRow = document.createElement("div");
    replaceRow.className = "udoc-search-panel__replace";
    const replaceWrapper = document.createElement("div");
    replaceWrapper.className = "udoc-search-panel__input-wrapper";
    const replaceInput = document.createElement("input");
    replaceInput.className = "udoc-search-panel__input";
    replaceInput.type = "text";
    replaceInput.placeholder = i18n.t("search.replacePlaceholder");
    replaceInput.setAttribute("aria-label", i18n.t("search.replaceLabel"));
    replaceWrapper.append(replaceInput);
    const replaceBtn = createButton({ text: i18n.t("search.replace"), label: i18n.t("search.replace") });
    replaceBtn.title = i18n.t("search.replaceTooltip");
    const replaceAllBtn = createButton({
        text: i18n.t("search.replaceAll"),
        label: i18n.t("search.replaceAll"),
        shortcut: nameShortcut({ key: "Enter" }, i18n),
    });
    const replaceActions = document.createElement("div");
    replaceActions.className = "udoc-search-panel__replace-actions";
    replaceActions.append(replaceBtn, replaceAllBtn);
    replaceRow.append(replaceWrapper, replaceActions);

    const nav = document.createElement("div");
    nav.className = "udoc-search-panel__nav";
    const status = document.createElement("span");
    status.className = "udoc-search-panel__status";
    status.id = uniqueId("search-status");
    // Not a live region, which would be read at every batch of matches: the shell announces
    // what a search found, once it is over.
    const prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "udoc-search-panel__nav-btn";
    prevBtn.innerHTML = ICON_CHEVRON_UP;
    prevBtn.title = i18n.t("search.previousMatchTooltip");
    prevBtn.setAttribute("aria-label", i18n.t("search.previousMatch"));
    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "udoc-search-panel__nav-btn";
    nextBtn.innerHTML = ICON_CHEVRON_DOWN;
    nextBtn.title = i18n.t("search.nextMatchTooltip");
    nextBtn.setAttribute("aria-label", i18n.t("search.nextMatch"));
    const navButtons = document.createElement("div");
    navButtons.className = "udoc-search-panel__nav-buttons";
    navButtons.append(prevBtn, nextBtn);
    nav.append(status, navButtons);

    const results = document.createElement("div");
    results.className = "udoc-search-panel__results";
    results.setAttribute("role", "listbox");
    results.setAttribute("aria-label", i18n.t("search.results"));
    const resultIdPrefix = uniqueId("search-result");

    el.append(header, replaceRow, nav, results);

    let unsubRender: (() => void) | null = null;
    const unsubEvents: Array<() => void> = [];
    let storeRef: Store<UIState, Action> | null = null;
    /** The matches the list was built from, so a batch that only appends
     *  patches the list rather than rebuilding it — a rebuild between a
     *  result's mousedown and mouseup would lose its click. */
    let rendered: readonly SearchMatch[] = [];
    /** The group last appended, by its name — a match on the same page joins it. */
    let lastGroup: { readonly name: string; readonly el: HTMLElement } | null = null;

    function groupLabel(match: SearchMatch, slice: SearchPanelSlice): string {
        if (slice.bySheet) return slice.planeNames[match.plane] || i18n.t("sheet.unnamed", { sheet: match.plane + 1 });
        return i18n.t(slice.pageNoun === "Slide" ? "search.slide" : "search.page", {
            page: slideNumber(match.page, slice.firstSlideNumber),
        });
    }

    function appendResults(slice: SearchPanelSlice, from: number): void {
        for (let i = from; i < slice.matches.length; i++) {
            const match = slice.matches[i]!;
            const name = groupLabel(match, slice);
            if (slice.grouped && name !== lastGroup?.name) {
                const group = document.createElement("div");
                group.setAttribute("role", "group");
                group.setAttribute("aria-label", name);
                const groupHeader = document.createElement("div");
                groupHeader.className = "udoc-search-result__page-header";
                // The group says it.
                groupHeader.setAttribute("aria-hidden", "true");
                groupHeader.textContent = name;
                group.append(groupHeader);
                results.append(group);
                lastGroup = { name, el: group };
            }
            const item = document.createElement("div");
            item.className = "udoc-search-result";
            item.id = `${resultIdPrefix}-${i}`;
            item.setAttribute("role", "option");
            item.setAttribute("aria-selected", "false");
            item.dataset.matchIndex = String(i);
            const [before, matched, after] = match.context;
            const mark = document.createElement("mark");
            mark.className = "udoc-search-result__match";
            mark.textContent = matched;
            item.append(document.createTextNode(before), mark, document.createTextNode(after));
            const index = i;
            item.addEventListener("click", () => choose(index));
            (lastGroup?.el ?? results).append(item);
        }
    }

    /** Make the match at `index` current. The current one chosen again hides the line to
     *  it, or shows it. */
    function choose(index: number): void {
        if (storeRef?.getState().searchActiveIndex === index) callbacks.toggleTether();
        // With the focus in the list, a screen reader reads the result itself.
        callbacks.goToMatch({ type: "SET_SEARCH_ACTIVE_INDEX", index }, document.activeElement !== results);
    }

    /** The list's keys: each goes to another match, and Enter or Space chooses this one. */
    function onResultsKey(e: KeyboardEvent): void {
        const count = rendered.length;
        if (count === 0 || e.altKey || e.ctrlKey || e.metaKey) return;
        const at = storeRef?.getState().searchActiveIndex ?? 0;
        const to = optionStep(count, at, e.key);
        const chosen = e.key === "Enter" || e.key === " ";
        if (to === null && !chosen) return;
        e.preventDefault();
        e.stopPropagation();
        if (to !== at) choose(to ?? at);
    }

    function applyState(slice: SearchPanelSlice): void {
        if (document.activeElement !== input && input.value !== slice.query) input.value = slice.query;
        clearBtn.style.display = slice.query ? "" : "none";
        caseBtn.classList.toggle("udoc-search-panel__toggle--active", slice.caseSensitive);
        caseBtn.setAttribute("aria-pressed", String(slice.caseSensitive));
        fuzzyBtn.classList.toggle("udoc-search-panel__toggle--active", slice.fuzzy);
        fuzzyBtn.setAttribute("aria-pressed", String(slice.fuzzy));
        regexBtn.classList.toggle("udoc-search-panel__toggle--active", slice.regex);
        regexBtn.setAttribute("aria-pressed", String(slice.regex));
        inputWrapper.classList.toggle("udoc-search-panel__input-wrapper--invalid", slice.invalidPattern);
        setInvalid(input, slice.invalidPattern ? status : null);
        status.classList.toggle("udoc-search-panel__status--error", slice.invalidPattern);
        prevBtn.disabled = slice.matches.length === 0;
        nextBtn.disabled = slice.matches.length === 0;

        replaceRow.hidden = !slice.replaces;
        if (document.activeElement !== replaceInput && replaceInput.value !== slice.replacement) {
            replaceInput.value = slice.replacement;
        }
        enableReplace();

        const count = slice.matches.length;
        if (count > 0) {
            status.textContent = i18n.t(slice.running ? "search.statusRunning" : "search.status", {
                current: slice.activeIndex + 1,
                total: count,
            });
        } else if (slice.running) {
            status.textContent = i18n.t("search.searching");
        } else if (slice.invalidPattern) {
            status.textContent = i18n.t("search.invalidPattern");
        } else if (slice.replaced !== null) {
            status.textContent = i18n.plural("search.replaced", slice.replaced);
        } else {
            status.textContent = slice.query ? i18n.t("search.noResults") : "";
        }

        if (slice.matches !== rendered) {
            const appended =
                rendered.length > 0 &&
                slice.matches.length >= rendered.length &&
                slice.matches[rendered.length - 1] === rendered[rendered.length - 1];
            if (!appended) {
                results.innerHTML = "";
                lastGroup = null;
            }
            appendResults(slice, appended ? rendered.length : 0);
            rendered = slice.matches;
        }

        const before = results.querySelector(".udoc-search-result--active");
        before?.classList.remove("udoc-search-result--active");
        before?.setAttribute("aria-selected", "false");
        const active = results.querySelector(`[data-match-index="${slice.activeIndex}"]`);
        if (active) {
            active.classList.add("udoc-search-result--active");
            active.setAttribute("aria-selected", "true");
            active.scrollIntoView({ block: "nearest" });
            results.tabIndex = 0;
            results.setAttribute("aria-activedescendant", active.id);
        } else {
            // With nothing to choose it is passed over, but keeps the focus it has.
            results.tabIndex = -1;
            results.removeAttribute("aria-activedescendant");
        }
    }

    // Replace and Replace All need a query, run or only typed: Replace finds a
    // query typed but not run, and Replace All runs it and waits for it, so
    // neither needs a match found yet.
    function enableReplace(): void {
        const query = storeRef?.getState().searchQuery ?? "";
        replaceBtn.disabled = query === "" && input.value === "";
        replaceAllBtn.disabled = replaceBtn.disabled;
    }

    function run(): void {
        const state = storeRef?.getState();
        if (!state) return;
        callbacks.search(input.value, {
            caseSensitive: state.searchCaseSensitive,
            fuzzy: state.searchFuzzy,
            regex: state.searchRegex,
        });
    }

    /** Replace: a query typed but not run is found first, its first match
     *  made current for the next Replace to type over. */
    function replace(store: Store<UIState, Action>): void {
        if (input.value !== store.getState().searchQuery) run();
        else callbacks.replace();
    }

    /** Replace All: a query typed but not run runs first. */
    function replaceAll(store: Store<UIState, Action>): void {
        if (input.value !== store.getState().searchQuery) run();
        callbacks.replaceAll();
    }

    function mount(container: HTMLElement, store: Store<UIState, Action>): void {
        container.appendChild(el);
        storeRef = store;
        unsubEvents.push(
            on(input, "keydown", (e: KeyboardEvent) => {
                if (e.key === "Enter") {
                    e.preventDefault();
                    if (input.value !== store.getState().searchQuery) run();
                    else callbacks.goToMatch({ type: e.shiftKey ? "SEARCH_PREV" : "SEARCH_NEXT" });
                } else if (e.key === "Escape") {
                    store.dispatch({ type: "CLOSE_PANEL" });
                }
            }),
            on(caseBtn, "click", () => {
                const state = store.getState();
                callbacks.search(input.value, {
                    caseSensitive: !state.searchCaseSensitive,
                    fuzzy: state.searchFuzzy,
                    regex: state.searchRegex,
                });
            }),
            // A regular expression folds nothing, so fuzzy doesn't apply to
            // one: turning either on turns the other off.
            on(fuzzyBtn, "click", () => {
                const state = store.getState();
                callbacks.search(input.value, {
                    caseSensitive: state.searchCaseSensitive,
                    fuzzy: !state.searchFuzzy,
                    regex: false,
                });
            }),
            on(regexBtn, "click", () => {
                const state = store.getState();
                callbacks.search(input.value, {
                    caseSensitive: state.searchCaseSensitive,
                    fuzzy: false,
                    regex: !state.searchRegex,
                });
            }),
            on(clearBtn, "click", () => {
                input.value = "";
                callbacks.clear();
                input.focus({ preventScroll: true });
            }),
            on(prevBtn, "click", () => callbacks.goToMatch({ type: "SEARCH_PREV" })),
            on(nextBtn, "click", () => callbacks.goToMatch({ type: "SEARCH_NEXT" })),
            on(results, "keydown", onResultsKey),
            on(input, "input", enableReplace),
            on(replaceInput, "input", () =>
                store.dispatch({ type: "SET_SEARCH_REPLACEMENT", text: replaceInput.value }),
            ),
            on(replaceInput, "keydown", (e: KeyboardEvent) => {
                if (e.key === "Enter") {
                    e.preventDefault();
                    if (e.ctrlKey || e.metaKey) replaceAll(store);
                    else replace(store);
                } else if (e.key === "Escape") {
                    store.dispatch({ type: "CLOSE_PANEL" });
                }
            }),
            on(replaceBtn, "click", () => replace(store)),
            on(replaceAllBtn, "click", () => replaceAll(store)),
        );
        const select = (state: UIState) => selectSlice(state, callbacks.replaces);
        applyState(select(store.getState()));
        unsubRender = subscribeSelector(store, select, applyState, { equality: sliceEqual });
        requestAnimationFrame(() => input.focus({ preventScroll: true }));
    }

    /** The current match's result, the height of its middle — where the
     *  search tether lands — and the results list it scrolls in, as client
     *  rects; null with no result current. */
    function activeResult(): { rect: DOMRect; y: number; clip: DOMRect } | null {
        const row = results.querySelector(".udoc-search-result--active");
        if (!row) return null;
        const rect = row.getBoundingClientRect();
        return { rect, y: rect.top + rect.height / 2, clip: results.getBoundingClientRect() };
    }

    function destroy(): void {
        unsubRender?.();
        for (const off of unsubEvents) off();
        storeRef = null;
        el.remove();
    }

    return { el, mount, activeResult, destroy };
}

export type SearchPanelComponent = ReturnType<typeof createSearchPanel>;
