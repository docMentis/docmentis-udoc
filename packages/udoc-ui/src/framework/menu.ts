/**
 * Menu controller — the shared open/close behavior behind every dropdown,
 * split button, and app menu.
 *
 * Before this, each control hand-rolled the same four things: an `isOpen`
 * flag, `display` toggling on the panel, `aria-expanded` on the trigger, and a
 * document click-outside listener (some with Escape, some without). That drift
 * is exactly how behavior diverges. This centralizes it so every popover opens,
 * closes, and dismisses identically.
 *
 * It has a menu's keys as well, so that no menu needs its own. They go by where the
 * items stand: in a list, side by side, in a grid of colors, on a fly-out.
 *
 * It owns behavior only — not layout or styling. The caller supplies the
 * trigger and panel elements and positions the panel via CSS.
 */
export interface MenuController {
    /** Whether the panel is currently open. */
    readonly isOpen: boolean;
    open(): void;
    /** Move the focus into the open menu, to the item marked as the current one, else
     *  the first. A trigger pressed by a key does so; a menu opened from code by one
     *  has to ask. */
    enter(): void;
    close(): void;
    toggle(): void;
    /** Remove listeners. Does not remove the elements. */
    destroy(): void;
}

export interface MenuControllerOptions {
    /** Called after the panel opens (e.g. to build/refresh its contents). */
    onOpen?: () => void;
    /** Called after the panel closes. */
    onClose?: () => void;
    /**
     * Outside-click hit test. `true` keeps the menu open. Defaults to "inside
     * the trigger or the panel" (just the panel for a triggerless menu).
     * Override when the panel is teleported out of the trigger's subtree (e.g.
     * anchored in a scroll container).
     */
    isInside?: (target: Node) => boolean;
    /** The caller has the keys and the focus, as a select does, whose field keeps it. */
    ownKeys?: boolean;
}

/** A box's edges, in the viewport. */
interface Box {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
}

/** A key that goes from item to item. */
export type MenuStep = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight" | "Home" | "End";

const isStep = (key: string): key is MenuStep => /^(Arrow(Up|Down|Left|Right)|Home|End)$/.test(key);

/**
 * Which of `boxes`, a menu's items where they stand, `key` goes to from the one at
 * `from`, or into the menu from -1. Left and Right stay in a row, Up and Down go to the
 * item of the next one that starts nearest. A list goes round at its ends, a grid
 * doesn't. -1 for nowhere.
 */
export function menuStep(boxes: readonly Box[], from: number, key: MenuStep): number {
    const rows: number[][] = [];
    let middle = -Infinity;
    for (const at of [...boxes.keys()].sort((a, b) => boxes[a]!.top - boxes[b]!.top)) {
        const { top, bottom } = boxes[at]!;
        if (top >= middle) {
            rows.push([]);
            middle = (top + bottom) / 2;
        }
        rows.at(-1)!.push(at);
    }
    const left = (at: number): number => boxes[at]!.left;
    for (const row of rows) row.sort((a, b) => left(a) - left(b));

    const y = rows.findIndex((row) => row.includes(from));
    const row = rows[y];
    if (!row || key === "Home" || key === "End") {
        return (key === "End" || (!row && key === "ArrowUp") ? rows.at(-1)?.at(-1) : rows[0]?.[0]) ?? -1;
    }
    if (key === "ArrowLeft" || key === "ArrowRight") {
        return row[row.indexOf(from) + (key === "ArrowRight" ? 1 : -1)] ?? -1;
    }
    const to = y + (key === "ArrowDown" ? 1 : -1);
    const next = rows[to] ?? (row.length === 1 ? rows.at(to % rows.length) : undefined);
    if (!next) return -1;
    const away = (at: number): number => Math.abs(left(at) - left(from));
    return next.reduce((nearest, at) => (away(at) < away(nearest) ? at : nearest));
}

/** Which of `boxes`, a radio group's buttons where they stand, the arrow `key` goes to from
 *  the one at `from`: the next or the one before, round at the ends. Up and Down go by the
 *  rows where there are several. -1 for nowhere. */
