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
import { ICON_CLEAR, on } from "@docmentis/udoc-ui/internal";
import type { I18n, MessageKey } from "../i18n/index.js";
import type {
    EndnoteLocation,
    FootnoteLocation,
    NoteConversion,
    NoteNumberingValues,
    NoteOptionsValues,
} from "../note-options-edits.js";

/** The number formats the dialog offers, each by the numbers it paints, in
 *  the order Word's Number format lists them. */
const FORMATS: readonly (readonly [TextNumberFormat & string, string])[] = [
    ["decimal", "1, 2, 3, …"],
    ["lowerLetter", "a, b, c, …"],
    ["upperLetter", "A, B, C, …"],
    ["lowerRoman", "i, ii, iii, …"],
    ["upperRoman", "I, II, III, …"],
    ["chicago", "*, †, ‡, §, …"],
];

/** The largest number a kind of note starts at: what a `w:numStart` holds. */
const MAX_START = 2 ** 31 - 1;

/** `format` as a select's value. */
function formatValue(format: TextNumberFormat): string {
    return typeof format === "string" ? format : `bullet:${format.bullet}`;
}

/** The format a select's `value` stands for. */
function formatOf(value: string): TextNumberFormat {
    return value.startsWith("bullet:")
        ? { bullet: value.slice("bullet:".length) }
        : (value as TextNumberFormat & string);
}

/** The numbers a format the dialog doesn't offer paints, for the option
 *  standing for a section's own. */
function formatSample(format: TextNumberFormat): string {
    if (typeof format !== "string") return `${format.bullet}, ${format.bullet}, ${format.bullet}, …`;
    if (format === "decimalZero") return "01, 02, 03, …";
    return format === "numberInDash" ? "- 1 -, - 2 -, - 3 -, …" : "—";
}

/** `control` beside the label `labelText`, on a row of its own. */
function row(labelText: string, control: HTMLElement): HTMLLabelElement {
    const field = document.createElement("label");
    field.className = "udoc-page-modal__field udoc-page-modal__row";
    const label = document.createElement("span");
    label.className = "udoc-page-modal__field-label";
    label.textContent = labelText;
    field.append(label, control);
    return field;
}

/** An option of `value`, reading `label`. */
function option(value: string, label: string): HTMLOptionElement {
    const el = document.createElement("option");
    el.value = value;
    el.textContent = label;
    return el;
}

/** A select offering `options`, each value by its label. */
function select(options: readonly (readonly [string, string])[]): HTMLSelectElement {
    const el = document.createElement("select");
    el.className = "udoc-page-modal__select";
    el.append(...options.map(([value, label]) => option(value, label)));
    return el;
}

/** A group's heading. */
function groupHeading(text: string): HTMLDivElement {
    const el = document.createElement("div");
    el.className = "udoc-page-modal__group";
    el.textContent = text;
    return el;
}

/** Show `value` in `el`, offering it as `extra` last where the select's own
 *  options don't hold it, and dropping an extra offered before. */
function choose(el: HTMLSelectElement, extra: HTMLOptionElement, value: string, label: string): void {
    extra.remove();
    if (![...el.options].some((o) => o.value === value)) {
        extra.value = value;
        extra.textContent = label;
        el.append(extra);
    }
    el.value = value;
}

/** A kind of note's number format, start and restart fields, its restart
 *  offering each page where `eachPage`, as Word's does a footnote's. */
