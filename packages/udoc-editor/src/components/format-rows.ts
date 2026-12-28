// What the Format panel is built of: its sections, each a heading that opens and
// closes over its rows, with what it is chosen beside it, and the rows' fields.

import { ICON_CHEVRON_DOWN, on } from "@docmentis/udoc-ui/internal";
import type { I18n } from "../i18n/index.js";

/** A row of a section: `label`, then its controls. */
export function formatRow(label: string, ...controls: HTMLElement[]): HTMLDivElement {
    const el = document.createElement("div");
    el.className = "udoc-format__row";
    const name = document.createElement("span");
    name.className = "udoc-format__label";
    name.textContent = label;
    el.append(name, ...controls);
    return el;
}

/** Show `el`, or not. */
export function showWhile(el: HTMLElement, shown: boolean): void {
    el.style.display = shown ? "" : "none";
}

/** A number's field, its unit inside it. */
export interface NumberField {
    readonly el: HTMLElement;
    /** Show `value`, or none for null, but over what is being typed. */
    show(value: number | null): void;
}

/** A field called `label` for a number of `unit`, `max` at most and `min` at least,
 *  giving one entered, or stepped to, to `onEnter`. */
export function createNumberField(
    label: string,
    { unit, min = 0, max }: { unit: string; min?: number; max: number },
    onEnter: (value: number) => void,
): NumberField {
    const el = document.createElement("label");
    el.className = "udoc-toolbar__menu-field";
    const input = document.createElement("input");
    Object.assign(input, { type: "number", min: String(min), max: String(max), step: "any", title: label });
    input.setAttribute("aria-label", label);
    const sign = document.createElement("span");
    sign.textContent = unit;
    sign.setAttribute("aria-hidden", "true");
    el.append(input, sign);

    let held: number | null = null;
    let typing = false;
    // To a hundredth: it holds the exact one until another is typed.
    const settle = (): void => {
        typing = false;
        input.value = held === null ? "" : String(Math.round(held * 100) / 100);
    };
    on(input, "input", () => (typing = true));
    on(input, "change", () => {
        const typed = input.value.trim() === "" ? NaN : Number(input.value);
        const entered = Number.isFinite(typed) ? Math.min(max, Math.max(min, typed)) : held;
        const changed = entered !== null && entered !== held;
        held = entered;
        settle();
        if (changed) onEnter(entered);
    });
    // Escape takes back what is being typed, and is the panel's to close it after. An
    // undo then is the browser's, of the typing.
    on(input, "keydown", (e) => {
        if (!typing) return;
        const undoes = (e.ctrlKey || e.metaKey) && ["z", "y"].includes(e.key.toLowerCase());
        if (e.key === "Escape") settle();
        if (e.key === "Escape" || undoes) e.stopPropagation();
    });
    return {
        el,
        show(value) {
            held = value;
            if (!typing) settle();
        },
    };
}

/** A checkbox before its `label`, giving whether it's checked to `onChange`. */
export function createCheck(label: string, onChange: (checked: boolean) => void) {
    const el = document.createElement("label");
    el.className = "udoc-format__check";
    const input = document.createElement("input");
    input.type = "checkbox";
    on(input, "change", () => onChange(input.checked));
    el.append(input, label);
    return {
        el,
        /** Show whether it is on, or null for of some and not others, and whether it can be. */
        show(checked: boolean | null, enabled = true): void {
            input.checked = checked ?? false;
            input.indeterminate = checked === null;
            input.disabled = !enabled;
        },
    };
}

/** One of the choices of a {@link createChoice}. */
export interface Choice {
    value: string;
    label: string;
}

/** A select of choices called `label`, giving the one picked to `onPick`. */
export function createChoice(i18n: I18n, label: string, onPick: (value: string) => void) {
    const el = document.createElement("select");
    el.className = "udoc-format__choice";
    el.setAttribute("aria-label", label);
    on(el, "change", () => onPick(el.value));
    let shown = "";
    return {
        el,
        /** Offer `choices`, with `value` picked, or null for several. */
        show(choices: readonly Choice[], value: string | null): void {
            const offered = JSON.stringify(choices);
            if (offered !== shown) {
                shown = offered;
                // Several is shown, never picked.
                const mixed = new Option(i18n.t("format.mixed"), "");
                mixed.hidden = true;
                el.replaceChildren(mixed, ...choices.map((choice) => new Option(choice.label, choice.value)));
            }
            el.value = value ?? "";
        },
    };
}

/** A section of the panel, or a part of one: a heading opening and closing over
 *  what it holds. */
export interface Section {
    readonly el: HTMLElement;
    /** The button the heading is, for the focus. */
    readonly heading: HTMLButtonElement;
    /** Say whether it has rows to open over: its heading alone shows while it hasn't. */
    setEmpty(empty: boolean): void;
    /** Open it, or close it. */
    expand(expanded: boolean): void;
}

/** A section called `label` over `rows`, `beside` its heading what it is chosen by,
 *  giving whether it is open to `onToggle` as it is pressed. */
export function createSection(
    label: string,
    { beside, rows, onToggle }: { beside?: HTMLElement; rows: HTMLElement[]; onToggle?: (expanded: boolean) => void },
): Section {
    const el = document.createElement("div");
    el.className = "udoc-format__section";
    const head = document.createElement("div");
    head.className = "udoc-format__head";
    const heading = document.createElement("button");
    heading.type = "button";
    heading.className = "udoc-format__heading";
    heading.innerHTML = ICON_CHEVRON_DOWN;
    heading.append(label);
    head.append(heading, ...(beside ? [beside] : []));
    const body = document.createElement("div");
    body.className = "udoc-format__rows";
    body.append(...rows);
    el.append(head, body);

    let expanded = false;
    let empty = false;
    const draw = (): void => {
        el.classList.toggle("udoc-format__section--empty", empty);
        if (empty) heading.removeAttribute("aria-expanded");
        else heading.setAttribute("aria-expanded", String(expanded));
        showWhile(body, expanded && !empty);
    };
    const expand = (next: boolean): void => {
        expanded = next;
        draw();
    };
    on(heading, "click", () => {
        if (empty) return;
        expand(!expanded);
        onToggle?.(expanded);
    });
    draw();
    return {
        el,
        heading,
        setEmpty(next) {
            empty = next;
            draw();
        },
        expand,
    };
}
