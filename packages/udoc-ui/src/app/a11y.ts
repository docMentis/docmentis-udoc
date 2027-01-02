/**
 * Shared accessibility utilities for the viewer UI.
 */
import type { MenuStep, menuStep } from "../framework/index.js";

const FOCUSABLE_SELECTOR =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Whether Tab stops at `el`: of the radio buttons of one name, at the one picked. */
function isTabStop(el: HTMLElement): boolean {
    if (el.offsetParent === null || el.tabIndex < 0 || el.closest("[inert]")) return false;
    if (getComputedStyle(el).visibility === "hidden") return false;
    if (!(el instanceof HTMLInputElement) || el.type !== "radio" || el.checked) return true;
    const group = el.closest("form") ?? el.getRootNode();
    return !(group as ParentNode).querySelector(`input[type="radio"][name="${CSS.escape(el.name)}"]:checked`);
}

/** What Tab stops at in `container`, in order. */
export function tabStops(container: HTMLElement): HTMLElement[] {
    return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isTabStop);
}

/**
 * Keep Tab in `container`, a dialog: from its last control it goes to the first, and back.
 * It moves the focus itself, as Safari's own Tab passes over buttons.
 */
export function trapFocus(container: HTMLElement): void {
    container.addEventListener("keydown", (e: KeyboardEvent) => {
        if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        const stops = tabStops(container);
        const active = document.activeElement!;
        const beside = (side: number) =>
            stops.filter((stop) => active !== stop && active.compareDocumentPosition(stop) & side);
        const next = e.shiftKey
            ? (beside(Node.DOCUMENT_POSITION_PRECEDING).at(-1) ?? stops.at(-1))
            : (beside(Node.DOCUMENT_POSITION_FOLLOWING)[0] ?? stops[0]);
        next?.focus();
        // As a browser's Tab does.
        if (next instanceof HTMLInputElement) next.select();
    });
}

/** How long a message stays in a live region, ms: one that goes sooner may go unread. */
const MESSAGE_MS = 7000;

/** How long a message waits, ms, for a dialog that has just closed, or the focus moving, or
 *  it may go unread. */
const SETTLE_MS = 100;

/** How soon after another a message is one of several in a row, ms, as while a key is held. */
const ROW_MS = 500;

/** Where a screen reader is told things: text nobody sees, read out as it is added. */
export interface LiveRegion {
    readonly el: HTMLElement;
    /** Have `message` read out, once what is being read is over. Of several in a row only
     *  the first is, and then the last. */
    announce(message: string): void;
}

/** A live region, to put in the page a while before its first message: one that comes
 *  with its message may go unread. */
export function createLiveRegion(): LiveRegion {
    const el = document.createElement("div");
    el.className = "udoc-sr-only";
    // A log, whose messages are each read as they come: the same one again is read again,
    // and none is as it goes.
    el.setAttribute("role", "log");
    el.setAttribute("aria-live", "polite");
    el.setAttribute("aria-relevant", "additions");

    /** Runs out once no message has come for a while. */
    let row: ReturnType<typeof setTimeout> | null = null;
    /** The last message of the row, but for its first. */
    let last: string | null = null;

    function add(message: string): void {
        const line = document.createElement("div");
        line.textContent = message;
        el.append(line);
        setTimeout(() => line.remove(), MESSAGE_MS);
    }

    return {
        el,
        announce(message) {
            if (row === null) setTimeout(() => add(message), SETTLE_MS);
            else {
                clearTimeout(row);
                last = message;
            }
            row = setTimeout(() => {
                row = null;
                if (last !== null) add(last);
                last = null;
            }, ROW_MS);
        },
    };
}

/** Whether nothing in the page has the focus, as when what had it was taken away. */
export const nothingFocused = (): boolean => !document.activeElement || document.activeElement === document.body;

const swallow = (e: Event): void => {
    e.preventDefault();
    e.stopImmediatePropagation();
};

/** The focus leaves a button that was only marked as disabled, which it now is. */
const settleDisabled = (e: Event): void => {
    const button = e.currentTarget as HTMLButtonElement;
    // Not with the window, which gives it back.
    if (document.activeElement !== button) setDisabled(button, true);
};

/**
 * Disable `button`, or enable it. One with the focus keeps it: a browser takes the focus
 * off a disabled button, and the next Tab starts from the top of the page. So it is only
 * marked as disabled, and does nothing when pressed, until the focus leaves it.
 */
export function setDisabled(button: HTMLButtonElement, disabled: boolean): void {
    const marked = button.getAttribute("aria-disabled") === "true";
    const mark = disabled && document.activeElement === button;
    if (mark && !marked) {
        button.setAttribute("aria-disabled", "true");
        // Not `true` for the options: Node 22 and 24, which the tests run on, then never remove it.
        button.addEventListener("click", swallow, { capture: true });
        button.addEventListener("focusout", settleDisabled);
    } else if (!mark && marked) {
        button.removeAttribute("aria-disabled");
        button.removeEventListener("click", swallow, { capture: true });
        button.removeEventListener("focusout", settleDisabled);
    }
    button.disabled = disabled && !mark;
}

/**
 * Whether `e`, an arrow, Home or End, is for the text of `field`, which it is pressed in. An
 * arrow is not from the end of the text, or nothing past the field could be reached with
 * one: there it goes on along the toolbar. But not with what was typed since `entered`, the
 * text as the field got the focus, which leaving would lose, nor held down.
 */
