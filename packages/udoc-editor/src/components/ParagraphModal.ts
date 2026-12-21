// The Paragraph dialog, opened from the Line & Paragraph Spacing dropdown's
// Line Spacing Options and the context menu's Paragraph: the exact format of
// the paragraphs the selection touches, as Word's and PowerPoint's Paragraph
// dialogs have it — alignment, indents, spacing in points, the line spacing
// rule and, in a word document, mirror indents, same-style spacing and the
// pagination flags. A modal — backdrop + centered dialog — on the
// page-settings dialog's styles.
//
// Storeless and imperative: mounted once and reused. `open(seed, onApply)`
// seeds it with what the paragraphs hold — a field they hold several values of
// opens blank — and OK hands back the values, which the caller turns into the
// edit of what changed.

import type { TextParagraphAlign } from "@docmentis/udoc-wasm";
import { ICON_CLEAR, on } from "@docmentis/udoc-ui/internal";
import type { I18n, MessageKey } from "../i18n/index.js";
import { FIXED_RULES } from "../paragraph-edits.js";
import type { FirstLineIndent, LineSpacingRule, ParagraphSeed, ParagraphValues } from "../paragraph-edits.js";

/** The largest measure a field takes, in points — 22 inches, as Word's. */
const MAX_POINTS = 1584;

/** The largest multiple a Multiple rule takes, as Word's. */
const MAX_LINES = 132;

/** What By opens on when a first line or a hanging indent is picked with
 *  none: half an inch, Word's. */
const DEFAULT_BY = 36;

/** What At opens on when a rule that takes one is picked, as Word fills it. */
const DEFAULT_AT: Partial<Record<LineSpacingRule, number>> = { atLeast: 12, exactly: 12, multiple: 3 };

const ALIGNS: readonly (readonly [TextParagraphAlign, MessageKey])[] = [
    ["left", "paragraphDialog.alignLeft"],
    ["center", "paragraphDialog.alignCenter"],
    ["right", "paragraphDialog.alignRight"],
    ["justify", "paragraphDialog.alignJustify"],
    ["distributed", "paragraphDialog.alignDistributed"],
];

const SPECIALS: readonly (readonly [FirstLineIndent, MessageKey])[] = [
    ["none", "paragraphDialog.none"],
    ["firstLine", "paragraphDialog.firstLine"],
    ["hanging", "paragraphDialog.hanging"],
];

const RULES: readonly (readonly [LineSpacingRule, MessageKey])[] = [
    ["single", "paragraph.lineSpacingSingle"],
    ["onePointFive", "paragraphDialog.onePointFiveLines"],
    ["double", "paragraph.lineSpacingDouble"],
    ["atLeast", "paragraphDialog.atLeast"],
    ["exactly", "paragraphDialog.exactly"],
    ["multiple", "paragraphDialog.multiple"],
];

/** A measure in `text` from `min` to `max`: `null` for a blank field (no
 *  change), `NaN` for one that isn't a measure in range. */
function parseMeasure(text: string, min: number, max: number): number | null {
    const trimmed = text.trim().replace("−", "-");
    if (trimmed === "") return null;
    const n = Number(trimmed.replace(",", "."));
    return Number.isFinite(n) && n >= min && n <= max ? n : Number.NaN;
}

/** A measure as a field shows it: up to two decimals, no trailing zeros. */
function formatMeasure(value: number | null): string {
    return value === null ? "" : String(Math.round(value * 100) / 100);
}

/** `control` under the label `labelText`, which names it. */
function labeledField(labelText: string, control: HTMLElement): HTMLLabelElement {
    const field = document.createElement("label");
    field.className = "udoc-page-modal__field";
    const label = document.createElement("span");
    label.className = "udoc-page-modal__field-label";
    label.textContent = labelText;
    field.append(label, control);
    return field;
}

/** A select offering `options`, each value by its label, after a blank one
 *  for paragraphs that disagree. */
function select<T extends string>(
    i18n: I18n,
    options: readonly (readonly [T, MessageKey])[],
): { el: HTMLSelectElement; blank: HTMLOptionElement } {
    const el = document.createElement("select");
    el.className = "udoc-page-modal__select";
    const blank = document.createElement("option");
    blank.value = "";
    el.append(blank);
    for (const [value, label] of options) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = i18n.t(label);
        el.append(option);
    }
    return { el, blank };
}

/** A measure field. */
function measureInput(): HTMLInputElement {
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "decimal";
    input.className = "udoc-page-modal__input";
    return input;
}

/** A checkbox after its label, which a selection of paragraphs that disagree
 *  opens mixed until it is clicked. */
