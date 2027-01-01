import type { TextCaretMove } from "../../geometry.js";
import { caretKeyMove } from "../caret-keys.js";
import { menuHasKeyboard } from "../../framework/index.js";
import type { I18n } from "../i18n/index.js";
import { MAC } from "./controls.js";

/** The edits and moves the hidden field routes out — insert/delete travel the
 *  shell's edit path (relayout + sync broadcast), the caret move is presence
 *  and goes straight to the worker. */
export interface HiddenTextInputHooks {
    insertText: (text: string) => void;
    deleteText: (forward: boolean) => void;
    moveCaret: (movement: TextCaretMove, extend: boolean) => void;
    /** A key the field's owner takes before the field does — a workbook's
     *  arrows, Enter, Tab, Escape, F2 — answering whether it took it. */
    key?: (ev: KeyboardEvent) => boolean;
    /** Text typed with no caret live where typing begins one (see
     *  `setTypingBegins`) — a character typed on a selected cell, which starts
     *  an entry in it. */
    beginTyping?: (text: string) => void;
    /** The field took the keyboard, or lost it — to a control outside the
     *  canvas, or with the window — so the caret shows only while typing lands
     *  here, as a native text field's does. */
    keyboard?: (held: boolean) => void;
}

/**
 * The hidden field that is the UI's **keyboard and clipboard sink** — the
 * classic text-editing pattern: a real, focusable `<textarea>` gives the browser (and
 * the IME) an editable element to talk to, while the document renders its own
 * text and caret. It holds keyboard focus for the whole of edit mode (see
 * [`setFocused`]), so the browser fires native `copy`/`cut`/`paste` events on it
 * — the cross-browser way to put custom clipboard formats on, and read them off,
 * the system clipboard. Whoever wires those events lives outside this field (the
 * shell, via the canvas).
 *
 * Three modes, tracked separately:
 * - **focused** ([`setFocused`]) — the field owns the keyboard. On for all of
 *   edit mode, and in view mode while the selection is copyable, so clipboard
 *   events land here whether or not a caret is live.
 * - **editing text** ([`setEditingText`]) — a text caret is live. Only then does
 *   the field consume keystrokes (caret moves, edits, IME); otherwise it's a
 *   pure sink and lets every key bubble to the document shortcuts (object
 *   delete, arrows, escape).
 * - **typing begins** ([`setTypingBegins`]) — with no caret live, typed text
 *   begins one instead of being dropped: a workbook's selected cell, which a
 *   typed character starts an entry in.
 *
 * The field is editable only while typing goes somewhere — a caret is live, or
 * typing begins one — and read-only otherwise. A read-only field still takes the
 * keys and the clipboard events, but the system sees no text input there: no
 * IME starts, and macOS shows no input-source indicator at wherever the field
 * was last parked.
 *
 * Positioned at the caret (see `SelectionLayer.caretViewportRect`) so the IME's
 * candidate window opens beside the text being composed. During a composition
 * nothing is sent — the IME owns the provisional text — and the whole
 * composition commits as one insert on `compositionend` (no inline preview yet).
 */