export function radioStep(boxes: readonly Box[], from: number, key: MenuStep): number {
    const along = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1, Home: 0, End: 0 }[key];
    if (along === 0) return -1;
    const rows = Math.max(...boxes.map((box) => box.top)) >= Math.min(...boxes.map((box) => box.bottom));
    if (rows && (key === "ArrowUp" || key === "ArrowDown")) return menuStep(boxes, from, key);
    return (from + along + boxes.length) % boxes.length;
}

/** How many options Page Up and Page Down pass. */
const PAGE = 10;

/** Which of `count` options in a list `key` goes to from the one at `from`, no further than
 *  the ends, or null for a key that goes to none. */
export function optionStep(count: number, from: number, key: string): number | null {
    const to = {
        ArrowDown: from + 1,
        ArrowUp: from - 1,
        PageDown: from + PAGE,
        PageUp: from - PAGE,
        Home: 0,
        End: count - 1,
    }[key];
    return to === undefined ? null : Math.max(0, Math.min(count - 1, to));
}

/** The option of `labels` that `typed` goes to from the one at `from`: the next that
 *  starts with it, or, for one letter pressed again and again, the next in turn. -1 for
 *  none. */
export function typedOption(labels: readonly string[], typed: string, from: number): number {
    const text = typed.toLowerCase();
    const repeats = [...text].every((letter) => letter === text[0]);
    const start = repeats ? text[0]! : text;
    for (let i = 0; i < labels.length; i++) {
        // A word being typed may stay where it is; a letter moves on.
        const at = (Math.max(0, from) + (repeats && from >= 0 ? i + 1 : i)) % labels.length;
        if (labels[at]!.toLowerCase().startsWith(start)) return at;
    }
    return -1;
}

/** How long after a letter another goes on with the word it began, in milliseconds. */
const TYPING = 700;

/** The word being typed to go to an option: give it each key, and it gives the word so
 *  far, or null for a key that types nothing. */
export function createTyping(): (e: KeyboardEvent) => string | null {
    let word = "";
    let at = 0;
    return (e) => {
        // A space goes on with a word being typed.
        const goesOn = e.timeStamp - at < TYPING && word !== "";
        if (e.key.length !== 1 || e.altKey || (e.key === " " && !goesOn)) return null;
        word = goesOn ? word + e.key : e.key;
        at = e.timeStamp;
        return word;
    };
}

/** What can take the focus in a menu, and what of it has the arrows and letters for
 *  itself: a number typed, a slider. */
const FOCUSABLE = "button, input, select, textarea, a[href], [tabindex]";
const OWN_KEYS = 'input, select, textarea, [contenteditable="true"], [role="slider"], [role="combobox"]';

/** An item marked as the current one of its set. */
const CURRENT =
    '[role="menuitemradio"][aria-checked="true"], [role="option"][aria-selected="true"], [aria-current="true"]';

/** The room an item's focus ring takes around it. */
const RING = 4;

/** Keys that would reach the document behind a menu, and are nothing to the menu. */
const BEHIND = new Set(["Delete", "Backspace", "PageUp", "PageDown"]);

/** Where the focus is in a menu: on the item at `at` of those `level` holds, a panel or
 *  a fly-out, called `label`. */
interface Place {
    readonly level: HTMLElement;
    readonly at: number;
    readonly label: string;
}

const labelOf = (item: HTMLElement): string => item.getAttribute("aria-label") ?? item.textContent!.trim();

/** Whether nothing in the page has the focus, as when what had it was taken away. */
const nothingFocused = (): boolean => !document.activeElement || document.activeElement === document.body;

