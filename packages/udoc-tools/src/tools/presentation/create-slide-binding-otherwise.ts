import { createBindingPart } from "../drawing/automation/choices.ts";
import { SLIDES_DOMAIN } from "../drawing/automation/office.ts";
import { presentationBindings, slideOptionIds } from "./bindings.ts";

/** Makes an otherwise in a template deck's choices of slides: the engine's CreateSlideBindingOtherwise. */
export const presentationCreateSlideBindingOtherwise = createBindingPart(
    presentationBindings,
    SLIDES_DOMAIN,
    "otherwise",
    {
        holds: "It holds a copy of the last option's slides, which you then change.",
        mints: "engine",
        edit: ({ choice }) => ({ createSlideBindingOtherwise: { choice } }),
        ids: slideOptionIds,
    },
);
