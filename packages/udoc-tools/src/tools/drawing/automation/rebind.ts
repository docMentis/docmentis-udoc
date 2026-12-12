import type { Binding } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { kindOf } from "../../../binding.ts";
import { executeAll } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { defineTool } from "../../../tool.ts";
import {
    type BindingDomain,
    type DomainCommands,
    Finder,
    type OfficeBindings,
    bindingListed,
    domainEdit,
    inDomain,
    inState,
    listed,
    namedIn,
    placeEdit,
    refId,
} from "./office.ts";
import { tagGiven } from "./tags.ts";

/** How a domain binds its binding places anew: the command it runs, and its name in a description. */
export interface Rebinding<Key extends BindingDomain["key"]> {
    /** The command, as a description names it: `the engine's RebindRows`. */
    readonly by: string;
    /** The command binding binding place `id` by `binding`, a tag of its kind. `finder` finds where it is. */
    readonly edit: (id: string, binding: Binding, finder: Finder) => DomainCommands[Key];
}

/**
 * The tool binding a template's binding places of `domain` by new tags, each
 * of its kind, where it stands, by `rebinding`'s command: `rebind_text`,
 * `rebind_rows` or `rebind_slides`, each defined in its domain's tools.
 */
export function rebind<Key extends BindingDomain["key"], Plural extends string>(
    office: OfficeBindings,
    domain: BindingDomain<Key, Plural>,
    rebinding: Rebinding<Key>,
) {
    const name = `rebind_${domain.plural}` as const;
    return defineTool({
        name,
        description:
            `Binds the template's binding places ${domain.of} by new tags, each where it stands, what it holds ` +
            `kept, as one step to undo, by ${rebinding.by}: \`{{client.name}}\` made ` +
            "`{{customer.name}}`, a default given, a repeat's separators, a condition's `not`, a choice's path, " +
            'or an option\'s values, `{{:when "low" "medium"}}`. A tag keeps its kind: a variable stays a ' +
            "variable. Rename a path in one call, every binding place binding it. Returns each, as list_bindings " +
            "gives it now. Track Changes records no binding, so it changes them outright.",
        input: z.strictObject({
            bindings: z
                .array(
                    z.strictObject({
                        id: z.string().describe("Its id, as list_bindings gives it: a binding place's or an option's."),
                        tag: z.string().describe("Its new tag, of its kind."),
                    }),
                )
                .min(1)
                .max(500)
                .describe(`The binding places ${domain.of}, and their options, to bind anew.`),
        }),
        output: z.object({
            bindings: z
                .array(bindingListed(office))
                .describe("Each binding place it changed, as list_bindings gives it now."),
        }),
        errors: ["not_template", "no_binding", "bad_tag"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, { bindings }) => {
            inState(session, office, "template", "only a template's bindings are bound anew.");
            const report = office.report(session);
            const finder = new Finder(session, office);
            const commands = bindings.map(({ id, tag }) => {
                const { place, option } = namedIn(report, id);
                inDomain(place, domain, id, "a binding place", (own) => `rebind_${own.plural}`);
                const current = option ? option.binding : place.binding;
                const kind = kindOf(current);
                if (kind === "otherwise") {
                    throw new ToolError("bad_tag", `${id} is a choice's otherwise, which binds nothing of its own.`);
                }
                const binding = tagGiven(tag, `for ${id}`, [kind]);
                return placeEdit(
                    session,
                    office,
                    finder,
                    place,
                    domainEdit(domain, rebinding.edit(id, binding, finder)),
                );
            });
            executeAll(session, commands);
            // Each binding place it changed, an option's choice for the option.
            const changed = new Set(bindings.map(({ id }) => refId(namedIn(report, id).place.ref)));
            return { bindings: listed(session, office).filter((entry) => entry.id && changed.has(entry.id)) };
        },
    });
}