/** The keys of `panel`'s items, while it is open. */
function createMenuKeys(panel: HTMLElement, close: () => void) {
    // The item with the focus, then the row of each fly-out it is in, outward: none
    // while the focus is elsewhere.
    let held: Place[] = [];
    const typing = createTyping();

    /** The panel or the fly-out `item` is on. */
    const levelOf = (item: HTMLElement): HTMLElement => {
        const level = item.closest<HTMLElement>('[role="menu"]');
        return level && panel.contains(level) ? level : panel;
    };
    /** Whether `item` is in the list under a field of the menu, whose own keys go through it. */
    const isFieldsOption = (item: HTMLElement): boolean => {
        const list = item.closest('[role="listbox"]');
        return list !== null && list !== panel && panel.contains(list);
    };
    const itemsOf = (level: HTMLElement): HTMLElement[] =>
        [...level.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
            (item) =>
                levelOf(item) === level &&
                !isFieldsOption(item) &&
                !item.matches(":disabled") &&
                !item.closest('[aria-hidden="true"]') &&
                item.getClientRects().length > 0,
        );
    /** The row a fly-out opens from, which it comes after. */
    const rowOf = (level: HTMLElement): HTMLElement | null =>
        level === panel ? null : (level.previousElementSibling as HTMLElement | null);

    function placesOf(item: HTMLElement): Place[] {
        const level = levelOf(item);
        const row = rowOf(level);
        return [{ level, at: itemsOf(level).indexOf(item), label: labelOf(item) }, ...(row ? placesOf(row) : [])];
    }

    /** Focus `item`, and scroll it into view in its own panel, never what the panel is in. */
    function go(item: HTMLElement | undefined): void {
        if (!item) return;
        item.focus({ preventScroll: true });
        const level = levelOf(item);
        for (let el = item.parentElement; el; el = el === level ? null : el.parentElement) {
            if (el.scrollHeight <= el.clientHeight) continue;
            const [box, view] = [item.getBoundingClientRect(), el.getBoundingClientRect()];
            el.scrollTop += Math.max(0, box.bottom + RING - view.bottom) || Math.min(0, box.top - RING - view.top);
        }
    }

    function enter(level = panel): void {
        const items = itemsOf(level);
        const first = items.find((item) => item.matches(CURRENT)) ?? items[0];
        if (first || level !== panel) return go(first);
        // With nothing in it to choose, the menu itself, or a screen reader says nothing.
        panel.tabIndex = -1;
        panel.focus({ preventScroll: true });
    }

    /** Open the fly-out of `row`, or close it: each row's press does either. */
    function turn(row: HTMLElement, open: boolean): void {
        if ((row.getAttribute("aria-expanded") === "true") !== open) row.click();
    }

    /** Take the key `e`, saying whether it was the menu's. */
    function press(e: KeyboardEvent): boolean {
        restore();
        const item = panel.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
        const level = item ? levelOf(item) : panel;
        const all = itemsOf(level);
        // The arrows pass over a field, which would have the next of them for its number.
        const items = all.filter((other) => !other.matches(OWN_KEYS));

        if (e.key === "Tab") {
            // Where there are fields Tab goes to each in turn. Elsewhere it leaves.
            const next = item && items.length < all.length && all[all.indexOf(item) + (e.shiftKey ? -1 : 1)];
            if (next) go(next);
            else close();
            return true;
        }
        if (item?.matches(OWN_KEYS)) return false;
        const at = item ? items.indexOf(item) : -1;
        const row = item?.hasAttribute("aria-haspopup") ? item : null;
        if (isStep(e.key)) {
            const to = menuStep(
                items.map((other) => other.getBoundingClientRect()),
                at,
                e.key,
            );
            if (to >= 0) go(items[to]);
            else if (e.key === "ArrowRight" && row) fly(row);
            else if (e.key === "ArrowLeft") leave(level);
            return true;
        }
        const word = typing(e);
        if (word !== null) {
            go(items[typedOption(items.map(labelOf), word, at)]);
            return true;
        }
        if (e.key !== "Enter" && e.key !== " ") return BEHIND.has(e.key);
        if (row) fly(row);
        // The browser presses the item, but not for a key still down from opening the menu.
        return row !== null || item === null || e.repeat;
    }

    /** Open the fly-out of `row` and go into it. */
    function fly(row: HTMLElement): void {
        turn(row, true);
        if (row.nextElementSibling) enter(row.nextElementSibling as HTMLElement);
    }

    /** Close the fly-out `level` and go back to its row, saying whether it is one. */
    function leave(level: HTMLElement): boolean {
        const row = rowOf(level);
        if (!row) return false;
        go(row);
        turn(row, false);
        return true;
    }

    /** Items built anew take the one with the focus away: go to it again, by its name, as
     *  others may have come or gone, else by its place. */
    function restore(): void {
        // The menu itself had it with nothing to choose, which may have changed.
        if (document.activeElement === panel) return enter();
        if (!nothingFocused()) return;
        for (const { level, at, label } of held) {
            const items = level.isConnected ? itemsOf(level) : [];
            if (items.length === 0) continue;
            const named = items.filter((item) => labelOf(item) === label);
            const same = named.includes(items[at]!) ? items[at] : named[0];
            return go(same ?? items[Math.min(Math.max(0, at), items.length - 1)]);
        }
    }
    const rebuilt = new MutationObserver(restore);
    const onFocusIn = (e: FocusEvent): void => {
        held = placesOf(e.target as HTMLElement);
    };
    const onFocusOut = (e: FocusEvent): void => {
        // To nothing for an item taken away, or a window left.
        if (e.relatedTarget && !panel.contains(e.relatedTarget as Node)) held = [];
    };

    return {
        press,
        enter,
        /** Close the fly-out `target` is on, if it is on one. */
        leave: (target: HTMLElement): boolean => panel.contains(target) && leave(levelOf(target)),
        /** Whether the menu has the keyboard, on an item or between two. */
        holds: (): boolean => held.length > 0 && (nothingFocused() || panel.contains(document.activeElement)),
        listen(on: boolean): void {
            held = [];
            if (on) {
                panel.addEventListener("focusin", onFocusIn);
                panel.addEventListener("focusout", onFocusOut);
                rebuilt.observe(panel, { childList: true, subtree: true });
            } else {
                panel.removeEventListener("focusin", onFocusIn);
                panel.removeEventListener("focusout", onFocusOut);
                rebuilt.disconnect();
            }
        },
    };
}