function checkbox(labelText: string): { el: HTMLLabelElement; input: HTMLInputElement } {
    const el = document.createElement("label");
    el.className = "udoc-page-modal__check";
    const input = document.createElement("input");
    input.type = "checkbox";
    const label = document.createElement("span");
    label.textContent = labelText;
    el.append(input, label);
    on(input, "change", () => {
        input.indeterminate = false;
    });
    return { el, input };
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

/** A unit's label, after the fields it measures. */
function unitLabel(text: string): HTMLSpanElement {
    const el = document.createElement("span");
    el.className = "udoc-page-modal__unit-label";
    el.textContent = text;
    return el;
}

/** Build the Paragraph dialog, mounted once and re-seeded by `open`. */
export function createParagraphModal(i18n: I18n) {
    const title = i18n.t("paragraphDialog.title");
    const points = i18n.t("pageSettings.points");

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
    const align = select(i18n, ALIGNS);
    const left = measureInput();
    const leftField = labeledField("", left);
    const right = measureInput();
    const rightField = labeledField(i18n.t("paragraphDialog.indentRight"), right);
    const special = select(i18n, SPECIALS);
    const by = measureInput();
    const mirror = checkbox(i18n.t("paragraphDialog.mirrorIndents"));
    const before = measureInput();
    const after = measureInput();
    const rule = select(i18n, RULES);
    const atLeastOption = [...rule.el.options].find((option) => option.value === "atLeast")!;
    const at = measureInput();
    const atUnit = unitLabel(points);
    const contextual = checkbox(i18n.t("paragraphDialog.contextualSpacing"));
    const widow = checkbox(i18n.t("paragraphDialog.widowControl"));
    const keepNext = checkbox(i18n.t("paragraphDialog.keepWithNext"));
    const keepLines = checkbox(i18n.t("paragraphDialog.keepLinesTogether"));
    const pageBreak = checkbox(i18n.t("paragraphDialog.pageBreakBefore"));
    const pagination = groupHeading(i18n.t("paragraphDialog.pagination"));

    const alignRow = labeledField(i18n.t("paragraphDialog.alignment"), align.el);
    alignRow.classList.add("udoc-page-modal__row");
    body.append(
        groupHeading(i18n.t("paragraphDialog.general")),
        alignRow,
        groupHeading(i18n.t("paragraphDialog.indentation")),
        dims([leftField, rightField], unitLabel(points)),
        dims(
            [
                labeledField(i18n.t("paragraphDialog.special"), special.el),
                labeledField(i18n.t("paragraphDialog.by"), by),
            ],
            unitLabel(points),
        ),
        mirror.el,
        groupHeading(i18n.t("paragraphDialog.spacing")),
        dims(
            [
                labeledField(i18n.t("paragraphDialog.before"), before),
                labeledField(i18n.t("paragraphDialog.after"), after),
            ],
            unitLabel(points),
        ),
        dims(
            [
                labeledField(i18n.t("paragraphDialog.lineSpacing"), rule.el),
                labeledField(i18n.t("paragraphDialog.at"), at),
            ],
            atUnit,
        ),
        contextual.el,
        pagination,
        widow.el,
        keepNext.el,
        keepLines.el,
        pageBreak.el,
    );
    const wordOnly: readonly HTMLElement[] = [
        mirror.el,
        contextual.el,
        pagination,
        widow.el,
        keepNext.el,
        keepLines.el,
        pageBreak.el,
    ];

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
    let onApply: ((values: ParagraphValues) => void) | null = null;
    let isOpen = false;
    let word = true;
    const unsubEvents: Array<() => void> = [];

    /** Grey By where Special is none or blank, and At where the rule fixes its
     *  own multiple or is blank, as Word's dialog does; At's unit shows where
     *  the rule measures in points. */
    function settle(): void {
        by.disabled = special.el.value === "" || special.el.value === "none";
        if (by.disabled) by.value = "";
        const chosen = rule.el.value as LineSpacingRule | "";
        at.disabled = chosen === "" || FIXED_RULES.has(chosen);
        if (at.disabled) at.value = "";
        // Hidden, not emptied, so At keeps the width of the fields above it.
        atUnit.style.visibility = chosen === "atLeast" || chosen === "exactly" ? "" : "hidden";
        for (const input of [by, at]) input.removeAttribute("aria-invalid");
    }
    on(special.el, "change", () => {
        special.blank.hidden = true;
        settle();
        if (!by.disabled && by.value === "") by.value = formatMeasure(DEFAULT_BY);
    });
    // At keeps what it holds from one rule to another measuring alike, and
    // opens on the rule's own where it held nothing or a measure of the other
    // kind: points for At least and Exactly, a multiple for Multiple.
    let ruleBefore = "";
    on(rule.el, "change", () => {
        rule.blank.hidden = true;
        const held = at.value;
        settle();
        const chosen = rule.el.value as LineSpacingRule;
        const alike =
            (chosen === "multiple") === (ruleBefore === "multiple") && !FIXED_RULES.has(ruleBefore as LineSpacingRule);
        const fill = DEFAULT_AT[chosen];
        if (fill !== undefined) at.value = held !== "" && alike ? held : formatMeasure(fill);
        ruleBefore = chosen;
    });
    on(align.el, "change", () => {
        align.blank.hidden = true;
    });

    /** A checkbox's value: `null` while it stays mixed. */
    function flag(box: { input: HTMLInputElement }): boolean | null {
        return box.input.indeterminate ? null : box.input.checked;
    }

    /** The form's values, or `null` while a field holds what isn't a measure in
     *  range — that field marked invalid, the dialog left open. */
    function read(): ParagraphValues | null {
        const fields: Array<[HTMLInputElement, number | null]> = [];
        const measure = (input: HTMLInputElement, min: number, max = MAX_POINTS): number | null => {
            const value = input.disabled ? null : parseMeasure(input.value, min, max);
            fields.push([input, value]);
            return value;
        };
        const chosenRule = rule.el.value === "" ? null : (rule.el.value as LineSpacingRule);
        const values: ParagraphValues = {
            align: align.el.value === "" ? null : (align.el.value as TextParagraphAlign),
            // Word takes an indent out past the margin; PowerPoint's starts at it.
            indentLeft: measure(left, word ? -MAX_POINTS : 0),
            indentRight: word ? measure(right, -MAX_POINTS) : null,
            special: special.el.value === "" ? null : (special.el.value as FirstLineIndent),
            by: measure(by, 0),
            spacingBefore: measure(before, 0),
            spacingAfter: measure(after, 0),
            rule: chosenRule,
            at: chosenRule === "multiple" ? measure(at, 0.06, MAX_LINES) : measure(at, 0.7),
            mirrorIndents: word ? flag(mirror) : null,
            contextualSpacing: word ? flag(contextual) : null,
            widowOrphanControl: word ? flag(widow) : null,
            keepWithNext: word ? flag(keepNext) : null,
            keepLinesTogether: word ? flag(keepLines) : null,
            pageBreakBefore: word ? flag(pageBreak) : null,
        };
        let valid = true;
        for (const [input, value] of fields) {
            const bad = value !== null && Number.isNaN(value);
            input.setAttribute("aria-invalid", String(bad));
            if (bad && valid) {
                valid = false;
                input.focus();
                input.select();
            }
        }
        return valid ? values : null;
    }

    function apply(): void {
        const values = read();
        if (!values) return;
        const done = onApply;
        close();
        done?.(values);
    }
    on(okBtn, "click", apply);
    for (const input of [left, right, by, before, after, at]) {
        on(input, "keydown", (e) => {
            if ((e as KeyboardEvent).key === "Enter") {
                e.preventDefault();
                apply();
            }
        });
    }

    on(closeBtn, "click", () => close());
    on(backdrop, "click", () => close());

    /** Show `value` in `choice`, its blank where the paragraphs disagree. */
    function choose(choice: { el: HTMLSelectElement; blank: HTMLOptionElement }, value: string | null): void {
        choice.blank.hidden = value !== null;
        choice.el.value = value ?? "";
    }

    /** Show `value` in `box`, mixed where the paragraphs disagree. */
    function tick(box: { input: HTMLInputElement }, value: boolean | null): void {
        box.input.checked = value === true;
        box.input.indeterminate = value === null;
    }

    function open(seed: ParagraphSeed, apply: (values: ParagraphValues) => void): void {
        onApply = apply;
        word = seed.word;
        const { values } = seed;
        for (const node of wordOnly) node.style.display = word ? "" : "none";
        // Hidden, not taken out, so Before text keeps the width of Special.
        rightField.style.visibility = word ? "" : "hidden";
        atLeastOption.hidden = !word;
        leftField.querySelector("span")!.textContent = i18n.t(
            word ? "paragraphDialog.indentLeft" : "paragraphDialog.beforeText",
        );
        choose(align, values.align);
        left.value = formatMeasure(values.indentLeft);
        right.value = formatMeasure(values.indentRight);
        choose(special, values.special);
        choose(rule, values.rule);
        ruleBefore = values.rule ?? "";
        before.value = formatMeasure(values.spacingBefore);
        after.value = formatMeasure(values.spacingAfter);
        settle();
        by.value = by.disabled ? "" : formatMeasure(values.by);
        at.value = at.disabled ? "" : formatMeasure(values.at);
        tick(mirror, values.mirrorIndents);
        tick(contextual, values.contextualSpacing);
        tick(widow, values.widowOrphanControl);
        tick(keepNext, values.keepWithNext);
        tick(keepLines, values.keepLinesTogether);
        tick(pageBreak, values.pageBreakBefore);
        for (const input of el.querySelectorAll("input")) input.removeAttribute("aria-invalid");
        isOpen = true;
        el.style.display = "";
        align.el.focus();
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

export type ParagraphModal = ReturnType<typeof createParagraphModal>;
