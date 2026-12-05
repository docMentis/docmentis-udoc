// What a binding place's binding bar says, and its popover's heading and its
// label in the thumbnails: its kind, as the Automation tab names it, and after
// it what it binds, as its tag writes it — untranslated, as its path is — as
// the engine's prompt for an empty binding place says it.
import type { Binding } from "@docmentis/udoc-wasm";
import type { I18n, MessageKey } from "./i18n/index.js";

/** The kind `binding` is, and what follows it: its path, a repeat's item in
 *  its path, a condition's path after `not` where it shows when false, an
 *  option's values quoted. */
export function bindingPlaceLabel(binding: Binding, i18n: Pick<I18n, "t">): string {
    const [kind, detail] = bindingPlaceParts(binding);
    const name = i18n.t(kind);
    return detail === "" ? name : `${name} · ${detail}`;
}

function bindingPlaceParts(binding: Binding): [MessageKey, string] {
    if ("otherwise" in binding) return ["bindingPlace.otherwise", ""];
    if ("variable" in binding) return ["bindingPlace.variable", binding.variable.path];
    if ("repeat" in binding) return ["bindingPlace.repeat", `${binding.repeat.item} in ${binding.repeat.path}`];
    if ("condition" in binding) {
        const { not, path } = binding.condition;
        return ["bindingPlace.condition", not ? `not ${path}` : path];
    }
    if ("choice" in binding) return ["bindingPlace.choice", binding.choice.path];
    return ["bindingPlace.when", binding.option.values.map((value) => `"${value}"`).join(" ")];
}
