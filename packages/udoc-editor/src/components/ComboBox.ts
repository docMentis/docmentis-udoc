// A combobox — a typeable value field paired with a dropdown list: the Text
// tab's font and size fields.
import {
    alignMenuToBounds,
    createMenuController,
    ICON_CHEVRON_DOWN,
    optionStep,
    setActiveOption,
    uniqueId,
} from "@docmentis/udoc-ui/internal";
import type { MenuController } from "@docmentis/udoc-ui/internal";

/** The options in the list under a field, which the field's keys go through. */
export interface OptionList {
    /** What each is, as it would be typed, in order. */
    readonly values: readonly string[];
    /** The option at `index`, in the page until another is asked for, or none. */
    option(index: number): HTMLElement | undefined;
    /** Scroll the option at `index` into view. */
    scrollTo(index: number): void;
}

/**
 * The keys of `field`, a text field over `list`, its listbox: the field keeps the focus, and
 * Up, Down, Page Up and Page Down go through the options. Left, Right, Home and End stay with
 * the text, and typing lets go of the option the keys are on.
 */
export function createOptionKeys(field: HTMLInputElement, list: HTMLElement) {
    let options: OptionList = { values: [], option: () => undefined, scrollTo: () => {} };
    // The option the keys are on, by its value and its element.
    let active: string | null = null;
    let option: HTMLElement | null = null;

    const listId = uniqueId("options");
    list.id = listId;
    field.setAttribute("role", "combobox");
    field.setAttribute("aria-controls", listId);

    function goTo(index: number): void {
        const next = options.option(index) ?? null;
        if (next) next.id = `${listId}-${index}`;
        setActiveOption(field, option, next, true);
        option = next;
        active = next && options.values[index]!;
    }

    return {
        /** The option the keys are on, null for none. */
        get option(): HTMLElement | null {
            return option;
        },
        /** Go through `next` from now on, staying on the option the keys are on where that
         *  is still there. It is scrolled to unless `keepScroll`, as the list may have been
         *  scrolled away from it. */
        offer(next: OptionList, keepScroll = false): void {
            options = next;
            const index = active === null ? -1 : next.values.indexOf(active);
            goTo(index);
            if (index >= 0 && !keepScroll) next.scrollTo(index);
        },
        /** Go to the option the field holds, if it is one. */
        enter(): void {
            const index = options.values.indexOf(field.value);
            goTo(index);
            if (index >= 0) options.scrollTo(index);
        },
        /** Let go of the option the keys are on. */
        release: (): void => goTo(-1),
        /** Take the key `e`, saying whether it was for the options. */
        press(e: KeyboardEvent): boolean {
            if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false;
            const { values } = options;
            const to = optionStep(values.length, values.indexOf(active ?? field.value), e.key);
            if (to === null || e.key === "Home" || e.key === "End") return false;
            goTo(to);
            options.scrollTo(to);
            return true;
        },
    };
}

/** A combobox's field content — a typeable value paired with a dropdown list. */
export interface ComboBoxContent {
    /** Accessible name + tooltip for the field and its list toggle. */
    label: string;
    /** Extra class names appended to the field wrapper (e.g. a width class). */
    className?: string;
    /** The input's `inputmode` hint — e.g. `"decimal"` for a numeric field. */
    inputMode?: "text" | "numeric" | "decimal";
    /** Typing in the field narrows its open list. */
    filters?: boolean;
}

/** What a combobox asks of its owner. */
export interface ComboBoxCallbacks {
    /** Fill the menu as it opens, and {@link ComboBox.offer} its options. */
    onOpen(): void;
    onClose?(): void;
    /** Take `value`, typed in the field or picked from the list. */
    commit(value: string): void;
    /** What the field shows while nobody types in it. */
    shown(): string;
    /** Give the focus back to the document. */
    toDocument(): void;
}

export interface ComboBox {
    /** The positioned field wrapper — the input, caret, and menu live inside it. */
    readonly el: HTMLElement;
    /** The typeable value field — the combobox's keyboard entry point. */
    readonly input: HTMLInputElement;
    /** The floating `.udoc-menu` listbox to fill with options. */
    readonly menu: HTMLElement;
    readonly controller: MenuController;
    /** The options the menu is filled with now. The one the keys are on is scrolled to
     *  unless `keepScroll`. */
    offer(options: OptionList, keepScroll?: boolean): void;
    /** Take `value`, picked from the list, and go back to the document. */
    pick(value: string): void;
    /** Show {@link ComboBoxCallbacks.shown} in the field, unless someone types in it. */
    mirror(): void;
    destroy(): void;
}

