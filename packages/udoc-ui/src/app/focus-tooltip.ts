// The tooltip of the button with the focus.
//
// A browser shows an element's `title` to a pointer that rests on it, and mostly to nobody who
// works with the keyboard: a button with only an icon then never says what it does, or its
// shortcut.

import type { placeTooltip } from "./components/placement.js";

/** How long the focus rests on a button before its tooltip shows, ms, so that none flashes by
 *  on the way to another. */
const REST_MS = 300;

/** How often we look whether the button of the tooltip showing is still where it was, ms: the
 *  document moves the buttons on a page with no event, and may take them away. */
const WATCH_MS = 100;

/** What the tooltip of `button` says: its `title`, or null where its own words have that. */
function tooltipText(button: HTMLElement): string | null {
    return button.textContent!.includes(button.title) ? null : button.title;
}

export interface FocusTooltip {
    destroy(): void;
}

/**
 * Show the tooltip of a button in `root` that the focus rests on, where the focus ring shows.
 * Any key or press takes it away. `place` is `placeTooltip`: handed in, as a test of this
 * module can't import it.
 */
export function createFocusTooltip(root: HTMLElement, place: typeof placeTooltip): FocusTooltip {
    const tooltip = root.ownerDocument.createElement("div");
    tooltip.className = "udoc-tooltip";
    // A screen reader reads the button's own name and shortcut.
    tooltip.setAttribute("aria-hidden", "true");
    let rest: ReturnType<typeof setTimeout> | undefined;
    let watch: ReturnType<typeof setInterval> | undefined;

    function hide(): void {
        clearTimeout(rest);
        clearInterval(watch);
        tooltip.remove();
    }

    function show(button: HTMLElement): void {
        const text = tooltipText(button);
        if (text === null || !button.matches(":focus-visible")) return;
        tooltip.textContent = text;
        root.append(tooltip);
        place(tooltip, button, root);
        const { left, top } = button.getBoundingClientRect();
        watch = setInterval(() => {
            const now = button.getBoundingClientRect();
            if (now.left !== left || now.top !== top || !button.matches(":focus-visible")) hide();
        }, WATCH_MS);
    }

    const onFocusIn = (e: Event): void => {
        hide();
        const target = e.target as HTMLElement;
        if (target.matches("button:focus-visible")) rest = setTimeout(() => show(target), REST_MS);
    };

    const hiding = ["focusout", "keydown", "pointerdown"];
    // Not `true`: Node 22 and 24, which the tests run on, then never remove it.
    const capture = { capture: true };
    root.addEventListener("focusin", onFocusIn, capture);
    for (const type of hiding) root.addEventListener(type, hide, capture);
    return {
        destroy() {
            root.removeEventListener("focusin", onFocusIn, capture);
            for (const type of hiding) root.removeEventListener(type, hide, capture);
            hide();
        },
    };
}
