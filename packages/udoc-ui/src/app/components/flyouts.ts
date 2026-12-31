/**
 * The fly-outs beside a panel's rows, one open at a time — behind every menu row
 * with a caret: a {@link buildMenuInto} submenu or panel row, and the color
 * panel's Weight, Dashes, Start, End and Opacity.
 *
 * Behavior and placement only: the caller builds the row and what the fly-out
 * holds.
 */

/** How one fly-out opens and closes. */
export interface FlyoutOptions {
    /** Fill it, on each open. */
    fill?: () => void;
    /** Keep it open until another row is pointed at, rather than until the
     *  pointer leaves it: a color being mixed in it outlasts one that strays. */
    stays?: boolean;
}

/** A panel's fly-outs, as {@link createFlyouts} makes them. */
export interface Flyouts {
    /** Hang `sub`, a `.udoc-submenu`, beside `row`. Returns the element holding
     *  both, to add to the panel. */
    add(row: HTMLButtonElement, sub: HTMLElement, options?: FlyoutOptions): HTMLElement;
    /** Close the one open, if any. */
    close(): void;
}

/** The fly-outs of `panel`'s rows. Call on each build of its contents. */
export function createFlyouts(panel: HTMLElement): Flyouts {
    // The one open: opening another, or hovering a plain row, collapses it.
    let openSub: { panel: HTMLElement; row: HTMLButtonElement } | null = null;
    const closeSub = (): void => {
        if (!openSub) return;
        // The keyboard goes back to the row, where it is in what closes.
        if (openSub.panel.contains(document.activeElement)) openSub.row.focus({ preventScroll: true });
        openSub.panel.classList.remove("udoc-submenu--open", "udoc-submenu--left");
        for (const placed of ["position", "top", "left", "right", "max-height", "overflow-y"]) {
            openSub.panel.style.removeProperty(placed);
        }
        openSub.row.setAttribute("aria-expanded", "false");
        openSub = null;
    };
    // A panel that scrolls slides its rows out from under the fly-out of one.
    panel.onscroll = closeSub;

    const add = (row: HTMLButtonElement, sub: HTMLElement, { fill, stays }: FlyoutOptions = {}): HTMLElement => {
        const wrap = document.createElement("div");
        wrap.className = "udoc-toolbar__submenu-wrap";
        const open = (): void => {
            // One left open and come back to is as it was.
            if (row.disabled || openSub?.panel === sub) return;
            closeSub();
            fill?.();
            sub.classList.add("udoc-submenu--open");
            row.setAttribute("aria-expanded", "true");
            openSub = { panel: sub, row };
            place(panel, sub);
        };
        // Hover opens; moving onto the fly-out stays inside the wrap (the
        // panel is its DOM child) so it doesn't close prematurely. Click
        // toggles for touch / keyboard: a finger arriving isn't a hover, or
        // the tap that opened it would close it. A mouse's click, on a row it
        // opened by pointing at it, leaves it open.
        let hovered = false;
        const hover = (over: boolean, run: () => void) => (e: PointerEvent) => {
            if (e.pointerType !== "mouse") return;
            hovered = over;
            run();
        };
        wrap.addEventListener("pointerenter", hover(true, open));
        wrap.addEventListener(
            "pointerleave",
            hover(false, () => stays || closeSub()),
        );
        row.addEventListener("click", (e) => {
            e.stopPropagation();
            // A key's click counts no presses.
            const byMouse = hovered && e.detail > 0;
            if (openSub?.panel === sub && !byMouse) closeSub();
            else open();
        });
        wrap.append(row, sub);
        return wrap;
    };
    return { add, close: closeSub };
}

/** Place `sub`, just opened beside a row of `panel`, inside the app's bounds. */
function place(panel: HTMLElement, sub: HTMLElement): void {
    // Flip the fly-out left if opening right would overflow the
    // root's bounds (mirrors alignMenuToBounds for the top panel).
    const root = sub.closest(".udoc-ui-root");
    if (!root) return;
    const bounds = root.getBoundingClientRect();
    // A fly-out of a panel that scrolls would be cut off at its edge,
    // so it is fixed over the page where it would have hung.
    const hung = panel.style.overflowY === "auto" ? sub.getBoundingClientRect() : null;
    if (hung) {
        sub.style.position = "fixed";
        sub.style.left = "0px";
        sub.style.top = "0px";
        // From the viewport's corner, or that of a host's element
        // that holds what is fixed in it, as a transformed one does.
        const corner = sub.getBoundingClientRect();
        sub.style.left = `${hung.left - corner.left}px`;
        sub.style.top = `${hung.top - corner.top}px`;
    }
    // The toolbar draws over every other slot's menus, so one
    // hanging from another slot rises no higher than its foot.
    const toolbar = root.querySelector(".udoc-toolbar-slot");
    const top = toolbar && !toolbar.contains(sub) ? toolbar.getBoundingClientRect().bottom : bounds.top;
    // One taller than the room left scrolls: a schedule's custom
    // fields can run to hundreds.
    const room = bounds.bottom - top - 16;
    const { height } = sub.getBoundingClientRect();
    if (height > room) {
        // The cap is on its rows, inside its padding and border.
        const frame = height - Number.parseFloat(getComputedStyle(sub).height);
        sub.style.maxHeight = `${room - frame}px`;
        sub.style.overflowY = "auto";
    }
    const box = sub.getBoundingClientRect();
    const past = box.right - (bounds.right - 8);
    if (past > 0 && hung) {
        // On the panel's other side, or with no room there either,
        // over it by as much as it needs.
        const across = panel.getBoundingClientRect().left - box.width;
        const left = across >= bounds.left + 8 ? across : box.left - past;
        sub.style.left = `${Number.parseFloat(sub.style.left) + left - box.left}px`;
    } else if (past > 0) {
        sub.classList.add("udoc-submenu--left");
        // With no room on that side either — a phone — it lies over
        // the menu, from the side that covers less of it.
        const short = bounds.left + 8 - sub.getBoundingClientRect().left;
        if (short > past) {
            sub.classList.remove("udoc-submenu--left");
            sub.style.left = `calc(100% - ${past}px)`;
        } else if (short > 0) {
            sub.style.right = `calc(100% - ${short}px)`;
        }
    }
    // And up, by as much as it runs past the root's foot — a menu
    // opened near the bottom, as the sheet tabs' is — no higher
    // than that top.
    const below = box.bottom - (bounds.bottom - 8);
    if (below > 0) {
        const up = Math.min(below, box.top - (top + 8));
        sub.style.top = `${Number.parseFloat(getComputedStyle(sub).top) - Math.max(0, up)}px`;
    }
}
