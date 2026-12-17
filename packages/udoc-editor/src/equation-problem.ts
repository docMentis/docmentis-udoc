// What is wrong with an equation's LaTeX, said in the user's language.

import type { MathLatexProblem } from "@docmentis/udoc-wasm";
import type { I18n } from "./i18n/index.js";

/** `problem` as the Equation dialog says it. */
export function equationProblem(i18n: I18n, problem: MathLatexProblem): string {
    if (problem === "tooDeep") return i18n.t("equation.tooDeep");
    if ("unknownCommand" in problem) return i18n.t("equation.unknownCommand", { latex: problem.unknownCommand });
    if ("unknownEnvironment" in problem)
        return i18n.t("equation.unknownEnvironment", { latex: problem.unknownEnvironment });
    if ("unclosed" in problem) return i18n.t("equation.unclosed", { latex: problem.unclosed });
    if ("unexpected" in problem) return i18n.t("equation.unexpected", { latex: problem.unexpected });
    if ("missingArgument" in problem) return i18n.t("equation.missingArgument", { latex: problem.missingArgument });
    return i18n.t("equation.doubleScript", { latex: problem.doubleScript });
}
