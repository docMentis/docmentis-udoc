import type { GridCellContent, GridCellValue } from "@docmentis/udoc-wasm";

/** Excel's error constants, which an entry of one, in any case, is. */
const ERRORS = ["#DIV/0!", "#N/A", "#NAME?", "#NULL!", "#NUM!", "#REF!", "#VALUE!", "#GETTING_DATA"];

/** How many significant digits Excel keeps of a number typed: the rest it writes as zeros. */
const SIGNIFICANT_DIGITS = 15;

/**
 * The content `text`, typed into a cell, gives it, as Excel parses an entry:
 * a formula after a leading `=`, written as its text for the engine to bind
 * and calculate; text after a leading `'`; `TRUE`, `FALSE` and an error
 * constant in any case; a number as Excel reads one; else the text as typed,
 * a date or a time among it. Nothing typed is the empty constant.
 */
export function entryContent(text: string): GridCellContent {
    const constant = (value: GridCellValue): GridCellContent => ({ value });
    if (text === "") return constant("empty");
    if (text.startsWith("=") && text.length > 1) {
        return {
            formula: {
                formula: {
                    formula: { text: text.slice(1).trimEnd(), grammar: "cell", cellRefMode: "a1", bindings: null },
                    kind: "normal",
                },
                cachedValue: "empty",
            },
        };
    }
    if (text.startsWith("'")) return constant({ text: text.slice(1) });
    const upper = text.replace(/[a-z]/gu, (letter) => letter.toUpperCase());
    if (upper === "TRUE" || upper === "FALSE") return constant({ bool: upper === "TRUE" });
    const error = ERRORS.find((code) => code === upper);
    if (error !== undefined) return constant({ error });
    const number = recognizedNumber(significant(text));
    // `-0` is 0: adding zero drops the sign.
    return constant(number === undefined ? { text } : { number: number + 0 });
}

/**
 * `text` with every digit of its mantissa past the fifteenth significant one
 * written as a zero, as Excel keeps a number typed.
 */
function significant(text: string): string {
    let seen = 0;
    let mantissa = true;
    return [...text]
        .map((character) => {
            if (character === "e" || character === "E") mantissa = false;
            if (mantissa && character >= "0" && character <= "9") {
                if (seen > 0 || character !== "0") seen += 1;
                if (seen > SIGNIFICANT_DIGITS) return "0";
            }
            return character;
        })
        .join("");
}

/**
 * The number `text` reads as, as Excel reads one typed: spaces around it; a
 * sign, `$` or `€` before it, or `€` after; parentheses for its negative; one
 * `%` before or after it; commas grouping its whole part, each group past the
 * first three digits long at least; a fraction after a whole number
 * (`1 1/2`). `undefined` for anything else, a date or a time among it.
 */
function recognizedNumber(typed: string): number | undefined {
    let text = typed.trim();
    let negative = false;
    // `(1,000)`, `($5)`: its negative; no sign inside.
    if (text.length >= 2 && text.startsWith("(") && text.endsWith(")")) {
        negative = true;
        text = text.slice(1, -1).trim();
    }
    let percent = false;
    if (text.endsWith("%")) {
        percent = true;
        text = text.slice(0, -1).trimEnd();
    } else if (text.startsWith("%")) {
        percent = true;
        text = text.slice(1).trimStart();
    }
    // A sign and a currency, in either order: `-$5`, `$-5`.
    let signed = false;
    let currency = false;
    for (;;) {
        const first = text[0];
        if (!signed && (first === "-" || first === "+")) {
            if (negative) return undefined;
            negative = first === "-";
            signed = true;
            text = text.slice(1).trimStart();
        } else if (!currency && (first === "$" || first === "€")) {
            currency = true;
            text = text.slice(1).trimStart();
        } else break;
    }
    if (!currency && text.endsWith("€")) text = text.slice(0, -1).trimEnd();
    const number = decimal(text) ?? mixedFraction(text);
    if (number === undefined) return undefined;
    const scaled = percent ? number / 100 : number;
    return negative ? -scaled : scaled;
}

/**
 * `1,000.5`, `.5`, `5.`, `1e3`: digits, their whole part grouped by commas,
 * an optional fraction and exponent. `undefined` past the largest double.
 */
function decimal(text: string): number | undefined {
    const at = text.search(/[eE]/u);
    const [mantissa, exponent] = at < 0 ? [text, undefined] : [text.slice(0, at), text.slice(at + 1)];
    const point = mantissa.indexOf(".");
    const [whole, fraction] = point < 0 ? [mantissa, undefined] : [mantissa.slice(0, point), mantissa.slice(point + 1)];
    const [first = "", ...groups] = whole.split(",");
    const grouped = groups.every((group) => group.length >= 3 && allDigits(group));
    // `.5` has no whole part, `5.` no fraction; `.` has neither.
    const firstOk = allDigits(first) || (first === "" && !whole.includes(","));
    const fractionOk = fraction === undefined || fraction === "" || allDigits(fraction);
    const digitsOk = firstOk && grouped && fractionOk && !(first === "" && !fraction);
    const exponentDigits = exponent?.replace(/^[+-]/u, "");
    const exponentOk = exponentDigits === undefined || allDigits(exponentDigits);
    if (!digitsOk || !exponentOk) return undefined;
    const number = Number(text.replaceAll(",", ""));
    return Number.isFinite(number) ? number : undefined;
}

/** `1 1/2`, `0 1/2`, `1 3/2`: a whole number, spaces, and a fraction whose denominator isn't 0. `1/2` alone is a date. */
function mixedFraction(text: string): number | undefined {
    const space = text.indexOf(" ");
    if (space < 0) return undefined;
    const whole = text.slice(0, space);
    const fraction = text.slice(space + 1).trimStart();
    const slash = fraction.indexOf("/");
    if (slash < 0) return undefined;
    const [numerator, denominator] = [fraction.slice(0, slash), fraction.slice(slash + 1)];
    if (!allDigits(whole) || !allDigits(numerator) || !allDigits(denominator)) return undefined;
    if (Number(denominator) === 0) return undefined;
    return Number(whole) + Number(numerator) / Number(denominator);
}

/** Whether `text` is one or more ASCII digits. */
function allDigits(text: string): boolean {
    return /^[0-9]+$/u.test(text);
}
