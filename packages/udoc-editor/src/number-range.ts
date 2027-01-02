// The numbers a dialog's field takes: what its text says of them, and what it asks for
// where it says none.
import type { I18n } from "./i18n/index.js";

export interface NumberRange {
    readonly min: number;
    readonly max: number;
    /** Whether it must be more than `min`, as a size more than 0. */
    readonly aboveMin?: boolean;
    /** Whether it must be a whole one. */
    readonly whole?: boolean;
    /** Whether the field may be left blank, for what it sets to stay as it is. */
    readonly blank?: boolean;
}

const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)$/;
const WHOLE = /^[-+]?\d+$/;

/** The number `text` says, null for a blank one that may be, and NaN for one not in `range`.
 *  Its decimal sign is a point or a comma. */
export function readNumber(text: string, range: NumberRange): number | null {
    const trimmed = text.trim().replace("−", "-").replace(",", ".");
    if (trimmed === "" && range.blank) return null;
    const { min, max, aboveMin, whole } = range;
    const number = (whole ? WHOLE : NUMBER).test(trimmed) ? Number(trimmed) : Number.NaN;
    return (aboveMin ? number > min : number >= min) && number <= max ? number : Number.NaN;
}

/** What a field asks for that says no number in `range`. */
export function rangeMessage(i18n: I18n, { min, max, aboveMin, whole }: NumberRange): string {
    const ends = { min: Math.round(min * 100) / 100, max: Math.round(max * 100) / 100 };
    if (aboveMin) return i18n.t("number.aboveUpTo", ends);
    return i18n.t(whole ? "number.wholeFromTo" : "number.fromTo", ends);
}
