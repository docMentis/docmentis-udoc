import { type MathContent, type MathPlace, type TextMath, mathFromLatex, mathLatex } from "@docmentis/udoc-wasm";

import { ToolError } from "./error.ts";

/**
 * Equations as the tools give and take them, in a text: each its LaTeX
 * between `\(` and `\)`, written and read by the engine's own writer and
 * reader, so a text an agent reads is one it can write back. A `\(` or a `\)`
 * that is only text is given, and taken, with a second backslash before it.
 *
 * An equation is one offset of its text, as the engine counts it, so a text is
 * handled as its units, an entry an offset: a character, an equation whole, or
 * that second backslash with the one it's before.
 */

/** What says that the bracket after it is text, as a unit: the backslash there, with the one before it. */
const ESCAPED = "\\\\";

/** A unit of a text an agent writes: a backslash that's text, an equation, or any other one character. */
const UNIT = /\\\\(?=[()])|\\\(([\s\S]*?)\\\)|[\s\S]/gu;

/** The LaTeX of the equations read, which a story's every walk reads again. */
const latex = new WeakMap<MathContent, string>();

/** `math`, an equation in a text, as its unit: empty for one with nothing in it. */
export function equationUnit({ content }: TextMath): string {
    if (!content) return "";
    let read = latex.get(content);
    if (read === undefined) latex.set(content, (read = mathLatex(content)));
    return read && `\\(${read}\\)`;
}

/** `text`, of a run of a text, as its units. */
export function textUnits(text: string): string[] {
    const characters = Array.from(text);
    return characters.map((character, i) =>
        character === "\\" && (characters[i + 1] === "(" || characters[i + 1] === ")") ? ESCAPED : character,
    );
}

/**
 * `text`, as an agent writes it, as its units, each as a read gives it: an
 * equation in the LaTeX the engine writes it in, so one kept reads as it did.
 * A `\(` that nothing closes is only text. Rejects with a `bad_equation`
 * `ToolError` for LaTeX that isn't an equation.
 */
export function unitsWritten(text: string): string[] {
    const units: string[] = [];
    for (const [unit, written] of text.replace(/\r\n?/gu, "\n").matchAll(UNIT)) {
        units.push(written === undefined ? unit : equationUnit({ content: equationRead(unit, written) }));
    }
    return units.map((unit, i) => (unit === "\\" && (units[i + 1] === "(" || units[i + 1] === ")") ? ESCAPED : unit));
}

/** The text the unit `unit` is, where it isn't an equation. */
export function textOfUnit(unit: string): string {
    return unit === ESCAPED ? "\\" : unit;
}

/** Whether `unit` is an equation. */
export function isEquation(unit: string): boolean {
    return unit.length > 1 && unit.startsWith("\\(");
}

/** Whether `unit` is to be compared whole, rather than as the characters of a text: an equation, or a backslash. */
export function standsWhole(unit: string): boolean {
    return unit === ESCAPED || isEquation(unit);
}

/** The equation `unit` is, set for `place`: the text it's to stand in, or the equation it replaces. */
export function equationOf(unit: string, place: MathPlace): MathContent {
    return equationRead(unit, unit.slice(2, -2), place);
}

/** The equation `written` writes, `given` with the brackets around it, set for `place`. */
function equationRead(given: string, written: string, place?: MathPlace): MathContent {
    const reading = mathFromLatex(written, place);
    if ("error" in reading) {
        throw new ToolError("bad_equation", `\`${given}\` isn't an equation: ${reading.error.message}.`);
    }
    if (mathLatex(reading.content) === "") {
        throw new ToolError("bad_equation", `\`${given}\` is an equation with nothing in it.`);
    }
    return reading.content;
}

/** How a description says an equation reads in a text. */
export const EQUATION_READ =
    "an equation its LaTeX between `\\(` and `\\)`, such as `\\(\\frac{a}{b}\\)`, and a `\\(` or `\\)` that is only " +
    "text `\\\\(` or `\\\\)`";

/** How a description says an equation is written in a text. */
export const EQUATION_WRITTEN =
    "LaTeX between `\\(` and `\\)` in it makes an equation, such as `\\(\\frac{a}{b}\\)`, shown on a line of its own " +
    "where it's all a paragraph holds.";
