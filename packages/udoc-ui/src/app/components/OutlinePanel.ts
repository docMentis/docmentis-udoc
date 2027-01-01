import type { Outline, OutlineItem, WordprocessingOutline, WordprocessingOutlineItem } from "@docmentis/udoc-wasm";
import { subscribeSelector } from "../../framework/index.js";
import type { Store } from "../../framework/index.js";
import type { WorkerClient } from "../../worker/WorkerClient.js";
import type { Action } from "../actions.js";
import { outlineItemColor, rgbToHex } from "../color.js";
import { follow } from "../destinations.js";
import { ICON_CHEVRON_RIGHT } from "../icons.js";
import { outlinePlaceAfterEdit } from "../outline-place.js";
import { revisionDisplayOf } from "../state.js";
import type { UIState } from "../state.js";
import type { I18n } from "../i18n/index.js";

export interface OutlinePanelCallbacks {
    /** Open the URL an item's `URI` action names. */
    openUrl: (url: string) => void;
}

/** One row of the tree: a PDF's bookmark, or a word document's heading. */
type PanelItem = OutlineItem | WordprocessingOutlineItem;

/** How long a word document's edits settle before its outline is read again: a
 *  read walks every paragraph, and typing is an edit per keystroke. */
const REREAD_AFTER_MS = 300;

/**
 * The left panel's Outline tab: a PDF's document outline — its bookmarks — or a
 * word document's headings, as a tree. A port of the udoc-viewer's outline
 * panel: items expand and collapse, and the tree answers the arrow / Home / End
 * / Enter keys. It is one stop for Tab, at the item that last had the focus.
 * An item's header is what has the focus, so that is what a screen reader has
 * as the tree's item, with its level and its place said on it.
 *
 * A PDF's outline is read once per document, the first time the tab opens (the
 * read loads it). Each item opens as the file says it does (`/Count`), and its
 * title shows in the file's colour (`/C`), darker or lighter where that would be
 * too faint on the panel, and style (`/F`). Activating one
 * follows its destination — or its `GoTo` action's — through the engine, which
 * lands the view; when the landing set the zoom, the zoom mode turns custom, as
 * a marquee zoom's does. A `URI` action's URI goes to the shell, which opens it
 * as it opens a link's; any other action does nothing yet.
 *
 * A word document's outline is derived from its paragraphs, so it is read again
 * once a change to the document settles, or to what its tracked changes show,
 * which its titles follow. Each item opens expanded, and activating one lands
 * the view on its paragraph.
 */
