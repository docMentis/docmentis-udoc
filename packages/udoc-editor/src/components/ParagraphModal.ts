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
import { createFormError, createModalLayer, ICON_CLEAR, on } from "@docmentis/udoc-ui/internal";
import type { I18n } from "../i18n/index.js";
import { FIXED_RULES } from "../paragraph-edits.js";
import type { FirstLineIndent, LineSpacingRule, ParagraphSeed, ParagraphValues } from "../paragraph-edits.js";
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

/** The largest measure a field takes, in points — 22 inches, as Word's. */
const MAX_POINTS = 1584;

/** The least and the largest multiple a Multiple rule takes, as Word's. */
const MIN_LINES = 0.06;
const MAX_LINES = 132;

/** The least a line's height is set to, in points. */
const MIN_LINE_HEIGHT = 0.7;

/** What a paragraph's spacing steps by, in points, as Word's. */
const SPACING_STEP = 6;

/** What By opens on when a first line or a hanging indent is picked with
 *  none: half an inch, Word's. */
const DEFAULT_BY = 36;

/** What At opens on when a rule that takes one is picked, as Word fills it. */
const DEFAULT_AT: Partial<Record<LineSpacingRule, number>> = { atLeast: 12, exactly: 12, multiple: 3 };

const ALIGNS: Choices<TextParagraphAlign> = [
    ["left", "paragraphDialog.alignLeft"],
    ["center", "paragraphDialog.alignCenter"],
    ["right", "paragraphDialog.alignRight"],
    ["justify", "paragraphDialog.alignJustify"],
    ["distributed", "paragraphDialog.alignDistributed"],
];

const SPECIALS: Choices<FirstLineIndent> = [
    ["none", "paragraphDialog.none"],
    ["firstLine", "paragraphDialog.firstLine"],
    ["hanging", "paragraphDialog.hanging"],
];

const RULES: Choices<LineSpacingRule> = [
    ["single", "paragraph.lineSpacingSingle"],
    ["onePointFive", "paragraphDialog.onePointFiveLines"],
    ["double", "paragraph.lineSpacingDouble"],
    ["atLeast", "paragraphDialog.atLeast"],
    ["exactly", "paragraphDialog.exactly"],
    ["multiple", "paragraphDialog.multiple"],
];

/** The measures from `min` to `max`, or blank for no change. */
function measureRange(min: number, max = MAX_POINTS): NumberRange {
    return { min, max, blank: true };
}

/** What By and the spacing take. */
const LENGTH = measureRange(0);

/** What At takes: a multiple, or a line's height. */
const MULTIPLE = measureRange(MIN_LINES, MAX_LINES);
const LINE_HEIGHT = measureRange(MIN_LINE_HEIGHT);

