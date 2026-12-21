// The Paragraph dialog's pure half, which touches neither the DOM nor the
// engine: what it opens on, and the paragraph properties its OK sets on the
// paragraphs the selection touches.
import type {
    TextLineSpacing,
    TextParagraphAlign,
    TextParagraphProperty,
    TextSelectionProperties,
} from "@docmentis/udoc-wasm";

/** The value every paragraph the selection touches holds, or `null` where
 *  they disagree or it touches none. */
function shared<T>(consensus: "absent" | "mixed" | { value: T } | undefined): T | null {
    return typeof consensus === "object" ? consensus.value : null;
}

/** How a paragraph's first line sits against its other lines — Special in
 *  Word's and PowerPoint's dialogs. */
export type FirstLineIndent = "none" | "firstLine" | "hanging";

/** The line spacing rules the dialog offers, Word's: a deck's text has no At
 *  least. */
export type LineSpacingRule = "single" | "onePointFive" | "double" | "atLeast" | "exactly" | "multiple";

/** The rules that space lines by a multiple the rule itself fixes, which take
 *  no At. */
export const FIXED_RULES: ReadonlySet<LineSpacingRule> = new Set(["single", "onePointFive", "double"]);

/** The paragraphs' format as the dialog shows it, each `null` where the
 *  paragraphs the selection touches disagree: that field opens blank and, left
 *  so, changes nothing. Measures are in points. */
export interface ParagraphValues {
    align: TextParagraphAlign | null;
    /** Left in Word, Before text in PowerPoint: where the lines start. */
    indentLeft: number | null;
    /** Word's alone. */
    indentRight: number | null;
    special: FirstLineIndent | null;
    /** How far the first line sits in or out, `null` where Special is none. */
    by: number | null;
    spacingBefore: number | null;
    spacingAfter: number | null;
    rule: LineSpacingRule | null;
    /** The multiple of a Multiple rule, the points of an At least or an
     *  Exactly; what the fixed rules space by. */
    at: number | null;
    /** Word's alone, as are the flags after it. */
    mirrorIndents: boolean | null;
    /** Don't add space between paragraphs of the same style. */
    contextualSpacing: boolean | null;
    widowOrphanControl: boolean | null;
    keepWithNext: boolean | null;
    keepLinesTogether: boolean | null;
    pageBreakBefore: boolean | null;
}

/** What the dialog opens on: the selection's values, and which fields show. */
export interface ParagraphSeed {
    values: ParagraphValues;
    /** Whether Word's fields show — its right indent, mirror indents, At
     *  least, same-style spacing and pagination — as in a word document; a
     *  deck's text and shapes' text have PowerPoint's fewer. */
    word: boolean;
}

/** The rule and At a line spacing shows as. */
function lineSpacingRule(spacing: TextLineSpacing): { rule: LineSpacingRule; at: number } {
    if ("exact" in spacing) return { rule: "exactly", at: spacing.exact };
    if ("atLeast" in spacing) return { rule: "atLeast", at: spacing.atLeast };
    const lines = spacing.percent;
    const rule = lines === 1 ? "single" : lines === 1.5 ? "onePointFive" : lines === 2 ? "double" : "multiple";
    return { rule, at: lines };
}

/** The line spacing `rule` and `at` say, or `null` where a rule that takes an
 *  At has none. */
function lineSpacingOf(rule: LineSpacingRule, at: number | null): TextLineSpacing | null {
    if (rule === "single") return { percent: 1 };
    if (rule === "onePointFive") return { percent: 1.5 };
    if (rule === "double") return { percent: 2 };
    if (at === null) return null;
    if (rule === "exactly") return { exact: at };
    if (rule === "atLeast") return { atLeast: at };
    return { percent: at };
}

/** The first-line indent `special` and `by` say, in points, negative for a
 *  hanging one: `null` where Special is blank, or a first line or a hanging
 *  indent has no By. */
function firstLineOf(special: FirstLineIndent | null, by: number | null): number | null {
    if (special === null) return null;
    if (special === "none") return 0;
    if (by === null) return null;
    return special === "firstLine" ? by : -by;
}

/** The dialog's opening values for `text`, the selection's text properties;
 *  `word` where the open document is a word document. */