/**
 * A combobox: a bordered field pairing a typeable {@link HTMLInputElement} with a
 * caret that opens a `.udoc-menu` listbox — the editable analogue of
 * {@link createDropdownButton}. Both picking a value from the list and typing one
 * that isn't in it are first-class. The outline is the shared field signal (see
 * `.udoc-btn--field`).
 *
 * The field keeps the focus while the list is open. Down or Up opens the list and goes
 * through it, Enter takes the option the keys are on, else what was typed, and Escape
 * closes the list, then abandons what was typed. Either way out of the field is to the
 * document, as in Office, and the field shows the selection's value again.
 */
export function createComboBox(content: ComboBoxContent, callbacks: ComboBoxCallbacks): ComboBox {
    const el = document.createElement("div");
    el.className = content.className ? `udoc-combobox ${content.className}` : "udoc-combobox";

    const input = document.createElement("input");
    input.className = "udoc-combobox__input";
    input.type = "text";
    input.title = content.label;
    input.setAttribute("aria-label", content.label);
    input.setAttribute("aria-autocomplete", content.filters ? "list" : "none");
    input.setAttribute("aria-expanded", "false");
    // No native autofill dropdown — it would fight our own listbox panel.
    input.setAttribute("autocomplete", "off");
    if (content.inputMode) input.inputMode = content.inputMode;

    const caret = document.createElement("button");
    caret.type = "button";
    caret.className = "udoc-combobox__caret";
    caret.innerHTML = ICON_CHEVRON_DOWN;
    // The input carries the field's keyboard focus; the caret is click-only so it
    // doesn't add a second tab stop for one control.
    caret.tabIndex = -1;
    caret.title = content.label;
    caret.setAttribute("aria-label", content.label);
    caret.setAttribute("aria-haspopup", "listbox");

    const menu = document.createElement("div");
    menu.className = "udoc-menu";
    menu.setAttribute("role", "listbox");
    menu.setAttribute("aria-label", content.label);

    el.append(input, caret, menu);
    const keys = createOptionKeys(input, menu);
    // Fill the list, then flip its anchor if it would overflow, which needs the built
    // panel's real width — mirrors createDropdownButton. `isInside` spans the whole
    // wrapper so clicking the input doesn't dismiss an open list.
    const controller = createMenuController(caret, menu, {
        isInside: (t) => el.contains(t),
        ownKeys: true,
        onOpen: () => {
            input.setAttribute("aria-expanded", "true");
            callbacks.onOpen();
            alignMenuToBounds(caret, menu);
        },
        onClose: () => {
            input.setAttribute("aria-expanded", "false");
            keys.release();
            callbacks.onClose?.();
        },
    });

    const mirror = (): void => {
        if (input !== document.activeElement) input.value = callbacks.shown();
    };
    /** Leave the field for the document, and take `value`, if any. */
    function leave(value?: string): void {
        controller.close();
        // The document takes the keyboard from no field. Left first: a wait for a font
        // gives the keyboard back to what had it. Not where a finger picked, and the
        // field never had it.
        if (input === document.activeElement) {
            input.blur();
            callbacks.toDocument();
        }
        if (value !== undefined) callbacks.commit(value);
    }

    input.addEventListener("keydown", (e) => {
        if (e.isComposing) return;
        if (e.key === "Enter") {
            e.preventDefault();
            if (keys.option) keys.option.click();
            else leave(input.value);
        } else if (e.key === "Escape") {
            // The list took one that closes it.
            leave();
        } else if (e.key === "Tab") {
            // Before the browser finds the next stop, which could be the list's scrollbar.
            controller.close();
        } else if (!controller.isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            controller.open();
            keys.enter();
        } else if (controller.isOpen && keys.press(e)) {
            e.preventDefault();
        }
    });
    input.addEventListener("input", keys.release);
    input.addEventListener("focus", () => input.select());
    input.addEventListener("blur", () => {
        mirror();
        // Not with the window, which gives the focus back.
        if (input !== document.activeElement) controller.close();
    });
    // A press in the list leaves the focus in the field, and one on the caret puts it
    // there, but for a finger: that would bring up the keyboard on the screen.
    for (const part of [caret, menu]) part.addEventListener("mousedown", (e) => e.preventDefault());
    let touched = false;
    caret.addEventListener("pointerdown", (e) => (touched = e.pointerType === "touch"));
    caret.addEventListener("click", () => {
        if (!touched) input.focus({ preventScroll: true });
    });

    mirror();
    return {
        el,
        input,
        menu,
        controller,
        offer: keys.offer,
        pick: leave,
        mirror,
        destroy: () => controller.destroy(),
    };
}
