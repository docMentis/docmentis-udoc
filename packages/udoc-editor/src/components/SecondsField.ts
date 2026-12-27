// A field holding a number of seconds with their unit in it, as the Animation
// tab and its menus set a time.
import { millisecondsIn, secondsText } from "../transition-edits.js";

/** A field of seconds, its times in milliseconds. */
export interface SecondsField {
    readonly el: HTMLElement;
    readonly input: HTMLInputElement;
    /** Show `milliseconds`, null for none, but over what is being typed. */
    show(milliseconds: number | null): void;
    /** What the field says, written back as it is kept: saying nothing, what it
     *  last showed. */
    read(): number | null;
    /** Take back what is being typed. */
    revert(): void;
}

/** The unit of a field of seconds, as `locale` writes it after a number. */
export function secondsUnit(locale: string): string {
    const parts = new Intl.NumberFormat(locale, { style: "unit", unit: "second", unitDisplay: "narrow" }).formatToParts(
        1,
    );
    return parts.find((part) => part.type === "unit")?.value ?? "s";
}

/** A field of seconds called `label`, taking the times of `range`. */
export function createSecondsField(
    label: string,
    locale: string,
    range: { readonly min: number; readonly max: number },
): SecondsField {
    const el = document.createElement("label");
    el.className = "udoc-toolbar__menu-field";
    const input = document.createElement("input");
    input.type = "number";
    input.min = secondsText(range.min);
    input.max = secondsText(range.max);
    input.step = "any";
    input.setAttribute("aria-label", label);
    const unit = document.createElement("span");
    unit.textContent = secondsUnit(locale);
    unit.setAttribute("aria-hidden", "true");
    el.append(input, unit);
    let held: number | null = null;
    const revert = (): void => {
        input.value = held === null ? "" : secondsText(held);
    };
    // A menu it is in closing on Escape.
    input.addEventListener("cancel", revert);
    return {
        el,
        input,
        show(milliseconds) {
            held = milliseconds;
            if (document.activeElement !== input) revert();
        },
        read() {
            const milliseconds = millisecondsIn(input.value, range) ?? held;
            input.value = milliseconds === null ? "" : secondsText(milliseconds);
            return milliseconds;
        },
        revert,
    };
}
