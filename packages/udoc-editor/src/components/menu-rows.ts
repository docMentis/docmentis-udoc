// The rows of a menu that holds a field, drawn as the shared menu draws its own.
import { createSecondsField } from "./SecondsField.js";
import type { SecondsField } from "./SecondsField.js";

/** A row's icon and label, as the shared menu draws them. */
export function rowFace(icon: string, text: string): HTMLElement[] {
    const glyph = document.createElement("span");
    glyph.className = "udoc-toolbar__menu-icon";
    glyph.innerHTML = icon;
    const label = document.createElement("span");
    label.className = "udoc-toolbar__menu-label";
    label.textContent = text;
    return [glyph, label];
}

/** A row of a menu holding a number of seconds. */
export interface SecondsRow extends SecondsField {
    enable(enabled: boolean): void;
}

/** A row called `text` whose field takes the times of `range`. */
export function secondsRow(
    icon: string,
    text: string,
    locale: string,
    range: { readonly min: number; readonly max: number },
): SecondsRow {
    const el = document.createElement("div");
    el.className = "udoc-toolbar__menu-row";
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", text);
    const field = createSecondsField(text, locale, range);
    el.append(...rowFace(icon, text), field.el);
    // A key pressed here is its own: an arrow steps the number, not the slide.
    // (Escape still closes the menu, which takes it before it gets here.)
    el.addEventListener("keydown", (e) => e.stopPropagation());
    return {
        ...field,
        el,
        enable(enabled: boolean): void {
            field.input.disabled = !enabled;
            el.classList.toggle("udoc-toolbar__menu-row--disabled", !enabled);
        },
    };
}
