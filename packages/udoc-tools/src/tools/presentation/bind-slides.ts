import type { SlideCommand, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { inOneStep } from "../../edit.ts";
import { defineTool } from "../../tool.ts";
import { placeGiven } from "../drawing/automation/tags.ts";
import { type Listed, bindingListed, inState, listed } from "../drawing/automation/office.ts";
import { presentationBindings } from "./bindings.ts";
import { slidesNamed } from "./slides.ts";

/** The kinds of binding a tag binding slides makes: a variable binds text, so not one. */
const PLACES = ["repeat", "condition", "choice"];

/** `command` run on the presentation's slides. */
function onSlides(session: WasmSession, command: SlideCommand): void {
    session.execute({ presentation: { editSlide: { command } } });
}

/** Binds a run of a template's slides: a repeat, a condition or a choice around them. */
export const presentationBindSlides = defineTool({
    name: "bind_slides",
    description:
        "Makes a run of the template's slides a binding place, as one step to undo, as the editor's Bind on " +
        "slides does: a repeat, `{{#fund in funds}}`, which a fill writes the slides again for each item in, " +
        "their bindings bound to it; a condition, `{{#if deal.international}}`, which keeps the slides where it " +
        "holds; or a choice, `{{#choose mandate.kind}}`, the slides its first option's, `option`. The run is " +
        "every slide from the first given to the last, in the presentation's order, within one section; one " +
        "cutting across a binding place grows to take it whole. Returns the binding place, as list_bindings " +
        "gives it.",
    input: z.strictObject({
        slides: z
            .array(z.string())
            .min(1)
            .describe("The ids of the first slide it is to hold and the last, as get_structure gives them."),
        tag: z
            .string()
            .describe(
                "Its tag: a repeat's, `{{#fund in funds}}`, with no `join` or `last`; a condition's, " +
                    "`{{#if deal.international}}`; or a choice's, `{{#choose mandate.kind}}`.",
            ),
        option: z
            .string()
            .optional()
            .describe("A choice's first option's tag, `{{:when \"pooled\"}}`. Only for a choice."),
    }),
    output: z.object({
        bound: bindingListed(presentationBindings).describe("The binding place it made, as list_bindings gives it."),
    }),
    errors: ["not_template", "bad_tag", "no_slide"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slides, tag, option }) => {
        inState(session, presentationBindings, "template", "only a template's slides are bound.");
        const { binding, option: first } = placeGiven(tag, option, PLACES, "slides");
        const ids = slidesNamed(session, slides);
        const ranges = () => session.presentation.model.automation.slideBindingRanges();
        const before = new Set(ranges().map(({ id }) => id));
        const id = inOneStep(session, () => {
            onSlides(session, { bindSlides: { ids, binding } });
            const made = ranges().find((range) => !before.has(range.id));
            if (!made) throw new Error("The slides bound make no binding place.");
            // The engine makes a choice holding `{{:when "a"}}`, which takes the option given.
            const held = made.options[0];
            if (first && held)
                onSlides(session, { rebindSlides: { bindingPlace: held.id, binding: { option: first } } });
            return made.id;
        });
        const bound = listed(session, presentationBindings).find((entry) => entry.id === id) ?? ({ id, tag } as Listed);
        return { bound: bound as never };
    },
});
