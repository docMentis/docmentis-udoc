// The fields edit mode's dialogs are built of: a select, and a number with its up and
// down buttons, each under the label that names it.
import { createSelect, withStepper } from "@docmentis/udoc-ui/internal";
import type { FormError, Select, SelectOption, Steps } from "@docmentis/udoc-ui/internal";
import type { I18n, MessageKey } from "../i18n/index.js";
import { rangeMessage, readNumber } from "../number-range.js";
import type { NumberRange } from "../number-range.js";

/** A label's text. */
function fieldLabel(text: string): HTMLSpanElement {
    const el = document.createElement("span");
    el.className = "udoc-page-modal__field-label";
    el.textContent = text;
    return el;
}

/** A field a number is typed in: a whole one, or a measure. */
export function numberInput(inputMode: "decimal" | "numeric"): HTMLInputElement {
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = inputMode;
    input.className = "udoc-page-modal__input";
    return input;
}

/** `input`, stepped in the range it `takes`, under the label `text`, which names it. */
export function numberField(
    text: string,
    input: HTMLInputElement,
    takes: () => NumberRange & Pick<Steps, "step">,
): HTMLLabelElement {
    const steps = (): Steps => {
        const { step, min, max, aboveMin } = takes();
        return { step, min: aboveMin ? min + step : min, max };
    };
    const el = document.createElement("label");
    el.className = "udoc-page-modal__field";
    el.append(fieldLabel(text), withStepper(input, steps));
    return el;
}

/** Refuse the form of `error` where one of `fields` says no number in its range, saying what
 *  the first of those asks for. Whether it did. */
export function refuseNumbers(
    i18n: I18n,
    error: FormError,
    fields: readonly (readonly [HTMLInputElement, NumberRange])[],
): boolean {
    const asked = fields
        .filter(([input, range]) => !input.disabled && Number.isNaN(readNumber(input.value, range)))
        .map(([input, range]) => ({ input, message: rangeMessage(i18n, range) }));
    const message = asked[0]?.message;
    if (message === undefined) return false;
    error.refuse(message, ...asked.filter((field) => field.message === message).map(({ input }) => input));
    return true;
}

/** A select's options, each value by its label. */
export type Choices<T> = readonly (readonly [T, MessageKey])[];

/** `choices`, as a select offers them. */
export function offers<T>(i18n: I18n, choices: Choices<T>): SelectOption<T>[] {
    return choices.map(([value, label]) => ({ value, label: i18n.t(label) }));
}

/** A select called `label` offering `choices`, giving the one picked to `onPick`. */
export function dialogSelect<T>(
    i18n: I18n,
    label: MessageKey,
    choices: Choices<T>,
    onPick?: (value: T) => void,
): Select<T> {
    return createSelect(i18n.t(label), offers(i18n, choices), onPick);
}

/** `select` under its label. */
export function selectField({ el: select, label }: Pick<Select<unknown>, "el" | "label">): HTMLDivElement {
    // Not a `<label>`, whose press would be the select's, and open it.
    const el = document.createElement("div");
    el.className = "udoc-page-modal__field";
    el.append(fieldLabel(label), select);
    return el;
}

/** `field` on a row of its own. */
export function fieldRow<T extends HTMLElement>(field: T): T {
    field.classList.add("udoc-page-modal__row");
    return field;
}
