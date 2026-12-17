/**
 * What the Equation dialog says is wrong with a source: the problem the engine
 * names, in the user's language, with the piece of LaTeX it is about.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { MathLatexProblem } from "@docmentis/udoc-wasm";

import { equationProblem } from "../src/equation-problem.ts";
import { en } from "../src/i18n/en.ts";
import type { EditMessages } from "../src/i18n/messages.ts";
import type { I18n } from "../src/i18n/index.ts";

/** An I18n over the English messages, as far as this says anything with it. */
const i18n = {
    t: (key: keyof EditMessages, params: Record<string, string> = {}) =>
        en[key].replace(/\{(\w+)\}/g, (_, name: string) => params[name] ?? `{${name}}`),
} as unknown as I18n;

test("each problem names the LaTeX it is about", () => {
    const said: [MathLatexProblem, string][] = [
        [{ unknownCommand: "\\alpa" }, "\\alpa isn't supported."],
        [{ unknownEnvironment: "tikzcd" }, "The tikzcd environment isn't supported."],
        [{ unclosed: "{" }, "Nothing closes {."],
        [{ unexpected: "}" }, "} isn't expected here."],
        [{ missingArgument: "\\frac" }, "\\frac needs an argument."],
        [{ doubleScript: "^" }, "Two ^ on one base: put braces around the first."],
        ["tooDeep", "The equation is nested too deeply."],
    ];
    for (const [problem, message] of said) assert.equal(equationProblem(i18n, problem), message);
});
