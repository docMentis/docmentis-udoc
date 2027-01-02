// The Table Properties dialog, opened from the Table tab or a table's context
// menu: the selected rows' height, the selected columns' width, the cells'
// margins and, in a word document, whether the rows repeat as a header on each
// page. A modal — backdrop + centered dialog — on the page-settings dialog's
// styles.
//
// Storeless and imperative: mounted once and reused. `open(seed, onApply)`
// seeds it with what the selection holds — a field the selection holds several
// values of opens blank — and OK hands back the values, which the caller turns
// into the edits of what changed.

import { createFormError, createModalLayer, ICON_CLEAR, on } from "@docmentis/udoc-ui/internal";
import type { I18n } from "../i18n/index.js";
import type { MessageKey } from "../i18n/index.js";
import { MARGIN_SIDES } from "../table-edits.js";
import type { MarginSide, TablePropertiesSeed, TablePropertiesValues } from "../table-edits.js";
import { numberField, numberInput, refuseNumbers } from "./dialog-fields.js";
import { readNumber } from "../number-range.js";
import type { NumberRange } from "../number-range.js";

/** The largest measure a field takes, in points — 22 inches, past the widest
 *  page an Office document lays out. */
const MAX_POINTS = 1584;

/** A row's height or a column's width, in points, blank for no change. */
const SIZE: NumberRange = { min: 0, max: MAX_POINTS, aboveMin: true, blank: true };

/** A cell's margin, in points, which may be none, or blank for no change. */
const MARGIN: NumberRange = { min: 0, max: MAX_POINTS, blank: true };

/** A measure as a field shows it: up to two decimals, no trailing zeros. */
function formatPoints(value: number | null): string {
    return value === null ? "" : String(Math.round(value * 100) / 100);
}

/** A field called `labelText` of the points in `range`. */
function pointsField(labelText: string, range: NumberRange): { field: HTMLLabelElement; input: HTMLInputElement } {
    const input = numberInput("decimal");
    return { field: numberField(labelText, input, () => ({ step: 1, ...range })), input };
}

/** A titled row of fields, the unit after them. */
function section(title: string, fields: readonly HTMLElement[], unit: string): HTMLDivElement {
    const row = document.createElement("div");
    row.className = "udoc-page-modal__row";
    const heading = document.createElement("span");
    heading.className = "udoc-page-modal__field-label";
    heading.textContent = title;
    const dims = document.createElement("div");
    dims.className = "udoc-page-modal__dims";
    const unitLabel = document.createElement("span");
    unitLabel.className = "udoc-page-modal__unit-label";
    unitLabel.textContent = unit;
    dims.append(...fields, unitLabel);
    row.append(heading, dims);
    return row;
}

const SIDE_LABELS: Record<MarginSide, MessageKey> = {
    top: "table.marginTop",
    bottom: "table.marginBottom",
    left: "table.marginLeft",
    right: "table.marginRight",
};