export function paragraphSeed(text: TextSelectionProperties, word: boolean): ParagraphSeed {
    const first = shared(text.indentFirstLine);
    const spacing = shared(text.lineSpacing);
    const line = spacing === null ? null : lineSpacingRule(spacing);
    return {
        values: {
            align: shared(text.align),
            indentLeft: shared(text.indentLeft),
            indentRight: shared(text.indentRight),
            special: first === null ? null : first > 0 ? "firstLine" : first < 0 ? "hanging" : "none",
            by: first === null || first === 0 ? null : Math.abs(first),
            spacingBefore: shared(text.spacingBefore),
            spacingAfter: shared(text.spacingAfter),
            rule: line?.rule ?? null,
            at: line?.at ?? null,
            mirrorIndents: shared(text.mirrorIndents),
            contextualSpacing: shared(text.contextualSpacing),
            widowOrphanControl: shared(text.widowOrphanControl),
            keepWithNext: shared(text.keepWithNext),
            keepLinesTogether: shared(text.keepLinesTogether),
            pageBreakBefore: shared(text.pageBreakBefore),
        },
        word,
    };
}

/** Whether `next` is a measure other than `was` — a blank field never is, and
 *  a measure differs once it moves by a hundredth of a point. */
function changed(next: number | null, was: number | null): next is number {
    return next !== null && (was === null || Math.abs(next - was) >= 0.005);
}

/** Whether two line spacings differ, by a hundredth either way. */
function sameLineSpacing(a: TextLineSpacing, b: TextLineSpacing): boolean {
    const [ra, rb] = [lineSpacingRule(a), lineSpacingRule(b)];
    return ra.rule === rb.rule && Math.abs(ra.at - rb.at) < 0.005;
}

/**
 * The paragraph properties OK sets for `values` against what the dialog opened
 * on: only what changed, so a field left as it was stays as each paragraph
 * has it, and none of Word's own in a deck. Empty where nothing did.
 */
export function paragraphPatch(seed: ParagraphSeed, values: ParagraphValues): TextParagraphProperty[] {
    const was = seed.values;
    const patch: TextParagraphProperty[] = [];
    if (values.align !== null && values.align !== was.align) patch.push({ align: values.align });
    if (changed(values.indentLeft, was.indentLeft)) patch.push({ indentLeft: values.indentLeft });
    if (seed.word && changed(values.indentRight, was.indentRight)) patch.push({ indentRight: values.indentRight });
    const first = firstLineOf(values.special, values.by);
    if (changed(first, firstLineOf(was.special, was.by))) patch.push({ indentFirstLine: first });
    if (changed(values.spacingBefore, was.spacingBefore)) {
        patch.push({ spacingBefore: { points: values.spacingBefore } });
    }
    if (changed(values.spacingAfter, was.spacingAfter)) patch.push({ spacingAfter: { points: values.spacingAfter } });
    const spacing = values.rule === null ? null : lineSpacingOf(values.rule, values.at);
    const wasSpacing = was.rule === null ? null : lineSpacingOf(was.rule, was.at);
    if (spacing !== null && (wasSpacing === null || !sameLineSpacing(spacing, wasSpacing))) {
        patch.push({ lineSpacing: spacing });
    }
    if (!seed.word) return patch;
    const flags = [
        ["mirrorIndents", (mirrorIndents: boolean) => ({ mirrorIndents })],
        ["contextualSpacing", (contextualSpacing: boolean) => ({ contextualSpacing })],
        ["widowOrphanControl", (widowOrphanControl: boolean) => ({ widowOrphanControl })],
        ["keepWithNext", (keepWithNext: boolean) => ({ keepWithNext })],
        ["keepLinesTogether", (keepLinesTogether: boolean) => ({ keepLinesTogether })],
        ["pageBreakBefore", (pageBreakBefore: boolean) => ({ pageBreakBefore })],
    ] as const satisfies readonly (readonly [keyof ParagraphValues, (on: boolean) => TextParagraphProperty])[];
    for (const [key, property] of flags) {
        const next = values[key];
        if (next !== null && next !== was[key]) patch.push(property(next));
    }
    return patch;
}
