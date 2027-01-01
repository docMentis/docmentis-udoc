/**
 * A select: a field showing the one picked of its options, opening a list of them —
 * the toolbar's dropdown and menu, in place of the browser's own control, whose look,
 * and where it opens, are the system's.
 *
 * The field keeps the focus while the list is open, and has the keys of a browser's:
 * the arrows, Home, End and Page Up and Down go through the options, letters go to the
 * one they start, Enter, Space or Tab picks it, and Escape closes the list.
 */
import { createTyping, typedOption } from "../../framework/index.js";
import { uniqueId } from "../unique-id.js";
import { createDropdownButton, createMenuItem } from "./controls.js";

/** One of a select's options. */
export interface SelectOption<T> {
    readonly value: T;
    readonly label: string;
}

export interface Select<T> {
    readonly el: HTMLElement;
    /** What it is called. */
    readonly label: string;
    /** The field, which the focus is on. */
    readonly trigger: HTMLButtonElement;
    /** What is picked: undefined for none, as where several differ. Set by its owner,
     *  it is told to nobody. */
    value: T | undefined;
    disabled: boolean;
    /** Offer `options` in place of those it has. */
    offer(options: readonly SelectOption<T>[]): void;
    destroy(): void;
}

/** How many options Page Up and Down pass. */
const PAGE = 10;

/**
 * A select called `label` offering `options`, giving the one picked to `onPick` where
 * it is another than it had. It shows `blank` while none is.
 */
export function createSelect<T>(
    label: string,
    options: readonly SelectOption<T>[] = [],
    onPick?: (value: T) => void,
    blank = "",
): Select<T> {
    let offered = options;
    let said = JSON.stringify(options);
    let picked: T | undefined;
    /** The option the keys are on, while the list is open. */
    let active = -1;
    const typing = createTyping();

    const dd = createDropdownButton(
        { text: "", label, field: true },
        {
            menuLabel: label,
            menuRole: "listbox",
            wrapperClass: "udoc-select",
            floats: true,
            ownKeys: true,
            onOpen: list,
            onClose: () => trigger.removeAttribute("aria-activedescendant"),
        },
    );
    const { el, trigger, menu, controller } = dd;
    const shown = trigger.querySelector<HTMLElement>(".udoc-btn__label")!;
    menu.id = uniqueId("select");
    trigger.setAttribute("role", "combobox");
    trigger.setAttribute("aria-controls", menu.id);

    const indexOf = (value: T | undefined): number => {
        if (value === undefined) return -1;
        const key = JSON.stringify(value);
        return offered.findIndex((option) => option.value === value || JSON.stringify(option.value) === key);
    };
    function draw(): void {
        const text = offered[indexOf(picked)]?.label ?? blank;
        shown.textContent = text;
        trigger.title = text || label;
    }

    /** Fill the list, and go to the one picked. */
    function list(): void {
        const at = indexOf(picked);
        // Placed over the page, it has no width of the field's to go by.
        menu.style.minWidth = `${trigger.offsetWidth}px`;
        menu.replaceChildren(
            ...offered.map((option, index) => {
                const item = createMenuItem({ text: option.label, role: "option" });
                item.id = `${menu.id}-${index}`;
                item.tabIndex = -1;
                item.classList.toggle("udoc-menu__item--selected", index === at);
                item.setAttribute("aria-selected", String(index === at));
                // The field keeps the focus.
                item.addEventListener("mousedown", (e) => e.preventDefault());
                item.addEventListener("pointermove", () => goTo(index, false));
                item.addEventListener("click", () => pick(index));
                return item;
            }),
        );
        active = -1;
        // Placed first, which is what gives it a height to scroll in.
        requestAnimationFrame(() => controller.isOpen && show(active));
        goTo(Math.max(0, at), false);
        // Safari's press of a button leaves the focus where it was.
        trigger.focus({ preventScroll: true });
    }

    /** Scroll the option at `index` into the list, and nothing the list is in. */
    function show(index: number): void {
        const item = menu.children[index] as HTMLElement | undefined;
        if (!item) return;
        const { offsetTop, offsetHeight } = item;
        if (offsetTop < menu.scrollTop) menu.scrollTop = offsetTop;
        const past = offsetTop + offsetHeight - menu.clientHeight;
        if (past > menu.scrollTop) menu.scrollTop = past;
    }

    /** Go to the option at `index`. By a key, it has the focus ring: what is picked has a
     *  border, and the tint the pointer gives would be lost beside that. */
    function goTo(index: number, byKey = true): void {
        const item = menu.children[index];
        if (!item) return;
        if (index !== active) {
            menu.children[active]?.classList.remove("udoc-menu__item--active", "udoc-menu__item--focus-ring");
            active = index;
            item.classList.add("udoc-menu__item--active");
            trigger.setAttribute("aria-activedescendant", item.id);
        }
        item.classList.toggle("udoc-menu__item--focus-ring", byKey);
        if (byKey) show(index);
    }

    function pick(index: number): void {
        controller.close();
        const option = offered[index];
        if (!option || index === indexOf(picked)) return;
        picked = option.value;
        draw();
        onPick?.(option.value);
    }

    trigger.addEventListener("keydown", (e) => {
        if (e.ctrlKey || e.metaKey) return;
        const wasOpen = controller.isOpen;
        const last = offered.length - 1;
        const to = {
            ArrowDown: active + 1,
            ArrowUp: active - 1,
            PageDown: active + PAGE,
            PageUp: active - PAGE,
            Home: 0,
            End: last,
        }[e.key];
        const typed = typing(e);
        if (e.key === "Tab") {
            if (wasOpen) pick(active);
            return;
        }
        if (to === undefined && typed === null && e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        e.stopPropagation();
        if (!wasOpen) {
            controller.open();
            goTo(active);
        }
        if (typed !== null) {
            const labels = offered.map((option) => option.label);
            // The first is one to go to, where the list opens on it for want of one picked.
            goTo(typedOption(labels, typed, wasOpen || picked !== undefined ? active : -1));
        } else if (to === undefined) {
            if (wasOpen) pick(active);
        } else if (wasOpen) {
            goTo(Math.min(last, Math.max(0, to)));
        }
    });
    // Firefox presses the button as Space comes up, whatever its going down did.
    trigger.addEventListener("keyup", (e) => {
        if (e.key === " ") e.preventDefault();
    });

    draw();
    return {
        el,
        label,
        trigger,
        get value() {
            return picked;
        },
        set value(next) {
            if (JSON.stringify(next) === JSON.stringify(picked)) return;
            picked = next;
            draw();
            if (controller.isOpen) list();
        },
        get disabled() {
            return trigger.disabled;
        },
        set disabled(next) {
            trigger.disabled = next;
            if (next) controller.close();
        },
        offer(next) {
            const says = JSON.stringify(next);
            if (says === said) return;
            said = says;
            offered = next;
            draw();
            if (controller.isOpen) list();
        },
        destroy: dd.destroy,
    };
}
