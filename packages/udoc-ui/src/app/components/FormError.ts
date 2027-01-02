/**
 * What a form says when it is refused: what is wrong, and with which of its fields.
 * See `docs/design/ui-controls.md`.
 */
import { createLiveRegion } from "../a11y.js";
import { uniqueId } from "../unique-id.js";

/** A field something is typed in. */
type TextField = HTMLInputElement | HTMLTextAreaElement;

/** Mark `field` as invalid, `reason`, an element with an id, saying why, or as not so where
 *  that is null. */
export function setInvalid(field: TextField, reason: HTMLElement | null): void {
    if (reason) {
        field.setAttribute("aria-invalid", "true");
        field.setAttribute("aria-describedby", reason.id);
    } else {
        field.removeAttribute("aria-invalid");
        field.removeAttribute("aria-describedby");
    }
}

/** The line of a form that says what is wrong with it. */
export interface FormError {
    readonly el: HTMLElement;
    /** Say `message`, and mark `fields`, if it is of any, as invalid until one is changed. */
    show(message: string, ...fields: TextField[]): void;
    /** {@link show} it as OK is refused, and put the focus in the first field, the text of
     *  one with a single line selected. */
    refuse(message: string, ...fields: TextField[]): void;
    /** Take it away, and the marks with it. */
    clear(): void;
}

/** The error of a form, on a line with the class `className`. */
export function createFormError(className: string): FormError {
    const el = document.createElement("div");
    el.className = className;
    const line = document.createElement("span");
    line.id = uniqueId("form-error");
    const announced = createLiveRegion();
    el.append(line, announced.el);

    let invalid: TextField[] = [];

    function clear(): void {
        line.textContent = "";
        for (const field of invalid) {
            setInvalid(field, null);
            field.removeEventListener("input", clear);
        }
        invalid = [];
    }

    function put(message: string, fields: TextField[]): void {
        clear();
        line.textContent = message;
        invalid = fields;
        for (const field of fields) {
            setInvalid(field, line);
            field.addEventListener("input", clear);
        }
    }

    return {
        el,
        show(message, ...fields) {
            put(message, fields);
            announced.announce(message);
        },
        refuse(message, ...fields) {
            put(message, fields);
            const first = fields[0];
            // A screen reader reads it with the field as that gets the focus, and only then.
            if (!first || document.activeElement === first) announced.announce(message);
            first?.focus();
            // Not a longer text, which the next key would replace.
            if (first instanceof HTMLInputElement) first.select();
        },
        clear,
    };
}
