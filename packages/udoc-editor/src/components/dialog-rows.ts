// The rows of the Fill dialog's body, in the page-settings dialog's styles.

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
