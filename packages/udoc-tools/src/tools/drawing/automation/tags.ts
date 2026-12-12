import type { Binding, BindingOption } from "@docmentis/udoc-wasm";

import { kindOf, readTag } from "../../../binding.ts";
import { ToolError } from "../../../error.ts";

/**
 * `given`, a tag the agent gives for `what`, read: what it binds. Rejects
 * with a `bad_tag` `ToolError` where it doesn't read as one tag, or binds
 * other than `kinds` say.
 */
export function tagGiven(given: string, what: string, kinds: readonly string[]): Binding {
    const read = readTag(given);
    if ("error" in read) throw new ToolError("bad_tag", `\`${given}\`, ${what}, doesn't read as a tag: ${read.error}.`);
    const kind = kindOf(read.binding);
    if (!kinds.includes(kind)) {
        const article = (word: string) => (/^[aeiou]/u.test(word) ? `an ${word}` : `a ${word}`);
        throw new ToolError(
            "bad_tag",
            `\`${given}\`, ${what}, is ${article(kind)}'s tag: give ${kinds.map(article).join("'s or ")}'s.`,
        );
    }
    return read.binding;
}

/** A binding place's binding, as the agent gives it, with a choice's first option. */
export interface PlaceGiven {
    readonly binding: Binding;
    readonly option?: BindingOption | undefined;
}

/**
 * `tag` and `option`, the tags the agent gives a binding place, read: what it
 * binds, of one of `kinds`, and a choice's first option. Rejects with a
 * `bad_tag` `ToolError` where either doesn't read, where a choice lacks its
 * option or another binding has one, and, where it binds whole `over`
 * (`rows`, `slides`), for a repeat with a separator, as nothing stands
 * between two of them.
 */
export function placeGiven(
    tag: string,
    option: string | undefined,
    kinds: readonly string[],
    over?: string,
): PlaceGiven {
    const binding = tagGiven(tag, "the tag", kinds);
    const first = option !== undefined ? tagGiven(option, "the option", ["option"]) : undefined;
    if ("choice" in binding !== (first !== undefined)) {
        throw new ToolError(
            "bad_tag",
            first
                ? `\`${tag}\` isn't a choice's tag, so it takes no \`option\`.`
                : `\`${tag}\` is a choice's: give its first option's tag as \`option\`, \`{{:when "low"}}\`.`,
        );
    }
    if (
        over !== undefined &&
        "repeat" in binding &&
        (binding.repeat.join !== undefined || binding.repeat.last !== undefined)
    ) {
        throw new ToolError(
            "bad_tag",
            `\`${tag}\` has \`join\` or \`last\`, which a repeat over ${over} takes none of: nothing stands between ` +
                `two ${over}.`,
        );
    }
    return { binding, option: first && "option" in first ? first.option : undefined };
}
