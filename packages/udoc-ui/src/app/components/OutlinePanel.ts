import type { Outline, OutlineItem, WordprocessingOutline, WordprocessingOutlineItem } from "@docmentis/udoc-wasm";
import { subscribeSelector } from "../../framework/index.js";
import type { Store } from "../../framework/index.js";
import type { WorkerClient } from "../../worker/WorkerClient.js";
import type { Action } from "../actions.js";
import { outlineItemColor, rgbToHex } from "../color.js";
import { follow } from "../destinations.js";
import { ICON_CHEVRON_RIGHT } from "../icons.js";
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
 * / Enter keys.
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

    function showMessage(text: string): void {
        el.replaceChildren();
        colored.clear();
        el.removeAttribute("role");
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
        el.replaceChildren();
        colored.clear();
        el.setAttribute("role", "tree");
        el.setAttribute("aria-label", i18n.t("leftPanel.outline"));
        outline.items.forEach((item: PanelItem, index: number) => el.appendChild(itemElement(item, String(index), 0)));
        el.querySelector<HTMLElement>(".udoc-outline-item__header")?.setAttribute("tabindex", "0");
    }

    function isExpanded(item: PanelItem, path: string): boolean {
        return toggled.get(path) ?? ("open" in item ? item.open : true);
    }

    function itemElement(item: PanelItem, path: string, depth: number): HTMLElement {
        const container = document.createElement("div");
        container.className = "udoc-outline-item";
        container.dataset.path = path;
        container.setAttribute("role", "treeitem");
        container.setAttribute("aria-label", item.title);

        const header = document.createElement("div");
        header.className = "udoc-outline-item__header";
        header.style.paddingLeft = `${8 + depth * 16}px`;
        header.setAttribute("tabindex", "-1");

        const hasChildren = item.children.length > 0;
        if (hasChildren) {
            const toggle = document.createElement("button");
            toggle.className = "udoc-outline-item__toggle";
            toggle.type = "button";
            toggle.setAttribute("tabindex", "-1");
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
            children.setAttribute("role", "group");
            item.children.forEach((child: PanelItem, index: number) =>
                children.appendChild(itemElement(child, `${path}/${index}`, depth + 1)),
            );
            container.appendChild(children);
            showExpanded(container, isExpanded(item, path));
        }
        return container;
    }

    function setExpanded(container: HTMLElement, path: string, expanded: boolean): void {
        toggled.set(path, expanded);
        showExpanded(container, expanded);
    }

    function showExpanded(container: HTMLElement, expanded: boolean): void {
        const toggle = container.querySelector(":scope > .udoc-outline-item__header > .udoc-outline-item__toggle");
        const children = container.querySelector<HTMLElement>(":scope > .udoc-outline-item__children");
        if (!toggle || !children) return;
        toggle.classList.toggle("udoc-outline-item__toggle--expanded", expanded);
        children.style.display = expanded ? "" : "none";
        container.setAttribute("aria-expanded", String(expanded));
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
