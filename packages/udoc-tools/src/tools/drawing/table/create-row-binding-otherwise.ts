import type * as z from "zod";

import type { TextRead } from "../../../read.ts";
import type { Tracking } from "../../../track.ts";
import { createBindingPart } from "../automation/choices.ts";
import { type OfficeBindings, ROWS_DOMAIN } from "../automation/office.ts";

/** Makes an otherwise in a template's choices of a table's rows: the engine's CreateRowBindingOtherwise. */
export function createRowBindingOtherwise<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>) {
    return createBindingPart(office, ROWS_DOMAIN, "otherwise", {
        holds: "It holds a copy of the last option's rows, which you then change.",
        mints: "tool",
        edit: ({ choice, id }) => ({ createRowBindingOtherwise: { choice, id } }),
    });
}