/**
 * Every currently-open menu's close fn, with its panel and what gets the focus
 * once it closes. Menus are mutually exclusive: opening one closes the rest —
 * all but a menu whose panel holds the new one's trigger (a dropdown on the
 * ribbon's overflow panel), which stays open around it. A trigger click stops
 * propagation (so the document outside-click listener never sees it), so without
 * this registry an already-open menu would stay open when another is opened.
 */
const openMenus = new Map<() => void, { readonly panel: HTMLElement; readonly back: HTMLElement | null }>();

/** What has the focus once the open menus close: for a dialog one of them opens, which has
 *  it to give back. */
export function focusAfterMenus(): HTMLElement | null {
    let holder = document.activeElement as HTMLElement | null;
    // The innermost was opened last.
    for (const { panel, back } of [...openMenus.values()].reverse()) if (panel.contains(holder)) holder = back;
    return holder;
}

/** Which open menus have the keyboard, each asked. */
const keyboards = new Set<() => boolean>();

/** Whether an open menu has the keyboard, which nothing then takes from it. */
export function menuHasKeyboard(): boolean {
    return [...keyboards].some((holds) => holds());
}

/**
 * Wire a trigger button to a floating panel: toggle on trigger click, close on
 * outside click or Escape, and keep `aria-expanded` in sync. A menu or a list of
 * options has its keys as well: the arrows, Home, End and letters go from item to item,
 * Right and Left into a fly-out and out of it, and Tab closes it. Closed with the focus
 * in it, it gives that back to the trigger. The panel is shown with `display: block`
 * and hidden with `display: none`. Opening this one closes any other open menu but one
 * it nests in, and closing it closes the ones nested in it.
 *
 * `trigger` is `null` for a menu with no trigger element — a context menu,
 * which is opened imperatively (`open()`) at the pointer rather than by
 * clicking a button. Such a menu has nothing to toggle and nothing to carry
 * `aria-expanded`, so it takes neither, and it gives the focus back to what had
 * it as it opened. It keeps the rest of the shared behavior (the keys,
 * outside-click, and the mutual exclusion that closes any dropdown it opens
 * over).
 */
