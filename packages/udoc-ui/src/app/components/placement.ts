/**
 * Where a menu opens from the button it hangs from — one rule for every menu that
 * floats over the page, so that each stands to its button as the others do — and where
 * a button has its tooltip.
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

/** The room in the app at `app`, within its margins. */
const roomIn = (app: Box): Box => ({
    left: app.left + MARGIN,
    top: app.top + MARGIN,
    right: app.right - MARGIN,
    bottom: app.bottom - MARGIN,
});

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

/**
 * Where a button at `at` has its tooltip, of `size`, inside `within`: where a menu would
 * hang, or beside it `inColumn`, so as not to cover the next one under it.
 */
export function tooltipPlace(
    at: Box,
    size: { readonly width: number; readonly height: number },
    within: Box,
    inColumn: boolean,
): { left: number; top: number } {
    if (!inColumn) return menuPlace(at, size, within);
    const after = at.right + GAP;
    const left = after + size.width <= within.right ? after : at.left - GAP - size.width;
    const top = (at.top + at.bottom - size.height) / 2;
    return { left, top: Math.max(within.top, Math.min(top, within.bottom - size.height)) };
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
    const place = menuPlace(trigger.getBoundingClientRect(), { width, height }, { ...roomIn(app), top: top + MARGIN });
    if (height > place.room) {
        Object.assign(menu.style, { maxHeight: `${place.room}px`, overflowY: "auto", boxSizing: "border-box" });
    }
    menu.scrollTop = scrollTop;
    return place;
}

/** Whether `button` is over or under the one beside it in the page, as the tabs of the side
 *  panel are. */
function isInColumn(button: HTMLElement): boolean {
    const at = button.getBoundingClientRect();
    return [button.previousElementSibling, button.nextElementSibling].some((other) => {
        const box = other?.getBoundingClientRect();
        return box !== undefined && box.height > 0 && box.left === at.left && box.top !== at.top;
    });
}

/** Put `tooltip` where `button` has it, in `root`, the app both are in. */
export function placeTooltip(tooltip: HTMLElement, button: HTMLElement, root: HTMLElement): void {
    // Measured in the corner, where no edge makes it wrap.
    Object.assign(tooltip.style, { left: "0px", top: "0px" });
    const corner = tooltip.getBoundingClientRect();
    const place = tooltipPlace(
        button.getBoundingClientRect(),
        corner,
        roomIn(root.getBoundingClientRect()),
        isInColumn(button),
    );
    Object.assign(tooltip.style, { left: `${place.left - corner.left}px`, top: `${place.top - corner.top}px` });
}