/** A measure as a field shows it: up to two decimals, no trailing zeros. */
function formatMeasure(value: number | null): string {
    return value === null ? "" : String(Math.round(value * 100) / 100);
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
    const align = dialogSelect(i18n, "paragraphDialog.alignment", ALIGNS);
    // Word takes an indent out past the margin; PowerPoint's starts at it.
    const indentRange = () => measureRange(word ? -MAX_POINTS : 0);
    const indentSteps = () => ({ step: 1, ...indentRange() });
    const left = numberInput("decimal");
    const leftField = numberField("", left, indentSteps);
    const right = numberInput("decimal");
    const rightField = numberField(i18n.t("paragraphDialog.indentRight"), right, indentSteps);
    const special = dialogSelect(i18n, "paragraphDialog.special", SPECIALS, () => {
        settle();
        if (!by.disabled && by.value === "") by.value = formatMeasure(DEFAULT_BY);
    });
    const by = numberInput("decimal");
    const mirror = checkbox(i18n.t("paragraphDialog.mirrorIndents"));
    const spacingSteps = () => ({ step: SPACING_STEP, ...LENGTH });
    const before = numberInput("decimal");
    const after = numberInput("decimal");
    // At keeps what it holds from one rule to another measuring alike, and
    // opens on the rule's own where it held nothing or a measure of the other
    // kind: points for At least and Exactly, a multiple for Multiple.
    const rule = dialogSelect(i18n, "paragraphDialog.lineSpacing", RULES, (chosen) => {
        const held = at.value;
        settle();
        const measured = ruleBefore !== undefined && !FIXED_RULES.has(ruleBefore);
        const alike = measured && (chosen === "multiple") === (ruleBefore === "multiple");
        const fill = DEFAULT_AT[chosen];
        if (fill !== undefined) at.value = held !== "" && alike ? held : formatMeasure(fill);
        ruleBefore = chosen;
    });
    const atRange = () => (rule.value === "multiple" ? MULTIPLE : LINE_HEIGHT);
    const atSteps = () => ({ step: rule.value === "multiple" ? 0.1 : 1, ...atRange() });
    const at = numberInput("decimal");
    const atUnit = unitLabel(points);
    const contextual = checkbox(i18n.t("paragraphDialog.contextualSpacing"));
    const widow = checkbox(i18n.t("paragraphDialog.widowControl"));
    const keepNext = checkbox(i18n.t("paragraphDialog.keepWithNext"));
    const keepLines = checkbox(i18n.t("paragraphDialog.keepLinesTogether"));
    const pageBreak = checkbox(i18n.t("paragraphDialog.pageBreakBefore"));
    const pagination = groupHeading(i18n.t("paragraphDialog.pagination"));

    body.append(
        groupHeading(i18n.t("paragraphDialog.general")),
        fieldRow(selectField(align)),
        groupHeading(i18n.t("paragraphDialog.indentation")),
        dims([leftField, rightField], unitLabel(points)),
        dims(
            [selectField(special), numberField(i18n.t("paragraphDialog.by"), by, () => ({ step: 1, ...LENGTH }))],
            unitLabel(points),
        ),
        mirror.el,
        groupHeading(i18n.t("paragraphDialog.spacing")),
        dims(
            [
                numberField(i18n.t("paragraphDialog.before"), before, spacingSteps),
                numberField(i18n.t("paragraphDialog.after"), after, spacingSteps),
            ],
            unitLabel(points),
        ),
        dims([selectField(rule), numberField(i18n.t("paragraphDialog.at"), at, atSteps)], atUnit),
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
    const error = createFormError("udoc-page-modal__footer-error");
    footer.append(error.el, okBtn);

    dialog.append(header, body, footer);
    el.append(backdrop, dialog);

    // --- state ---
    let onApply: ((values: ParagraphValues) => void) | null = null;
    let word = true;
    let ruleBefore: LineSpacingRule | undefined;
    const layer = createModalLayer(el, { escape: () => close() });

    /** Grey By where Special is none or blank, and At where the rule fixes its
     *  own multiple or is blank, as Word's dialog does; At's unit shows where
     *  the rule measures in points. */
    function settle(): void {
        by.disabled = special.value === undefined || special.value === "none";
        if (by.disabled) by.value = "";
        const chosen = rule.value;
        at.disabled = chosen === undefined || FIXED_RULES.has(chosen);
        if (at.disabled) at.value = "";
        // Hidden, not emptied, so At keeps the width of the fields above it.
        atUnit.style.visibility = chosen === "atLeast" || chosen === "exactly" ? "" : "hidden";
        error.clear();
    }

    /** A checkbox's value: `null` while it stays mixed. */
    function flag(box: { input: HTMLInputElement }): boolean | null {
        return box.input.indeterminate ? null : box.input.checked;
    }

    /** What each field takes, given the rule picked: PowerPoint has no Right. */
    function ranges(): Map<HTMLInputElement, NumberRange> {
        return new Map([
            [left, indentRange()],
            ...(word ? [[right, indentRange()] as const] : []),
            [by, LENGTH],
            [before, LENGTH],
            [after, LENGTH],
            [at, atRange()],
        ]);
    }

    /** The form's values, once its numbers are in `taken`. */
    function read(taken: ReadonlyMap<HTMLInputElement, NumberRange>): ParagraphValues {
        const measure = (input: HTMLInputElement): number | null => {
            const range = taken.get(input);
            return input.disabled || !range ? null : readNumber(input.value, range);
        };
        return {
            align: align.value ?? null,
            indentLeft: measure(left),
            indentRight: measure(right),
            special: special.value ?? null,
            by: measure(by),
            spacingBefore: measure(before),
            spacingAfter: measure(after),
            rule: rule.value ?? null,
            at: measure(at),
            mirrorIndents: word ? flag(mirror) : null,
            contextualSpacing: word ? flag(contextual) : null,
            widowOrphanControl: word ? flag(widow) : null,
            keepWithNext: word ? flag(keepNext) : null,
            keepLinesTogether: word ? flag(keepLines) : null,
            pageBreakBefore: word ? flag(pageBreak) : null,
        };
    }

    function apply(): void {
        const taken = ranges();
        if (refuseNumbers(i18n, error, [...taken])) return;
        const values = read(taken);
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
        rule.offer(
            offers(
                i18n,
                RULES.filter(([value]) => word || value !== "atLeast"),
            ),
        );
        leftField.querySelector("span")!.textContent = i18n.t(
            word ? "paragraphDialog.indentLeft" : "paragraphDialog.beforeText",
        );
        // None is picked where the paragraphs disagree.
        align.value = values.align ?? undefined;
        left.value = formatMeasure(values.indentLeft);
        right.value = formatMeasure(values.indentRight);
        special.value = values.special ?? undefined;
        rule.value = ruleBefore = values.rule ?? undefined;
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
        layer.show(align.trigger);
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

export type ParagraphModal = ReturnType<typeof createParagraphModal>;
