import type * as z from "zod";

import type { TextRead } from "../../../read.ts";
import type { Tracking } from "../../../track.ts";
import { bindText } from "./bind-text.ts";
import { makeTemplate } from "./make-template.ts";
import type { OfficeBindings } from "./office.ts";
import { rebind } from "./rebind.ts";
import { refreshData } from "./refresh-data.ts";
import { setSampleData } from "./set-sample-data.ts";
import { unbind } from "./unbind.ts";

export { listBindings } from "./list-bindings.ts";

/**
 * The automation tools of an Office document of `office`'s doc type, each
 * defined once for Word documents and presentations, in the order of the
 * three states: a plain document made a template; a template's bindings and
 * sample data edited; an instance filled again.
 */
export function bindingTools<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>) {
    return [
        makeTemplate(office),
        bindText(office),
        rebind(office),
        unbind(office),
        setSampleData(office),
        refreshData(office),
    ] as const;
}
