/**
 * The up and down buttons in a number's field, and the arrow keys that do as they do.
 *
 * A step goes to the next whole step, as an Office field's does: 1.2 seconds, by
 * quarters, goes up to 1.25 and down to 1. A button held goes on stepping. Each step is
 * an `input` event of the field, and letting go is its `change`, so that a press is one
 * edit however far it went, made as one typed is.
 */
import { ICON_CHEVRON_DOWN, ICON_CHEVRON_UP } from "../icons.js";
import { stepped } from "../stepping.js";
import type { Steps } from "../stepping.js";

/** How long a button is held before it goes on stepping, then how often it does, in
 *  milliseconds. */
const HOLD = 400;
const REPEAT = 60;

/** The number `text` says, 0 for a field left empty, as one of several that differ is,
 *  or null for text that says none. */
function numberIn(text: string): number | null {
    const number = Number(text.trim().replace(",", "."));
    return Number.isFinite(number) ? number : null;
}

/**
 * Step `input`'s number by `steps`, as they are at the time, returning the buttons to
 * put after it in its box. `onStep` hears each step as it is made, for a field whose
 * changes show as they go.
 */
export function createStepper(input: HTMLInputElement, steps: () => Steps, onStep?: () => void): HTMLElement {
    const el = document.createElement("span");
    el.className = "udoc-stepper";
    // The field says its number, and its arrow keys step it: the buttons are the
    // pointer's alone, as a browser's own are.
    el.setAttribute("aria-hidden", "true");
    // The focus isn't theirs to take.
    el.addEventListener("mousedown", (e) => e.preventDefault());

    // Whether it has been stepped since its last change.
    let changing = false;
    /** Step it, saying whether that changed it. */
    const step = (direction: 1 | -1): boolean => {
        const value = numberIn(input.value);
        if (value === null || input.disabled) return false;
        const next = String(stepped(value, direction, steps()));
        if (next === input.value) return false;
        input.value = next;
        input.removeAttribute("aria-invalid");
        changing = true;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        onStep?.();
        return true;
    };
    const settle = (): void => {
        if (!changing) return;
        changing = false;
        input.dispatchEvent(new Event("change", { bubbles: true }));
    };

    const button = (direction: 1 | -1, icon: string): HTMLButtonElement => {
        const made = document.createElement("button");
        made.type = "button";
        made.className = "udoc-stepper__button";
        made.tabIndex = -1;
        made.innerHTML = icon;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const release = (): void => {
            clearTimeout(timer);
            settle();
        };
        made.addEventListener("pointerdown", (e) => {
            if (e.button !== 0 || input.disabled) return;
            made.setPointerCapture(e.pointerId);
            // Typing goes on from there, but a finger's press brings up no keyboard.
            if (e.pointerType === "mouse") input.focus({ preventScroll: true });
            const again = (): void => {
                // Until the end of its range, or its panel has gone.
                if (made.isConnected && step(direction)) timer = setTimeout(again, REPEAT);
            };
            step(direction);
            clearTimeout(timer);
            timer = setTimeout(again, HOLD);
        });
        for (const each of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
            made.addEventListener(each, release);
        }
        return made;
    };
    el.append(button(1, ICON_CHEVRON_UP), button(-1, ICON_CHEVRON_DOWN));

    input.addEventListener("keydown", (e) => {
        if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || e.ctrlKey || e.metaKey || e.altKey) return;
        // Not the browser's own step, nor the caret's way to the end of the text.
        e.preventDefault();
        step(e.key === "ArrowUp" ? 1 : -1);
    });
    input.addEventListener("keyup", (e) => {
        if (e.key === "ArrowUp" || e.key === "ArrowDown") settle();
    });
    input.addEventListener("blur", settle);
    return el;
}

/** `input`, a field with a border of its own, with its stepper inside it. */
export function withStepper(input: HTMLInputElement, steps: () => Steps): HTMLElement {
    const el = document.createElement("span");
    el.className = "udoc-stepped";
    el.append(input, createStepper(input, steps));
    return el;
}
