import { deleteBindingPart } from "../drawing/automation/choices.ts";
import { SLIDES_DOMAIN } from "../drawing/automation/office.ts";
import { presentationBindings } from "./bindings.ts";

/** Deletes the otherwise of a template deck's choices of slides: the engine's DeleteSlideBindingOtherwise. */
export const presentationDeleteSlideBindingOtherwise = deleteBindingPart(
    presentationBindings,
    SLIDES_DOMAIN,
    "otherwise",
    {
        edit: (otherwise) => ({ deleteSlideBindingOtherwise: { otherwise } }),
    },
);
