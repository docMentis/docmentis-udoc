// The ring that shows that the document has the focus.
//
// The browser's own :focus-visible can't say when: it always matches a text field, as the
// document's hidden one is, and so the canvas's host when that takes the focus from it.

const RING_CLASS = "udoc-ui__canvas-host--focus-ring";

export interface DocumentFocusRing {
    /** Whether the caret shows the focus, in place of the ring: a key typed at it or moved it.
     *  It no longer does once the focus comes to the document again. */
    setCaretShowsFocus(shows: boolean): void;
    destroy(): void;
}

/**
 * Ring the document while it has the focus, if the user's last input before the focus came was
 * a key and not a press. The document is the canvas's `host` and the hidden `field` in it: the
 * focus going from one to the other changes nothing. A press takes the ring away.
 */
export function createDocumentFocusRing(host: HTMLElement, field: HTMLElement): DocumentFocusRing {
    /** The user's last input since the window last lost the focus, if any. */
    let lastInput: "key" | "press" | null = null;
    let hasFocus = false;
    let cameByKey = false;
    let caretShowsFocus = false;
    /** The focus came to the document with no input seen here. */
    let cameUnseen = false;

    const sync = (): void => {
        host.classList.toggle(RING_CLASS, hasFocus && cameByKey && !caretShowsFocus);
    };

    const onKeyDown = (): void => {
        lastInput = "key";
        cameUnseen = false;
    };
    const onKeyUp = (ev: KeyboardEvent): void => {
        // A Tab that comes in from the browser's own controls, or from the page around this
        // frame, is pressed there and only let go here.
        if (ev.key !== "Tab" || ev.ctrlKey || ev.altKey || ev.metaKey || !cameUnseen) return;
        cameUnseen = false;
        cameByKey = true;
        sync();
    };
    const onPress = (): void => {
        lastInput = "press";
        cameUnseen = false;
        cameByKey = false;
        sync();
    };
    const onWindowBlur = (): void => {
        lastInput = null;
        cameUnseen = false;
    };
    const onFocusIn = (ev: FocusEvent): void => {
        const had = hasFocus;
        hasFocus = ev.target === host || ev.target === field;
        // A window that lost the focus gives it back to the element that had it.
        if (hasFocus && !had) {
            cameByKey = lastInput === "key";
            cameUnseen = lastInput === null;
            caretShowsFocus = false;
        }
        sync();
    };
    const onFocusOut = (ev: FocusEvent): void => {
        // To nothing in the page. Where the whole window loses it, the element stays active.
        if (ev.relatedTarget !== null || document.activeElement === ev.target) return;
        hasFocus = false;
        sync();
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("blur", onWindowBlur);
    window.addEventListener("focusin", onFocusIn, true);
    window.addEventListener("focusout", onFocusOut, true);

    return {
        setCaretShowsFocus: (shows) => {
            caretShowsFocus = shows;
            sync();
        },
        destroy: () => {
            window.removeEventListener("keydown", onKeyDown, true);
            window.removeEventListener("keyup", onKeyUp, true);
            window.removeEventListener("pointerdown", onPress, true);
            window.removeEventListener("blur", onWindowBlur);
            window.removeEventListener("focusin", onFocusIn, true);
            window.removeEventListener("focusout", onFocusOut, true);
        },
    };
}