/** Build the Table Properties dialog, mounted once and re-seeded by `open`. */
export function createTablePropertiesModal(i18n: I18n) {
    const title = i18n.t("table.properties");
    const points = i18n.t("pageSettings.points");

    const el = document.createElement("div");
    el.className = "udoc-page-modal";

    const backdrop = document.createElement("div");
    backdrop.className = "udoc-page-modal__backdrop";

    const dialog = document.createElement("div");
    dialog.className = "udoc-page-modal__dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", title);

    // --- header ---
    const header = document.createElement("div");
    header.className = "udoc-page-modal__header";
    const heading = document.createElement("h2");
    heading.className = "udoc-page-modal__heading";
    heading.textContent = title;
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "udoc-page-modal__close";
    closeBtn.setAttribute("aria-label", i18n.t("common.close"));
    closeBtn.title = i18n.t("common.close");
    closeBtn.innerHTML = ICON_CLEAR;
    header.append(heading, closeBtn);

    // --- body ---
    const body = document.createElement("div");
    body.className = "udoc-page-modal__body";
    const height = pointsField(i18n.t("table.rowHeight"), SIZE);
    const width = pointsField(i18n.t("table.columnWidth"), SIZE);
    const margins = Object.fromEntries(
        MARGIN_SIDES.map((side) => [side, pointsField(i18n.t(SIDE_LABELS[side]), MARGIN)]),
    ) as Record<MarginSide, ReturnType<typeof pointsField>>;

    const repeat = document.createElement("label");
    repeat.className = "udoc-page-modal__check";
    const repeatInput = document.createElement("input");
    repeatInput.type = "checkbox";
    const repeatLabel = document.createElement("span");
    repeatLabel.textContent = i18n.t("table.repeatHeaderRow");
    repeat.append(repeatInput, repeatLabel);

    body.append(
        section(i18n.t("table.size"), [height.field, width.field], points),
        section(
            i18n.t("table.cellMargins"),
            MARGIN_SIDES.map((side) => margins[side].field),
            points,
        ),
        repeat,
    );

    // --- footer ---
    const footer = document.createElement("div");
    footer.className = "udoc-page-modal__footer";
    const okBtn = document.createElement("button");
    okBtn.type = "button";
    okBtn.className = "udoc-page-modal__apply";
    okBtn.textContent = i18n.t("common.ok");
    const error = createFormError("udoc-page-modal__footer-error");
    footer.append(error.el, okBtn);

    dialog.append(header, body, footer);
    el.append(backdrop, dialog);

    // --- state ---
    let onApply: ((values: TablePropertiesValues) => void) | null = null;
    const layer = createModalLayer(el, { escape: () => close() });

    // The checkbox's own value is on / off; `mixed` is the selection's rows
    // disagreeing, until the box is clicked and says one.
    let headerMixed = false;
    on(repeatInput, "change", () => {
        headerMixed = false;
        repeatInput.indeterminate = false;
    });

    const sizes = [height.input, width.input];
    const marginInputs = MARGIN_SIDES.map((side) => margins[side].input);

    /** The form's values, once its numbers are in range. */
    function read(): TablePropertiesValues {
        const margin = (side: MarginSide) => readNumber(margins[side].input.value, MARGIN);
        return {
            rowHeight: readNumber(height.input.value, SIZE),
            columnWidth: readNumber(width.input.value, SIZE),
            margins: { top: margin("top"), bottom: margin("bottom"), left: margin("left"), right: margin("right") },
            header: headerMixed ? null : repeatInput.checked,
        };
    }

    function apply(): void {
        const numbers = [
            ...sizes.map((input) => [input, SIZE] as const),
            ...marginInputs.map((input) => [input, MARGIN] as const),
        ];
        if (refuseNumbers(i18n, error, numbers)) return;
        const values = read();
        const done = onApply;
        close();
        done?.(values);
    }
    on(okBtn, "click", apply);
    for (const input of [...sizes, ...marginInputs]) {
        on(input, "keydown", (e) => {
            if ((e as KeyboardEvent).key === "Enter") {
                e.preventDefault();
                apply();
            }
        });
    }

    on(closeBtn, "click", () => close());
    on(backdrop, "click", () => close());

    function open(seed: TablePropertiesSeed, apply: (values: TablePropertiesValues) => void): void {
        onApply = apply;
        const { values } = seed;
        height.input.value = formatPoints(values.rowHeight);
        width.input.value = formatPoints(values.columnWidth);
        for (const side of MARGIN_SIDES) margins[side].input.value = formatPoints(values.margins[side]);
        error.clear();
        repeat.style.display = seed.showHeader ? "" : "none";
        headerMixed = values.header === null;
        repeatInput.checked = values.header === true;
        repeatInput.indeterminate = headerMixed;
        layer.show(height.input);
        height.input.select();
    }

    function close(): void {
        if (!layer.shown) return;
        onApply = null;
        layer.hide();
    }

    function mount(parent: HTMLElement): void {
        parent.appendChild(el);
    }

    function destroy(): void {
        close();
        el.remove();
    }

    return { el, mount, open, close, destroy };
}

export type TablePropertiesModal = ReturnType<typeof createTablePropertiesModal>;
