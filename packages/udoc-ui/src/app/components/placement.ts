/**
 * Where a menu opens from the button it hangs from — one rule for every menu that
 * floats over the page, so that each stands to its button as the others do.
 */

/** A box's edges, in the viewport. */
export interface Box {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
}

/** A menu's top left corner, and the height there is for it. */
export interface MenuPlace {
    readonly left: number;
    readonly top: number;
    readonly room: number;
}

/** The gap between a button and its menu, `--udoc-menu-gap`. */
const GAP = 4;

/** The gap kept between a menu and the app's edges. */
const MARGIN = 8;

/**
 * Where a menu of `size` hangs from a button at `at`, inside `within`: under it, their
 * left edges in line, or their right edges where it would run past the right. It hangs
 * over the button instead where it doesn't fit under it and there is more room there,
 * and never covers it: one taller than its `room` scrolls.
 */
export function menuPlace(at: Box, size: { readonly width: number; readonly height: number }, within: Box): MenuPlace {
    const inLine = at.left + size.width <= within.right ? at.left : at.right - size.width;
    const left = Math.max(within.left, Math.min(inLine, within.right - size.width));
    const under = within.bottom - at.bottom - GAP;
    const over = at.top - GAP - within.top;
    if (size.height <= under || under >= over) return { left, top: at.bottom + GAP, room: Math.max(0, under) };
    return { left, top: at.top - GAP - Math.min(size.height, over), room: over };
}

/** Whether any of a button at `at` shows in what scrolls it, at `within`. */
export function isSeen(at: Box, within: Box): boolean {
    return at.bottom > within.top && at.top < within.bottom;
}

/** Where `menu`, shown, hangs from `trigger` in the app both are in, in the viewport,
 *  scrolling where it is taller than its room. Null where they are in none. */
export function hangFrom(trigger: HTMLElement, menu: HTMLElement): { left: number; top: number } | null {
    const root = trigger.closest(".udoc-ui-root");
    if (!root) return null;
    const app = root.getBoundingClientRect();
    // The toolbar draws over the menus of every slot under it.
    const toolbar = root.querySelector(".udoc-toolbar-slot");
    const top = toolbar && !toolbar.contains(trigger) ? toolbar.getBoundingClientRect().bottom : app.top;
    // Measured at its full height, and left scrolled as it was.
    const { scrollTop } = menu;
    Object.assign(menu.style, { maxHeight: "", overflowY: "", boxSizing: "" });
    const { width, height } = menu.getBoundingClientRect();
    const place = menuPlace(
        trigger.getBoundingClientRect(),
        { width, height },
        { left: app.left + MARGIN, top: top + MARGIN, right: app.right - MARGIN, bottom: app.bottom - MARGIN },
    );
    if (height > place.room) {
        Object.assign(menu.style, { maxHeight: `${place.room}px`, overflowY: "auto", boxSizing: "border-box" });
    }
    menu.scrollTop = scrollTop;
    return place;
}
