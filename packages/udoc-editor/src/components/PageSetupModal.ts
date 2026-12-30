// The Page Setup dialog, opened from a word document's Text tab: the page setup
// of the section the caret is in, as Word's Page Setup dialog has it — its
// margins, its orientation and paper, where it starts, a different first page
// and the header's and footer's distance from the edges. A modal — backdrop +
// centered dialog — on the page-settings dialog's styles, its paper sizes and
// units.
//
// Storeless and imperative: mounted once and reused. `open(seed, onApply)`
// seeds it with the section's values, and OK hands back the values, which the
// caller turns into the edit of what changed.

import type { SectionStart } from "@docmentis/udoc-wasm";
import { ICON_CLEAR, on } from "@docmentis/udoc-ui/internal";
import type { I18n, MessageKey } from "../i18n/index.js";
import type { PageSetupValues } from "../page-setup-edits.js";
import { dialogSelect, fieldRow, numberField, numberInput, selectField } from "./dialog-fields.js";
import type { Choices } from "./dialog-fields.js";
import {
    MATCH_TOLERANCE,
    matchPreset,
    PRESET_CHOICES,
    PRESETS,
    PT_PER_UNIT,
    UNIT_DECIMALS,
    UNIT_LABELS,
    UNIT_STEPS,
    UNITS,
    type Unit,
} from "./PageSettingsModal.js";

/** The largest measure a field takes, in points — 22 inches, as Word's. */
const MAX_POINTS = 1584;

/** Where a section starts, in the order Word's Section start lists them. */
const STARTS: Choices<SectionStart> = [
    ["continuous", "pageSetup.startContinuous"],
    ["nextColumn", "pageSetup.startNewColumn"],
    ["nextPage", "pageSetup.startNewPage"],
    ["evenPage", "pageSetup.startEvenPage"],
    ["oddPage", "pageSetup.startOddPage"],
];

/** The measures the dialog's fields hold. */
type Measure = "top" | "bottom" | "left" | "right" | "width" | "height" | "header" | "footer";

/** A measure in `text`, in `unit`, as points: `NaN` for one that isn't a
 *  measure from `min` to the largest a field takes, or above `min` where
 *  `min` is excluded. */
function parseMeasure(text: string, unit: Unit, min: number, excluded: boolean): number {
    const trimmed = text.trim().replace(",", ".");
    if (trimmed === "") return Number.NaN;
    const pt = Number(trimmed) * PT_PER_UNIT[unit];
    const above = excluded ? pt > min : pt >= min;
    return Number.isFinite(pt) && above && pt <= MAX_POINTS ? pt : Number.NaN;
}

/** `pt` as a field in `unit` shows it. */
function formatMeasure(pt: number, unit: Unit): string {
    return String(Number((pt / PT_PER_UNIT[unit]).toFixed(UNIT_DECIMALS[unit])));
}

/** A group's heading. */
function groupHeading(text: string): HTMLDivElement {
    const el = document.createElement("div");
    el.className = "udoc-page-modal__group";
    el.textContent = text;
    return el;
}

/** A row of fields side by side, the unit after them. */
function dims(fields: readonly HTMLElement[], unit: HTMLElement): HTMLDivElement {
    const el = document.createElement("div");
    el.className = "udoc-page-modal__dims";
    el.append(...fields, unit);
    return el;
}

