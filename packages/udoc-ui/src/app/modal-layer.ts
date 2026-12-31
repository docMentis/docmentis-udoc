/**
 * The layer a dialog shows on, over the rest of the UI: what holds the keyboard for every
 * dialog here. See `docs/design/ui-controls.md`.
 */

import { focusAfterMenus, on } from "../framework/index.js";
import { nothingFocused, trapFocus } from "./a11y.js";

interface Layer {
    readonly el: HTMLElement;
    /** What had the focus before, which gets it back. */
    before: HTMLElement | null;
}

/** The layers showing, the one on top last. */
const layers: Layer[] = [];

/** Shut off everything on `root` but the layer on top, or nothing where none shows. */
function shutOff(root: HTMLElement | null): void {
    const top = layers.filter(({ el }) => el.parentElement === root).at(-1);
    for (const child of root?.children ?? []) {
        if (child instanceof HTMLElement) child.inert = top !== undefined && child !== top.el;
    }
}

export interface ModalLayerOptions {
    /** Close the dialog, for Escape. Without it nothing here closes the layer, so Tab may
     *  leave it for the page around the UI. */
    escape?(): void;
}

export interface ModalLayer {
    readonly shown: boolean;
    /** Show the layer and focus `first`, in it. Already shown, it only moves the focus. */
    show(first: HTMLElement): void;
    /** Hide the layer, and give the focus back to what had it. */
    hide(): void;
}

/**
 * Make `el`, a dialog on its backdrop mounted on the UI's root, a layer, hidden until shown.
 * While it shows:
 *
 * - all else on the root is inert, for the keyboard, the pointer and a screen reader;
 * - Tab goes round in it, where Escape closes it;
 * - its keys are its own. The shell, which holds it, hears none: Escape closes the dialog
 *   alone, and Delete on a button of it deletes nothing behind it.
 */
export function createModalLayer(el: HTMLElement, options: ModalLayerOptions = {}): ModalLayer {
    let layer: Layer | null = null;
    el.style.display = "none";
    // A press between its controls keeps the focus in it, and so its keys.
    el.tabIndex = -1;
    if (options.escape) trapFocus(el);
    const onKeydown = (e: KeyboardEvent): void => {
        e.stopPropagation();
        if (e.key !== "Escape" || e.isComposing || !options.escape) return;
        e.preventDefault();
        options.escape();
    };
    on(el, "keydown", onKeydown);
    // Escape closes it still where the control with the focus was disabled or taken away.
    const onStrayKey = (e: KeyboardEvent): void => {
        if (nothingFocused() && layers.at(-1) === layer) onKeydown(e);
    };

    return {
        get shown() {
            return layer !== null;
        },
        show(first) {
            el.style.display = "";
            if (layer) return first.focus();
            layer = { el, before: focusAfterMenus() };
            layers.push(layer);
            document.addEventListener("keydown", onStrayKey);
            // Shut off after the focus has left: going inert takes it to nothing.
            el.inert = false;
            first.focus();
            shutOff(el.parentElement);
        },
        hide() {
            if (!layer) return;
            const { before } = layer;
            layers.splice(layers.indexOf(layer), 1);
            layer = null;
            document.removeEventListener("keydown", onStrayKey);
            // One opened from this one, and still open, gives it back in its place.
            for (const above of layers) if (el.contains(above.before)) above.before = before;
            // Before the focus moves, as nothing inert takes it.
            shutOff(el.parentElement);
            const unplaced = (): boolean => nothingFocused() || el.contains(document.activeElement);
            if (unplaced()) before?.focus({ preventScroll: true });
            // Gone since, or never there: the UI itself, whose keys are heard only from in it.
            if (unplaced()) el.parentElement?.focus({ preventScroll: true });
            el.style.display = "none";
        },
    };
}
