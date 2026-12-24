// The rows of the Fill and Effects dialogs' bodies, in the page-settings dialog's
// styles.

import { on } from "@docmentis/udoc-ui/internal";

/** A labeled row of the dialog's body. */
export function row(label: string, ...controls: HTMLElement[]): HTMLDivElement {
    const el = document.createElement("div");
    el.className = "udoc-page-modal__row";
    const heading = document.createElement("span");
    heading.className = "udoc-page-modal__field-label";
    heading.textContent = label;
    const dims = document.createElement("div");
    dims.className = "udoc-page-modal__dims";
    dims.append(...controls);
    el.append(heading, dims);
    return el;
}

/** Labeled rows side by side. */
export function columns(...rows: HTMLElement[]): HTMLDivElement {
    const el = document.createElement("div");
    el.className = "udoc-fill-dialog__columns";
    el.append(...rows);
    return el;
}

/** A number field holding `value`, its `change` the commit. */
export function numberField(label: string, value: number, min: number, max: number): HTMLInputElement {
    const input = document.createElement("input");
    input.type = "number";
    input.min = String(min);
    input.max = String(max);
    input.className = "udoc-page-modal__input";
    input.value = String(value);
    input.setAttribute("aria-label", label);
    return input;
}

/** What a number field holds, clamped into its range, or `fallback` where it holds none. */
export function numberIn(input: HTMLInputElement, fallback: number): number {
    const n = Number(input.value);
    return Number.isFinite(n) && input.value.trim() !== ""
        ? Math.min(Number(input.max), Math.max(Number(input.min), n))
        : fallback;
}

/** The unit after a number field. */
export function unitLabel(unit: string): HTMLSpanElement {
    const el = document.createElement("span");
    el.className = "udoc-page-modal__unit-label";
    el.textContent = unit;
    return el;
}

/** A number as a field shows it, to a tenth: it holds the exact one until another is typed. */
export function shownNumber(value: number): string {
    return String(Math.round(value * 10) / 10);
}

/** A checkbox before its `label`, giving whether it's checked to `onChange`. */
export function checkbox(label: string, onChange: (checked: boolean) => void) {
    const el = document.createElement("label");
    el.className = "udoc-page-modal__check";
    const input = document.createElement("input");
    input.type = "checkbox";
    on(input, "change", () => onChange(input.checked));
    el.append(input, label);
    return { el, input };
}
