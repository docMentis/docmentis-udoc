import { SLIDES_DOMAIN } from "../drawing/automation/office.ts";
import { rebind } from "../drawing/automation/rebind.ts";
import { presentationBindings } from "./bindings.ts";

/** Binds a template deck's binding places of slides by new tags: the engine's RebindSlides. */
export const presentationRebindSlides = rebind(presentationBindings, SLIDES_DOMAIN, {
    by: "the engine's RebindSlides",
    edit: (bindingPlace, binding) => ({ rebindSlides: { bindingPlace, binding } }),
});
