import type * as z from "zod";

import type { TextRead } from "../../../read.ts";
import type { Tracking } from "../../../track.ts";
import { createBindingPart } from "../automation/choices.ts";
import { type OfficeBindings, TEXT_DOMAIN } from "../automation/office.ts";

/** Makes options in a template's choices in text: the engine's CreateTextBindingOption. */
export function createTextBindingOption<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>) {
    return createBindingPart(office, TEXT_DOMAIN, "option", {
        holds: "A new one holds only its placeholder: write its text at its `start` with insert_text.",
        mints: "tool",
        edit: ({ choice, id, option }) => ({ createTextBindingOption: { choice, option: { id, binding: option } } }),
    });
}