export function movesCaret(
    e: Pick<KeyboardEvent, "key" | "shiftKey" | "repeat">,
    field: Pick<HTMLInputElement, "value" | "selectionStart" | "selectionEnd" | "getAttribute">,
    entered: string,
): boolean {
    if (e.key === "Home" || e.key === "End" || e.shiftKey || e.repeat) return true;
    if (field.value !== entered || field.getAttribute("aria-expanded") === "true") return true;
    const end = e.key === "ArrowLeft" || e.key === "ArrowUp" ? 0 : field.value.length;
    return field.selectionStart !== end || field.selectionEnd !== end;
}

/**
 * Sets up roving tabindex on a toolbar or group of items.
 * Only one item has tabindex="0" at a time, the one that last had the focus, or of tabs and
 * options the one picked; arrow keys move between items, and in a text field its caret first
 * ({@link movesCaret}). A grid's `direction` is `menuStep`, which goes by where the items
 * stand: handed in, as a test of this module can't import it.
 * Call `refresh()` after showing, hiding or rebuilding items: the focus, where that took it
 * away, goes back to the item of the same name.
 */
export function setupRovingTabindex(
    container: HTMLElement,
    itemSelector: string,
    direction: "horizontal" | "vertical" | typeof menuStep = "horizontal",
): { refresh: () => void; destroy: () => void } {
    // The item that last had the focus, and whether it still does.
    let current: { readonly item: HTMLElement; readonly at: number; readonly label: string } | null = null;
    let focused = false;
    // What the field with the focus said as it got it.
    let entered = "";

    const labelOf = (item: HTMLElement): string => item.getAttribute("aria-label") ?? item.textContent!.trim();

    function getItems(): HTMLElement[] {
        return Array.from(container.querySelectorAll<HTMLElement>(itemSelector)).filter(
            (el) => el.offsetParent !== null && !el.hasAttribute("disabled"),
        );
    }

    /** Where the current item is in `items`: itself, the one of its name, or its place. */
    function currentIn(items: readonly HTMLElement[]): number {
        const shown = focused ? -1 : items.findIndex((item) => item.getAttribute("aria-selected") === "true");
        if (shown >= 0) return shown;
        if (!current) return 0;
        const { item, at, label } = current;
        const itself = items.indexOf(item);
        const named = itself >= 0 ? itself : items.findIndex((other) => labelOf(other) === label);
        return named >= 0 ? named : Math.min(at, items.length - 1);
    }

    function refresh(): void {
        const items = getItems();
        if (items.length === 0) return;
        const at = currentIn(items);
        items.forEach((item, i) => item.setAttribute("tabindex", i === at ? "0" : "-1"));
        if (!nothingFocused()) focused &&= container.contains(document.activeElement);
        else if (focused) items[at]!.focus({ preventScroll: true });
    }

    function onFocusIn(e: FocusEvent): void {
        const items = getItems();
        const at = items.indexOf(e.target as HTMLElement);
        focused = at >= 0;
        if (at < 0) return;
        if (e.target instanceof HTMLInputElement) entered = e.target.value;
        current = { item: items[at]!, at, label: labelOf(items[at]!) };
        refresh();
    }

    function onFocusOut(e: FocusEvent): void {
        if (e.relatedTarget) {
            focused = false;
            // The item may have been disabled as the focus left it.
            refresh();
            return;
        }
        // To nothing: an item built anew gets it back, in a refresh. One still there
        // was left.
        queueMicrotask(() => {
            if (nothingFocused() && current?.item.isConnected) focused = false;
        });
    }

    function handler(e: KeyboardEvent): void {
        const prevKey = direction === "horizontal" ? "ArrowLeft" : "ArrowUp";
        const nextKey = direction === "horizontal" ? "ArrowRight" : "ArrowDown";
        const inGrid = typeof direction === "function" && e.key.startsWith("Arrow");

        if (!inGrid && e.key !== prevKey && e.key !== nextKey && e.key !== "Home" && e.key !== "End") return;
        // A shortcut's, as the browser's own Back.
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.target instanceof HTMLInputElement && movesCaret(e, e.target, entered)) return;

        const items = getItems();
        if (items.length === 0) return;

        e.preventDefault();
        // Don't let an ancestor roving group also act on a key we consume: a
        // nested group (e.g. the ribbon's tablist mounted inside the toolbar's
        // roving region) would otherwise move focus twice on one arrow press.
        e.stopPropagation();

        const currentIndex = items.findIndex((item) => item === document.activeElement);
        let nextIndex: number;

        if (e.key === "Home") {
            nextIndex = 0;
        } else if (e.key === "End") {
            nextIndex = items.length - 1;
        } else if (inGrid) {
            const boxes = items.map((item) => item.getBoundingClientRect());
            nextIndex = direction(boxes, currentIndex, e.key as MenuStep);
        } else if (e.key === nextKey) {
            nextIndex = currentIndex < items.length - 1 ? currentIndex + 1 : 0;
        } else {
            nextIndex = currentIndex > 0 ? currentIndex - 1 : items.length - 1;
        }

        items[nextIndex]?.focus();
    }

    container.addEventListener("keydown", handler);
    container.addEventListener("focusin", onFocusIn);
    container.addEventListener("focusout", onFocusOut);
    refresh();

    return {
        refresh,
        destroy: () => {
            container.removeEventListener("keydown", handler);
            container.removeEventListener("focusin", onFocusIn);
            container.removeEventListener("focusout", onFocusOut);
        },
    };
}
