// The Footnote and Endnote dialog, opened from a word document's Text tab: how
// the notes of the section the caret is in stand and number, as Word's
// Footnote and Endnote dialog has it — where its footnotes stand, where the
// document's endnotes do, and each kind's number format, the number it starts
// at and whether it starts again each section, or a footnote each page — and
// Word's Convert Notes, which notes to make again as the other kind. A modal —
// backdrop + centered dialog — on the page-settings dialog's styles.
//
// Storeless and imperative: mounted once and reused. `open(seed, onApply)`
// seeds it with the section's values, and OK hands back the values, which the
// caller turns into the edit of what changed.

import type { SectionNoteNumberRestart, TextNumberFormat } from "@docmentis/udoc-wasm";
import { createFormError, createModalLayer, createSelect, ICON_CLEAR, on } from "@docmentis/udoc-ui/internal";
import type { I18n } from "../i18n/index.js";
import type {
    EndnoteLocation,
    FootnoteLocation,
    NoteConversion,
    NoteNumberingValues,
    NoteOptionsValues,
} from "../note-options-edits.js";
import { readNumber } from "../number-range.js";
import type { NumberRange } from "../number-range.js";
import {
    dialogSelect,
    fieldRow,
    numberField,
    numberInput,
    offers,
    refuseNumbers,
    selectField,
} from "./dialog-fields.js";
import type { Choices } from "./dialog-fields.js";

/** The number formats the dialog offers, each by the numbers it paints, in
 *  the order Word's Number format lists them. */
const FORMATS: readonly { value: TextNumberFormat; label: string }[] = [
    { value: "decimal", label: "1, 2, 3, …" },
    { value: "lowerLetter", label: "a, b, c, …" },
    { value: "upperLetter", label: "A, B, C, …" },
    { value: "lowerRoman", label: "i, ii, iii, …" },
    { value: "upperRoman", label: "I, II, III, …" },
    { value: "chicago", label: "*, †, ‡, §, …" },
];

/** Whether a kind of note's numbers start again, in the order Word lists them. */
const RESTARTS: Choices<SectionNoteNumberRestart> = [
    ["continuous", "noteOptions.continuous"],
    ["eachSection", "noteOptions.restartEachSection"],
    ["eachPage", "noteOptions.restartEachPage"],
];

/** The numbers a kind of note starts at, up to the largest a `w:numStart` holds. */
const START: NumberRange = { min: 1, max: 2 ** 31 - 1, whole: true };

/** The numbers a format the dialog doesn't offer paints, for the option
 *  standing for a section's own. */
function formatSample(format: TextNumberFormat): string {
    if (typeof format !== "string") return `${format.bullet}, ${format.bullet}, ${format.bullet}, …`;
    if (format === "decimalZero") return "01, 02, 03, …";
    return format === "numberInDash" ? "- 1 -, - 2 -, - 3 -, …" : "—";
}

/** A group's heading. */
function groupHeading(text: string): HTMLDivElement {
    const el = document.createElement("div");
    el.className = "udoc-page-modal__group";
    el.textContent = text;
    return el;
}

/** A kind of note's number format, start and restart fields, its restart
 *  offering each page where `eachPage`, as Word's does a footnote's. */
