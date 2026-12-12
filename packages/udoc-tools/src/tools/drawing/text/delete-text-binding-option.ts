import type * as z from "zod";

import type { TextRead } from "../../../read.ts";
import type { Tracking } from "../../../track.ts";
import { deleteBindingPart } from "../automation/choices.ts";
import { type OfficeBindings, TEXT_DOMAIN } from "../automation/office.ts";

/** Deletes options of a template's choices in text: the engine's DeleteTextBindingOption. */
export function deleteTextBindingOption<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>) {
    return deleteBindingPart(office, TEXT_DOMAIN, "option", {
        edit: (option) => ({ deleteTextBindingOption: { option } }),
    });
}