export function createMenuController(
    trigger: HTMLElement | null,
    panel: HTMLElement,
    options: MenuControllerOptions = {},
): MenuController {
    let open = false;
    let keys: ReturnType<typeof createMenuKeys> | null = null;
    // What had the focus as it opened.
    let before: HTMLElement | null = null;

    const isInside =
        options.isInside ??
        ((target: Node) => (trigger !== null && trigger.contains(target)) || panel.contains(target));

    function setOpen(next: boolean): void {
        if (next === open) return;
        open = next;
        listen(next);
        let focused = false;
        if (next) {
            before = document.activeElement as HTMLElement | null;
            // Close every other open menu before showing this one, but one this
            // one's trigger sits on.
            for (const [closeOther, other] of [...openMenus]) {
                if (closeOther !== forceClose && !(trigger !== null && other.panel.contains(trigger))) closeOther();
            }
            openMenus.set(forceClose, { panel, back: trigger ?? before });
        } else {
            openMenus.delete(forceClose);
            // A menu open on this one's panel goes with it.
            for (const [closeInner, inner] of [...openMenus]) if (panel.contains(inner.panel)) closeInner();
            focused = !options.ownKeys && (keys?.holds() || panel.contains(document.activeElement));
        }
        if (!options.ownKeys && /^(menu|listbox)$/.test(panel.getAttribute("role") ?? "")) {
            keys ??= createMenuKeys(panel, forceClose);
            keys.listen(next);
            if (next) keyboards.add(keys.holds);
            else keyboards.delete(keys.holds);
        }
        panel.style.display = next ? "block" : "none";
        trigger?.setAttribute("aria-expanded", String(next));
        if (next) options.onOpen?.();
        else options.onClose?.();
        // Unless what the menu did has moved it on.
        if (focused && (nothingFocused() || panel.contains(document.activeElement))) {
            (trigger ?? before)?.focus({ preventScroll: true });
        }
    }

    const forceClose = () => setOpen(false);

    // A trigger click toggles; stopPropagation so the same click doesn't reach
    // the document listener below and immediately re-close what it just opened.
    const onTriggerClick = (e: MouseEvent) => {
        e.stopPropagation();
        setOpen(!open);
        // A key's click, or a screen reader's, counts no presses.
        if (open && e.detail === 0) keys?.enter();
    };
    const onDocClick = (e: MouseEvent) => {
        if (open && !isInside(e.target as Node)) setOpen(false);
    };
    // The menu has the keys before anything around it, heard on the capture pass, and
    // those it takes go no further: the shell's own Escape — close the side panel, drop
    // the armed tool — waits for the next press.
    const onKeydown = (e: KeyboardEvent) => {
        // One nested in another's panel goes first.
        if (!open || [...openMenus.keys()].at(-1) !== forceClose) return;
        const target = e.target as HTMLElement;
        const inside = panel.contains(target);
        if (e.key === "Escape") {
            // A field being typed in is told first, to put back what it held: it
            // would take the panel closing over it for the end of the typing.
            if (inside) target.dispatchEvent(new Event("cancel"));
            if (!keys?.leave(target)) setOpen(false);
            e.stopPropagation();
            return;
        }
        if (!keys || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
        // A menu opened by the mouse has the keys of what had the focus then, but not
        // of a dialog opened since. Its trigger is a button, which Enter closes it by.
        if (!inside && target !== trigger && target !== before && target !== document.body) return;
        if (target === trigger && (e.key === "Enter" || e.key === " ")) return;
        if (!keys.press(e)) return;
        e.preventDefault();
        e.stopPropagation();
    };

    /** Follow the page while the menu is open, and leave it alone while it isn't: a
     *  panel's selects are many, and built again and again. */
    function listen(on: boolean): void {
        if (on) {
            document.addEventListener("click", onDocClick);
            document.addEventListener("keydown", onKeydown, true);
        } else {
            document.removeEventListener("click", onDocClick);
            document.removeEventListener("keydown", onKeydown, true);
        }
    }

    trigger?.addEventListener("click", onTriggerClick);

    panel.style.display = "none";
    trigger?.setAttribute("aria-expanded", "false");

    return {
        get isOpen() {
            return open;
        },
        open: () => setOpen(true),
        enter: () => keys?.enter(),
        close: () => setOpen(false),
        toggle: () => setOpen(!open),
        destroy() {
            openMenus.delete(forceClose);
            keys?.listen(false);
            if (keys) keyboards.delete(keys.holds);
            trigger?.removeEventListener("click", onTriggerClick);
            listen(false);
        },
    };
}