function numberingFields(i18n: I18n, eachPage: boolean) {
    const format = createSelect(i18n.t("noteOptions.numberFormat"), FORMATS);
    const start = numberInput("numeric");
    const restart = dialogSelect(i18n, "noteOptions.numbering", RESTARTS);
    return {
        rows: [
            fieldRow(selectField(format)),
            fieldRow(numberField(i18n.t("noteOptions.startAt"), start, () => ({ step: 1, ...START }))),
            fieldRow(selectField(restart)),
        ],
        start,
        /** Show `values`. A section's own format or restart the dialog doesn't
         *  offer — an endnote's each page, which Word doesn't offer — is
         *  offered while it's the section's, so it stays unless changed. */
        set(values: NoteNumberingValues): void {
            const { numberFormat, numberRestart } = values;
            const own = JSON.stringify(numberFormat);
            const offered = FORMATS.some(({ value }) => JSON.stringify(value) === own);
            format.offer(offered ? FORMATS : [...FORMATS, { value: numberFormat, label: formatSample(numberFormat) }]);
            format.value = numberFormat;
            start.value = String(values.numberStart);
            const restarts = RESTARTS.filter(([value]) => eachPage || value !== "eachPage" || value === numberRestart);
            restart.offer(offers(i18n, restarts));
            restart.value = numberRestart;
        },
        /** The fields' values, once the start is in range. */
        read(): NoteNumberingValues {
            return {
                numberFormat: format.value!,
                numberStart: readNumber(start.value, START)!,
                numberRestart: restart.value!,
            };
        },
    };
}

/** Build the Footnote and Endnote dialog, mounted once and re-seeded by
 *  `open`. */
export function createNoteOptionsModal(i18n: I18n) {
    const title = i18n.t("noteOptions.title");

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
    const locations: Choices<FootnoteLocation> = [
        ["pageBottom", "noteOptions.bottomOfPage"],
        ["beneathText", "noteOptions.belowText"],
    ];
    const location = dialogSelect(i18n, "noteOptions.location", locations);
    const endnoteLocations: Choices<EndnoteLocation> = [
        ["sectionEnd", "noteOptions.endOfSection"],
        ["documentEnd", "noteOptions.endOfDocument"],
    ];
    const endnoteLocation = dialogSelect(i18n, "noteOptions.location", endnoteLocations);
    const footnotes = numberingFields(i18n, true);
    const endnotes = numberingFields(i18n, false);
    const conversions: Choices<NoteConversion> = [
        ["none", "noteOptions.convertNone"],
        ["footnotesToEndnotes", "noteOptions.footnotesToEndnotes"],
        ["endnotesToFootnotes", "noteOptions.endnotesToFootnotes"],
        ["swap", "noteOptions.swapNotes"],
    ];
    const convert = dialogSelect(i18n, "noteOptions.convert", conversions);
    body.append(
        groupHeading(i18n.t("noteOptions.footnotes")),
        fieldRow(selectField(location)),
        ...footnotes.rows,
        groupHeading(i18n.t("noteOptions.endnotes")),
        fieldRow(selectField(endnoteLocation)),
        ...endnotes.rows,
        groupHeading(i18n.t("noteOptions.convertNotes")),
        fieldRow(selectField(convert)),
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
    let onApply: ((values: NoteOptionsValues) => void) | null = null;
    const layer = createModalLayer(el, { escape: () => close() });

    for (const input of [footnotes.start, endnotes.start]) {
        on(input, "keydown", (e) => {
            if ((e as KeyboardEvent).key === "Enter") {
                e.preventDefault();
                apply();
            }
        });
    }

    /** The form's values, once its numbers are in range. */
    function read(): NoteOptionsValues {
        return {
            footnoteLocation: location.value!,
            endnoteLocation: endnoteLocation.value!,
            footnotes: footnotes.read(),
            endnotes: endnotes.read(),
            convert: convert.value!,
        };
    }

    function apply(): void {
        const starts = [footnotes.start, endnotes.start].map((input) => [input, START] as const);
        if (refuseNumbers(i18n, error, starts)) return;
        const values = read();
        const done = onApply;
        close();
        done?.(values);
    }
    on(okBtn, "click", apply);

    on(closeBtn, "click", () => close());
    on(backdrop, "click", () => close());

    function open(seed: NoteOptionsValues, apply: (values: NoteOptionsValues) => void): void {
        onApply = apply;
        location.value = seed.footnoteLocation;
        endnoteLocation.value = seed.endnoteLocation;
        convert.value = seed.convert;
        footnotes.set(seed.footnotes);
        endnotes.set(seed.endnotes);
        error.clear();
        layer.show(location.trigger);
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

export type NoteOptionsModal = ReturnType<typeof createNoteOptionsModal>;
