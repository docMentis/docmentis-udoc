import { createBindingPart } from "../drawing/automation/choices.ts";
import { SLIDES_DOMAIN } from "../drawing/automation/office.ts";
import { presentationBindings, slideOptionIds } from "./bindings.ts";

/** Makes options in a template deck's choices of slides: the engine's CreateSlideBindingOption. */
export const presentationCreateSlideBindingOption = createBindingPart(presentationBindings, SLIDES_DOMAIN, "option", {
    holds: "It holds a copy of the last option's slides, which you then change.",
    mints: "engine",
    edit: ({ choice, option }) => ({ createSlideBindingOption: { choice, binding: option } }),
    ids: slideOptionIds,
});
