import type * as z from "zod";

import type { TextRead } from "../../../read.ts";
import type { Tracking } from "../../../track.ts";
import { deleteBindingPart } from "../automation/choices.ts";
import { type OfficeBindings, ROWS_DOMAIN } from "../automation/office.ts";

/** Deletes the otherwise of a template's choices of a table's rows: the engine's DeleteRowBindingOtherwise. */
export function deleteRowBindingOtherwise<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>) {
    return deleteBindingPart(office, ROWS_DOMAIN, "otherwise", {
        edit: (otherwise) => ({ deleteRowBindingOtherwise: { otherwise } }),
    });
}