function numberingFields(i18n: I18n, eachPage: boolean) {
    const format = select(FORMATS);
    const formatExtra = option("", "");
    const start = document.createElement("input");
    start.type = "number";
    start.min = "1";
    start.step = "1";
    start.className = "udoc-page-modal__input";
    const restarts: readonly (readonly [SectionNoteNumberRestart, MessageKey])[] = [
        ["continuous", "noteOptions.continuous"],
        ["eachSection", "noteOptions.restartEachSection"],
        ...(eachPage ? [["eachPage", "noteOptions.restartEachPage"] as const] : []),
    ];
    const restart = select(restarts.map(([value, label]) => [value, i18n.t(label)] as const));
    const restartExtra = option("", "");
    return {
        rows: [
            row(i18n.t("noteOptions.numberFormat"), format),
            row(i18n.t("noteOptions.startAt"), start),
            row(i18n.t("noteOptions.numbering"), restart),
        ],
        start,
        /** Show `values`. A section's own format or restart the dialog doesn't
         *  offer — an endnote's each page, which Word doesn't offer — is
         *  offered while it's the section's, so it stays unless changed. */
        set(values: NoteNumberingValues): void {
            choose(format, formatExtra, formatValue(values.numberFormat), formatSample(values.numberFormat));
            start.value = String(values.numberStart);
            start.removeAttribute("aria-invalid");
            choose(restart, restartExtra, values.numberRestart, i18n.t("noteOptions.restartEachPage"));
        },
        /** The fields' values, or `null` while the start isn't a whole number
         *  from 1. */
        read(): NoteNumberingValues | null {
            const numberStart = Number(start.value.trim());
            const bad = start.value.trim() === "" || !Number.isInteger(numberStart);
            if (bad || numberStart < 1 || numberStart > MAX_START) return null;
            return {
                numberFormat: formatOf(format.value),
                numberStart,
                numberRestart: restart.value as SectionNoteNumberRestart,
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
    const locations: readonly (readonly [FootnoteLocation, MessageKey])[] = [
        ["pageBottom", "noteOptions.bottomOfPage"],
        ["beneathText", "noteOptions.belowText"],
    ];
    const location = select(locations.map(([value, label]) => [value, i18n.t(label)] as const));
    const endnoteLocations: readonly (readonly [EndnoteLocation, MessageKey])[] = [
        ["sectionEnd", "noteOptions.endOfSection"],
        ["documentEnd", "noteOptions.endOfDocument"],
    ];
    const endnoteLocation = select(endnoteLocations.map(([value, label]) => [value, i18n.t(label)] as const));
    const footnotes = numberingFields(i18n, true);
    const endnotes = numberingFields(i18n, false);
    const conversions: readonly (readonly [NoteConversion, MessageKey])[] = [
        ["none", "noteOptions.convertNone"],
        ["footnotesToEndnotes", "noteOptions.footnotesToEndnotes"],
        ["endnotesToFootnotes", "noteOptions.endnotesToFootnotes"],
        ["swap", "noteOptions.swapNotes"],
    ];
    const convert = select(conversions.map(([value, label]) => [value, i18n.t(label)] as const));
    body.append(
        groupHeading(i18n.t("noteOptions.footnotes")),
        row(i18n.t("noteOptions.location"), location),
        ...footnotes.rows,
        groupHeading(i18n.t("noteOptions.endnotes")),
        row(i18n.t("noteOptions.location"), endnoteLocation),
        ...endnotes.rows,
        groupHeading(i18n.t("noteOptions.convertNotes")),
        row(i18n.t("noteOptions.convert"), convert),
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
    let onApply: ((values: NoteOptionsValues) => void) | null = null;
    let isOpen = false;
    const unsubEvents: Array<() => void> = [];

    for (const input of [footnotes.start, endnotes.start]) {
        on(input, "input", () => input.removeAttribute("aria-invalid"));
        on(input, "keydown", (e) => {
            if ((e as KeyboardEvent).key === "Enter") {
                e.preventDefault();
                apply();
            }
        });
    }

    /** Mark `input` invalid and put the caret in it. */
    function reject(input: HTMLInputElement): void {
        input.setAttribute("aria-invalid", "true");
        input.focus();
        input.select();
    }

    /** The form's values, or `null` while a start isn't a whole number from 1
     *  — that field marked invalid, the dialog left open. */
    function read(): NoteOptionsValues | null {
        const footnoteValues = footnotes.read();
        if (!footnoteValues) {
            reject(footnotes.start);
            return null;
        }
        const endnoteValues = endnotes.read();
        if (!endnoteValues) {
            reject(endnotes.start);
            return null;
        }
        return {
            footnoteLocation: location.value as FootnoteLocation,
            endnoteLocation: endnoteLocation.value as EndnoteLocation,
            footnotes: footnoteValues,
            endnotes: endnoteValues,
            convert: convert.value as NoteConversion,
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

    function open(seed: NoteOptionsValues, apply: (values: NoteOptionsValues) => void): void {
        onApply = apply;
        location.value = seed.footnoteLocation;
        endnoteLocation.value = seed.endnoteLocation;
        convert.value = seed.convert;
        footnotes.set(seed.footnotes);
        endnotes.set(seed.endnotes);
        isOpen = true;
        el.style.display = "";
        location.focus();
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

export type NoteOptionsModal = ReturnType<typeof createNoteOptionsModal>;
