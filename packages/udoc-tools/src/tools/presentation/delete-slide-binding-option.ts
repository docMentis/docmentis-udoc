import { deleteBindingPart } from "../drawing/automation/choices.ts";
import { SLIDES_DOMAIN } from "../drawing/automation/office.ts";
import { presentationBindings } from "./bindings.ts";

/** Deletes options of a template deck's choices of slides: the engine's DeleteSlideBindingOption. */
export const presentationDeleteSlideBindingOption = deleteBindingPart(presentationBindings, SLIDES_DOMAIN, "option", {
    edit: (option) => ({ deleteSlideBindingOption: { option } }),
});