/** Build the Page Setup dialog, mounted once and re-seeded by `open`. */
export function createPageSetupModal(i18n: I18n) {
    const title = i18n.t("pageSetup.title");

    const el = document.createElement("div");
    el.className = "udoc-page-modal";
    el.style.display = "none";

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
    const unitSelect = dialogSelect(i18n, "pageSettings.units", UNITS, (picked) => {
        // What the fields hold is read in the unit it was typed in first.
        for (const measure of measures) readField(measure);
        unit = picked;
        render();
    });
    const inputs: Record<Measure, HTMLInputElement> = {
        top: numberInput("decimal"),
        bottom: numberInput("decimal"),
        left: numberInput("decimal"),
        right: numberInput("decimal"),
        width: numberInput("decimal"),
        height: numberInput("decimal"),
        header: numberInput("decimal"),
        footer: numberInput("decimal"),
    };
    const unitLabels: HTMLSpanElement[] = [];
    const unitLabel = (): HTMLSpanElement => {
        const label = document.createElement("span");
        label.className = "udoc-page-modal__unit-label";
        unitLabels.push(label);
        return label;
    };
    const field = (key: MessageKey, measure: Measure) =>
        numberField(i18n.t(key), inputs[measure], () => ({
            step: UNIT_STEPS[unit],
            // A paper has some size; a margin may be none.
            min: measure === "width" || measure === "height" ? UNIT_STEPS[unit] : 0,
            max: MAX_POINTS / PT_PER_UNIT[unit],
        }));

    const portraitBtn = document.createElement("button");
    portraitBtn.type = "button";
    portraitBtn.className = "udoc-page-modal__orient-btn";
    portraitBtn.textContent = i18n.t("pageSettings.portrait");
    const landscapeBtn = document.createElement("button");
    landscapeBtn.type = "button";
    landscapeBtn.className = "udoc-page-modal__orient-btn";
    landscapeBtn.textContent = i18n.t("pageSettings.landscape");
    const orientLabel = i18n.t("pageSetup.orientation");
    const orient = document.createElement("div");
    orient.className = "udoc-page-modal__orient";
    orient.setAttribute("role", "group");
    orient.setAttribute("aria-label", orientLabel);
    orient.append(portraitBtn, landscapeBtn);
    const orientRow = document.createElement("div");
    orientRow.className = "udoc-page-modal__field udoc-page-modal__row";
    const orientName = document.createElement("span");
    orientName.className = "udoc-page-modal__field-label";
    orientName.textContent = orientLabel;
    orientRow.append(orientName, orient);

    const presetSelect = dialogSelect(i18n, "pageSettings.pageSize", PRESET_CHOICES, (name) => {
        const preset = PRESETS.find((p) => p.name === name);
        if (preset) {
            // A paper size keeps the orientation the paper has.
            const landscape = isLandscape();
            points.width = landscape ? preset.height : preset.width;
            points.height = landscape ? preset.width : preset.height;
            inputs.width.value = formatMeasure(points.width, unit);
            inputs.height.value = formatMeasure(points.height, unit);
        }
        renderPaper();
    });
    const startSelect = dialogSelect(i18n, "pageSetup.sectionStart", STARTS);
    const firstPage = document.createElement("label");
    firstPage.className = "udoc-page-modal__check";
    const firstPageInput = document.createElement("input");
    firstPageInput.type = "checkbox";
    const firstPageLabel = document.createElement("span");
    firstPageLabel.textContent = i18n.t("pageSetup.differentFirstPage");
    firstPage.append(firstPageInput, firstPageLabel);
    const oddEven = document.createElement("label");
    oddEven.className = "udoc-page-modal__check";
    const oddEvenInput = document.createElement("input");
    oddEvenInput.type = "checkbox";
    const oddEvenLabel = document.createElement("span");
    oddEvenLabel.textContent = i18n.t("pageSetup.differentOddEven");
    oddEven.append(oddEvenInput, oddEvenLabel);

    body.append(
        fieldRow(selectField(unitSelect)),
        groupHeading(i18n.t("pageSetup.margins")),
        dims([field("pageSetup.top", "top"), field("pageSetup.bottom", "bottom")], unitLabel()),
        dims([field("pageSetup.left", "left"), field("pageSetup.right", "right")], unitLabel()),
        orientRow,
        groupHeading(i18n.t("pageSetup.paper")),
        fieldRow(selectField(presetSelect)),
        dims([field("pageSettings.width", "width"), field("pageSettings.height", "height")], unitLabel()),
        groupHeading(i18n.t("pageSettings.layout")),
        fieldRow(selectField(startSelect)),
        oddEven,
        firstPage,
        dims([field("pageSetup.headerFromEdge", "header"), field("pageSetup.footerFromEdge", "footer")], unitLabel()),
    );

    // --- footer ---
    const footer = document.createElement("div");
    footer.className = "udoc-page-modal__footer";
    const okBtn = document.createElement("button");
    okBtn.type = "button";
    okBtn.className = "udoc-page-modal__apply";
    okBtn.textContent = i18n.t("common.ok");
    footer.append(okBtn);

    dialog.append(header, body, footer);
    el.append(backdrop, dialog);

    // --- state ---
    // The measures the fields stand for, in points: a field's text is read into
    // them once it changes, so one left as it opened keeps its value exactly,
    // not as its unit rounds it. `unit` holds across opens, as the page
    // settings dialog's does.
    const points: Record<Measure, number> = {
        top: 72,
        bottom: 72,
        left: 72,
        right: 72,
        width: 612,
        height: 792,
        header: 36,
        footer: 36,
    };
    let unit: Unit = "in";
    let onApply: ((values: PageSetupValues) => void) | null = null;
    let isOpen = false;
    const unsubEvents: Array<() => void> = [];

    const measures = Object.keys(inputs) as Measure[];

    /** Whether the paper is wider than tall. */
    function isLandscape(): boolean {
        return points.width - points.height > MATCH_TOLERANCE;
    }

    /** Show the paper's preset and orientation, as its width and height are. */
    function renderPaper(): void {
        presetSelect.value = matchPreset(points.width, points.height)?.name ?? "Custom";
        const landscape = isLandscape();
        portraitBtn.classList.toggle("udoc-page-modal__orient-btn--selected", !landscape);
        landscapeBtn.classList.toggle("udoc-page-modal__orient-btn--selected", landscape);
    }

    /** Show every measure in the unit. */
    function render(): void {
        for (const measure of measures) {
            inputs[measure].value = formatMeasure(points[measure], unit);
            inputs[measure].removeAttribute("aria-invalid");
        }
        unitSelect.value = unit;
        for (const label of unitLabels) label.textContent = i18n.t(UNIT_LABELS[unit]);
        renderPaper();
    }

    /** Read `measure`'s field into its points where it changed: `false`, the
     *  field marked invalid, where it holds what isn't a measure in range — a
     *  paper's size above nothing, a margin from nothing. */
    function readField(measure: Measure): boolean {
        const input = inputs[measure];
        if (input.value === formatMeasure(points[measure], unit)) return true;
        const paper = measure === "width" || measure === "height";
        const pt = parseMeasure(input.value, unit, 0, paper);
        const bad = Number.isNaN(pt);
        input.setAttribute("aria-invalid", String(bad));
        if (!bad) points[measure] = pt;
        return !bad;
    }

    for (const measure of measures) {
        on(inputs[measure], "change", () => {
            if (readField(measure) && (measure === "width" || measure === "height")) renderPaper();
        });
        on(inputs[measure], "keydown", (e) => {
            if ((e as KeyboardEvent).key === "Enter") {
                e.preventDefault();
                apply();
            }
        });
    }

    /** Turn the paper by swapping its width and height, where it isn't so
     *  already. */
    function setOrientation(landscape: boolean): void {
        if (isLandscape() !== landscape) {
            [points.width, points.height] = [points.height, points.width];
            inputs.width.value = formatMeasure(points.width, unit);
            inputs.height.value = formatMeasure(points.height, unit);
        }
        renderPaper();
    }
    on(portraitBtn, "click", () => setOrientation(false));
    on(landscapeBtn, "click", () => setOrientation(true));

    /** Mark `input` invalid and put the caret in it. */
    function reject(input: HTMLInputElement): void {
        input.setAttribute("aria-invalid", "true");
        input.focus();
        input.select();
    }

    /** The form's values, or `null` while a field holds what isn't a measure in
     *  range, or margins that leave the paper no room between them — that field
     *  marked invalid, the dialog left open. */
    function read(): PageSetupValues | null {
        const bad = measures.find((measure) => !readField(measure));
        if (bad) {
            reject(inputs[bad]);
            return null;
        }
        if (points.left + points.right >= points.width) {
            reject(inputs.right);
            return null;
        }
        if (points.top + points.bottom >= points.height) {
            reject(inputs.bottom);
            return null;
        }
        return {
            pageSize: { width: points.width, height: points.height },
            pageMargins: {
                top: points.top,
                right: points.right,
                bottom: points.bottom,
                left: points.left,
                header: points.header,
                footer: points.footer,
            },
            start: startSelect.value!,
            titlePage: firstPageInput.checked,
            evenAndOddHeaders: oddEvenInput.checked,
        };
    }

    function apply(): void {
        const values = read();
        if (!values) return;
        const done = onApply;
        close();
        done?.(values);
    }
    on(okBtn, "click", apply);

    on(closeBtn, "click", () => close());
    on(backdrop, "click", () => close());

    function open(seed: PageSetupValues, apply: (values: PageSetupValues) => void): void {
        onApply = apply;
        points.width = seed.pageSize.width;
        points.height = seed.pageSize.height;
        points.top = seed.pageMargins.top;
        points.bottom = seed.pageMargins.bottom;
        points.left = seed.pageMargins.left;
        points.right = seed.pageMargins.right;
        points.header = seed.pageMargins.header;
        points.footer = seed.pageMargins.footer;
        startSelect.value = seed.start;
        firstPageInput.checked = seed.titlePage;
        oddEvenInput.checked = seed.evenAndOddHeaders;
        render();
        isOpen = true;
        el.style.display = "";
        inputs.top.focus();
        inputs.top.select();
    }

    function close(): void {
        if (!isOpen) return;
        isOpen = false;
        onApply = null;
        el.style.display = "none";
    }

    function mount(parent: HTMLElement): void {
        parent.appendChild(el);
        const onKeydown = (e: KeyboardEvent) => {
            if (isOpen && e.key === "Escape") {
                e.stopPropagation();
                close();
            }
        };
        document.addEventListener("keydown", onKeydown);
        unsubEvents.push(() => document.removeEventListener("keydown", onKeydown));
    }

    function destroy(): void {
        for (const off of unsubEvents) off();
        el.remove();
    }

    return { el, mount, open, close, destroy };
}

export type PageSetupModal = ReturnType<typeof createPageSetupModal>;