export function createHiddenTextInput(i18n: I18n, hooks: HiddenTextInputHooks) {
    const el = document.createElement("textarea");
    el.className = "udoc-ui__text-input";
    el.tabIndex = -1;
    // This is the focus target that captures keystrokes and IME composition,
    // so it must NOT be aria-hidden (a focused element can't be hidden from
    // assistive tech) nor inert (that would block the focus it needs). It's
    // kept invisible via CSS; for AT we expose it with a plain label instead.
    el.setAttribute("aria-label", i18n.t("textInput.label"));
    // In text and in a grid Tab is the document's own, so this is the way out.
    el.setAttribute("aria-description", i18n.t("textInput.leave"));
    el.autocapitalize = "off";
    el.autocomplete = "off";
    el.spellcheck = false;
    el.rows = 1;
    el.readOnly = true;

    let focused = false;
    let editingText = false;
    let typingBegins = false;
    let composing = false;

    /** Editable only while typing goes somewhere (see the modes above). */
    function syncEditable(): void {
        el.readOnly = !editingText && !typingBegins;
    }

    el.addEventListener("keydown", (ev) => {
        // The IME owns its keystrokes (229 = "Process") outright: their default
        // edits the composition, and none may reach the document shortcuts,
        // where a Backspace would delete the selection.
        if (composing || ev.isComposing) {
            ev.stopPropagation();
            return;
        }
        if (hooks.key?.(ev)) {
            ev.preventDefault();
            ev.stopPropagation();
            return;
        }
        // A caret move first: the word, paragraph and story moves take a
        // modifier (see `caret-keys`). No caret: a pure sink, which consumes
        // nothing — every key bubbles to the document-level object shortcuts
        // (Delete, arrows, Escape).
        const move = editingText ? caretKeyMove(ev, MAC) : null;
        if (move) {
            hooks.moveCaret(move, ev.shiftKey);
            ev.preventDefault();
            ev.stopPropagation();
            return;
        }
        if (ev.metaKey || ev.ctrlKey) return; // shortcuts (undo, zoom) + native clipboard events
        if (!editingText) return;
        if (ev.key === "Backspace" || ev.key === "Delete") {
            hooks.deleteText(ev.key === "Delete");
            ev.preventDefault();
            ev.stopPropagation();
        }
        // Everything else (printable keys, Enter as "\n") flows into the
        // textarea's value and drains through the input event below.
    });

    el.addEventListener("input", () => {
        // Provisional composition text stays in the field until it commits.
        if (composing) return;
        const value = el.value;
        el.value = "";
        // Only a live caret turns typed text into a document edit, or typing
        // that begins one; anything else is cleared and ignored.
        typed(value);
    });

    el.addEventListener("compositionstart", () => {
        composing = true;
    });
    el.addEventListener("compositionend", () => {
        // Commit the whole composition as one insert. Clearing the value
        // first keeps the trailing `input` some browsers fire a no-op.
        composing = false;
        const value = el.value;
        el.value = "";
        typed(value);
    });

    /** Route text typed or composed: an edit at a live caret, else the start of
     *  one where typing begins it. */
    function typed(value: string): void {
        if (!value) return;
        if (editingText) hooks.insertText(value);
        else if (typingBegins) hooks.beginTyping?.(value);
    }

    // Whether a pointer's press is moving the focus: that comes right after the press.
    let pressing = false;
    const onPress = (): void => {
        pressing = true;
        setTimeout(() => (pressing = false));
    };
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("mousedown", onPress, true);

    el.addEventListener("focus", () => hooks.keyboard?.(true));
    el.addEventListener("blur", (ev) => {
        // A press on chrome in the canvas (or on its focusable host, where the
        // canvas didn't keep the press from taking focus) blurs this field —
        // reclaim the keyboard while the canvas still wants it. Focus moving to
        // a real control (a toolbar field, a panel input, a ribbon button) is
        // respected, and so is any move no press made: Tab's, or a screen
        // reader's, which would never get out of the document.
        const target = ev.relatedTarget;
        const withinCanvas = target == null || (target instanceof Node && el.parentElement?.contains(target) === true);
        if (focused && pressing && withinCanvas) {
            // Lost only if the reclaim didn't take it back, so a press it hands
            // back doesn't blink the caret off. A window that lost focus keeps
            // this field its active element, and gives it back with a `focus`.
            requestAnimationFrame(() => {
                if (focused) reclaim();
                if (document.activeElement !== el || !document.hasFocus()) hooks.keyboard?.(false);
            });
        } else {
            hooks.keyboard?.(false);
        }
    });

    /** Whether this field may (re)take the keyboard: it holds it already, or
     *  nothing else editable does — never steal from a real text control, from
     *  a list a form field's items are picked from, from a select, from a list
     *  whose arrow keys pick its items, as the thumbnails' do, from a button or a slider of
     *  a form, which goes on with the keys, from an open menu, or from another frame: one in this
     *  page, or in a page that embeds this one, the page around it. A press on
     *  the document brings the keyboard into this frame, and that page may hand
     *  it over ({@link onWindowFocus}). */
    function mayTakeKeyboard(): boolean {
        // Focusing a field takes the keyboard out of whichever frame has it, so
        // this comes before the field being this document's active element,
        // which it stays while the keyboard is elsewhere.
        if (window.parent !== window && !document.hasFocus()) return false;
        const active = document.activeElement;
        if (active === el) return true;
        if (menuHasKeyboard()) return false;
        if (!(active instanceof HTMLElement)) return true;
        const editable =
            active.tagName === "INPUT" ||
            active.tagName === "TEXTAREA" ||
            active.tagName === "SELECT" ||
            active.tagName === "IFRAME" ||
            active.isContentEditable ||
            active.getAttribute("role") === "listbox" ||
            active.getAttribute("role") === "combobox" ||
            active.closest('[role="form"]') !== null;
        return !editable;
    }

    /** Focus the field if allowed — idempotent when it already has focus. Also
     *  the re-entry point a ribbon clipboard button uses before `execCommand`,
     *  so the synthetic copy/cut lands on this focused sink. */
    function reclaim(): void {
        if (mayTakeKeyboard()) el.focus({ preventScroll: true });
    }

    /** Whether a control has the keyboard: not this field, nor only what it is in — its
     *  host, or the UI, which has it after a dialog over a document still opening. */
    function controlHasKeyboard(): boolean {
        return document.activeElement?.contains(el) === false;
    }

    /** The keyboard came into this window. Where it was wanted while another
     *  frame had it, the field never became the one the window gives it to, so it
     *  takes it now, unless a control has it: a page that embeds this one hands
     *  it over by focusing the frame. */
    function onWindowFocus(): void {
        requestAnimationFrame(() => {
            if (focused && !controlHasKeyboard()) reclaim();
        });
    }
    window.addEventListener("focus", onWindowFocus);

    /**
     * Take or release the keyboard for the whole of edit mode. While focused,
     * every call re-asserts focus — each selection update passes through here,
     * so a canvas press that stole the keyboard (the host is focusable) hands it
     * back at once. A control that has it keeps it, until {@link reclaim}.
     * Releasing blurs, which leaves the keyboard with the host, and clears any
     * provisional text.
     *
     * The field is the document's stop for Tab while focused, and its host the
     * rest of the time (see `syncTextInput`): with both, Shift+Tab would go from
     * one to the other before it left.
     */
    function setFocused(next: boolean): void {
        el.tabIndex = next ? 0 : -1;
        if (next) {
            focused = true;
            if (!controlHasKeyboard()) reclaim();
        } else if (focused) {
            focused = false;
            editingText = false;
            composing = false;
            el.value = "";
            syncEditable();
            if (document.activeElement === el) el.parentElement?.focus({ preventScroll: true });
            el.blur();
        }
    }

    /** Whether the field has the keyboard right now: it is meant to, and holds
     *  focus in a document that has it. */
    function holdsKeyboard(): boolean {
        return focused && document.activeElement === el && document.hasFocus();
    }

    /** Whether a text caret is live — gates whether keystrokes edit text or just
     *  bubble. Independent of [`setFocused`]: the field stays focused as the
     *  clipboard sink even with no caret. */
    function setEditingText(next: boolean): void {
        // Leaving a caret drops what a composition left; a report that keeps
        // none leaves one typing begins alone.
        if (!next && editingText) {
            composing = false;
            el.value = "";
        }
        editingText = next;
        syncEditable();
    }

    /** Whether text typed with no caret live begins one — see the hooks'
     *  `beginTyping`. */
    function setTypingBegins(next: boolean): void {
        typingBegins = next;
        syncEditable();
    }

    /** Park the field at the caret's viewport spot (CSS px); `null` (caret
     *  off-screen) leaves it where it was — harmless, it is invisible. */
    function setPosition(rect: { x: number; y: number; height: number } | null): void {
        if (!rect) return;
        el.style.left = `${rect.x}px`;
        el.style.top = `${rect.y}px`;
        el.style.height = `${Math.max(1, rect.height)}px`;
    }

    function destroy(): void {
        focused = false;
        window.removeEventListener("focus", onWindowFocus);
        window.removeEventListener("pointerdown", onPress, true);
        window.removeEventListener("mousedown", onPress, true);
    }

    return { el, setFocused, setEditingText, setTypingBegins, focus: reclaim, holdsKeyboard, setPosition, destroy };
}
