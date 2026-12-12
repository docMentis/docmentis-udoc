import type { Binding, TextBinding } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { kindOf } from "../../../binding.ts";
import { executeAll } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { defineTool } from "../../../tool.ts";
import { tagGiven } from "./bind-text.ts";
import { Finder, type OfficeBindings, bindingListed, inState, listed, namedIn, placeEdit, refId } from "./office.ts";

/** `binding`, a binding in text, binding `by` instead: of its kind, by its id, what an instance keeps kept. */
function rebound(binding: TextBinding, by: Binding): TextBinding {
    const [kind, held] = Object.entries(binding)[0] as [string, object];
    return { [kind]: { ...held, binding: Object.values(by)[0] } } as TextBinding;
}

/** Binds a template's binding places by new tags, each of its kind, where it stands. */
export function rebind(office: OfficeBindings) {
    return defineTool({
        name: "rebind",
        description:
            "Binds the template's binding places by new tags, each where it stands, what it holds kept, as one " +
            "step to undo: `{{client.name}}` made `{{customer.name}}`, a default given, a repeat's separators, " +
            'a condition\'s `not`, a choice\'s path, or an option\'s values, `{{:when "low" "medium"}}`. A tag ' +
            "keeps its kind: a variable stays a variable. Rename a path in one call, every binding place binding " +
            "it. Returns each, as list_bindings gives it now. Track Changes records no binding, so it changes " +
            "them outright.",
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
                .describe("The binding places, and options, to bind anew."),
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
                const current = option ? option.binding : place.binding;
                const kind = kindOf(current);
                if (kind === "otherwise") {
                    throw new ToolError("bad_tag", `${id} is a choice's otherwise, which binds nothing of its own.`);
                }
                const binding = tagGiven(tag, `for ${id}`, [kind]);
                const ref = place.ref;
                if ("text" in ref) {
                    const held = finder.textPlace(id);
                    if (!held) throw new Error(`Binding ${id} isn't found in the text.`);
                    const markup = { binding: rebound(held.binding, binding) };
                    return placeEdit(session, office, finder, place, { text: { setMarkup: { id, markup } } });
                }
                if ("rows" in ref) {
                    return placeEdit(session, office, finder, place, {
                        rows: { rebindRows: { bindingPlace: id, binding } },
                    });
                }
                if ("slides" in ref) {
                    return placeEdit(session, office, finder, place, {
                        slides: { rebindSlides: { bindingPlace: id, binding } },
                    });
                }
                const condition = (binding as Extract<Binding, { condition: unknown }>).condition;
                return placeEdit(session, office, finder, place, {
                    shape: { setShapeBinding: { ids: [id], binding: { condition } } },
                });
            });
            executeAll(session, commands);
            // Each binding place it changed, an option's choice for the option.
            const changed = new Set(bindings.map(({ id }) => refId(namedIn(report, id).place.ref)));
            return { bindings: listed(session, office).filter((entry) => entry.id && changed.has(entry.id)) };
        },
    });
}