export function createOutlinePanel(i18n: I18n, callbacks: OutlinePanelCallbacks) {
    const el = document.createElement("div");
    el.className = "udoc-outline-panel";
    // Focused while it has a message, and no stop for Tab, as Firefox makes what scrolls.
    el.setAttribute("tabindex", "-1");

    let store: Store<UIState, Action> | null = null;
    let client: WorkerClient | null = null;
    /** The document the tree on show was read from — a newer one re-reads. */
    let generation = -1;
    /** The latest read — one it overtook shows nothing. */
    let latestRead = 0;
    /** The outline on show, as JSON — a read that finds the same builds nothing,
     *  so the tree keeps its focus through an edit that moves no heading. */
    let shown: string | null = null;
    let rereadTimer: ReturnType<typeof setTimeout> | null = null;
    /** The header of the item Tab comes to: the one that last had the focus, or
     *  the first. Null while there is no tree. `setupRovingTabindex` is for a row,
     *  and finds an item built anew by its name. */
    let tabStop: HTMLElement | null = null;
    /** Items the reader has collapsed or expanded, by path — what a first state
     *  (`open`) no longer decides. */
    const toggled = new Map<string, boolean>();
    /** The panel's colour, a `#rrggbb` hex, or null where it isn't known. */
    let background: string | null = null;
    /** The titles the file gives a colour, with it. */
    const colored = new Map<HTMLElement, string>();
    let unsubs: (() => void)[] = [];

    /** Take the panel's colour, again as the theme changes. */
    function setBackground(hex: string | null): void {
        background = hex;
        for (const [title, color] of colored) title.style.color = outlineItemColor(color, background);
    }

    const headers = (): HTMLElement[] => [...el.querySelectorAll<HTMLElement>(".udoc-outline-item__header")];
    const titles = (of: readonly HTMLElement[]): string[] => of.map((header) => header.textContent!);

    function setTabStop(header: HTMLElement): void {
        tabStop?.setAttribute("tabindex", "-1");
        header.setAttribute("tabindex", "0");
        tabStop = header;
    }

    // The focus given to the panel, as by a press beside its items, goes on to one.
    el.addEventListener("focusin", (e) => {
        if (e.target !== el) setTabStop(e.target as HTMLElement);
        else tabStop?.focus({ preventScroll: true });
    });

    function showMessage(text: string): void {
        // The focus goes on from an item to the message, and back to a tree.
        tabStop = null;
        if (el.contains(document.activeElement)) el.focus({ preventScroll: true });
        el.replaceChildren();
        colored.clear();
        el.setAttribute("role", "group");
        el.setAttribute("aria-label", text);
        const message = document.createElement("div");
        message.className = "udoc-panel-placeholder";
        message.textContent = text;
        el.appendChild(message);
    }

    async function load(docGeneration: number): Promise<void> {
        if (!client || docGeneration === generation) return;
        generation = docGeneration;
        toggled.clear();
        shown = null;
        showMessage(i18n.t("outline.loading"));
        await read(docGeneration);
    }

    /** Read the outline and show it, unless a later read or document overtook it. */
    async function read(docGeneration: number): Promise<void> {
        if (!client || !store) return;
        const seq = ++latestRead;
        let outline: Outline | WordprocessingOutline;
        try {
            outline = await (store.getState().docType === "wordprocessing"
                ? client.wordprocessing.outline()
                : client.portable.outline());
        } catch (err) {
            // A worker torn down under the read took the panel with it.
            if (seq !== latestRead || generation !== docGeneration || !client) return;
            console.error("outline read failed:", err);
            shown = null;
            showMessage(i18n.t("outline.readFailed"));
            return;
        }
        // Another document opened (or the panel closed) while this read ran.
        if (seq !== latestRead || generation !== docGeneration || !client) return;
        build(outline);
    }

    /** Read a word document's outline again once its changes settle. */
    function scheduleReread(): void {
        if (store?.getState().docType !== "wordprocessing") return;
        if (rereadTimer !== null) clearTimeout(rereadTimer);
        rereadTimer = setTimeout(() => {
            rereadTimer = null;
            void read(generation);
        }, REREAD_AFTER_MS);
    }

    function build(outline: Outline | WordprocessingOutline): void {
        const json = JSON.stringify(outline);
        if (json === shown) return;
        shown = json;
        if (outline.items.length === 0) {
            showMessage(i18n.t("outline.empty"));
            return;
        }
        const before = headers();
        const at = tabStop && before.indexOf(tabStop);
        const focused = el.contains(document.activeElement);
        el.replaceChildren();
        colored.clear();
        el.setAttribute("role", "tree");
        el.setAttribute("aria-label", i18n.t("leftPanel.outline"));
        appendItems(el, outline.items, "", 1);
        const after = headers();
        setTabStop(visibleHeader(after[at === null ? 0 : outlinePlaceAfterEdit(titles(before), titles(after), at)]!));
        if (focused) tabStop!.focus({ preventScroll: true });
    }

    /** `header`, or the one of the outermost collapsed item it is in. */
    function visibleHeader(header: HTMLElement): HTMLElement {
        const around = (item: Element) => item.parentElement!.closest<HTMLElement>(".udoc-outline-item");
        let visible = header;
        for (let item = around(header.parentElement!); item; item = around(item)) {
            const itsHeader = item.firstElementChild as HTMLElement;
            if (itsHeader.getAttribute("aria-expanded") === "false") visible = itsHeader;
        }
        return visible;
    }

    function isExpanded(item: PanelItem, path: string): boolean {
        return toggled.get(path) ?? ("open" in item ? item.open : true);
    }

    /** Add `items` to `parent`, each at level `level`, `path` being the one of
     *  the item they are under, with a slash after it. */
    function appendItems(parent: HTMLElement, items: readonly PanelItem[], path: string, level: number): void {
        items.forEach((item, index) => {
            const container = itemElement(item, `${path}${index}`, level);
            const header = container.firstElementChild!;
            header.setAttribute("aria-posinset", String(index + 1));
            header.setAttribute("aria-setsize", String(items.length));
            parent.appendChild(container);
        });
    }

    function itemElement(item: PanelItem, path: string, level: number): HTMLElement {
        const container = document.createElement("div");
        container.className = "udoc-outline-item";
        container.dataset.path = path;

        const header = document.createElement("div");
        header.className = "udoc-outline-item__header";
        header.style.paddingLeft = `${8 + (level - 1) * 16}px`;
        header.setAttribute("role", "treeitem");
        header.setAttribute("aria-level", String(level));
        header.setAttribute("tabindex", "-1");

        const hasChildren = item.children.length > 0;
        if (hasChildren) {
            // No button, which would take the focus from the item on a press.
            const toggle = document.createElement("span");
            toggle.className = "udoc-outline-item__toggle";
            toggle.setAttribute("aria-hidden", "true");
            toggle.innerHTML = ICON_CHEVRON_RIGHT;
            toggle.addEventListener("click", (e) => {
                e.stopPropagation();
                setExpanded(container, path, !isExpanded(item, path));
            });
            header.appendChild(toggle);
        } else {
            const spacer = document.createElement("span");
            spacer.className = "udoc-outline-item__spacer";
            header.appendChild(spacer);
        }

        const title = document.createElement("span");
        title.className = "udoc-outline-item__title";
        title.textContent = item.title;
        // The panel cuts a long title off; the tooltip reads it whole.
        title.title = item.title;
        if (!("paragraph" in item)) {
            const color = titleColor(item);
            if (color) {
                title.style.color = outlineItemColor(color, background);
                colored.set(title, color);
            }
            if (item.italic) title.style.fontStyle = "italic";
            if (item.bold) title.style.fontWeight = "700";
        }
        header.appendChild(title);
        container.appendChild(header);

        if ("paragraph" in item || item.destination || item.action) {
            header.classList.add("udoc-outline-item__header--clickable");
            header.addEventListener("click", () => activate(item));
        }
        header.addEventListener("keydown", (e) => {
            if (onTreeKey(e, container, item, path)) {
                e.preventDefault();
                e.stopPropagation();
            }
        });

        if (hasChildren) {
            const children = document.createElement("div");
            children.className = "udoc-outline-item__children";
            appendItems(children, item.children, `${path}/`, level + 1);
            container.appendChild(children);
            showExpanded(container, isExpanded(item, path));
        }
        return container;
    }

    function setExpanded(container: HTMLElement, path: string, expanded: boolean): void {
        toggled.set(path, expanded);
        showExpanded(container, expanded);
        if (tabStop) setTabStop(visibleHeader(tabStop));
    }

    function showExpanded(container: HTMLElement, expanded: boolean): void {
        const header = container.querySelector(":scope > .udoc-outline-item__header");
        const toggle = header?.querySelector(":scope > .udoc-outline-item__toggle");
        const children = container.querySelector<HTMLElement>(":scope > .udoc-outline-item__children");
        if (!header || !toggle || !children) return;
        toggle.classList.toggle("udoc-outline-item__toggle--expanded", expanded);
        children.style.display = expanded ? "" : "none";
        header.setAttribute("aria-expanded", String(expanded));
    }

    /** Follow an item: a heading to its paragraph, a bookmark by its destination,
     *  else its action's. */
    function activate(item: PanelItem): void {
        if (!client || !store) return;
        if ("paragraph" in item) {
            client.wordprocessing.goToParagraph(item.paragraph, store.getState().navigationScrollAlignment);
            return;
        }
        follow(client, store, item, callbacks.openUrl).catch((err: unknown) => {
            // A worker torn down under the call took the panel with it.
            if (client) console.error("following an outline item failed:", err);
        });
    }

    function onTreeKey(e: KeyboardEvent, container: HTMLElement, item: PanelItem, path: string): boolean {
        const hasChildren = item.children.length > 0;
        const expanded = hasChildren && isExpanded(item, path);
        switch (e.key) {
            case "ArrowDown": {
                const next = nextVisible(container);
                if (next) focusItem(next);
                return true;
            }
            case "ArrowUp": {
                const prev = previousVisible(container);
                if (prev) focusItem(prev);
                return true;
            }
            case "ArrowRight": {
                if (hasChildren && !expanded) setExpanded(container, path, true);
                else if (expanded) {
                    const first = container.querySelector<HTMLElement>(
                        ":scope > .udoc-outline-item__children > .udoc-outline-item",
                    );
                    if (first) focusItem(first);
                }
                return true;
            }
            case "ArrowLeft": {
                if (expanded) setExpanded(container, path, false);
                else {
                    const parent = container.parentElement?.closest<HTMLElement>(".udoc-outline-item");
                    if (parent) focusItem(parent);
                }
                return true;
            }
            case "Home": {
                const first = el.querySelector<HTMLElement>(".udoc-outline-item");
                if (first) focusItem(first);
                return true;
            }
            case "End": {
                const all = el.querySelectorAll<HTMLElement>(".udoc-outline-item");
                for (let i = all.length - 1; i >= 0; i--) {
                    if (all[i]!.offsetParent !== null) {
                        focusItem(all[i]!);
                        break;
                    }
                }
                return true;
            }
            case "Enter":
            case " ":
                activate(item);
                return true;
            default:
                return false;
        }
    }

    function focusItem(item: HTMLElement): void {
        item.querySelector<HTMLElement>(":scope > .udoc-outline-item__header")?.focus();
    }

    function nextVisible(current: HTMLElement): HTMLElement | null {
        const children = current.querySelector<HTMLElement>(":scope > .udoc-outline-item__children");
        if (children && children.style.display !== "none") {
            const first = children.querySelector<HTMLElement>(":scope > .udoc-outline-item");
            if (first) return first;
        }
        let node: HTMLElement | null = current;
        while (node) {
            const next = node.nextElementSibling as HTMLElement | null;
            if (next?.classList.contains("udoc-outline-item")) return next;
            node = node.parentElement?.closest<HTMLElement>(".udoc-outline-item") ?? null;
        }
        return null;
    }

    function previousVisible(current: HTMLElement): HTMLElement | null {
        const prev = current.previousElementSibling as HTMLElement | null;
        if (prev?.classList.contains("udoc-outline-item")) return lastVisibleDescendant(prev);
        return current.parentElement?.closest<HTMLElement>(".udoc-outline-item") ?? null;
    }

    function lastVisibleDescendant(item: HTMLElement): HTMLElement {
        const children = item.querySelector<HTMLElement>(":scope > .udoc-outline-item__children");
        if (children && children.style.display !== "none") {
            const last = children.querySelector<HTMLElement>(":scope > .udoc-outline-item:last-child");
            if (last) return lastVisibleDescendant(last);
        }
        return item;
    }

    function mount(container: HTMLElement, s: Store<UIState, Action>, c: WorkerClient): void {
        container.appendChild(el);
        store = s;
        client = c;
        void load(s.getState().docGeneration);
        unsubs = [
            subscribeSelector(
                s,
                (st) => st.docGeneration,
                (docGeneration) => void load(docGeneration),
            ),
            subscribeSelector(s, revisionDisplayOf, scheduleReread),
            c.onDocumentChanged(scheduleReread),
        ];
    }

    function destroy(): void {
        for (const unsub of unsubs) unsub();
        unsubs = [];
        if (rereadTimer !== null) clearTimeout(rereadTimer);
        rereadTimer = null;
        store = null;
        client = null;
        el.remove();
    }

    return { el, mount, setBackground, destroy };
}

export type OutlinePanelComponent = ReturnType<typeof createOutlinePanel>;

/** An item's `/C` as a `#rrggbb` hex, or `null` for black — the default, which
 *  the theme's text colour stands for. */
function titleColor(item: OutlineItem): string | null {
    const [r, g, b] = item.color?.components ?? [];
    if (r === undefined || g === undefined || b === undefined) return null;
    if (r === 0 && g === 0 && b === 0) return null;
    return rgbToHex(r * 255, g * 255, b * 255);
}
