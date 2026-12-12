import * as z from "zod";

import { executeAll } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import {
    Finder,
    SLIDES_DOMAIN,
    inDomain,
    inState,
    namedIn,
    placeEdit,
    refId,
    unbindFor,
} from "../drawing/automation/office.ts";
import { presentationBindings } from "./bindings.ts";

/** Takes binding places of a template deck's slides away, keeping the slides: the engine's UnbindSlides. */
export const presentationUnbindSlides = defineTool({
    name: "unbind_slides",
    description:
        "Takes the template's binding places of slides away, as one step to undo, as the editor's Unbind " +
        "does: the slides stay whole, as slides a fill no longer repeats, keeps or chooses. unbind_text and " +
        "unbind_rows take text's and rows'; set_shape_binding takes a shape's condition off. Returns nothing " +
        "more: get_structure or list_bindings reads the slides and the bindings left.",
    input: z.strictObject({
        bindings: z
            .array(z.string())
            .min(1)
            .max(500)
            .describe("The ids of the binding places of slides to take away, as list_bindings gives them."),
    }),
    output: z.object({}),
    errors: ["not_template", "no_binding"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { bindings }) => {
        inState(session, presentationBindings, "template", "only a template's binding places are taken away.");
        const report = presentationBindings.report(session);
        const finder = new Finder(session, presentationBindings);
        const commands = bindings.map((id) => {
            const { place, option } = namedIn(report, id);
            if (option) {
                throw new ToolError(
                    "no_binding",
                    `${id} is an option of choice ${refId(place.ref)}, not a binding place.`,
                );
            }
            inDomain(place, SLIDES_DOMAIN, id, "a binding place", unbindFor);
            return placeEdit(session, presentationBindings, finder, place, {
                slides: { unbindSlides: { bindingPlace: id } },
            });
        });
        executeAll(session, commands);
        return {};
    },
});
